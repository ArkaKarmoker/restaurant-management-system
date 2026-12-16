from rest_framework import serializers

from .models import RestaurantTable


class RestaurantTableSerializer(serializers.ModelSerializer):
    class Meta:
        model = RestaurantTable
        fields = (
            "id",
            "table_number",
            "seating_capacity",
            "status",
            "location",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_seating_capacity(self, value: int) -> int:
        if value < 1:
            raise serializers.ValidationError("Seating capacity must be at least 1.")
        return value


class TableStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=RestaurantTable.TableStatus.choices)
