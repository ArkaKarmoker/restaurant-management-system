from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BkashCallbackAPIView,
    CartAPIView,
    CartClearAPIView,
    CartItemCreateAPIView,
    CartItemDetailAPIView,
    CouponViewSet,
    ExchangeRatesAPIView,
    OrderViewSet,
    PaymentInitiateAPIView,
    PaymentMethodConfigViewSet,
    PaymentVerifyAPIView,
    PaymentViewSet,
    RestaurantSettingsAPIView,
    StripeWebhookAPIView,
)

router = DefaultRouter()
router.register(r"orders", OrderViewSet, basename="order")
router.register(r"payments", PaymentViewSet, basename="payment")
router.register(r"payment-methods", PaymentMethodConfigViewSet, basename="payment-method")
router.register(r"coupons", CouponViewSet, basename="coupon")

urlpatterns = [
    path("settings/", RestaurantSettingsAPIView.as_view(), name="restaurant-settings"),
    path("settings/exchange-rates/", ExchangeRatesAPIView.as_view(), name="exchange-rates"),
    path("cart/", CartAPIView.as_view(), name="cart-detail"),
    path("cart/items/", CartItemCreateAPIView.as_view(), name="cart-item-add"),
    path("cart/items/<int:pk>/", CartItemDetailAPIView.as_view(), name="cart-item-detail"),
    path("cart/clear/", CartClearAPIView.as_view(), name="cart-clear"),
    path("payments/initiate/", PaymentInitiateAPIView.as_view(), name="payment-initiate"),
    path("payments/verify/", PaymentVerifyAPIView.as_view(), name="payment-verify"),
    path("payments/stripe/webhook/", StripeWebhookAPIView.as_view(), name="stripe-webhook"),
    path("payments/bkash/callback/", BkashCallbackAPIView.as_view(), name="bkash-callback"),
    path("", include(router.urls)),
]
