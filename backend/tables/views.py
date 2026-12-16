from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import IsAdminOrReadOnly, IsAdminOrStaffRole

from .models import RestaurantTable
from .serializers import RestaurantTableSerializer, TableStatusSerializer


class RestaurantTableViewSet(viewsets.ModelViewSet):
    queryset = RestaurantTable.objects.all().order_by("table_number")
    serializer_class = RestaurantTableSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["status", "location"]
    search_fields = ["table_number", "location"]
    ordering_fields = ["table_number", "seating_capacity", "status"]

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
