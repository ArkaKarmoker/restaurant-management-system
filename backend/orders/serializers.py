from rest_framework import serializers

from menu.models import FoodItem
from menu.serializers import FoodItemSerializer
from tables.models import RestaurantTable

from .models import Cart, CartItem, Order, OrderItem, Payment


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


class CartItemSerializer(serializers.ModelSerializer):
    food_item_detail = FoodItemSerializer(source="food_item", read_only=True)
    subtotal = _money_field()
    is_available = serializers.BooleanField(source="food_item.is_available", read_only=True)

    class Meta:
        model = CartItem
        fields = (
            "id",
            "food_item",
            "food_item_detail",
            "quantity",
            "subtotal",
            "is_available",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "food_item_detail", "subtotal", "is_available", "created_at", "updated_at")


class CartSerializer(serializers.ModelSerializer):
    items = CartItemSerializer(many=True, read_only=True)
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
            "subtotal",
            "total_amount",
            "has_unavailable_items",
            "updated_at",
        )

    def get_has_unavailable_items(self, obj: Cart) -> bool:
        return any(not item.food_item.is_available for item in obj.items.select_related("food_item").all())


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
    quantity = PositiveQuantityField(default=1)

    def validate(self, attrs):
        food = attrs.get("food_item") or attrs.get("food_item_id")
        if not food:
            raise serializers.ValidationError({"food_item": "A valid food_item ID is required."})
        if not food.is_available:
            raise serializers.ValidationError({"food_item": f"'{food.name}' is currently unavailable."})
        attrs["food_item"] = food
        return attrs


class CartItemUpdateSerializer(serializers.Serializer):
    quantity = PositiveQuantityField()


class OrderItemInputSerializer(serializers.Serializer):
    food_item = serializers.PrimaryKeyRelatedField(queryset=FoodItem.objects.all())
    quantity = PositiveQuantityField(error_message="Order quantities must be greater than zero.")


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
            "quantity",
            "unit_price",
            "subtotal",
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
