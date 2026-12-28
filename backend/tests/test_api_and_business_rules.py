from decimal import Decimal
from io import BytesIO

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from menu.models import Category, FoodItem
from orders.models import Order, Payment
from tables.models import RestaurantTable

User = get_user_model()


def make_test_image(name: str = "dish.png") -> SimpleUploadedFile:
    buf = BytesIO()
    Image.new("RGB", (64, 64), (220, 80, 40)).save(buf, format="PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture
def users(db):
    admin = User.objects.create_user(
        username="admin_test",
        email="admin@test.com",
        password="StrongPassword123!",
        role=User.Role.ADMIN,
    )
    staff = User.objects.create_user(
        username="staff_test",
        email="staff@test.com",
        password="StrongPassword123!",
        role=User.Role.STAFF,
    )
    customer_a = User.objects.create_user(
        username="alice",
        email="alice@test.com",
        password="StrongPassword123!",
        role=User.Role.CUSTOMER,
    )
    customer_b = User.objects.create_user(
        username="bob",
        email="bob@test.com",
        password="StrongPassword123!",
        role=User.Role.CUSTOMER,
    )
    return {"admin": admin, "staff": staff, "alice": customer_a, "bob": customer_b}


@pytest.fixture
def catalog(db):
    pizza_cat = Category.objects.create(name="Pizza", description="Wood-fired pizzas")
    drinks_cat = Category.objects.create(name="Drinks", description="Cold drinks")

    margherita = FoodItem.objects.create(
        category=pizza_cat,
        name="Margherita",
        description="Classic cheese & basil",
        price=Decimal("12.50"),
        is_available=True,
    )
    cola = FoodItem.objects.create(
        category=drinks_cat,
        name="Craft Cola",
        description="Chilled cola",
        price=Decimal("3.50"),
        is_available=True,
    )
    sold_out_pizza = FoodItem.objects.create(
        category=pizza_cat,
        name="Truffle Pizza",
        description="Out of stock special",
        price=Decimal("24.00"),
        is_available=False,
    )
    table_free = RestaurantTable.objects.create(
        table_number="T-10",
        seating_capacity=4,
        status=RestaurantTable.TableStatus.AVAILABLE,
    )
    table_busy = RestaurantTable.objects.create(
        table_number="T-11",
        seating_capacity=2,
        status=RestaurantTable.TableStatus.OCCUPIED,
    )
    return {
        "pizza_cat": pizza_cat,
        "drinks_cat": drinks_cat,
        "margherita": margherita,
        "cola": cola,
        "sold_out": sold_out_pizza,
        "table_free": table_free,
        "table_busy": table_busy,
    }


@pytest.mark.django_db
class TestAuthenticationAndRBAC:
    def test_registration_hashes_password_and_enforces_customer_role(self, api_client):
        res = api_client.post(
            "/api/register/",
            {
                "username": "newcustomer",
                "email": "new@customer.com",
                "password": "SafePassword123!",
                "password_confirm": "SafePassword123!",
                "first_name": "New",
                "last_name": "User",
                "role": "ADMIN",  # Forged privilege escalation attempt
            },
            format="json",
        )
        assert res.status_code == 201
        assert res.data["user"]["role"] == "CUSTOMER"
        assert "access" in res.data and "refresh" in res.data

        user = User.objects.get(username="newcustomer")
        assert user.role == User.Role.CUSTOMER
        assert user.password != "SafePassword123!"
        assert user.check_password("SafePassword123!")

    def test_login_with_username_and_email_and_logout_blacklists_token(self, api_client, users):
        # Login via email
        res = api_client.post(
            "/api/login/",
            {"username": "alice@test.com", "password": "StrongPassword123!"},
            format="json",
        )
        assert res.status_code == 200
        access = res.data["access"]
        refresh = res.data["refresh"]
        assert res.data["user"]["username"] == "alice"

        # Logout blacklists refresh token
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        logout_res = api_client.post("/api/logout/", {"refresh": refresh}, format="json")
        assert logout_res.status_code == 200

        # Blacklisted refresh token can no longer be used
        refresh_res = api_client.post("/api/token/refresh/", {"refresh": refresh}, format="json")
        assert refresh_res.status_code == 401

    def test_customer_blocked_from_admin_endpoints(self, api_client, users):
        api_client.force_authenticate(user=users["alice"])
        assert api_client.get("/api/dashboard/").status_code == 403
        assert api_client.get("/api/reports/sales/").status_code == 403
        assert api_client.get("/api/users/").status_code == 403
        assert api_client.get("/api/payments/").status_code == 403

    def test_admin_cannot_deactivate_self(self, api_client, users):
        api_client.force_authenticate(user=users["admin"])
        res = api_client.patch(
            f"/api/users/{users['admin'].id}/",
            {"is_active": False},
            format="json",
        )
        assert res.status_code == 400

    def test_admin_can_update_and_delete_customer_with_email_guard(self, api_client, users):
        api_client.force_authenticate(user=users["admin"])
        bob = users["bob"]

        # Duplicate email rejected cleanly with 400
        dup_res = api_client.patch(
            f"/api/users/{bob.id}/",
            {"email": users["alice"].email},
            format="json",
        )
        assert dup_res.status_code == 400

        # Admin updates customer profile details
        upd_res = api_client.patch(
            f"/api/users/{bob.id}/",
            {"first_name": "Robert", "phone": "+1-555-9999", "address": "100 Harbor Way"},
            format="json",
        )
        assert upd_res.status_code == 200
        assert upd_res.data["first_name"] == "Robert"
        assert upd_res.data["phone"] == "+1-555-9999"

        # Self-delete blocked, non-self customer delete succeeds
        self_del = api_client.delete(f"/api/users/{users['admin'].id}/")
        assert self_del.status_code == 400

        del_res = api_client.delete(f"/api/users/{bob.id}/")
        assert del_res.status_code == 204
        assert not User.objects.filter(pk=bob.id).exists()

    def test_admin_can_change_user_password_with_policy_and_token_revocation(
        self, api_client, users
    ):
        from rest_framework_simplejwt.tokens import RefreshToken

        bob = users["bob"]
        admin = users["admin"]
        url = f"/api/users/{bob.id}/set-password/"

        # Non-admins (staff and customer) are blocked with 403
        for non_admin in (users["staff"], users["alice"]):
            api_client.force_authenticate(user=non_admin)
            assert (
                api_client.post(
                    url,
                    {"new_password": "StrongPass@2026", "confirm_password": "StrongPass@2026"},
                    format="json",
                ).status_code
                == 403
            )

        api_client.force_authenticate(user=admin)

        # POST /api/users/ (create) remains disallowed (405)
        assert api_client.post("/api/users/", {"username": "nope"}, format="json").status_code == 405

        # Weak password & mismatched confirm_password rejected with 400
        assert (
            api_client.post(
                url, {"new_password": "123", "confirm_password": "123"}, format="json"
            ).status_code
            == 400
        )
        assert (
            api_client.post(
                url,
                {"new_password": "StrongPass@2026", "confirm_password": "Different@2026"},
                format="json",
            ).status_code
            == 400
        )

        # Issue an active refresh token for Bob before admin resets password
        bob_refresh = str(RefreshToken.for_user(bob))

        ok_res = api_client.post(
            url,
            {"new_password": "NewSecurePass@2026", "confirm_password": "NewSecurePass@2026"},
            format="json",
        )
        assert ok_res.status_code == 200
        assert ok_res.data["message"] == "Password updated successfully."
        assert ok_res.data["user_id"] == bob.id
        assert ok_res.data["username"] == bob.username
        assert ok_res.data["sessions_revoked"] >= 1

        # Bob's old refresh token is now blacklisted; old password fails; new password works
        api_client.force_authenticate(user=None)
        assert (
            api_client.post(
                "/api/token/refresh/", {"refresh": bob_refresh}, format="json"
            ).status_code
            == 401
        )
        assert (
            api_client.post(
                "/api/login/", {"username": bob.username, "password": "Customer@1234"}, format="json"
            ).status_code
            == 401
        )
        assert (
            api_client.post(
                "/api/login/",
                {"username": bob.username, "password": "NewSecurePass@2026"},
                format="json",
            ).status_code
            == 200
        )

        # Admin resetting own password succeeds without revoking own refresh tokens
        admin_refresh = str(RefreshToken.for_user(admin))
        api_client.force_authenticate(user=admin)
        self_res = api_client.post(
            f"/api/users/{admin.id}/set-password/",
            {"new_password": "AdminRotated@2026"},
            format="json",
        )
        assert self_res.status_code == 200
        assert self_res.data["sessions_revoked"] == 0
        api_client.force_authenticate(user=None)
        assert (
            api_client.post(
                "/api/token/refresh/", {"refresh": admin_refresh}, format="json"
            ).status_code
            == 200
        )


@pytest.mark.django_db
class TestMenuAndTableManagement:
    def test_business_rule_2_only_admins_manage_categories_and_foods(self, api_client, users, catalog):
        # Anonymous rejected
        assert api_client.post("/api/categories/", {"name": "Desserts"}).status_code == 401

        # Customer & Staff rejected
        for non_admin in (users["alice"], users["staff"]):
            api_client.force_authenticate(user=non_admin)
            assert api_client.post("/api/categories/", {"name": "Desserts"}).status_code == 403
            assert (
                api_client.post(
                    "/api/foods/",
                    {
                        "name": "Cake",
                        "category": catalog["pizza_cat"].id,
                        "price": "7.50",
                    },
                ).status_code
                == 403
            )

        # Admin succeeds with category icon + image upload
        api_client.force_authenticate(user=users["admin"])
        bad_cat = api_client.post(
            "/api/categories/",
            {"name": "Invalid Icon", "icon": "nonexistent-icon"},
            format="json",
        )
        assert bad_cat.status_code == 400

        cat_res = api_client.post(
            "/api/categories/",
            {"name": "Desserts", "icon": "cake-slice", "description": "Sweet treats"},
            format="json",
        )
        assert cat_res.status_code == 201
        assert cat_res.data["icon"] == "cake-slice"

        cat_patch = api_client.patch(
            f"/api/categories/{cat_res.data['id']}/",
            {"icon": "ice-cream-bowl"},
            format="json",
        )
        assert cat_patch.status_code == 200
        assert cat_patch.data["icon"] == "ice-cream-bowl"

        food_res = api_client.post(
            "/api/foods/",
            {
                "name": "Tiramisu",
                "description": "Espresso soaked sponge",
                "category": cat_res.data["id"],
                "price": "8.95",
                "is_available": True,
                "image": make_test_image("tiramisu.png"),
            },
            format="multipart",
        )
        assert food_res.status_code == 201
        assert food_res.data["image"] is not None

    def test_menu_meat_restrictions_block_beef_and_pork_allow_chicken_and_mutton(
        self, api_client, users, catalog
    ):
        api_client.force_authenticate(user=users["admin"])

        for blocked_payload in (
            {"name": "Classic Beef Burger", "description": "Grilled patty"},
            {"name": "Smoked Pork Ribs", "description": "Slow cooked"},
            {"name": "Crispy Special", "description": "Topped with pepperoni and bacon"},
            {"name": "Hidden Tag Dish", "description": "<p>Grilled <strong>be<b>ef</b></strong> platter</p>"},
        ):
            res = api_client.post(
                "/api/foods/",
                {
                    "category": catalog["pizza_cat"].id,
                    "price": "12.00",
                    **blocked_payload,
                },
                format="json",
            )
            assert res.status_code == 400

        for allowed_name, allowed_desc in (
            ("Grilled Chicken Wrap", "<p>Tender <strong>spiced chicken</strong> breast with herbs</p>"),
            ("Spicy Mutton Kebab", "<p>Slow-roasted tender <em>mutton skewers</em> with mint chutney</p>"),
        ):
            res = api_client.post(
                "/api/foods/",
                {
                    "name": allowed_name,
                    "description": allowed_desc,
                    "category": catalog["pizza_cat"].id,
                    "price": "14.00",
                    "is_available": True,
                },
                format="json",
            )
            assert res.status_code == 201

    def test_customers_only_see_available_foods_while_admin_sees_all(self, api_client, users, catalog):
        # Anonymous & Customer only see the 2 available items
        anon_res = api_client.get("/api/foods/")
        assert anon_res.status_code == 200
        assert len(anon_res.data) == 2

        api_client.force_authenticate(user=users["alice"])
        cust_res = api_client.get("/api/foods/")
        assert len(cust_res.data) == 2
        assert all(item["is_available"] for item in cust_res.data)
        assert api_client.get(f"/api/foods/{catalog['sold_out'].id}/").status_code == 404

        # Admin sees all 3 items and can toggle availability
        api_client.force_authenticate(user=users["admin"])
        admin_res = api_client.get("/api/foods/")
        assert len(admin_res.data) == 3

        toggle_res = api_client.patch(f"/api/foods/{catalog['sold_out'].id}/availability/")
        assert toggle_res.status_code == 200
        assert toggle_res.data["is_available"] is True

    def test_admin_only_atomic_bulk_delete_of_foods(self, api_client, users, catalog):
        ids = [catalog["margherita"].id, catalog["cola"].id]
        url = "/api/foods/bulk-delete/"

        # Anonymous, customer and staff are blocked and nothing is deleted
        assert api_client.post(url, {"ids": ids}, format="json").status_code == 401
        for role in ("alice", "staff"):
            api_client.force_authenticate(user=users[role])
            assert api_client.post(url, {"ids": ids}, format="json").status_code == 403
        assert FoodItem.objects.count() == 3

        api_client.force_authenticate(user=users["admin"])

        # Validation: empty, non-list, non-integer and oversized payloads are rejected
        assert api_client.post(url, {"ids": []}, format="json").status_code == 400
        assert api_client.post(url, {}, format="json").status_code == 400
        assert api_client.post(url, {"ids": ["abc"]}, format="json").status_code == 400
        assert api_client.post(url, {"ids": list(range(1, 202))}, format="json").status_code == 400
        assert FoodItem.objects.count() == 3

        # Success: duplicates collapsed, unknown IDs reported, other items untouched
        res = api_client.post(url, {"ids": ids + [ids[0], 999999]}, format="json")
        assert res.status_code == 200
        assert res.data["deleted"] == 2
        assert res.data["deleted_ids"] == sorted(ids)
        assert res.data["not_found_ids"] == [999999]
        assert list(FoodItem.objects.values_list("id", flat=True)) == [catalog["sold_out"].id]

    def test_table_management_permissions_and_status_updates(self, api_client, users, catalog):
        # Customer can view tables but cannot create or change status
        api_client.force_authenticate(user=users["alice"])
        assert api_client.get("/api/tables/").status_code == 200
        assert api_client.post("/api/tables/", {"table_number": "T-99", "seating_capacity": 4}).status_code == 403
        assert (
            api_client.patch(
                f"/api/tables/{catalog['table_free'].id}/status/",
                {"status": "Reserved"},
            ).status_code
            == 403
        )

        # Staff can update table status but cannot delete tables
        api_client.force_authenticate(user=users["staff"])
        status_res = api_client.patch(
            f"/api/tables/{catalog['table_free'].id}/status/",
            {"status": "Reserved"},
            format="json",
        )
        assert status_res.status_code == 200
        assert status_res.data["status"] == "Reserved"
        assert api_client.delete(f"/api/tables/{catalog['table_free'].id}/").status_code == 403


@pytest.mark.django_db
class TestCartOrdersPaymentsAndBusinessRules:
    def test_cart_operations_and_checkout_flow(self, api_client, users, catalog):
        api_client.force_authenticate(user=users["alice"])

        # Add 2 Margheritas ($12.50 * 2 = $25.00) and 1 Cola ($3.50) -> $28.50
        res1 = api_client.post(
            "/api/cart/items/",
            {"food_item": catalog["margherita"].id, "quantity": 2},
            format="json",
        )
        assert res1.status_code == 201
        res2 = api_client.post(
            "/api/cart/items/",
            {"food_item": catalog["cola"].id, "quantity": 1},
            format="json",
        )
        assert res2.status_code == 201
        assert res2.data["total_items"] == 3
        assert res2.data["subtotal"] == "28.50"
        assert res2.data["total_amount"] == "28.50"

        # Update Cola quantity to 2 -> $25.00 + $7.00 = $32.00
        cola_cart_item_id = next(
            i["id"] for i in res2.data["items"] if i["food_item"] == catalog["cola"].id
        )
        upd = api_client.patch(
            f"/api/cart/items/{cola_cart_item_id}/",
            {"quantity": 2},
            format="json",
        )
        assert upd.status_code == 200
        assert upd.data["total_amount"] == "32.00"

        # Place Dine-In order from cart using Available table T-10
        order_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Dine-In",
                "table": catalog["table_free"].id,
                "payment_method": "Card",
                "pay_now": True,
            },
            format="json",
        )
        assert order_res.status_code == 201
        assert order_res.data["total_amount"] == "32.00"
        assert order_res.data["status"] == "Pending"
        assert order_res.data["payment"]["payment_status"] == "Paid"
        assert order_res.data["payment"]["transaction_reference"].startswith("SIM-")

        # Cart is automatically cleared & table is marked Occupied
        cart_after = api_client.get("/api/cart/")
        assert cart_after.data["total_items"] == 0
        catalog["table_free"].refresh_from_db()
        assert catalog["table_free"].status == RestaurantTable.TableStatus.OCCUPIED

    def test_business_rules_1_3_6_7_8_order_validation_and_price_snapshot(self, api_client, users, catalog):
        # Rule 1: Anonymous and Admin cannot place customer orders
        assert api_client.post("/api/orders/", {}).status_code == 401
        api_client.force_authenticate(user=users["admin"])
        assert (
            api_client.post(
                "/api/orders/",
                {"items": [{"food_item": catalog["margherita"].id, "quantity": 1}]},
                format="json",
            ).status_code
            == 403
        )

        # Switch to Customer Alice
        api_client.force_authenticate(user=users["alice"])

        # Rule 3: Cannot add or order unavailable food items
        assert (
            api_client.post(
                "/api/cart/items/",
                {"food_item": catalog["sold_out"].id, "quantity": 1},
                format="json",
            ).status_code
            == 400
        )
        assert (
            api_client.post(
                "/api/orders/",
                {"items": [{"food_item": catalog["sold_out"].id, "quantity": 1}]},
                format="json",
            ).status_code
            == 400
        )

        # Rule 8: Quantity <= 0 rejected
        assert (
            api_client.post(
                "/api/orders/",
                {"items": [{"food_item": catalog["margherita"].id, "quantity": 0}]},
                format="json",
            ).status_code
            == 400
        )

        # Rule 6: Backend ignores client-tampered prices and totals
        tampered_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "total_amount": "0.01",
                "subtotal": "0.01",
                "items": [
                    {
                        "food_item": catalog["margherita"].id,
                        "quantity": 2,
                        "unit_price": "0.01",
                        "price": "0.01",
                    }
                ],
            },
            format="json",
        )
        assert tampered_res.status_code == 201
        assert tampered_res.data["total_amount"] == "25.00"
        assert tampered_res.data["items"][0]["unit_price"] == "12.50"
        order_id = tampered_res.data["id"]

        # Rule 7: Updating food price later preserves historical unit_price on existing order
        catalog["margherita"].price = Decimal("19.99")
        catalog["margherita"].save()

        historical_order = api_client.get(f"/api/orders/{order_id}/")
        assert historical_order.status_code == 200
        assert historical_order.data["items"][0]["unit_price"] == "12.50"
        assert historical_order.data["total_amount"] == "25.00"

    def test_business_rules_4_5_9_10_visibility_status_and_cancelled_sales_exclusion(
        self, api_client, users, catalog
    ):
        # Alice places Order 1 ($25.00)
        api_client.force_authenticate(user=users["alice"])
        o1 = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "items": [{"food_item": catalog["margherita"].id, "quantity": 2}],
            },
            format="json",
        ).data

        # Bob places Order 2 ($12.50)
        api_client.force_authenticate(user=users["bob"])
        o2 = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "items": [{"food_item": catalog["margherita"].id, "quantity": 1}],
            },
            format="json",
        ).data

        # Rule 4: Bob can only see Bob's orders and cannot view Alice's order
        bob_orders = api_client.get("/api/orders/")
        assert len(bob_orders.data) == 1
        assert bob_orders.data[0]["id"] == o2["id"]
        assert api_client.get(f"/api/orders/{o1['id']}/").status_code == 403

        # Rule 9: Customer cannot change order status (not even to Cancelled)
        assert (
            api_client.patch(
                f"/api/orders/{o2['id']}/status/",
                {"status": "Cancelled"},
                format="json",
            ).status_code
            == 403
        )

        # Rule 5: Admin views all orders, completes Alice's order ($25.00), cancels Bob's order ($12.50)
        api_client.force_authenticate(user=users["admin"])
        all_orders = api_client.get("/api/orders/")
        assert len(all_orders.data) == 2

        complete_res = api_client.patch(
            f"/api/orders/{o1['id']}/status/",
            {"status": "Completed"},
            format="json",
        )
        assert complete_res.status_code == 200
        assert complete_res.data["status"] == "Completed"
        assert complete_res.data["payment"]["payment_status"] == "Paid"

        cancel_res = api_client.patch(
            f"/api/orders/{o2['id']}/status/",
            {"status": "Cancelled"},
            format="json",
        )
        assert cancel_res.status_code == 200
        assert cancel_res.data["status"] == "Cancelled"

        # Rule 10: Cancelled order cannot be reopened/completed, cannot be paid, and is excluded from total_sales
        assert (
            api_client.patch(
                f"/api/orders/{o2['id']}/status/",
                {"status": "Completed"},
                format="json",
            ).status_code
            == 400
        )
        assert (
            api_client.post(
                f"/api/orders/{o2['id']}/pay/",
                {"payment_method": "Card"},
                format="json",
            ).status_code
            == 400
        )

        dashboard = api_client.get("/api/dashboard/")
        assert dashboard.status_code == 200
        assert dashboard.data["total_orders"] == 2
        assert dashboard.data["completed_orders"] == 1
        assert dashboard.data["cancelled_orders"] == 1
        assert dashboard.data["total_sales"] == "25.00"

        sales_report = api_client.get("/api/reports/sales/")
        assert sales_report.status_code == 200
        assert sales_report.data["summary"]["total_revenue"] == "25.00"
        assert sales_report.data["summary"]["cancelled_orders_count"] == 1

    def test_bulk_food_availability_and_customer_status_with_self_guard(
        self, api_client, users, catalog
    ):
        food_ids = [catalog["margherita"].id, catalog["sold_out"].id]
        avail_url = "/api/foods/bulk-availability/"

        # Customer & Staff blocked from food bulk availability
        for role in ("alice", "staff"):
            api_client.force_authenticate(user=users[role])
            assert (
                api_client.post(
                    avail_url, {"ids": food_ids, "is_available": False}, format="json"
                ).status_code
                == 403
            )

        api_client.force_authenticate(user=users["admin"])
        avail_res = api_client.post(
            avail_url, {"ids": food_ids, "is_available": True}, format="json"
        )
        assert avail_res.status_code == 200
        assert avail_res.data["updated"] == 2
        assert catalog["sold_out"].id in avail_res.data["updated_ids"]
        catalog["sold_out"].refresh_from_db()
        assert catalog["sold_out"].is_available is True

        # Customer bulk status: Staff blocked, admin cannot deactivate own account in batch
        cust_url = "/api/users/bulk-status/"
        api_client.force_authenticate(user=users["staff"])
        assert (
            api_client.patch(
                cust_url, {"ids": [users["bob"].id], "is_active": False}, format="json"
            ).status_code
            == 403
        )

        api_client.force_authenticate(user=users["admin"])
        self_block = api_client.patch(
            cust_url,
            {"ids": [users["admin"].id, users["bob"].id], "is_active": False},
            format="json",
        )
        assert self_block.status_code == 400
        users["bob"].refresh_from_db()
        assert users["bob"].is_active is True

        disable_res = api_client.patch(
            cust_url,
            {"ids": [users["alice"].id, users["bob"].id], "is_active": False},
            format="json",
        )
        assert disable_res.status_code == 200
        assert disable_res.data["updated"] == 2
        users["alice"].refresh_from_db()
        users["bob"].refresh_from_db()
        assert not users["alice"].is_active and not users["bob"].is_active

        enable_res = api_client.patch(
            cust_url, {"ids": [users["alice"].id], "is_active": True}, format="json"
        )
        assert enable_res.status_code == 200
        users["alice"].refresh_from_db()
        assert users["alice"].is_active is True

    def test_bulk_order_status_is_atomic_and_runs_pos_side_effects(
        self, api_client, users, catalog
    ):
        # Create two Dine-In orders for Alice and Bob (one on table_free)
        api_client.force_authenticate(user=users["alice"])
        o1_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Dine-In",
                "table": catalog["table_free"].id,
                "items": [{"food_item": catalog["margherita"].id, "quantity": 1}],
                "payment_method": "Cash",
            },
            format="json",
        )
        assert o1_res.status_code == 201
        o1_id = o1_res.data["id"]

        api_client.force_authenticate(user=users["bob"])
        o2_res = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "items": [{"food_item": catalog["cola"].id, "quantity": 1}],
                "payment_method": "Cash",
            },
            format="json",
        )
        assert o2_res.status_code == 201
        o2_id = o2_res.data["id"]

        bulk_url = "/api/orders/bulk-status/"
        # Customer forbidden
        assert (
            api_client.post(
                bulk_url, {"ids": [o1_id, o2_id], "status": "Confirmed"}, format="json"
            ).status_code
            == 403
        )

        # Staff allowed: bulk Confirm then bulk Complete -> settles both cash payments & frees table
        api_client.force_authenticate(user=users["staff"])
        confirm_res = api_client.post(
            bulk_url, {"ids": [o1_id, o2_id], "status": "Confirmed"}, format="json"
        )
        assert confirm_res.status_code == 200
        assert confirm_res.data["updated"] == 2

        complete_res = api_client.post(
            bulk_url, {"ids": [o1_id, o2_id], "status": "Completed"}, format="json"
        )
        assert complete_res.status_code == 200
        assert complete_res.data["updated"] == 2

        o1 = Order.objects.get(pk=o1_id)
        o2 = Order.objects.get(pk=o2_id)
        catalog["table_free"].refresh_from_db()
        assert o1.status == Order.OrderStatus.COMPLETED
        assert o1.payment.payment_status == Payment.PaymentStatus.PAID
        assert o2.payment.payment_status == Payment.PaymentStatus.PAID
        assert catalog["table_free"].status == RestaurantTable.TableStatus.AVAILABLE

        # Atomicity: trying to bulk-cancel an already Completed order rolls back the batch cleanly
        api_client.force_authenticate(user=users["alice"])
        o3_id = api_client.post(
            "/api/orders/",
            {
                "order_type": "Takeaway",
                "items": [{"food_item": catalog["cola"].id, "quantity": 1}],
                "payment_method": "Cash",
            },
            format="json",
        ).data["id"]

        api_client.force_authenticate(user=users["admin"])
        bad_batch = api_client.post(
            bulk_url, {"ids": [o1_id, o3_id], "status": "Cancelled"}, format="json"
        )
        assert bad_batch.status_code == 400
        assert Order.objects.get(pk=o3_id).status == Order.OrderStatus.PENDING
