from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CategoryViewSet, FoodAddOnViewSet, FoodItemViewSet, FoodReviewViewSet

router = DefaultRouter()
router.register(r"categories", CategoryViewSet, basename="category")
router.register(r"foods", FoodItemViewSet, basename="food")
router.register(r"food-addons", FoodAddOnViewSet, basename="food-addon")
router.register(r"reviews", FoodReviewViewSet, basename="food-review")

urlpatterns = [
    path("", include(router.urls)),
]
