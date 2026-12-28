from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import serializers

from config.demo_mode import get_demo_reset_interval_hours, is_demo_mode
from menu.models import FoodAddOn, FoodItem, FoodVariation
from menu.serializers import FoodAddOnSerializer, FoodItemSerializer, FoodVariationSerializer
from tables.models import RestaurantTable

from .models import (
    Cart,
    CartItem,
    Coupon,
    Order,
    OrderItem,
    Payment,
    PaymentMethodConfig,
    RestaurantSettings,
)

User = get_user_model()


def _money_field() -> serializers.DecimalField:
    return serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)


def _format_user_display_name(user) -> str:
    full = f"{user.first_name} {user.last_name}".strip()
    return full or user.username


class PositiveQuantityField(serializers.IntegerField):
    """Integer field enforcing positive quantities (>= 1) with clear validation copy."""

    def __init__(self, *, error_message: str = "Quantity must be greater than zero.", **kwargs):
        error_messages = {
            **kwargs.pop("error_messages", {}),
            "min_value": error_message,
        }
        super().__init__(min_value=1, error_messages=error_messages, **kwargs)


def resolve_variation_for_food(
    food: FoodItem,
    variation_id: int | None = None,
) -> FoodVariation | None:
    """
    Resolve and validate a dish's variation cleanly:
    - If variation_id is supplied, it must belong to this dish and be available.
    - If variation_id is omitted and the dish defines variations, auto-select the default
      available variation (or first available) so quick-add and legacy API clients work seamlessly.
    - If the dish defines variations and none are available, raise a ValidationError.
    """
    all_variations = list(food.variations.all())
    if variation_id is not None:
        match = next(
            (v for v in all_variations if v.id == variation_id and v.is_available),
            None,
        )
        if match is None:
            raise serializers.ValidationError(
                {
                    "variation_id": (
                        f"Selected variation is invalid or unavailable for '{food.name}'."
                    )
                }
            )
        return match

    if not all_variations:
        return None

    available = [v for v in all_variations if v.is_available]
    if not available:
        raise serializers.ValidationError(
            {"variation_id": f"No sizes or variations are currently available for '{food.name}'."}
        )
    return next((v for v in available if v.is_default), available[0])


class CartItemSerializer(serializers.ModelSerializer):
    food_item_detail = FoodItemSerializer(source="food_item", read_only=True)
    selected_variation = FoodVariationSerializer(source="variation", read_only=True)
    selected_addons = FoodAddOnSerializer(source="addons", many=True, read_only=True)
    original_unit_price = _money_field()
    unit_price = _money_field()
    item_discount_amount = _money_field()
    discount_label = serializers.CharField(read_only=True)
    subtotal = _money_field()
    is_available = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = (
            "id",
            "food_item",
            "food_item_detail",
            "variation",
            "selected_variation",
            "selected_addons",
            "quantity",
            "original_unit_price",
            "unit_price",
            "item_discount_amount",
            "discount_label",
            "subtotal",
            "is_available",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "food_item_detail",
            "selected_variation",
            "selected_addons",
            "original_unit_price",
            "unit_price",
            "item_discount_amount",
            "discount_label",
            "subtotal",
            "is_available",
            "created_at",
            "updated_at",
        )

    def get_is_available(self, obj: CartItem) -> bool:
        food = obj.food_item
        if not food.is_available or food.is_out_of_stock:
            return False
        if obj.variation_id and (not obj.variation or not obj.variation.is_available):
            return False
        if food.stock_quantity is not None and food.stock_quantity < obj.quantity:
            return False
        return True


class CartSerializer(serializers.ModelSerializer):
    items = CartItemSerializer(many=True, read_only=True)
    original_subtotal = _money_field()
    item_discount_total = _money_field()
    subtotal = _money_field()
    total_amount = _money_field()
    total_items = serializers.IntegerField(read_only=True)
    has_unavailable_items = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = (
            "id",
            "items",
            "total_items",
            "original_subtotal",
            "item_discount_total",
            "subtotal",
            "total_amount",
            "has_unavailable_items",
            "updated_at",
        )

    def get_has_unavailable_items(self, obj: Cart) -> bool:
        for item in obj.items.select_related("food_item", "variation").all():
            food = item.food_item
            if not food.is_available or food.is_out_of_stock:
                return True
            if item.variation_id and (not item.variation or not item.variation.is_available):
                return True
            if food.stock_quantity is not None and food.stock_quantity < item.quantity:
                return True
        return False


class CartItemAddSerializer(serializers.Serializer):
    food_item = serializers.PrimaryKeyRelatedField(
        queryset=FoodItem.objects.all(),
        required=False,
    )
    food_item_id = serializers.PrimaryKeyRelatedField(
        queryset=FoodItem.objects.all(),
        required=False,
        write_only=True,
    )
    variation_id = serializers.IntegerField(
        min_value=1,
        required=False,
        allow_null=True,
        default=None,
    )
    quantity = PositiveQuantityField(default=1)
    addon_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
    )

    def validate(self, attrs):
        food = attrs.get("food_item") or attrs.get("food_item_id")
        if not food:
            raise serializers.ValidationError({"food_item": "A valid food_item ID is required."})
        if not food.is_available:
            raise serializers.ValidationError({"food_item": f"'{food.name}' is currently unavailable."})
        if food.stock_quantity is not None:
            if food.stock_quantity <= 0:
                raise serializers.ValidationError({"food_item": f"'{food.name}' is currently out of stock."})
            if attrs["quantity"] > food.stock_quantity:
                raise serializers.ValidationError(
                    {"quantity": f"Only {food.stock_quantity} left in stock for '{food.name}'."}
                )

        attrs["variation"] = resolve_variation_for_food(food, attrs.get("variation_id"))

        raw_addon_ids = sorted(set(attrs.get("addon_ids") or []))
        if raw_addon_ids:
            addons = list(
                food.addons.filter(
                    id__in=raw_addon_ids,
                    is_available=True,
                )
            )
            if len(addons) != len(raw_addon_ids):
                raise serializers.ValidationError(
                    {"addon_ids": "One or more selected add-ons are invalid or unavailable for this dish."}
                )
            attrs["addons"] = addons
        else:
            attrs["addons"] = []
        attrs["food_item"] = food
        return attrs


class CartItemUpdateSerializer(serializers.Serializer):
    quantity = PositiveQuantityField()


class OrderItemInputSerializer(serializers.Serializer):
    food_item = serializers.PrimaryKeyRelatedField(queryset=FoodItem.objects.all())
    variation_id = serializers.IntegerField(
        min_value=1,
        required=False,
        allow_null=True,
        default=None,
    )
    quantity = PositiveQuantityField(error_message="Order quantities must be greater than zero.")
    addon_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
    )


class OrderItemSerializer(serializers.ModelSerializer):
    subtotal = _money_field()
    food_image = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "food_item",
            "food_name",
            "food_image",
            "variation_name",
            "variation_price",
            "quantity",
            "original_unit_price",
            "unit_price",
            "item_discount_amount",
            "discount_label",
            "subtotal",
            "addons_snapshot",
        )

    def get_food_image(self, obj: OrderItem):
        if obj.food_item and obj.food_item.image:
            request = self.context.get("request")
            url = obj.food_item.image.url
            return request.build_absolute_uri(url) if request else url
        return None


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    order_status = serializers.CharField(source="order.status", read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_username = serializers.CharField(source="order.customer.username", read_only=True)

    class Meta:
        model = Payment
        fields = (
            "id",
            "bill_number",
            "order",
            "order_number",
            "order_status",
            "customer_name",
            "customer_username",
            "payment_method",
            "payment_status",
            "amount",
            "transaction_reference",
            "gateway_provider",
            "gateway_payment_id",
            "paid_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "bill_number",
            "order",
            "order_number",
            "order_status",
            "customer_name",
            "customer_username",
            "amount",
            "gateway_provider",
            "gateway_payment_id",
            "paid_at",
            "created_at",
            "updated_at",
        )

    def get_customer_name(self, obj: Payment) -> str:
        return _format_user_display_name(obj.order.customer)


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    payment = PaymentSerializer(read_only=True)
    customer_username = serializers.CharField(source="customer.username", read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.CharField(source="customer.email", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    table_number = serializers.CharField(source="table.table_number", read_only=True, default=None)
    item_discount_total = _money_field()

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "customer",
            "customer_username",
            "customer_name",
            "customer_email",
            "customer_phone",
            "table",
            "table_number",
            "order_type",
            "notes",
            "delivery_address",
            "subtotal",
            "item_discount_total",
            "coupon",
            "coupon_code",
            "discount_amount",
            "vat_percentage_snapshot",
            "vat_amount",
            "service_charge_amount",
            "delivery_fee_amount",
            "total_amount",
            "status",
            "items",
            "payment",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "order_number",
            "customer",
            "subtotal",
            "item_discount_total",
            "coupon",
            "coupon_code",
            "discount_amount",
            "vat_percentage_snapshot",
            "vat_amount",
            "service_charge_amount",
            "delivery_fee_amount",
            "total_amount",
            "status",
            "created_at",
            "updated_at",
        )

    def get_customer_name(self, obj: Order) -> str:
        return _format_user_display_name(obj.customer)


class OrderCreateSerializer(serializers.Serializer):
    items = OrderItemInputSerializer(many=True, required=False)
    table = serializers.PrimaryKeyRelatedField(
        queryset=RestaurantTable.objects.all(),
        required=False,
        allow_null=True,
    )
    order_type = serializers.ChoiceField(
        choices=Order.OrderType.choices,
        default=Order.OrderType.DINE_IN,
        required=False,
    )
    payment_method = serializers.ChoiceField(
        choices=Payment.PaymentMethod.choices,
        default=Payment.PaymentMethod.CASH,
        required=False,
    )
    pay_now = serializers.BooleanField(default=False, required=False)
    coupon_code = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    delivery_address = serializers.CharField(required=False, allow_blank=True, default="")


class PosOrderCreateSerializer(serializers.Serializer):
    items = OrderItemInputSerializer(many=True, allow_empty=False)
    customer_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    guest_name = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    guest_phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    table = serializers.PrimaryKeyRelatedField(
        queryset=RestaurantTable.objects.all(),
        required=False,
        allow_null=True,
    )
    order_type = serializers.ChoiceField(
        choices=Order.OrderType.choices,
        default=Order.OrderType.DINE_IN,
        required=False,
    )
    payment_method = serializers.ChoiceField(
        choices=Payment.PaymentMethod.choices,
        default=Payment.PaymentMethod.CASH,
        required=False,
    )
    pay_now = serializers.BooleanField(default=True, required=False)
    complete_immediately = serializers.BooleanField(default=False, required=False)
    discount_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0.00"),
        max_value=Decimal("50.00"),
        required=False,
        default=Decimal("0.00"),
    )
    cash_received = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
        required=False,
        allow_null=True,
        default=None,
    )
    coupon_code = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    delivery_address = serializers.CharField(required=False, allow_blank=True, default="")


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.OrderStatus.choices)


class BulkOrderStatusSerializer(serializers.Serializer):
    MAX_ITEMS = 200

    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        allow_empty=False,
        max_length=MAX_ITEMS,
    )
    status = serializers.ChoiceField(choices=Order.OrderStatus.choices)

    def validate_ids(self, value):
        return list(dict.fromkeys(value))


class OrderPaySerializer(serializers.Serializer):
    payment_method = serializers.ChoiceField(
        choices=Payment.PaymentMethod.choices,
        required=False,
    )
    mark_paid = serializers.BooleanField(default=True, required=False)


class PaymentInitiateSerializer(serializers.Serializer):
    order_id = serializers.IntegerField(min_value=1)
    provider = serializers.ChoiceField(choices=["stripe", "bkash"])


class PaymentVerifySerializer(serializers.Serializer):
    order_id = serializers.IntegerField(min_value=1)
    provider = serializers.ChoiceField(choices=["stripe", "bkash"])
    session_id = serializers.CharField(required=False, allow_blank=True, default="")
    payment_intent_id = serializers.CharField(required=False, allow_blank=True, default="")
    paymentID = serializers.CharField(required=False, allow_blank=True, default="")
    wallet_number = serializers.CharField(required=False, allow_blank=True, default="")


class PaymentMethodConfigSerializer(serializers.ModelSerializer):
    label = serializers.CharField(source="get_method_display", read_only=True)

    class Meta:
        model = PaymentMethodConfig
        fields = ("id", "method", "label", "is_active", "display_order", "updated_at")
        read_only_fields = ("id", "method", "label", "display_order", "updated_at")


class RestaurantSettingsSerializer(serializers.ModelSerializer):
    demo_mode = serializers.SerializerMethodField()
    demo_reset_interval_hours = serializers.SerializerMethodField()

    class Meta:
        model = RestaurantSettings
        fields = (
            "restaurant_name",
            "tagline",
            "phone",
            "email",
            "address",
            "currency_code",
            "currency_symbol",
            "auto_exchange_rate",
            "currency_exchange_rate",
            "exchange_rate_updated_at",
            "bin_number",
            "vat_percentage",
            "service_charge_percentage",
            "delivery_fee",
            "free_delivery_threshold",
            "receipt_footer",
            "demo_mode",
            "demo_reset_interval_hours",
            "updated_at",
        )
        read_only_fields = (
            "exchange_rate_updated_at",
            "demo_mode",
            "demo_reset_interval_hours",
            "updated_at",
        )

    def get_demo_mode(self, _obj) -> bool:
        return is_demo_mode()

    def get_demo_reset_interval_hours(self, _obj) -> int:
        return get_demo_reset_interval_hours()


class CouponSerializer(serializers.ModelSerializer):
    is_currently_valid = serializers.SerializerMethodField()

    class Meta:
        model = Coupon
        fields = (
            "id",
            "code",
            "description",
            "discount_type",
            "discount_value",
            "min_order_amount",
            "max_discount_amount",
            "usage_limit",
            "used_count",
            "valid_from",
            "valid_until",
            "is_active",
            "is_currently_valid",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "used_count", "is_currently_valid", "created_at", "updated_at")

    def validate_code(self, value: str) -> str:
        cleaned = (value or "").strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Coupon code cannot be empty.")
        qs = Coupon.objects.filter(code=cleaned)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(f"Coupon code '{cleaned}' already exists.")
        return cleaned

    def validate(self, attrs):
        dtype = attrs.get(
            "discount_type",
            self.instance.discount_type if self.instance else Coupon.DiscountType.PERCENTAGE,
        )
        dval = attrs.get(
            "discount_value",
            self.instance.discount_value if self.instance else Decimal("0.00"),
        )
        if dtype == Coupon.DiscountType.PERCENTAGE and dval > Decimal("100.00"):
            raise serializers.ValidationError(
                {"discount_value": "Percentage discount cannot exceed 100%."}
            )
        valid_from = attrs.get("valid_from", self.instance.valid_from if self.instance else None)
        valid_until = attrs.get("valid_until", self.instance.valid_until if self.instance else None)
        if valid_from and valid_until and valid_until <= valid_from:
            raise serializers.ValidationError(
                {"valid_until": "Expiration date must be after the start date."}
            )
        return attrs

    def get_is_currently_valid(self, obj: Coupon) -> bool:
        return obj.get_validation_error(obj.min_order_amount) is None


class CouponValidateSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)
    subtotal = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.00"),
    )
