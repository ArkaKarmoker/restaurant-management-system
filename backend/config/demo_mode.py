"""
Public Demo Mode guardrails and self-healing reset helpers.

Disabled by default (DEMO_MODE=False) so local development, automated tests,
and commercial buyer deployments have unrestricted control.

When DEMO_MODE=True (e.g., on a public portfolio or CodeCanyon live demo):
- Visitors can freely browse, place orders, test POS & KDS, test Stripe/bKash
  sandbox payments, switch currency/VAT, submit reviews, and create/edit/delete
  brand-new test dishes, categories, tables, add-ons, and coupons.
- Destructive vandalism of core showcase records (demo accounts, site branding,
  seeded menu catalog, core payment gateways, bulk deletes/cancellations) is
  safely blocked with a clear HTTP 403 message.
- A secret-protected reset service restores the entire database cleanly back to
  pristine showcase state on schedule (e.g., every 6 hours) or on demand.
"""
from __future__ import annotations

import hmac
from typing import Any

from django.conf import settings
from django.core.management import call_command
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from config.cache_utils import (
    bump_menu_cache,
    invalidate_dashboard_cache,
    invalidate_settings_cache,
    safe_cache_get,
    safe_cache_set,
)

DEMO_LAST_RESET_CACHE_KEY = "rms:demo:last_reset_at"
DEMO_RESET_LOCK_KEY = "rms:demo:reset_lock"

PROTECTED_DEMO_USERNAMES = frozenset({"admin", "staff", "liam", "customer"})

SEEDED_DEMO_USERNAMES = frozenset(
    {
        "admin",
        "staff",
        "liam",
        "customer",
        "sarah",
        "oliver",
        "emma",
        "noah",
        "sophia",
        "james",
        "chloe",
        "lucas",
        "mia",
        "ethan",
        "daniel",
    }
)

PROTECTED_SETTINGS_FIELDS = frozenset(
    {
        "restaurant_name",
        "tagline",
        "phone",
        "email",
        "address",
        "bin_number",
        "receipt_footer",
    }
)

PROTECTED_PAYMENT_METHODS = frozenset({"Stripe", "bKash", "Cash"})

CORE_DEMO_CATEGORY_NAMES = frozenset(
    {
        "Fast Food",
        "Pizza",
        "Burger",
        "Drinks",
        "Desserts",
        "Rice and Meals",
        "Wood-Fired Classics",
        "Smoky & Spicy Pizzas",
        "Signature Smash Burgers",
        "Crispy & Grilled Chicken",
        "Wings & Appetizers",
        "Loaded Fries & Bites",
        "Royal Biryani & Kacchi",
        "Platters & Pastas",
        "Mocktails & Coolers",
        "Iced Coffee & Shakes",
        "Artisan Cakes & Brownies",
        "Chilled Classics",
    }
)

CORE_DEMO_FOOD_NAMES = frozenset(
    {
        "Margherita Classica Pizza",
        "Four Cheese & Herb Alfredo Pizza",
        "Tandoori Prawn Wood-Fired Pizza",
        "BBQ Smoked Chicken Pizza",
        "Chicken Tikka Tandoori Pizza",
        "Spicy Peri-Peri Chicken Pizza",
        "Double Smash Mutton Burger",
        "Spicy Mutton Cheese Melt",
        "Black Truffle Mutton Burger",
        "Crispy Nashville Chicken Burger",
        "Smoky BBQ Grilled Chicken Burger",
        "Naga Fire Chicken Wings",
        "Crispy Golden Prawn Tempura",
        "Honey Garlic Chicken Wings",
        "Golden Chicken Tenders & Dip",
        "Cheesy Garlic Mozzarella Sticks",
        "Crispy Cajun Fries Basket",
        "Peri-Peri Loaded Chicken Fries",
        "Old Dhaka Mutton Kacchi Biryani",
        "Spiced Mutton Biryani Bowl",
        "Hyderabadi Chicken Dum Biryani",
        "Smoky Chicken Chaap & Butter Naan",
        "Creamy Alfredo Chicken Pasta",
        "Herb Grilled Salmon Rice Bowl",
        "Teriyaki Glazed Chicken Platter",
        "Mutton Rogan Josh & Garlic Naan Platter",
        "Mango Passionfruit Sparkler",
        "Classic Mint Mojito Cooler",
        "Iced Belgian Mocha Latte",
        "Strawberry Cream Milkshake",
        "Warm Molten Chocolate Lava Cake",
        "Basque Burnt Cheesecake",
        "Salted Caramel Brownie Sundae",
        "Classic Espresso Tiramisu",
    }
)

CORE_DEMO_TABLE_NUMBERS = frozenset(f"T-{i:02d}" for i in range(1, 17))

CORE_DEMO_COUPON_CODES = frozenset(
    {"WELCOME10", "FEAST15", "SAVE150", "BASHUNDHARA20", "WEEKEND12", "WINTER25"}
)

CORE_DEMO_ADDON_NAMES = frozenset(
    {
        "Extra Mozzarella Cheese",
        "Garlic Herb Dip",
        "Jalapeño Slices",
        "Naga Chili Drizzle",
        "Extra Cheddar Slice",
        "Crispy Onion Rings",
        "Smoky Chipotle Dip",
        "Garlic Mayo Dip",
        "Cheese Sauce",
        "Extra Crispy Fries",
        "Naga Chili Dip",
        "Cucumber Mint Raita",
        "Spiced Borhani Glass",
        "Buttered Garlic Naan",
        "Extra Saffron Rice",
        "Extra Mint & Lime",
        "Whipped Cream Topping",
        "Vanilla Bean Ice Cream Scoop",
        "Warm Caramel Drizzle",
        "Seasonal Truffle Herb Dip",
    }
)


def is_demo_mode() -> bool:
    return bool(getattr(settings, "DEMO_MODE", False))


def get_demo_reset_interval_hours() -> int:
    try:
        val = int(getattr(settings, "DEMO_RESET_INTERVAL_HOURS", 6))
        return max(1, val)
    except (TypeError, ValueError):
        return 6


def raise_demo_blocked(message: str) -> None:
    raise PermissionDenied(
        detail=f"{message} (Protected in public demo mode so the showcase stays clean for all visitors.)"
    )


def ensure_not_protected_demo_user(username: str, action_label: str) -> None:
    if is_demo_mode() and (username or "").strip().lower() in PROTECTED_DEMO_USERNAMES:
        raise_demo_blocked(f"{action_label} on core demo account '@{username}' is disabled")


def verify_demo_reset_token(provided_token: str) -> bool:
    configured = (getattr(settings, "DEMO_RESET_TOKEN", "") or "").strip()
    supplied = (provided_token or "").strip()
    if not configured or not supplied:
        return False
    return hmac.compare_digest(configured, supplied)


def perform_full_demo_reset() -> dict[str, Any]:
    """
    Cleanly wipes any visitor-created test artifacts (stray dishes, categories,
    tables, coupons, add-ons, reviews, orders, non-seeded users) and restores
    the pristine Dhaka BDT Saffron Lounge demo dataset.
    """
    from django.contrib.auth import get_user_model

    from menu.models import Category, FoodAddOn, FoodItem, FoodReview
    from orders.models import Coupon, Order, PaymentMethodConfig
    from tables.models import RestaurantTable

    User = get_user_model()

    with transaction.atomic():
        Order.objects.all().delete()
        FoodReview.objects.all().delete()
        FoodItem.objects.exclude(name__in=CORE_DEMO_FOOD_NAMES).delete()
        Category.objects.exclude(name__in=CORE_DEMO_CATEGORY_NAMES).delete()
        FoodAddOn.objects.exclude(name__in=CORE_DEMO_ADDON_NAMES).delete()
        RestaurantTable.objects.exclude(table_number__in=CORE_DEMO_TABLE_NUMBERS).delete()
        Coupon.objects.exclude(code__in=CORE_DEMO_COUPON_CODES).delete()
        User.objects.exclude(username__in=SEEDED_DEMO_USERNAMES).delete()
        PaymentMethodConfig.ensure_defaults()
        PaymentMethodConfig.objects.all().update(is_active=True)

    call_command("seed_demo_data", reset_demo=True)

    bump_menu_cache()
    invalidate_dashboard_cache()
    invalidate_settings_cache()

    reset_at = timezone.now().isoformat()
    safe_cache_set(DEMO_LAST_RESET_CACHE_KEY, reset_at, timeout=86400 * 7)

    return {
        "status": "ok",
        "reset_at": reset_at,
        "summary": {
            "users": User.objects.count(),
            "categories": Category.objects.count(),
            "foods": FoodItem.objects.count(),
            "addons": FoodAddOn.objects.count(),
            "tables": RestaurantTable.objects.count(),
            "coupons": Coupon.objects.count(),
            "orders": Order.objects.count(),
            "reviews": FoodReview.objects.count(),
        },
    }


class DemoStatusAPIView(APIView):
    """Public read-only status for demo mode indicator and reset schedule."""

    permission_classes = [AllowAny]

    def get(self, _request):
        return Response(
            {
                "demo_mode": is_demo_mode(),
                "reset_interval_hours": get_demo_reset_interval_hours(),
                "last_reset_at": safe_cache_get(DEMO_LAST_RESET_CACHE_KEY),
            },
            status=status.HTTP_200_OK,
        )


class DemoResetAPIView(APIView):
    """
    Secret-protected maintenance endpoint for scheduled or on-demand demo resets.
    Requires DEMO_MODE=True and matching `X-Demo-Reset-Token` header.
    """

    permission_classes = [AllowAny]

    def post(self, request):
        if not is_demo_mode():
            return Response(
                {"detail": "Demo reset endpoint is only available when DEMO_MODE is enabled."},
                status=status.HTTP_403_FORBIDDEN,
            )

        configured = (getattr(settings, "DEMO_RESET_TOKEN", "") or "").strip()
        if not configured:
            return Response(
                {"detail": "DEMO_RESET_TOKEN is not configured on this server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        provided = request.headers.get("X-Demo-Reset-Token", "")
        if not verify_demo_reset_token(provided):
            return Response(
                {"detail": "Invalid or missing X-Demo-Reset-Token header."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if safe_cache_get(DEMO_RESET_LOCK_KEY):
            return Response(
                {"detail": "A demo reset is already in progress. Please retry shortly."},
                status=status.HTTP_409_CONFLICT,
            )

        safe_cache_set(DEMO_RESET_LOCK_KEY, True, timeout=120)
        try:
            payload = perform_full_demo_reset()
        finally:
            safe_cache_set(DEMO_RESET_LOCK_KEY, None, timeout=1)

        return Response(payload, status=status.HTTP_200_OK)
