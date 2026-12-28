from decimal import Decimal

import pytest

from menu.models import FoodAddOn


@pytest.mark.django_db
class TestFoodAddOns:
    def test_admin_crud_meat_policy_cart_pricing_and_order_snapshot(
        self,
        api_client,
        users,
        catalog,
    ):
        margherita = catalog["margherita"]  # $12.50
        cola = catalog["cola"]

        # Customer cannot create add-ons
        api_client.force_authenticate(user=users["alice"])
        forbid = api_client.post(
            "/api/food-addons/",
            {"name": "Extra Cheese", "price": "1.50"},
            format="json",
        )
        assert forbid.status_code == 403

        # Admin creates reusable add-ons; restricted meat policy enforced on add-on names too
        api_client.force_authenticate(user=users["admin"])
        bad_meat = api_client.post(
            "/api/food-addons/",
            {"name": "Crispy Bacon Bits", "price": "2.00"},
            format="json",
        )
        assert bad_meat.status_code == 400

        cheese_res = api_client.post(
            "/api/food-addons/",
            {"name": "Extra Mozzarella", "price": "1.50"},
            format="json",
        )
        assert cheese_res.status_code == 201
        cheese_id = cheese_res.data["id"]

        dip_res = api_client.post(
            "/api/food-addons/",
            {"name": "Garlic Herb Dip", "price": "1.00"},
            format="json",
        )
        assert dip_res.status_code == 201
        dip_id = dip_res.data["id"]

        # Assign reusable add-ons to margherita and reuse dip on cola
        assign_res = api_client.patch(
            f"/api/foods/{margherita.id}/",
            {"addon_ids": [cheese_id, dip_id]},
            format="json",
        )
        assert assign_res.status_code == 200
        assert len(assign_res.data["addons"]) == 2

        reuse_res = api_client.patch(
            f"/api/foods/{cola.id}/",
            {"addon_ids": [dip_id]},
            format="json",
        )
        assert reuse_res.status_code == 200
        addon_list = api_client.get("/api/food-addons/")
        dip_entry = next(a for a in addon_list.data if a["id"] == dip_id)
        assert dip_entry["food_count"] == 2

        # Public food detail includes nested add-ons
        api_client.force_authenticate(user=users["alice"])
        food_res = api_client.get(f"/api/foods/{margherita.id}/")
        assert food_res.status_code == 200
        assert len(food_res.data["addons"]) == 2

        # Adding same dish with different add-ons creates separate cart lines; same combo merges
        add1 = api_client.post(
            "/api/cart/items/",
            {"food_item": margherita.id, "quantity": 1, "addon_ids": [cheese_id, dip_id]},
            format="json",
        )
        assert add1.status_code == 201
        assert add1.data["subtotal"] == "15.00"  # 12.50 + 1.50 + 1.00

        add2 = api_client.post(
            "/api/cart/items/",
            {"food_item": margherita.id, "quantity": 1, "addon_ids": [cheese_id, dip_id]},
            format="json",
        )
        assert add2.status_code == 200
        assert len(add2.data["items"]) == 1
        assert add2.data["items"][0]["quantity"] == 2
        assert add2.data["subtotal"] == "30.00"

        add_plain = api_client.post(
            "/api/cart/items/",
            {"food_item": margherita.id, "quantity": 1},
            format="json",
        )
        assert add_plain.status_code == 201
        assert len(add_plain.data["items"]) == 2
        assert add_plain.data["subtotal"] == "42.50"  # 30.00 + 12.50

        # Place order and verify immutable addons_snapshot + total_amount
        order_res = api_client.post(
            "/api/orders/",
            {"order_type": "Takeaway", "payment_method": "Cash"},
            format="json",
        )
        assert order_res.status_code == 201
        assert order_res.data["total_amount"] == "42.50"
        items_with_addons = [i for i in order_res.data["items"] if i["addons_snapshot"]]
        assert len(items_with_addons) == 1
        assert items_with_addons[0]["unit_price"] == "15.00"
        assert {a["name"] for a in items_with_addons[0]["addons_snapshot"]} == {
            "Extra Mozzarella",
            "Garlic Herb Dip",
        }

        # Deleting add-on later does NOT alter historical order snapshot
        FoodAddOn.objects.filter(pk=cheese_id).delete()
        bill_res = api_client.get(f"/api/orders/{order_res.data['id']}/bill/")
        assert bill_res.status_code == 200
        assert bill_res.data["order"]["total_amount"] == "42.50"
        assert len(bill_res.data["order"]["items"][0]["addons_snapshot"]) == 2
