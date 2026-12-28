import pytest
from django.core.management import call_command

from menu.models import FoodItem
from orders.models import Order, Payment
from tables.models import RestaurantTable


@pytest.mark.django_db
class TestBillingEdgeCasesAndSeeding:
    def test_item_becoming_unavailable_after_cart_add_blocks_checkout(
        self, api_client, users, catalog
    ):
        api_client.force_authenticate(user=users["alice"])
        add_res = api_client.post(
            "/api/cart/items/",
            {"food_item": catalog["margherita"].id, "quantity": 1},
            format="json",
        )
        assert add_res.status_code == 201

        # Admin marks item unavailable while it sits in Alice's cart
        catalog["margherita"].is_available = False
        catalog["margherita"].save()

        cart_res = api_client.get("/api/cart/")
        assert cart_res.data["has_unavailable_items"] is True

        checkout_res = api_client.post(
            "/api/orders/",
            {"order_type": "Takeaway"},
            format="json",
        )
        assert checkout_res.status_code == 400

    def test_deleting_food_item_preserves_historical_order_and_bill(
        self, api_client, users, catalog
    ):
        api_client.force_authenticate(user=users["alice"])
        order_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "items": [{"food_item": catalog["cola"].id, "quantity": 3}],
            },
            format="json",
        )
        assert order_res.status_code == 201
        order_id = order_res.data["id"]

        # Admin deletes the food item from menu
        api_client.force_authenticate(user=users["admin"])
        del_res = api_client.delete(f"/api/foods/{catalog['cola'].id}/")
        assert del_res.status_code == 204
        assert not FoodItem.objects.filter(pk=catalog["cola"].id).exists()

        # Customer can still view order details, bill, and pay via Mobile Banking
        api_client.force_authenticate(user=users["alice"])
        bill_res = api_client.get(f"/api/orders/{order_id}/bill/")
        assert bill_res.status_code == 200
        assert bill_res.data["order"]["items"][0]["food_name"] == "Craft Cola"
        assert bill_res.data["order"]["items"][0]["unit_price"] == "3.50"
        assert bill_res.data["order"]["total_amount"] == "10.50"
        assert bill_res.data["payment"]["payment_status"] == "Pending"

        pay_res = api_client.post(
            f"/api/orders/{order_id}/pay/",
            {"payment_method": "Mobile Banking"},
            format="json",
        )
        assert pay_res.status_code == 200
        assert pay_res.data["payment"]["payment_status"] == "Paid"
        assert pay_res.data["payment"]["payment_method"] == "Mobile Banking"

    def test_staff_order_workflow_and_admin_payment_management(
        self, api_client, users, catalog
    ):
        api_client.force_authenticate(user=users["alice"])
        order = api_client.post(
            "/api/orders/",
            {
                "order_type": "Dine-In",
                "table": catalog["table_free"].id,
                "payment_method": "Cash",
                "items": [{"food_item": catalog["margherita"].id, "quantity": 1}],
            },
            format="json",
        ).data

        # Staff progresses order: Pending -> Confirmed -> Preparing -> Ready
        api_client.force_authenticate(user=users["staff"])
        for next_state in ("Confirmed", "Preparing", "Ready"):
            r = api_client.patch(
                f"/api/orders/{order['id']}/status/",
                {"status": next_state},
                format="json",
            )
            assert r.status_code == 200
            assert r.data["status"] == next_state

        # Admin marks payment Paid via /api/payments/:id/
        api_client.force_authenticate(user=users["admin"])
        payment_id = order["payment"]["id"]
        pay_patch = api_client.patch(
            f"/api/payments/{payment_id}/",
            {"payment_status": "Paid", "payment_method": "Cash"},
            format="json",
        )
        assert pay_patch.status_code == 200
        assert pay_patch.data["payment_status"] == "Paid"

    def test_profile_update_password_change_and_optional_pagination(
        self, api_client, users, catalog
    ):
        api_client.force_authenticate(user=users["alice"])
        prof = api_client.patch(
            "/api/profile/",
            {"first_name": "Alice", "phone": "+1-555-8888"},
            format="json",
        )
        assert prof.status_code == 200
        assert prof.data["first_name"] == "Alice"
        assert prof.data["phone"] == "+1-555-8888"

        pw = api_client.post(
            "/api/change-password/",
            {"old_password": "StrongPassword123!", "new_password": "NewStrongPassword456!"},
            format="json",
        )
        assert pw.status_code == 200
        users["alice"].refresh_from_db()
        assert users["alice"].check_password("NewStrongPassword456!")

        # Optional pagination activates when ?page= is passed
        paginated = api_client.get("/api/foods/?page=1&page_size=1")
        assert paginated.status_code == 200
        assert "results" in paginated.data
        assert len(paginated.data["results"]) == 1

    def test_seed_demo_data_command_is_idempotent_and_compliant(self, db):
        call_command("seed_demo_data")
        first_orders_count = Order.objects.count()
        first_payments_count = Payment.objects.count()
        assert first_orders_count >= 5

        all_foods = list(FoodItem.objects.values_list("name", "description"))
        assert len(all_foods) >= 25
        for name, desc in all_foods:
            combined = f"{name} {desc}".lower()
            for restricted in ("beef", "pork", "bacon", "wagyu", "pepperoni"):
                assert restricted not in combined

        featured_qs = FoodItem.objects.filter(is_featured=True).select_related(
            "category__parent"
        )
        featured_images = list(featured_qs.values_list("image", flat=True))
        assert len(featured_images) == 9
        assert all(img and img.endswith(".jpg") for img in featured_images)
        assert not FoodItem.objects.filter(image__iendswith=".png").exists()
        featured_root_cats = {
            (f.category.parent.name if f.category.parent else f.category.name)
            for f in featured_qs
        }
        assert featured_root_cats == {
            "Pizza",
            "Burger",
            "Fast Food",
            "Rice and Meals",
            "Drinks",
            "Desserts",
        }
        # Seeded hybrid offers cover dish-level %/fixed, timed schedules, expired campaign,
        # variation sale_price overrides, paused add-ons, POS walk-ins, and order discount snapshots
        assert FoodItem.objects.exclude(discount_type=FoodItem.DiscountType.NONE).count() >= 5
        assert FoodItem.objects.filter(discount_ends_at__isnull=False).count() >= 3
        from menu.models import FoodAddOn, FoodVariation
        from orders.models import OrderItem

        assert FoodVariation.objects.filter(sale_price__isnull=False).count() >= 5
        assert FoodAddOn.objects.filter(is_available=False).exists()
        assert OrderItem.objects.filter(item_discount_amount__gt=0).count() >= 15
        assert Order.objects.filter(notes__contains="[POS Guest:").count() >= 3
        assert OrderItem.objects.filter(variation_name='Large (12")').exists()
        assert OrderItem.objects.filter(variation_name="Family Platter (1:4)").exists()

        call_command("seed_demo_data")
        assert Order.objects.count() == first_orders_count
        assert Payment.objects.count() == first_payments_count
        assert RestaurantTable.objects.count() == 16
        assert RestaurantTable.objects.filter(table_number="T-16", location="VIP Lounge").exists()
        from menu.models import Category
        seeded_icons = dict(Category.objects.values_list("name", "icon"))
        assert seeded_icons["Pizza"] == "pizza"
        assert seeded_icons["Burger"] == "burger"
        assert seeded_icons["Drinks"] == "cup-soda"
        assert seeded_icons["Desserts"] == "cake-slice"
        assert seeded_icons["Fast Food"] == "drumstick"
        assert seeded_icons["Rice and Meals"] == "soup"

        # Simulate ephemeral disk wipe (e.g. Render restart): file missing while DB record remains
        sample_food = FoodItem.objects.filter(is_featured=True).first()
        assert sample_food is not None and sample_food.image
        sample_name = sample_food.image.name
        sample_food.image.storage.delete(sample_name)
        assert not sample_food.image.storage.exists(sample_name)

        call_command("seed_demo_data")
        sample_food.refresh_from_db()
        assert sample_food.image.storage.exists(sample_food.image.name)
