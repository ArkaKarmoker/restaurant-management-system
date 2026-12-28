from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status

from menu.models import Category, FoodItem
from orders.gateways import BkashPaymentStrategy
from orders.models import Coupon, Order


@pytest.fixture(autouse=True)
def clear_cache_between_tests():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
class TestProductionBackendFeatures:
    def test_health_check_probes_database_and_cache(self, api_client):
        res = api_client.get("/api/health/")
        assert res.status_code == status.HTTP_200_OK
        body = res.json()
        assert body["status"] == "ok"
        assert body["service"] == "restaurant-management-api"
        assert body["checks"]["database"]["status"] == "ok"
        assert body["checks"]["cache"]["status"] == "ok"

    def test_category_dfs_hierarchy_tree_filtering_and_cache_invalidation(
        self, api_client, users
    ):
        main_course = Category.objects.create(name="Main Course", icon="utensils")
        pizza_sub = Category.objects.create(name="Artisan Pizza", parent=main_course, icon="pizza")
        burger_sub = Category.objects.create(name="Smash Burgers", parent=main_course, icon="burger")

        FoodItem.objects.create(
            category=pizza_sub,
            name="Napoli Margherita",
            price=Decimal("14.00"),
            is_available=True,
        )
        FoodItem.objects.create(
            category=burger_sub,
            name="Crispy Chicken Smash",
            price=Decimal("12.00"),
            is_available=True,
        )

        tree_res = api_client.get("/api/categories/tree/")
        assert tree_res.status_code == status.HTTP_200_OK
        main_node = next(n for n in tree_res.data if n["id"] == main_course.id)
        assert main_node["total_food_count"] == 2
        assert len(main_node["children"]) == 2

        # Filtering by parent category ID returns dishes across all DFS descendant subcategories
        foods_res = api_client.get(f"/api/foods/?category={main_course.id}")
        assert foods_res.status_code == status.HTTP_200_OK
        assert {f["name"] for f in foods_res.data} == {
            "Napoli Margherita",
            "Crispy Chicken Smash",
        }

        # Prevent circular parent assignment
        api_client.force_authenticate(user=users["admin"])
        circular = api_client.patch(
            f"/api/categories/{main_course.id}/",
            {"parent": pizza_sub.id},
            format="json",
        )
        assert circular.status_code == status.HTTP_400_BAD_REQUEST

        # Adding a new dish invalidates cached DFS counts immediately
        FoodItem.objects.create(
            category=pizza_sub,
            name="Truffle Mushroom Pizza",
            price=Decimal("16.50"),
            is_available=True,
        )
        tree_res_after = api_client.get("/api/categories/tree/")
        main_node_after = next(n for n in tree_res_after.data if n["id"] == main_course.id)
        assert main_node_after["total_food_count"] == 3

    def test_selective_fixed_stock_deduction_and_cancel_restoration(
        self, api_client, users
    ):
        bakery = Category.objects.create(name="Bakery", icon="cake-slice")
        cheesecake = FoodItem.objects.create(
            category=bakery,
            name="Burnt Basque Cheesecake",
            price=Decimal("8.50"),
            is_available=True,
            stock_quantity=2,
        )

        api_client.force_authenticate(user=users["alice"])
        # Exceeding stock rejected
        too_many = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "items": [{"food_item": cheesecake.id, "quantity": 3}],
            },
            format="json",
        )
        assert too_many.status_code == status.HTTP_400_BAD_REQUEST

        # Ordering exact remaining 2 succeeds and marks stock = 0 (out of stock)
        ok_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "items": [{"food_item": cheesecake.id, "quantity": 2}],
            },
            format="json",
        )
        assert ok_res.status_code == status.HTTP_201_CREATED
        order_id = ok_res.data["id"]

        cheesecake.refresh_from_db()
        assert cheesecake.stock_quantity == 0
        assert cheesecake.is_out_of_stock is True

        # Next order fails while stock == 0
        sold_out_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "items": [{"food_item": cheesecake.id, "quantity": 1}],
            },
            format="json",
        )
        assert sold_out_res.status_code == status.HTTP_400_BAD_REQUEST

        # Staff cancels the order -> stock automatically restores back to 2
        api_client.force_authenticate(user=users["staff"])
        cancel_res = api_client.patch(
            f"/api/orders/{order_id}/status/",
            {"status": "Cancelled"},
            format="json",
        )
        assert cancel_res.status_code == status.HTTP_200_OK
        cheesecake.refresh_from_db()
        assert cheesecake.stock_quantity == 2

    def test_dynamic_restaurant_settings_vat_service_charge_and_delivery_fee(
        self, api_client, users
    ):
        cat = Category.objects.create(name="Platters", icon="soup")
        platter = FoodItem.objects.create(
            category=cat,
            name="Royal Mutton Platter",
            price=Decimal("200.00"),
            is_available=True,
        )

        api_client.force_authenticate(user=users["admin"])
        patch_res = api_client.patch(
            "/api/settings/",
            {
                "currency_code": "BDT",
                "currency_symbol": "৳",
                "bin_number": "004928173-0102",
                "vat_percentage": "5.00",
                "service_charge_percentage": "10.00",
                "delivery_fee": "60.00",
                "free_delivery_threshold": "500.00",
            },
            format="json",
        )
        assert patch_res.status_code == status.HTTP_200_OK
        assert patch_res.data["currency_symbol"] == "৳"

        api_client.force_authenticate(user=users["alice"])
        # 1) Dine-In: 200 subtotal + 10% service charge (20) = 220 + 5% VAT (11) = 231.00
        dine_in = api_client.post(
            "/api/orders/",
            {
                "order_type": "Dine-In",
                "payment_method": "Cash",
                "items": [{"food_item": platter.id, "quantity": 1}],
            },
            format="json",
        )
        assert dine_in.status_code == status.HTTP_201_CREATED
        assert dine_in.data["service_charge_amount"] == "20.00"
        assert dine_in.data["vat_amount"] == "11.00"
        assert dine_in.data["delivery_fee_amount"] == "0.00"
        assert dine_in.data["total_amount"] == "231.00"

        # 2) Delivery below 500: 200 subtotal + 0 service charge + 5% VAT (10) + 60 delivery = 270.00
        deliv_small = api_client.post(
            "/api/orders/",
            {
                "order_type": "Delivery",
                "delivery_address": "Dhanmondi 27, Dhaka",
                "payment_method": "Cash",
                "items": [{"food_item": platter.id, "quantity": 1}],
            },
            format="json",
        )
        assert deliv_small.status_code == status.HTTP_201_CREATED
        assert deliv_small.data["service_charge_amount"] == "0.00"
        assert deliv_small.data["vat_amount"] == "10.00"
        assert deliv_small.data["delivery_fee_amount"] == "60.00"
        assert deliv_small.data["total_amount"] == "270.00"

        # 3) Delivery >= 500 threshold: 600 subtotal + 5% VAT (30) + FREE delivery (0) = 630.00
        deliv_free = api_client.post(
            "/api/orders/",
            {
                "order_type": "Delivery",
                "delivery_address": "Banani 11, Dhaka",
                "payment_method": "Cash",
                "items": [{"food_item": platter.id, "quantity": 3}],
            },
            format="json",
        )
        assert deliv_free.status_code == status.HTTP_201_CREATED
        assert deliv_free.data["delivery_fee_amount"] == "0.00"
        assert deliv_free.data["total_amount"] == "630.00"

    def test_coupon_validation_usage_limit_and_cancel_release(self, api_client, users, catalog):
        api_client.force_authenticate(user=users["admin"])
        c_res = api_client.post(
            "/api/coupons/",
            {
                "code": "eid20",
                "description": "20% Eid special",
                "discount_type": "PERCENTAGE",
                "discount_value": "20.00",
                "min_order_amount": "10.00",
                "max_discount_amount": "5.00",
                "usage_limit": 1,
                "is_active": True,
            },
            format="json",
        )
        assert c_res.status_code == status.HTTP_201_CREATED
        assert c_res.data["code"] == "EID20"

        api_client.force_authenticate(user=users["alice"])
        val_res = api_client.post(
            "/api/coupons/validate/",
            {"code": "eid20", "subtotal": "30.00"},
            format="json",
        )
        assert val_res.status_code == status.HTTP_200_OK
        # 20% of 30 = 6.00, capped at max_discount_amount 5.00
        assert val_res.data["discount_amount"] == "5.00"

        ord1 = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "coupon_code": "eid20",
                "items": [{"food_item": catalog["margherita"].id, "quantity": 3}],
            },
            format="json",
        )
        assert ord1.status_code == status.HTTP_201_CREATED
        assert ord1.data["coupon_code"] == "EID20"
        assert ord1.data["discount_amount"] == "5.00"

        # Usage limit (1) reached -> next order rejected
        ord2 = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "coupon_code": "EID20",
                "items": [{"food_item": catalog["margherita"].id, "quantity": 2}],
            },
            format="json",
        )
        assert ord2.status_code == status.HTTP_400_BAD_REQUEST

        # Cancelling ord1 releases coupon usage count back to 0
        api_client.force_authenticate(user=users["staff"])
        api_client.patch(
            f"/api/orders/{ord1.data['id']}/status/",
            {"status": "Cancelled"},
            format="json",
        )
        assert Coupon.objects.get(code="EID20").used_count == 0

    def test_idempotency_key_prevents_duplicate_orders_and_detects_payload_mismatch(
        self, api_client, users
    ):
        cat = Category.objects.create(name="Drinks Limited", icon="cup-soda")
        drink = FoodItem.objects.create(
            category=cat,
            name="Cold Brew Bottle",
            price=Decimal("5.00"),
            is_available=True,
            stock_quantity=5,
        )

        api_client.force_authenticate(user=users["alice"])
        payload = {
            "order_type": "Takeaway",
            "payment_method": "Cash",
            "items": [{"food_item": drink.id, "quantity": 2}],
        }
        r1 = api_client.post(
            "/api/orders/",
            payload,
            format="json",
            HTTP_IDEMPOTENCY_KEY="idem-order-key-001",
        )
        assert r1.status_code == status.HTTP_201_CREATED

        # Exact retry with same Idempotency-Key replays original order without double-deducting stock
        r2 = api_client.post(
            "/api/orders/",
            payload,
            format="json",
            HTTP_IDEMPOTENCY_KEY="idem-order-key-001",
        )
        assert r2.status_code == status.HTTP_201_CREATED
        assert r2["X-Idempotent-Replayed"] == "true"
        assert r2.data["id"] == r1.data["id"]
        assert Order.objects.count() == 1
        drink.refresh_from_db()
        assert drink.stock_quantity == 3

        # Reusing same Idempotency-Key with a DIFFERENT payload returns 409 Conflict
        r3 = api_client.post(
            "/api/orders/",
            {**payload, "order_type": "Delivery", "delivery_address": "123 St"},
            format="json",
            HTTP_IDEMPOTENCY_KEY="idem-order-key-001",
        )
        assert r3.status_code == status.HTTP_409_CONFLICT

    def test_bkash_id_token_is_cached_in_redis_cache(self):
        strategy = BkashPaymentStrategy()
        strategy.app_key = "test_bkash_app_key"
        strategy.app_secret = "secret"
        strategy.username = "user"
        strategy.password = "pass"

        mock_resp = MagicMock()
        mock_resp.json.return_value = {"id_token": "cached_bkash_jwt_token"}
        mock_resp.raise_for_status.return_value = None

        with patch("orders.gateways.requests.post", return_value=mock_resp) as mock_post:
            t1 = strategy._get_token()
            t2 = strategy._get_token()
            assert t1 == "cached_bkash_jwt_token"
            assert t2 == "cached_bkash_jwt_token"
            assert mock_post.call_count == 1

    def test_login_endpoint_enforces_scoped_rate_limiting(self, api_client):
        from config.throttling import ConfigurableScopedRateThrottle

        with patch.dict(
            ConfigurableScopedRateThrottle.THROTTLE_RATES,
            {"auth_login": "2/min"},
        ):
            for _ in range(2):
                r = api_client.post(
                    "/api/login/",
                    {"username": "nobody", "password": "wrong"},
                    format="json",
                )
                assert r.status_code == status.HTTP_401_UNAUTHORIZED

            throttled = api_client.post(
                "/api/login/",
                {"username": "nobody", "password": "wrong"},
                format="json",
            )
            assert throttled.status_code == status.HTTP_429_TOO_MANY_REQUESTS

    def test_settings_exchange_rate_converts_stripe_checkout_currency(
        self, api_client, users, catalog
    ):
        api_client.force_authenticate(user=users["admin"])
        patch_res = api_client.patch(
            "/api/settings/",
            {
                "currency_code": "USD",
                "currency_symbol": "$",
                "currency_exchange_rate": "0.008200",
            },
            format="json",
        )
        assert patch_res.status_code == status.HTTP_200_OK
        assert patch_res.data["currency_exchange_rate"] == "0.008200"

        # Order in canonical BDT ৳1000.00 converts to USD $8.20 for Stripe
        catalog["margherita"].price = Decimal("1000.00")
        catalog["margherita"].save(update_fields=["price"])
        api_client.force_authenticate(user=users["alice"])
        ord_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Stripe",
                "items": [{"food_item": catalog["margherita"].id, "quantity": 1}],
            },
            format="json",
        )
        assert ord_res.status_code == status.HTTP_201_CREATED
        init_res = api_client.post(
            "/api/payments/initiate/",
            {"order_id": ord_res.data["id"], "provider": "stripe"},
            format="json",
        )
        assert init_res.status_code == status.HTTP_200_OK
        assert init_res.data["currency"] == "usd"
        assert init_res.data["amount"] == "8.20"

    def test_auto_and_manual_exchange_rate_modes_and_redis_cache(
        self, api_client, users
    ):
        mock_resp = MagicMock()
        mock_resp.json.return_value = {
            "result": "success",
            "time_last_update_utc": "Sun, 27 Dec 2026 00:00:01 +0000",
            "rates": {"BDT": 1, "USD": 0.008333, "EUR": 0.0077, "GBP": 0.0066},
        }
        mock_resp.raise_for_status.return_value = None

        # Non-admin blocked from /api/settings/exchange-rates/
        api_client.force_authenticate(user=users["alice"])
        forbid = api_client.get("/api/settings/exchange-rates/")
        assert forbid.status_code == status.HTTP_403_FORBIDDEN

        api_client.force_authenticate(user=users["admin"])
        with patch("orders.exchange_rates.requests.get", return_value=mock_resp) as mock_get:
            r1 = api_client.get("/api/settings/exchange-rates/")
            assert r1.status_code == status.HTTP_200_OK
            assert r1.data["source"] == "live"
            assert r1.data["cached"] is False
            assert r1.data["rates"]["USD"] == 0.008333

            # Second call serves from cache without hitting upstream again
            r2 = api_client.get("/api/settings/exchange-rates/")
            assert r2.status_code == status.HTTP_200_OK
            assert r2.data["cached"] is True
            assert mock_get.call_count == 1

            # Force refresh hits upstream again
            r3 = api_client.get("/api/settings/exchange-rates/?refresh=true")
            assert r3.status_code == status.HTTP_200_OK
            assert mock_get.call_count == 2

            # Auto mode automatically applies the cached live USD rate on PATCH /api/settings/
            auto_save = api_client.patch(
                "/api/settings/",
                {
                    "currency_code": "USD",
                    "currency_symbol": "$",
                    "auto_exchange_rate": True,
                },
                format="json",
            )
            assert auto_save.status_code == status.HTTP_200_OK
            assert auto_save.data["auto_exchange_rate"] is True
            assert auto_save.data["currency_exchange_rate"] == "0.008333"

            # Manual mode preserves Admin's custom rate (1 USD = 125 BDT -> 0.008000)
            manual_save = api_client.patch(
                "/api/settings/",
                {
                    "currency_code": "USD",
                    "currency_symbol": "$",
                    "auto_exchange_rate": False,
                    "currency_exchange_rate": "0.008000",
                },
                format="json",
            )
            assert manual_save.status_code == status.HTTP_200_OK
            assert manual_save.data["auto_exchange_rate"] is False
            assert manual_save.data["currency_exchange_rate"] == "0.008000"
