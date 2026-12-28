from django.contrib import admin

from .models import Category, FoodAddOn, FoodItem, FoodReview, FoodVariation


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "created_at")
    search_fields = ("name", "description")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(FoodAddOn)
class FoodAddOnAdmin(admin.ModelAdmin):
    list_display = ("name", "price", "is_available", "created_at")
    list_filter = ("is_available",)
    search_fields = ("name",)


@admin.register(FoodItem)
class FoodItemAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "price", "is_available", "is_featured", "preparation_time")
    list_filter = ("category", "is_available", "is_featured")
    search_fields = ("name", "description")
    list_editable = ("is_available", "is_featured", "price")


@admin.register(FoodVariation)
class FoodVariationAdmin(admin.ModelAdmin):
    list_display = ("food_item", "name", "price", "is_default", "is_available", "display_order")
    list_filter = ("is_available", "is_default")
    search_fields = ("food_item__name", "name")


@admin.register(FoodReview)
class FoodReviewAdmin(admin.ModelAdmin):
    list_display = ("food_item", "user", "rating", "is_verified_purchase", "is_approved", "created_at")
    list_filter = ("rating", "is_verified_purchase", "is_approved")
    search_fields = ("food_item__name", "user__username", "title", "comment")
    list_editable = ("is_approved",)
