from django.core.validators import MinValueValidator
from django.db import models


class RestaurantTable(models.Model):
    class TableStatus(models.TextChoices):
        AVAILABLE = "Available", "Available"
        RESERVED = "Reserved", "Reserved"
        OCCUPIED = "Occupied", "Occupied"

    table_number = models.CharField(max_length=20, unique=True)
    seating_capacity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    status = models.CharField(
        max_length=20,
        choices=TableStatus.choices,
        default=TableStatus.AVAILABLE,
        db_index=True,
    )
    location = models.CharField(max_length=100, blank=True, default="Main Dining")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["table_number"]

    def __str__(self) -> str:
        return f"Table {self.table_number} ({self.seating_capacity} seats - {self.status})"
