from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APIClient

from menu.models import Category, FoodItem
from tables.models import RestaurantTable

User = get_user_model()


@pytest.fixture(autouse=True)
def clear_django_cache():
    cache.clear()
    yield
    cache.clear()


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
