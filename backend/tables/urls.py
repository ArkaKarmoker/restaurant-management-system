from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import RestaurantTableViewSet

router = DefaultRouter()
router.register(r"tables", RestaurantTableViewSet, basename="table")

urlpatterns = [
    path("", include(router.urls)),
]
