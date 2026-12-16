from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CategoryViewSet, FoodItemViewSet

router = DefaultRouter()
router.register(r"categories", CategoryViewSet, basename="category")
router.register(r"foods", FoodItemViewSet, basename="food")

urlpatterns = [
    path("", include(router.urls)),
]
