import json
import re
from decimal import Decimal, InvalidOperation

from django.db import transaction
from rest_framework import serializers

from config.cache_utils import bump_menu_cache

from .models import Category, FoodAddOn, FoodItem, FoodReview, FoodVariation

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
    parent_name = serializers.CharField(source="parent.name", read_only=True, default=None)
    subcategories_count = serializers.IntegerField(read_only=True, default=0)
    food_count = serializers.IntegerField(read_only=True, default=0)
    available_food_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = (
            "id",
            "name",
            "slug",
            "parent",
            "parent_name",
            "subcategories_count",
            "icon",
            "description",
            "food_count",
            "available_food_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "slug",
            "parent_name",
            "subcategories_count",
            "food_count",
            "available_food_count",
            "created_at",
            "updated_at",
        )

    def validate_parent(self, parent_obj):
        if parent_obj is None:
            return None
        instance = self.instance
        if instance is not None:
            if parent_obj.pk == instance.pk:
                raise serializers.ValidationError("A category cannot be its own parent.")
            # Walk ancestors via DFS/chain to prevent circular hierarchies
            visited = {instance.pk}
            cursor = parent_obj
            while cursor is not None:
                if cursor.pk in visited:
                    raise serializers.ValidationError("Circular category hierarchy is not allowed.")
                visited.add(cursor.pk)
                cursor = cursor.parent
        return parent_obj


class FoodAddOnSerializer(serializers.ModelSerializer):
    food_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = FoodAddOn
        fields = (
            "id",
            "name",
            "price",
            "is_available",
            "food_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "food_count", "created_at", "updated_at")

    def validate_name(self, value: str) -> str:
        return validate_permitted_meat(value.strip())

    def validate_price(self, value: Decimal) -> Decimal:
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Add-on price cannot be negative.")
        return value


class NullableStockField(serializers.IntegerField):
    """Accepts null, empty string (from multipart FormData), or non-negative integer."""

    def to_internal_value(self, data):
        if data is None or data == "" or str(data).lower() == "null":
            return None
        return super().to_internal_value(data)


class NullableDateTimeField(serializers.DateTimeField):
    """Accepts null or empty string (from multipart FormData) for optional schedule fields."""

    def to_internal_value(self, value):
        if value is None or value == "" or str(value).lower() == "null":
            return None
        return super().to_internal_value(value)


class DiscountValueField(serializers.DecimalField):
    """Accepts null or empty string as 0.00 for multipart FormData convenience."""

    def to_internal_value(self, data):
        if data is None or data == "" or str(data).lower() == "null":
            return Decimal("0.00")
        return super().to_internal_value(data)


class FoodVariationSerializer(serializers.ModelSerializer):
    effective_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    has_discount = serializers.BooleanField(read_only=True)
    discount_percentage = serializers.IntegerField(read_only=True)

    class Meta:
        model = FoodVariation
        fields = (
            "id",
            "name",
            "price",
            "sale_price",
            "effective_price",
            "has_discount",
            "discount_percentage",
            "is_default",
            "is_available",
            "display_order",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "effective_price",
            "has_discount",
            "discount_percentage",
            "created_at",
            "updated_at",
        )

    def validate_name(self, value: str) -> str:
        cleaned = validate_permitted_meat((value or "").strip())
        if not cleaned:
            raise serializers.ValidationError("Variation name cannot be empty.")
        return cleaned

    def validate_price(self, value: Decimal) -> Decimal:
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Variation price must be greater than zero.")
        return value

    def validate(self, attrs):
        price = attrs.get("price", self.instance.price if self.instance else None)
        sale_price = attrs.get("sale_price", self.instance.sale_price if self.instance else None)
        if sale_price is not None:
            if sale_price <= Decimal("0.00"):
                raise serializers.ValidationError(
                    {"sale_price": "Variation sale price must be greater than zero."}
                )
            if price is not None and sale_price >= price:
                raise serializers.ValidationError(
                    {"sale_price": "Variation sale price must be lower than its regular price."}
                )
        return attrs


class FoodItemSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    discount_value = DiscountValueField(
        max_digits=10,
        decimal_places=2,
        required=False,
        default=Decimal("0.00"),
        min_value=Decimal("0.00"),
    )
    discount_starts_at = NullableDateTimeField(required=False, allow_null=True, default=None)
    discount_ends_at = NullableDateTimeField(required=False, allow_null=True, default=None)
    effective_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        read_only=True,
    )
    is_dish_discount_active = serializers.SerializerMethodField()
    has_active_discount = serializers.SerializerMethodField()
    max_discount_percentage = serializers.SerializerMethodField()
    discount_badge = serializers.SerializerMethodField()
    stock_quantity = NullableStockField(
        required=False,
        allow_null=True,
        min_value=0,
        default=None,
    )
    track_stock = serializers.BooleanField(read_only=True)
    is_out_of_stock = serializers.BooleanField(read_only=True)
    is_low_stock = serializers.BooleanField(read_only=True)
    average_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    addons = FoodAddOnSerializer(many=True, read_only=True)
    addon_ids = serializers.PrimaryKeyRelatedField(
        queryset=FoodAddOn.objects.all(),
        many=True,
        write_only=True,
        required=False,
        source="addons",
    )
    addon_ids_json = serializers.CharField(write_only=True, required=False, allow_blank=True)
    variations = FoodVariationSerializer(many=True, read_only=True)
    variations_input = serializers.ListField(
        child=serializers.DictField(),
        write_only=True,
        required=False,
    )
    variations_json = serializers.CharField(write_only=True, required=False, allow_blank=True)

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
            "discount_type",
            "discount_value",
            "discount_starts_at",
            "discount_ends_at",
            "effective_price",
            "is_dish_discount_active",
            "has_active_discount",
            "max_discount_percentage",
            "discount_badge",
            "is_available",
            "stock_quantity",
            "track_stock",
            "is_out_of_stock",
            "is_low_stock",
            "is_featured",
            "preparation_time",
            "average_rating",
            "review_count",
            "addons",
            "addon_ids",
            "addon_ids_json",
            "variations",
            "variations_input",
            "variations_json",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "category_name",
            "effective_price",
            "is_dish_discount_active",
            "has_active_discount",
            "max_discount_percentage",
            "discount_badge",
            "track_stock",
            "is_out_of_stock",
            "is_low_stock",
            "average_rating",
            "review_count",
            "addons",
            "variations",
            "created_at",
            "updated_at",
        )

    def _get_cached_discount_summary(self, obj: FoodItem) -> tuple[bool, int, str]:
        cache_attr = "_cached_discount_summary"
        cached = getattr(obj, cache_attr, None)
        if cached is None:
            cached = obj.get_discount_summary()
            setattr(obj, cache_attr, cached)
        return cached

    def get_is_dish_discount_active(self, obj: FoodItem) -> bool:
        return obj.is_dish_discount_active()

    def get_has_active_discount(self, obj: FoodItem) -> bool:
        return self._get_cached_discount_summary(obj)[0]

    def get_max_discount_percentage(self, obj: FoodItem) -> int:
        return self._get_cached_discount_summary(obj)[1]

    def get_discount_badge(self, obj: FoodItem) -> str:
        return self._get_cached_discount_summary(obj)[2]

    def get_review_count(self, obj: FoodItem) -> int:
        annotated = getattr(obj, "review_count", None)
        if annotated is not None:
            return int(annotated)
        return obj.reviews.filter(is_approved=True).count()

    def get_average_rating(self, obj: FoodItem) -> float | None:
        count = self.get_review_count(obj)
        if count <= 0:
            return None
        annotated = getattr(obj, "average_rating", None)
        if annotated is not None:
            return round(float(annotated), 1)
        from django.db.models import Avg

        avg = obj.reviews.filter(is_approved=True).aggregate(avg=Avg("rating"))["avg"]
        return round(float(avg), 1) if avg is not None else None

    def _normalize_variations(self, raw_list: list) -> list[dict]:
        normalized: list[dict] = []
        seen_names: set[str] = set()
        for idx, entry in enumerate(raw_list):
            if not isinstance(entry, dict):
                raise serializers.ValidationError(
                    {"variations": "Each variation must be an object with name and price."}
                )
            raw_name = validate_permitted_meat(str(entry.get("name") or "").strip())
            if not raw_name:
                raise serializers.ValidationError(
                    {"variations": "Every variation must have a non-empty name."}
                )
            if len(raw_name) > 80:
                raise serializers.ValidationError(
                    {"variations": f"Variation name '{raw_name[:30]}...' cannot exceed 80 characters."}
                )
            name_key = raw_name.lower()
            if name_key in seen_names:
                raise serializers.ValidationError(
                    {"variations": f"Duplicate variation name '{raw_name}' is not allowed on the same dish."}
                )
            seen_names.add(name_key)

            try:
                price = Decimal(str(entry.get("price", ""))).quantize(Decimal("0.01"))
            except (InvalidOperation, ValueError, TypeError) as exc:
                raise serializers.ValidationError(
                    {"variations": f"Invalid price for variation '{raw_name}'."}
                ) from exc
            if price <= Decimal("0.00"):
                raise serializers.ValidationError(
                    {"variations": f"Price for variation '{raw_name}' must be greater than zero."}
                )

            raw_sale = entry.get("sale_price")
            sale_price: Decimal | None = None
            if raw_sale not in (None, "", "null"):
                try:
                    sale_price = Decimal(str(raw_sale)).quantize(Decimal("0.01"))
                except (InvalidOperation, ValueError, TypeError) as exc:
                    raise serializers.ValidationError(
                        {"variations": f"Invalid sale price for variation '{raw_name}'."}
                    ) from exc
                if sale_price <= Decimal("0.00"):
                    raise serializers.ValidationError(
                        {"variations": f"Sale price for variation '{raw_name}' must be greater than zero."}
                    )
                if sale_price >= price:
                    raise serializers.ValidationError(
                        {
                            "variations": (
                                f"Sale price for variation '{raw_name}' must be lower than "
                                f"its regular price ({price})."
                            )
                        }
                    )

            raw_id = entry.get("id")
            var_id = int(raw_id) if raw_id not in (None, "") else None
            raw_order = entry.get("display_order")
            display_order = int(raw_order) if raw_order not in (None, "") else idx
            is_available = bool(entry.get("is_available", True))
            is_default = bool(entry.get("is_default", False))
            normalized.append(
                {
                    "id": var_id,
                    "name": raw_name,
                    "price": price,
                    "sale_price": sale_price,
                    "is_default": is_default,
                    "is_available": is_available,
                    "display_order": max(0, display_order),
                }
            )

        # Enforce exactly one default variation when variations are present
        if normalized:
            default_seen = False
            for item in normalized:
                if item["is_default"] and item["is_available"] and not default_seen:
                    default_seen = True
                else:
                    item["is_default"] = False
            if not default_seen:
                first_avail = next((x for x in normalized if x["is_available"]), normalized[0])
                first_avail["is_default"] = True

        return normalized

    def _sync_variations(self, food: FoodItem, variations_data: list[dict]) -> None:
        existing_by_id = {v.id: v for v in food.variations.all()}
        existing_by_name = {v.name.lower(): v for v in food.variations.all()}
        kept_ids: set[int] = set()

        for spec in variations_data:
            target = None
            if spec["id"] and spec["id"] in existing_by_id:
                target = existing_by_id[spec["id"]]
            elif spec["name"].lower() in existing_by_name:
                target = existing_by_name[spec["name"].lower()]

            if target is not None:
                target.name = spec["name"]
                target.price = spec["price"]
                target.sale_price = spec["sale_price"]
                target.is_default = spec["is_default"]
                target.is_available = spec["is_available"]
                target.display_order = spec["display_order"]
                target.save()
                kept_ids.add(target.id)
            else:
                created = FoodVariation.objects.create(
                    food_item=food,
                    name=spec["name"],
                    price=spec["price"],
                    sale_price=spec["sale_price"],
                    is_default=spec["is_default"],
                    is_available=spec["is_available"],
                    display_order=spec["display_order"],
                )
                kept_ids.add(created.id)

        food.variations.exclude(id__in=kept_ids).delete()
        if hasattr(food, "_prefetched_objects_cache"):
            food._prefetched_objects_cache.pop("variations", None)
        if hasattr(food, "_cached_discount_summary"):
            delattr(food, "_cached_discount_summary")
        bump_menu_cache()

    def validate(self, attrs):
        raw_json = attrs.pop("addon_ids_json", None)
        if raw_json is not None and raw_json != "":
            try:
                parsed = json.loads(raw_json)
                if not isinstance(parsed, list):
                    raise ValueError("addon_ids_json must be a JSON array.")
                ids = [int(x) for x in parsed]
            except (ValueError, TypeError) as exc:
                raise serializers.ValidationError(
                    {"addon_ids_json": "Invalid add-on IDs payload."}
                ) from exc
            addons = list(FoodAddOn.objects.filter(id__in=ids))
            if len(addons) != len(set(ids)):
                raise serializers.ValidationError(
                    {"addon_ids_json": "One or more selected add-ons do not exist."}
                )
            attrs["addons"] = addons

        raw_var_json = attrs.pop("variations_json", None)
        raw_var_list = attrs.pop("variations_input", None)
        if raw_var_json is not None and raw_var_json != "":
            try:
                parsed_vars = json.loads(raw_var_json)
                if not isinstance(parsed_vars, list):
                    raise ValueError("variations_json must be a JSON array.")
            except (ValueError, TypeError) as exc:
                raise serializers.ValidationError(
                    {"variations_json": "Invalid variations JSON payload."}
                ) from exc
            attrs["_variations_sync"] = self._normalize_variations(parsed_vars)
        elif raw_var_list is not None:
            attrs["_variations_sync"] = self._normalize_variations(raw_var_list)

        # Validate hybrid dish-level discount rules
        dtype = attrs.get(
            "discount_type",
            self.instance.discount_type if self.instance else FoodItem.DiscountType.NONE,
        )
        dval = attrs.get(
            "discount_value",
            self.instance.discount_value if self.instance else Decimal("0.00"),
        )
        base_price = attrs.get(
            "price",
            self.instance.price if self.instance else Decimal("0.00"),
        )
        starts_at = attrs.get(
            "discount_starts_at",
            self.instance.discount_starts_at if self.instance else None,
        )
        ends_at = attrs.get(
            "discount_ends_at",
            self.instance.discount_ends_at if self.instance else None,
        )

        if starts_at and ends_at and ends_at <= starts_at:
            raise serializers.ValidationError(
                {"discount_ends_at": "Discount end time must be after the start time."}
            )

        if dtype == FoodItem.DiscountType.NONE:
            attrs["discount_value"] = Decimal("0.00")
        elif dtype == FoodItem.DiscountType.PERCENTAGE:
            if dval <= Decimal("0.00") or dval >= Decimal("100.00"):
                raise serializers.ValidationError(
                    {
                        "discount_value": (
                            "Percentage discount must be greater than 0% and less than 100%."
                        )
                    }
                )
        elif dtype == FoodItem.DiscountType.FIXED:
            if dval <= Decimal("0.00"):
                raise serializers.ValidationError(
                    {"discount_value": "Fixed discount amount must be greater than zero."}
                )
            # Determine lowest regular price that will inherit this fixed discount
            if "_variations_sync" in attrs:
                inheriting_prices = [
                    v["price"]
                    for v in attrs["_variations_sync"]
                    if v.get("sale_price") is None
                ]
                min_target_price = min(inheriting_prices) if inheriting_prices else base_price
            elif self.instance is not None and self.instance.variations.exists():
                inheriting_prices = [
                    v.price
                    for v in self.instance.variations.all()
                    if v.sale_price is None
                ]
                min_target_price = min(inheriting_prices) if inheriting_prices else base_price
            else:
                min_target_price = base_price
            if min_target_price > Decimal("0.00") and dval >= min_target_price:
                raise serializers.ValidationError(
                    {
                        "discount_value": (
                            f"Fixed discount ({dval}) must be less than the lowest applicable "
                            f"regular price ({min_target_price})."
                        )
                    }
                )

        return attrs

    def create(self, validated_data):
        variations_sync = validated_data.pop("_variations_sync", None)
        with transaction.atomic():
            food = super().create(validated_data)
            if variations_sync is not None:
                self._sync_variations(food, variations_sync)
        return food

    def update(self, instance, validated_data):
        variations_sync = validated_data.pop("_variations_sync", None)
        with transaction.atomic():
            food = super().update(instance, validated_data)
            if variations_sync is not None:
                self._sync_variations(food, variations_sync)
        return food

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


def _sanitize_plain_text(value: str) -> str:
    cleaned = re.sub(r"<script[\s\S]*?>[\s\S]*?</script>", "", value or "", flags=re.IGNORECASE)
    cleaned = re.sub(r"<[^>]+>", "", cleaned)
    return cleaned.strip()


class FoodReviewSerializer(serializers.ModelSerializer):
    food_name = serializers.CharField(source="food_item.name", read_only=True)
    food_image = serializers.SerializerMethodField()
    user_name = serializers.SerializerMethodField()
    user_username = serializers.CharField(source="user.username", read_only=True)
    helpful_count = serializers.SerializerMethodField()
    is_helpful = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = FoodReview
        fields = (
            "id",
            "food_item",
            "food_name",
            "food_image",
            "user",
            "user_name",
            "user_username",
            "rating",
            "title",
            "comment",
            "is_verified_purchase",
            "is_approved",
            "admin_reply",
            "admin_replied_at",
            "helpful_count",
            "is_helpful",
            "is_owner",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "food_item",
            "food_name",
            "food_image",
            "user",
            "user_name",
            "user_username",
            "is_verified_purchase",
            "admin_replied_at",
            "helpful_count",
            "is_helpful",
            "is_owner",
            "created_at",
            "updated_at",
        )

    def get_food_image(self, obj: FoodReview) -> str | None:
        if not obj.food_item or not obj.food_item.image:
            return None
        request = self.context.get("request")
        url = obj.food_item.image.url
        return request.build_absolute_uri(url) if request else url

    def get_user_name(self, obj: FoodReview) -> str:
        full = f"{obj.user.first_name} {obj.user.last_name}".strip()
        return full or obj.user.username

    def get_helpful_count(self, obj: FoodReview) -> int:
        annotated = getattr(obj, "helpful_count", None)
        if annotated is not None:
            return int(annotated)
        return obj.helpful_voters.count()

    def get_is_helpful(self, obj: FoodReview) -> bool:
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return False
        prefetched = self.context.get("helpful_review_ids")
        if prefetched is not None:
            return obj.id in prefetched
        return obj.helpful_voters.filter(pk=user.pk).exists()

    def get_is_owner(self, obj: FoodReview) -> bool:
        request = self.context.get("request")
        user = getattr(request, "user", None)
        return bool(user and user.is_authenticated and obj.user_id == user.id)


class FoodReviewWriteSerializer(serializers.ModelSerializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    title = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    comment = serializers.CharField(max_length=2000, required=True)

    class Meta:
        model = FoodReview
        fields = ("rating", "title", "comment")

    def validate_title(self, value: str) -> str:
        return _sanitize_plain_text(value)[:120]

    def validate_comment(self, value: str) -> str:
        cleaned = _sanitize_plain_text(value)
        if len(cleaned) < 5:
            raise serializers.ValidationError(
                "Please write at least 5 characters in your review comment."
            )
        return cleaned


class AdminFoodReviewModerationSerializer(serializers.ModelSerializer):
    rating = serializers.IntegerField(min_value=1, max_value=5, required=False)
    title = serializers.CharField(max_length=120, required=False, allow_blank=True)
    comment = serializers.CharField(max_length=2000, required=False)
    is_approved = serializers.BooleanField(required=False)
    admin_reply = serializers.CharField(max_length=1500, required=False, allow_blank=True)

    class Meta:
        model = FoodReview
        fields = ("rating", "title", "comment", "is_approved", "admin_reply")

    def validate_title(self, value: str) -> str:
        return _sanitize_plain_text(value)[:120]

    def validate_comment(self, value: str) -> str:
        cleaned = _sanitize_plain_text(value)
        if len(cleaned) < 5:
            raise serializers.ValidationError(
                "Review comment must be at least 5 characters."
            )
        return cleaned

    def validate_admin_reply(self, value: str) -> str:
        return _sanitize_plain_text(value)[:1500]


