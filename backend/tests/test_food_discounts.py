from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from menu.models import FoodItem, FoodVariation
from orders.models import Coupon, Order, OrderItem


@pytest.mark.django_db
class TestFoodItemAndVariationDiscounts:
    def test_hybrid_dish_discount_inheritance_and_variation_sale_override(
        self, api_client, users, catalog
    ):
        """
        Verify hybrid discount rules:
        - Dish-level percentage applies to all variations without explicit sale_price.
        - Explicit variation sale_price overrides dish-level discount (never double-stacked).
        - Variation-only sale_price produces 'Up to X% OFF' badge and ?on_sale=true matching.
        """
        api_client.force_authenticate(user=users["admin"])
        pizza = catalog["margherita"]

        # 1. Configure 20% dish-level discount + 3 variations (Large overrides with explicit sale_price)
        patch_res = api_client.patch(
            f"/api/foods/{pizza.id}/",
            {
                "discount_type": "PERCENTAGE",
                "discount_value": "20.00",
                "variations_input": [
                    {"name": 'Small (8")', "price": "10.00", "is_default": True},
                    {"name": 'Medium (10")', "price": "15.00"},
                    {"name": 'Large (12")', "price": "20.00", "sale_price": "14.00"},
                ],
            },
            format="json",
        )
        assert patch_res.status_code == 200
        data = patch_res.data
        assert data["discount_type"] == "PERCENTAGE"
        assert data["has_active_discount"] is True
        assert data["is_dish_discount_active"] is True
        assert data["max_discount_percentage"] == 30
        assert data["discount_badge"] == "Up to 30% OFF"

        vars_by_name = {v["name"]: v for v in data["variations"]}
        # Small & Medium inherit 20% dish discount
        assert vars_by_name['Small (8")']["effective_price"] == "8.00"
        assert vars_by_name['Small (8")']["discount_percentage"] == 20
        assert vars_by_name['Medium (10")']["effective_price"] == "12.00"
        assert vars_by_name['Medium (10")']["discount_percentage"] == 20
        # Large uses explicit 14.00 override (30% off) — NOT double-discounted by 20%!
        assert vars_by_name['Large (12")']["sale_price"] == "14.00"
        assert vars_by_name['Large (12")']["effective_price"] == "14.00"
        assert vars_by_name['Large (12")']["discount_percentage"] == 30

        # 2. Switch dish discount to NONE while keeping Large sale_price override
        var_only_res = api_client.patch(
            f"/api/foods/{pizza.id}/",
            {"discount_type": "NONE", "discount_value": "0.00"},
            format="json",
        )
        assert var_only_res.status_code == 200
        assert var_only_res.data["is_dish_discount_active"] is False
        assert var_only_res.data["has_active_discount"] is True
        assert var_only_res.data["discount_badge"] == "Up to 30% OFF"
        vars2 = {v["name"]: v for v in var_only_res.data["variations"]}
        assert vars2['Small (8")']["effective_price"] == "10.00"
        assert vars2['Small (8")']["has_discount"] is False
        assert vars2['Large (12")']["effective_price"] == "14.00"
        assert vars2['Large (12")']["has_discount"] is True

        # 3. Verify ?on_sale=true and ?on_sale=false filtering
        on_sale = api_client.get("/api/foods/?on_sale=true")
        assert on_sale.status_code == 200
        on_sale_ids = {f["id"] for f in on_sale.data}
        assert pizza.id in on_sale_ids
        assert catalog["cola"].id not in on_sale_ids

        regular = api_client.get("/api/foods/?on_sale=false")
        assert regular.status_code == 200
        regular_ids = {f["id"] for f in regular.data}
        assert catalog["cola"].id in regular_ids
        assert pizza.id not in regular_ids

    def test_discount_validation_guards_and_schedule_window(self, api_client, users, catalog):
        api_client.force_authenticate(user=users["admin"])
        cola = catalog["cola"]  # price 3.50

        # Percentage >= 100 rejected
        bad_pct = api_client.patch(
            f"/api/foods/{cola.id}/",
            {"discount_type": "PERCENTAGE", "discount_value": "100.00"},
            format="json",
        )
        assert bad_pct.status_code == 400

        # Fixed >= price rejected
        bad_fixed = api_client.patch(
            f"/api/foods/{cola.id}/",
            {"discount_type": "FIXED", "discount_value": "3.50"},
            format="json",
        )
        assert bad_fixed.status_code == 400

        # Variation sale_price >= regular price rejected
        bad_var_sale = api_client.patch(
            f"/api/foods/{cola.id}/",
            {
                "variations_input": [
                    {"name": "Regular", "price": "3.50", "sale_price": "3.50"},
                ]
            },
            format="json",
        )
        assert bad_var_sale.status_code == 400

        # End time before start time rejected
        now = timezone.now()
        bad_window = api_client.patch(
            f"/api/foods/{cola.id}/",
            {
                "discount_type": "FIXED",
                "discount_value": "1.00",
                "discount_starts_at": (now + timedelta(hours=2)).isoformat(),
                "discount_ends_at": (now + timedelta(hours=1)).isoformat(),
            },
            format="json",
        )
        assert bad_window.status_code == 400

        # Expired schedule is saved cleanly but inactive right now
        expired_res = api_client.patch(
            f"/api/foods/{cola.id}/",
            {
                "discount_type": "FIXED",
                "discount_value": "1.00",
                "discount_starts_at": (now - timedelta(days=3)).isoformat(),
                "discount_ends_at": (now - timedelta(days=1)).isoformat(),
            },
            format="json",
        )
        assert expired_res.status_code == 200
        assert expired_res.data["has_active_discount"] is False
        assert expired_res.data["effective_price"] == "3.50"

        # Active schedule activates discount automatically
        active_res = api_client.patch(
            f"/api/foods/{cola.id}/",
            {
                "discount_type": "FIXED",
                "discount_value": "1.00",
                "discount_starts_at": (now - timedelta(hours=1)).isoformat(),
                "discount_ends_at": (now + timedelta(hours=2)).isoformat(),
            },
            format="json",
        )
        assert active_res.status_code == 200
        assert active_res.data["has_active_discount"] is True
        assert active_res.data["effective_price"] == "2.50"

    def test_cart_checkout_coupon_and_immutable_order_item_discount_snapshot(
        self, api_client, users, catalog
    ):
        """
        Verify end-to-end money math:
        - Cart uses discounted effective price while keeping add-ons at regular price.
        - Promo coupon applies cleanly on discounted subtotal.
        - OrderItem snapshots original_unit_price, unit_price, item_discount_amount, discount_label
          and remains unchanged even after the admin turns off the dish discount.
        """
        pizza = catalog["margherita"]
        large_var = FoodVariation.objects.create(
            food_item=pizza,
            name='Large (12")',
            price=Decimal("20.00"),
            sale_price=Decimal("16.00"),
            is_default=True,
            is_available=True,
        )
        from menu.models import FoodAddOn

        extra_cheese = FoodAddOn.objects.create(name="Extra Cheese", price=Decimal("2.00"))
        pizza.addons.add(extra_cheese)

        Coupon.objects.create(
            code="SAVE10",
            discount_type=Coupon.DiscountType.PERCENTAGE,
            discount_value=Decimal("10.00"),
            min_order_amount=Decimal("10.00"),
            is_active=True,
        )

        # Customer adds 2x Large Pizza (sale $16 + $2 add-on = $18 each; original $20 + $2 = $22 each)
        api_client.force_authenticate(user=users["alice"])
        cart_res = api_client.post(
            "/api/cart/items/",
            {
                "food_item": pizza.id,
                "variation_id": large_var.id,
                "addon_ids": [extra_cheese.id],
                "quantity": 2,
            },
            format="json",
        )
        assert cart_res.status_code == 201
        assert cart_res.data["original_subtotal"] == "44.00"
        assert cart_res.data["item_discount_total"] == "8.00"
        assert cart_res.data["subtotal"] == "36.00"
        cart_line = cart_res.data["items"][0]
        assert cart_line["original_unit_price"] == "22.00"
        assert cart_line["unit_price"] == "18.00"
        assert cart_line["item_discount_amount"] == "4.00"
        assert cart_line["discount_label"] == "20% OFF"

        # Checkout with 10% coupon SAVE10 -> 10% of $36 = $3.60 -> total $32.40
        order_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "coupon_code": "SAVE10",
            },
            format="json",
        )
        assert order_res.status_code == 201
        order_data = order_res.data
        assert order_data["subtotal"] == "36.00"
        assert order_data["item_discount_total"] == "8.00"
        assert order_data["discount_amount"] == "3.60"
        assert order_data["total_amount"] == "32.40"
        oi = order_data["items"][0]
        assert oi["original_unit_price"] == "22.00"
        assert oi["unit_price"] == "18.00"
        assert oi["item_discount_amount"] == "4.00"
        assert oi["discount_label"] == "20% OFF"

        # Admin removes the sale price later — historical order bill must remain immutable
        large_var.sale_price = None
        large_var.save(update_fields=["sale_price"])
        bill_res = api_client.get(f"/api/orders/{order_data['id']}/bill/")
        assert bill_res.status_code == 200
        assert bill_res.data["order"]["item_discount_total"] == "8.00"
        assert bill_res.data["order"]["items"][0]["original_unit_price"] == "22.00"
        assert bill_res.data["order"]["items"][0]["unit_price"] == "18.00"
        assert OrderItem.objects.get(pk=oi["id"]).item_discount_amount == Decimal("4.00")

    def test_pos_order_applies_food_discount_and_snapshots_savings(
        self, api_client, users, catalog
    ):
        cola = catalog["cola"]  # 3.50
        cola.discount_type = FoodItem.DiscountType.FIXED
        cola.discount_value = Decimal("0.50")
        cola.save()

        api_client.force_authenticate(user=users["staff"])
        res = api_client.post(
            "/api/orders/pos/",
            {
                "items": [{"food_item": cola.id, "quantity": 3}],
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "pay_now": True,
                "cash_received": "10.00",
            },
            format="json",
        )
        assert res.status_code == 201
        assert res.data["subtotal"] == "9.00"
        assert res.data["item_discount_total"] == "1.50"
        assert res.data["total_amount"] == "9.00"
        assert res.data["pos_meta"]["change_due"] == "1.00"
        assert res.data["items"][0]["original_unit_price"] == "3.50"
        assert res.data["items"][0]["unit_price"] == "3.00"
        assert res.data["items"][0]["item_discount_amount"] == "0.50"
        assert Order.objects.get(pk=res.data["id"]).item_discount_total == Decimal("1.50")
