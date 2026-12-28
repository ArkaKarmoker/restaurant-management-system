import json
from decimal import Decimal

import pytest
from django.core.management import call_command

from menu.models import FoodAddOn, FoodItem, FoodVariation
from orders.models import OrderItem


@pytest.mark.django_db
class TestFoodVariations:
    def test_admin_variation_sync_meat_policy_and_duplicate_guard(
        self, api_client, users, catalog
    ):
        admin = users["admin"]
        pizza = catalog["margherita"]
        api_client.force_authenticate(user=admin)

        # Restricted meat inside variation name is rejected
        bad_meat = api_client.patch(
            f"/api/foods/{pizza.id}/",
            {
                "variations_input": [
                    {"name": "Double Beef Large", "price": "22.00", "is_default": True}
                ]
            },
            format="json",
        )
        assert bad_meat.status_code == 400

        # Duplicate variation names on same dish rejected
        dup_res = api_client.patch(
            f"/api/foods/{pizza.id}/",
            {
                "variations_input": [
                    {"name": 'Medium (10")', "price": "14.00"},
                    {"name": 'medium (10")', "price": "16.00"},
                ]
            },
            format="json",
        )
        assert dup_res.status_code == 400

        # Valid sync via variations_json (multipart-compatible string) normalizes single default
        ok_res = api_client.patch(
            f"/api/foods/{pizza.id}/",
            {
                "variations_json": json.dumps(
                    [
                        {"name": 'Regular (8")', "price": "10.00", "is_default": False},
                        {"name": 'Medium (10")', "price": "14.00", "is_default": True},
                        {"name": 'Large (12")', "price": "18.50", "is_default": True},
                    ]
                )
            },
            format="json",
        )
        assert ok_res.status_code == 200
        vars_data = ok_res.data["variations"]
        assert len(vars_data) == 3
        defaults = [v for v in vars_data if v["is_default"]]
        assert len(defaults) == 1
        assert defaults[0]["name"] == 'Medium (10")'

        # Re-updating preserves existing variation IDs so active cart links stay valid
        med_id = defaults[0]["id"]
        upd_res = api_client.patch(
            f"/api/foods/{pizza.id}/",
            {
                "variations_input": [
                    {"id": med_id, "name": 'Medium (10")', "price": "15.00", "is_default": True},
                    {"name": 'Large (12")', "price": "19.00", "is_default": False},
                ]
            },
            format="json",
        )
        assert upd_res.status_code == 200
        assert len(upd_res.data["variations"]) == 2
        assert upd_res.data["variations"][0]["id"] == med_id
        assert upd_res.data["variations"][0]["price"] == "15.00"

    def test_cart_checkout_and_pos_variation_pricing_and_snapshot_immutability(
        self, api_client, users, catalog
    ):
        pizza = catalog["margherita"]
        alice = users["alice"]
        staff = users["staff"]

        v_reg = FoodVariation.objects.create(
            food_item=pizza, name='Regular (8")', price=Decimal("10.00"), is_default=False, display_order=0
        )
        v_med = FoodVariation.objects.create(
            food_item=pizza, name='Medium (10")', price=Decimal("14.00"), is_default=True, display_order=1
        )
        v_lg = FoodVariation.objects.create(
            food_item=pizza, name='Large (12")', price=Decimal("19.00"), is_default=False, display_order=2
        )
        v_off = FoodVariation.objects.create(
            food_item=pizza,
            name='XL Party (16")',
            price=Decimal("28.00"),
            is_default=False,
            is_available=False,
            display_order=3,
        )
        cheese = FoodAddOn.objects.create(name="Extra Cheese", price=Decimal("2.00"), is_available=True)
        pizza.addons.add(cheese)

        api_client.force_authenticate(user=alice)

        # Unavailable variation rejected with 400
        off_res = api_client.post(
            "/api/cart/items/",
            {"food_item": pizza.id, "variation_id": v_off.id, "quantity": 1},
            format="json",
        )
        assert off_res.status_code == 400

        # Add Regular (8") + Extra Cheese -> unit_price = 10.00 + 2.00 = 12.00
        r1 = api_client.post(
            "/api/cart/items/",
            {
                "food_item": pizza.id,
                "variation_id": v_reg.id,
                "addon_ids": [cheese.id],
                "quantity": 1,
            },
            format="json",
        )
        assert r1.status_code == 201

        # Add Large (12") without add-ons -> distinct second cart line (unit_price = 19.00)
        r2 = api_client.post(
            "/api/cart/items/",
            {"food_item": pizza.id, "variation_id": v_lg.id, "quantity": 1},
            format="json",
        )
        assert r2.status_code == 201
        assert len(r2.data["items"]) == 2

        # Add without variation_id -> auto-selects default Medium (10") (unit_price = 14.00)
        r3 = api_client.post(
            "/api/cart/items/",
            {"food_item": pizza.id, "quantity": 1},
            format="json",
        )
        assert r3.status_code == 201
        assert len(r3.data["items"]) == 3
        assert r3.data["subtotal"] == "45.00"  # 12 + 19 + 14

        # Place order from cart -> snapshots variation_name & variation_price
        order_res = api_client.post(
            "/api/orders/",
            {"order_type": "Takeaway", "payment_method": "Cash"},
            format="json",
        )
        assert order_res.status_code == 201
        assert order_res.data["subtotal"] == "45.00"
        var_names = sorted(it["variation_name"] for it in order_res.data["items"])
        assert var_names == ['Large (12")', 'Medium (10")', 'Regular (8")']

        # Mutating or deleting variations later does NOT alter historical OrderItem snapshots
        v_lg.name = "Renamed Giant"
        v_lg.price = Decimal("99.00")
        v_lg.save()
        v_reg.delete()

        refreshed = api_client.get(f"/api/orders/{order_res.data['id']}/")
        assert refreshed.status_code == 200
        assert sorted(it["variation_name"] for it in refreshed.data["items"]) == [
            'Large (12")',
            'Medium (10")',
            'Regular (8")',
        ]
        assert refreshed.data["subtotal"] == "45.00"

        # POS order with explicit variation_id calculates server price and snapshots cleanly
        api_client.force_authenticate(user=staff)
        pos_res = api_client.post(
            "/api/orders/pos/",
            {
                "items": [
                    {
                        "food_item": pizza.id,
                        "variation_id": v_med.id,
                        "quantity": 2,
                        "addon_ids": [cheese.id],
                    }
                ],
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "pay_now": True,
            },
            format="json",
        )
        assert pos_res.status_code == 201
        assert pos_res.data["subtotal"] == "32.00"  # (14 + 2) * 2
        assert pos_res.data["items"][0]["variation_name"] == 'Medium (10")'
        assert pos_res.data["items"][0]["variation_price"] == "14.00"

    def test_seed_demo_data_populates_variations_idempotently(self, db):
        call_command("seed_demo_data")
        first_var_count = FoodVariation.objects.count()
        assert first_var_count >= 50

        pizza = FoodItem.objects.get(name="BBQ Smoked Chicken Pizza")
        assert list(pizza.variations.values_list("name", flat=True)) == [
            'Regular (8")',
            'Medium (10")',
            'Large (12")',
        ]
        kacchi = FoodItem.objects.get(name="Old Dhaka Mutton Kacchi Biryani")
        assert list(kacchi.variations.values_list("name", flat=True)) == [
            "Half (1:1)",
            "Full (1:2)",
            "Family Platter (1:4)",
        ]
        # Single-portion dessert keeps no variations
        lava = FoodItem.objects.get(name="Warm Molten Chocolate Lava Cake")
        assert lava.variations.count() == 0

        # Seeded orders include variation snapshots
        assert OrderItem.objects.exclude(variation_name="").exists()

        # Second run creates zero duplicate variations
        call_command("seed_demo_data")
        assert FoodVariation.objects.count() == first_var_count
