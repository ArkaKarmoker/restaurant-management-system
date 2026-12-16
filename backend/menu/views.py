from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from accounts.permissions import IsAdminOrReadOnly, IsAdminRole

from .filters import FoodItemFilter
from .models import Category, FoodItem
from .serializers import (
    BulkDeleteSerializer,
    BulkFoodAvailabilitySerializer,
    CategorySerializer,
    FoodItemSerializer,
)


class CategoryViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]
    serializer_class = CategorySerializer
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at"]

    def get_queryset(self):
        return Category.objects.annotate(
            food_count=Count("foods", distinct=True),
            available_food_count=Count(
                "foods",
                filter=Q(foods__is_available=True),
                distinct=True,
            ),
        ).order_by("name")


class FoodItemViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]
    serializer_class = FoodItemSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_class = FoodItemFilter
    search_fields = ["name", "description", "category__name"]
    ordering_fields = ["name", "price", "preparation_time", "created_at"]

    def get_queryset(self):
        qs = FoodItem.objects.select_related("category").all()
        user = self.request.user
        is_privileged = bool(
            user
            and user.is_authenticated
            and (user.is_admin_role or user.is_staff_role)
        )
        if not is_privileged:
            qs = qs.filter(is_available=True)
        return qs

    @action(
        detail=False,
        methods=["post"],
        url_path="bulk-delete",
        permission_classes=[IsAdminRole],
    )
    def bulk_delete(self, request):
        """Atomically delete many menu items in one request (all-or-nothing)."""
        serializer = BulkDeleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]

        with transaction.atomic():
            foods = FoodItem.objects.filter(id__in=ids)
            found_ids = sorted(foods.values_list("id", flat=True))
            foods.delete()

        return Response(
            {
                "deleted": len(found_ids),
                "deleted_ids": found_ids,
                "not_found_ids": sorted(set(ids) - set(found_ids)),
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path="bulk-availability",
        permission_classes=[IsAdminRole],
    )
    def bulk_availability(self, request):
        """Atomically enable or disable availability for many menu items in one request."""
        serializer = BulkFoodAvailabilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]
        is_available = serializer.validated_data["is_available"]

        with transaction.atomic():
            foods = FoodItem.objects.filter(id__in=ids)
            found_ids = sorted(foods.values_list("id", flat=True))
            foods.update(is_available=is_available, updated_at=timezone.now())

        return Response(
            {
                "updated": len(found_ids),
                "updated_ids": found_ids,
                "not_found_ids": sorted(set(ids) - set(found_ids)),
                "is_available": is_available,
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=True,
        methods=["patch"],
        url_path="availability",
        permission_classes=[IsAdminRole],
    )
    def availability(self, request, pk=None):
        food = self.get_object()
        if "is_available" in request.data:
            raw_val = request.data["is_available"]
            if isinstance(raw_val, str):
                food.is_available = raw_val.lower() in ("true", "1", "yes")
            else:
                food.is_available = bool(raw_val)
        else:
            food.is_available = not food.is_available
        food.save(update_fields=["is_available", "updated_at"])
        serializer = self.get_serializer(food)
        return Response(serializer.data, status=status.HTTP_200_OK)
