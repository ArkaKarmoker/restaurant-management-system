import re
from decimal import Decimal

from rest_framework import serializers

from .models import Category, FoodItem

RESTRICTED_MEATS_PATTERN = re.compile(
    r"\b(beef|pork|bacon|ham|wagyu|veal|prosciutto|pepperoni|salami|lard)\b",
    re.IGNORECASE,
)


def strip_html_for_validation(value: str) -> str:
    # Collapse inline tags without spaces first so split words like be<b>ef</b> are still caught
    no_inline = re.sub(r"</?(?:b|strong|i|em|u|span)[^>]*>", "", value or "", flags=re.IGNORECASE)
    return re.sub(r"<[^>]+>", " ", no_inline)


def validate_permitted_meat(value: str) -> str:
    plain_text = strip_html_for_validation(value)
    match = RESTRICTED_MEATS_PATTERN.search(plain_text)
    if match:
        raise serializers.ValidationError(
            f"'{match.group(0)}' is not permitted by restaurant menu policy. "
            "Beef and pork items are restricted; please use permitted meats such as chicken or mutton."
        )
    return value


class CategorySerializer(serializers.ModelSerializer):
    food_count = serializers.IntegerField(read_only=True, default=0)
    available_food_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = (
            "id",
            "name",
            "slug",
            "icon",
            "description",
            "food_count",
            "available_food_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "slug", "food_count", "available_food_count", "created_at", "updated_at")


class FoodItemSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = FoodItem
        fields = (
            "id",
            "name",
            "description",
            "image",
            "category",
            "category_name",
            "price",
            "is_available",
            "is_featured",
            "preparation_time",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "category_name", "created_at", "updated_at")

    def validate_name(self, value: str) -> str:
        return validate_permitted_meat(value)

    def validate_description(self, value: str) -> str:
        cleaned = re.sub(r"<script[\s\S]*?>[\s\S]*?</script>", "", value or "", flags=re.IGNORECASE)
        return validate_permitted_meat(cleaned)

    def validate_price(self, value: Decimal) -> Decimal:
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Food price must be greater than zero.")
        return value


class BulkDeleteSerializer(serializers.Serializer):
    MAX_ITEMS = 200

    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
        max_length=MAX_ITEMS,
    )

    def validate_ids(self, value):
        # De-duplicate while preserving order
        return list(dict.fromkeys(value))


class BulkFoodAvailabilitySerializer(BulkDeleteSerializer):
    is_available = serializers.BooleanField()


