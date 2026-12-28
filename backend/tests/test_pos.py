from decimal import Decimal

import pytest
from rest_framework import status

from menu.models import Category, FoodAddOn, FoodItem
from tables.models import RestaurantTable


@pytest.mark.django_db
class TestPosOrdersAPI:
    def setup_method(self):
        self.category = Category.objects.create(name="POS Grill", slug="pos-grill")
        self.addon = FoodAddOn.objects.create(name="POS Extra Cheese", price=Decimal("2.00"), is_available=True)
        self.food = FoodItem.objects.create(
            category=self.category,
            name="Smoky Burger",
            description="Flame grilled",
            price=Decimal("10.00"),
            is_available=True,
        )
        self.food.addons.add(self.addon)
        self.table = RestaurantTable.objects.create(
            table_number="POS-01",
            seating_capacity=4,
            location="Main Dining",
            status=RestaurantTable.TableStatus.AVAILABLE,
        )

    def test_staff_creates_pos_dine_in_order_with_discount_addons_and_cash_change(
        self, api_client, users
    ):
        api_client.force_authenticate(user=users["staff"])
        resp = api_client.post(
            "/api/orders/pos/",
            {
                "items": [
                    {"food_item": self.food.id, "quantity": 2, "addon_ids": [self.addon.id]},
                ],
                "order_type": "Dine-In",
                "table": self.table.id,
                "payment_method": "Cash",
                "pay_now": True,
                "discount_percent": "10.00",
                "cash_received": "25.00",
                "guest_name": "Rahim",
                "guest_phone": "01711000000",
                "notes": "No onions",
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_201_CREATED, resp.data
        data = resp.data
        # 2 * ($10 + $2) = $24.00 subtotal; 10% off = $2.40 -> $21.60 total; $25.00 cash -> $3.40 change
        assert data["subtotal"] == "24.00"
        assert data["total_amount"] == "21.60"
        assert data["status"] == "Confirmed"
        assert data["payment"]["payment_status"] == "Paid"
        assert data["payment"]["amount"] == "21.60"
        assert data["payment"]["transaction_reference"].startswith("POS-")
        assert data["pos_meta"]["discount_amount"] == "2.40"
        assert data["pos_meta"]["change_due"] == "3.40"
        assert "[POS Guest: Rahim | 01711000000]" in data["notes"]

        self.table.refresh_from_db()
        assert self.table.status == RestaurantTable.TableStatus.OCCUPIED

    def test_pos_rejects_insufficient_cash_tendered(self, api_client, users):
        api_client.force_authenticate(user=users["admin"])
        resp = api_client.post(
            "/api/orders/pos/",
            {
                "items": [{"food_item": self.food.id, "quantity": 1}],
                "order_type": "Takeaway",
                "payment_method": "Cash",
                "pay_now": True,
                "cash_received": "5.00",
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_400_BAD_REQUEST
        assert "cash_received" in resp.data

    def test_pos_takeaway_complete_immediately(self, api_client, users):
        api_client.force_authenticate(user=users["admin"])
        resp = api_client.post(
            "/api/orders/pos/",
            {
                "items": [{"food_item": self.food.id, "quantity": 1}],
                "order_type": "Takeaway",
                "payment_method": "Card",
                "pay_now": True,
                "complete_immediately": True,
            },
            format="json",
        )
        assert resp.status_code == status.HTTP_201_CREATED
        assert resp.data["status"] == "Completed"
        assert resp.data["payment"]["payment_status"] == "Paid"

    def test_customer_cannot_create_pos_order(self, api_client, users):
        api_client.force_authenticate(user=users["alice"])
        resp = api_client.post(
            "/api/orders/pos/",
            {"items": [{"food_item": self.food.id, "quantity": 1}]},
            format="json",
        )
        assert resp.status_code == status.HTTP_403_FORBIDDEN
