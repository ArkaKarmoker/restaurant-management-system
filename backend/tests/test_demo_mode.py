from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings

from menu.models import Category, FoodItem
from orders.models import Coupon, PaymentMethodConfig, RestaurantSettings
from tables.models import RestaurantTable

User = get_user_model()


@pytest.mark.django_db
class TestPublicDemoModeAndAutoReset:
    @override_settings(DEMO_MODE=True, DEMO_RESET_INTERVAL_HOURS=6)
    def test_demo_mode_protects_core_showcase_while_allowing_new_test_items(
        self, api_client, users
    ):
        demo_admin = User.objects.create_user(
            username="admin",
            email="admin@saffronlounge.local",
            password="StrongPassword123!",
            role=User.Role.ADMIN,
        )
        demo_staff = User.objects.create_user(
            username="staff",
            email="staff@saffronlounge.local",
            password="StrongPassword123!",
            role=User.Role.STAFF,
        )
        api_client.force_authenticate(user=demo_admin)

        # Public status & settings expose demo_mode=True
        status_res = api_client.get("/api/demo/status/")
        assert status_res.status_code == 200
        assert status_res.data["demo_mode"] is True
        assert status_res.data["reset_interval_hours"] == 6

        settings_get = api_client.get("/api/settings/")
        assert settings_get.status_code == 200
        assert settings_get.data["demo_mode"] is True

        # 1. Core branding change is blocked (403), while currency/VAT testing succeeds (200)
        vandalize_brand = api_client.patch(
            "/api/settings/",
            {"restaurant_name": "Hacked Junk Name"},
            format="json",
        )
        assert vandalize_brand.status_code == 403

        cfg = RestaurantSettings.load()
        test_vat = api_client.patch(
            "/api/settings/",
            {
                "restaurant_name": cfg.restaurant_name,
                "vat_percentage": "7.50",
            },
            format="json",
        )
        assert test_vat.status_code == 200
        assert test_vat.data["vat_percentage"] == "7.50"

        # 2. Core demo user accounts cannot be deleted, disabled, or password-reset
        del_staff = api_client.delete(f"/api/users/{demo_staff.id}/")
        assert del_staff.status_code == 403

        pw_staff = api_client.post(
            f"/api/users/{demo_staff.id}/set-password/",
            {"new_password": "ChangedPass@2026!"},
            format="json",
        )
        assert pw_staff.status_code == 403

        self_pw = api_client.post(
            "/api/change-password/",
            {"old_password": "StrongPassword123!", "new_password": "ChangedPass@2026!"},
            format="json",
        )
        assert self_pw.status_code == 403

        # Self-profile mutation on protected demo account is also blocked
        self_profile = api_client.patch(
            "/api/profile/",
            {"email": "vandalized@evil.com", "first_name": "Hacked"},
            format="json",
        )
        assert self_profile.status_code == 403

        # Non-core visitor account CAN still update their own profile freely
        api_client.force_authenticate(user=users["alice"])
        alice_prof = api_client.patch(
            "/api/profile/",
            {"first_name": "Alice Updated"},
            format="json",
        )
        assert alice_prof.status_code == 200
        api_client.force_authenticate(user=demo_admin)

        # Non-core visitor-created test account CAN still be deleted freely
        assert api_client.delete(f"/api/users/{users['bob'].id}/").status_code == 204

        # 3. Core showcase dish/category/table/coupon cannot be renamed or deleted,
        #    and bulk-delete / bulk-disable are blocked
        core_cat = Category.objects.create(name="Pizza", description="Core pizza")
        core_food = FoodItem.objects.create(
            category=core_cat,
            name="BBQ Smoked Chicken Pizza",
            price=Decimal("850.00"),
        )
        core_table = RestaurantTable.objects.create(
            table_number="T-01",
            seating_capacity=4,
        )
        core_coupon = Coupon.objects.create(
            code="WELCOME10",
            discount_type=Coupon.DiscountType.PERCENTAGE,
            discount_value=Decimal("10.00"),
            is_active=True,
        )

        assert api_client.delete(f"/api/foods/{core_food.id}/").status_code == 403
        assert (
            api_client.patch(
                f"/api/foods/{core_food.id}/",
                {"name": "Garbage Dish"},
                format="json",
            ).status_code
            == 403
        )
        # Editing price/discount on a core dish is allowed so recruiters can test offers!
        assert (
            api_client.patch(
                f"/api/foods/{core_food.id}/",
                {"discount_type": "PERCENTAGE", "discount_value": "10.00"},
                format="json",
            ).status_code
            == 200
        )
        assert (
            api_client.post(
                "/api/foods/bulk-delete/",
                {"ids": [core_food.id]},
                format="json",
            ).status_code
            == 403
        )
        assert (
            api_client.post(
                "/api/foods/bulk-availability/",
                {"ids": [core_food.id], "is_available": False},
                format="json",
            ).status_code
            == 403
        )
        assert api_client.delete(f"/api/categories/{core_cat.id}/").status_code == 403
        assert api_client.delete(f"/api/tables/{core_table.id}/").status_code == 403
        assert api_client.delete(f"/api/coupons/{core_coupon.id}/").status_code == 403

        # Core payment methods (Stripe, bKash, Cash) cannot be disabled
        PaymentMethodConfig.ensure_defaults()
        stripe_cfg = PaymentMethodConfig.objects.get(method="Stripe")
        assert (
            api_client.patch(
                f"/api/payment-methods/{stripe_cfg.id}/",
                {"is_active": False},
                format="json",
            ).status_code
            == 403
        )

        # 4. Recruiters CAN still create, edit, and delete brand-new test items freely!
        new_dish = api_client.post(
            "/api/foods/",
            {
                "category": core_cat.id,
                "name": "Recruiter Test Pasta",
                "price": "450.00",
            },
            format="json",
        )
        assert new_dish.status_code == 201
        new_id = new_dish.data["id"]
        assert (
            api_client.patch(
                f"/api/foods/{new_id}/",
                {"name": "Recruiter Updated Pasta"},
                format="json",
            ).status_code
            == 200
        )
        assert api_client.delete(f"/api/foods/{new_id}/").status_code == 204

    @override_settings(DEMO_MODE=False, DEMO_RESET_TOKEN="super-secret-reset-token-12345")
    def test_demo_reset_endpoint_is_blocked_when_demo_mode_is_disabled(self, api_client):
        res = api_client.post(
            "/api/demo/reset/",
            HTTP_X_DEMO_RESET_TOKEN="super-secret-reset-token-12345",
        )
        assert res.status_code == 403

    @override_settings(DEMO_MODE=True, DEMO_RESET_TOKEN="super-secret-reset-token-12345")
    def test_demo_reset_endpoint_requires_valid_token_and_restores_pristine_data(
        self, api_client
    ):
        # Missing or wrong token rejected
        assert api_client.post("/api/demo/reset/").status_code == 403
        assert (
            api_client.post(
                "/api/demo/reset/",
                HTTP_X_DEMO_RESET_TOKEN="wrong-token",
            ).status_code
            == 403
        )

        # Seed stray visitor garbage before reset
        stray_cat = Category.objects.create(name="Visitor Junk Category")
        FoodItem.objects.create(category=stray_cat, name="Visitor Junk Dish", price=Decimal("99.00"))
        User.objects.create_user(
            username="visitor_temp_user",
            email="visitor@example.com",
            password="TempPassword@123!",
        )

        # Valid token executes full self-healing reset
        ok_res = api_client.post(
            "/api/demo/reset/",
            HTTP_X_DEMO_RESET_TOKEN="super-secret-reset-token-12345",
        )
        assert ok_res.status_code == 200
        assert ok_res.data["status"] == "ok"
        assert ok_res.data["summary"]["foods"] == 34
        assert ok_res.data["summary"]["categories"] == 18
        assert ok_res.data["summary"]["users"] == 15
        assert not FoodItem.objects.filter(name="Visitor Junk Dish").exists()
        assert not Category.objects.filter(name="Visitor Junk Category").exists()
        assert not User.objects.filter(username="visitor_temp_user").exists()
