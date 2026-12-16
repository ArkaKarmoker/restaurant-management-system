from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CartAPIView,
    CartClearAPIView,
    CartItemCreateAPIView,
    CartItemDetailAPIView,
    OrderViewSet,
    PaymentViewSet,
)

router = DefaultRouter()
router.register(r"orders", OrderViewSet, basename="order")
router.register(r"payments", PaymentViewSet, basename="payment")

urlpatterns = [
    path("cart/", CartAPIView.as_view(), name="cart-detail"),
    path("cart/items/", CartItemCreateAPIView.as_view(), name="cart-item-add"),
    path("cart/items/<int:pk>/", CartItemDetailAPIView.as_view(), name="cart-item-detail"),
    path("cart/clear/", CartClearAPIView.as_view(), name="cart-clear"),
    path("", include(router.urls)),
]
