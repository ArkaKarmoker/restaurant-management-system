from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import IsAdminOrReadOnly, IsAdminOrStaffRole
from config.demo_mode import CORE_DEMO_TABLE_NUMBERS, is_demo_mode, raise_demo_blocked

from .models import RestaurantTable
from .serializers import RestaurantTableSerializer, TableStatusSerializer


class RestaurantTableViewSet(viewsets.ModelViewSet):
    queryset = RestaurantTable.objects.all().order_by("table_number")
    serializer_class = RestaurantTableSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["status", "location"]
    search_fields = ["table_number", "location"]
    ordering_fields = ["table_number", "seating_capacity", "status"]

    def perform_update(self, serializer):
        instance = self.get_object()
        if is_demo_mode() and instance.table_number in CORE_DEMO_TABLE_NUMBERS:
            new_num = serializer.validated_data.get("table_number", instance.table_number)
            if new_num != instance.table_number:
                raise_demo_blocked(
                    f"Renaming core dining table '{instance.table_number}' is disabled"
                )
        serializer.save()

    def perform_destroy(self, instance):
        if is_demo_mode() and instance.table_number in CORE_DEMO_TABLE_NUMBERS:
            raise_demo_blocked(
                f"Deleting core dining table '{instance.table_number}' is disabled. Create a new table to test deletion"
            )
        instance.delete()

    @action(
        detail=True,
        methods=["patch"],
        url_path="status",
        permission_classes=[IsAdminOrStaffRole],
    )
    def update_status(self, request, pk=None):
        table = self.get_object()
        serializer = TableStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        table.status = serializer.validated_data["status"]
        table.save(update_fields=["status", "updated_at"])
        return Response(RestaurantTableSerializer(table).data, status=status.HTTP_200_OK)
