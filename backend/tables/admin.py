from django.contrib import admin

from .models import RestaurantTable


@admin.register(RestaurantTable)
class RestaurantTableAdmin(admin.ModelAdmin):
    list_display = ("table_number", "seating_capacity", "status", "location", "updated_at")
    list_filter = ("status", "location")
    search_fields = ("table_number", "location")
    list_editable = ("status",)
