import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

from menu.models import FoodItem
from tables.models import RestaurantTable


def generate_order_number() -> str:
    stamp = timezone.now().strftime("%Y%m%d")
    token = uuid.uuid4().hex[:6].upper()
    return f"ORD-{stamp}-{token}"


def generate_bill_number() -> str:
    stamp = timezone.now().strftime("%Y%m%d")
    token = uuid.uuid4().hex[:6].upper()
    return f"BILL-{stamp}-{token}"


class Cart(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="cart",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def subtotal(self) -> Decimal:
        total = sum(
            (item.subtotal for item in self.items.select_related("food_item").all()),
            Decimal("0.00"),
        )
        return total.quantize(Decimal("0.01"))

    @property
    def total_amount(self) -> Decimal:
        return self.subtotal

    @property
    def total_items(self) -> int:
        return sum(item.quantity for item in self.items.all())

    def __str__(self) -> str:
        return f"Cart ({self.user.username})"


class CartItem(models.Model):
    cart = models.ForeignKey(
        Cart,
        on_delete=models.CASCADE,
        related_name="items",
    )
    food_item = models.ForeignKey(
        FoodItem,
        on_delete=models.CASCADE,
        related_name="cart_items",
    )
    quantity = models.PositiveIntegerField(
        default=1,
        validators=[MinValueValidator(1)],
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["cart", "food_item"],
                name="unique_cart_food_item",
            )
        ]

    @property
    def subtotal(self) -> Decimal:
        return (self.food_item.price * self.quantity).quantize(Decimal("0.01"))

    def __str__(self) -> str:
        return f"{self.quantity} x {self.food_item.name}"


class Order(models.Model):
    class OrderStatus(models.TextChoices):
        PENDING = "Pending", "Pending"
        CONFIRMED = "Confirmed", "Confirmed"
        PREPARING = "Preparing", "Preparing"
        READY = "Ready", "Ready"
        COMPLETED = "Completed", "Completed"
        CANCELLED = "Cancelled", "Cancelled"

    class OrderType(models.TextChoices):
        DINE_IN = "Dine-In", "Dine-In"
        TAKEAWAY = "Takeaway", "Takeaway"
        DELIVERY = "Delivery", "Delivery"

    ACTIVE_STATUSES = (
        OrderStatus.PENDING,
        OrderStatus.CONFIRMED,
        OrderStatus.PREPARING,
        OrderStatus.READY,
    )

    order_number = models.CharField(
        max_length=32,
        unique=True,
        editable=False,
        db_index=True,
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="orders",
    )
    table = models.ForeignKey(
        RestaurantTable,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    order_type = models.CharField(
        max_length=20,
        choices=OrderType.choices,
        default=OrderType.DINE_IN,
    )
    notes = models.TextField(blank=True, default="")
    delivery_address = models.TextField(blank=True, default="")
    subtotal = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    status = models.CharField(
        max_length=20,
        choices=OrderStatus.choices,
        default=OrderStatus.PENDING,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.order_number:
            number = generate_order_number()
            while Order.objects.filter(order_number=number).exists():
                number = generate_order_number()
            self.order_number = number
        super().save(*args, **kwargs)

    def recalculate_totals(self) -> None:
        subtotal = sum(
            (item.subtotal for item in self.items.all()),
            Decimal("0.00"),
        ).quantize(Decimal("0.01"))
        self.subtotal = subtotal
        self.total_amount = subtotal
        self.save(update_fields=["subtotal", "total_amount", "updated_at"])

    def __str__(self) -> str:
        return f"{self.order_number} - {self.customer.username} ({self.status})"


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="items",
    )
    food_item = models.ForeignKey(
        FoodItem,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_items",
    )
    food_name = models.CharField(max_length=150)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        ordering = ["id"]

    @property
    def subtotal(self) -> Decimal:
        return (self.unit_price * self.quantity).quantize(Decimal("0.01"))

    def __str__(self) -> str:
        return f"{self.quantity} x {self.food_name} @ ${self.unit_price}"


class Payment(models.Model):
    class PaymentMethod(models.TextChoices):
        CASH = "Cash", "Cash"
        CARD = "Card", "Card"
        MOBILE_BANKING = "Mobile Banking", "Mobile Banking"

    class PaymentStatus(models.TextChoices):
        PENDING = "Pending", "Pending"
        PAID = "Paid", "Paid"

    order = models.OneToOneField(
        Order,
        on_delete=models.CASCADE,
        related_name="payment",
    )
    bill_number = models.CharField(
        max_length=32,
        unique=True,
        editable=False,
    )
    payment_method = models.CharField(
        max_length=25,
        choices=PaymentMethod.choices,
        default=PaymentMethod.CASH,
    )
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_index=True,
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    transaction_reference = models.CharField(max_length=80, blank=True, default="")
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.bill_number:
            bill_no = generate_bill_number()
            while Payment.objects.filter(bill_number=bill_no).exists():
                bill_no = generate_bill_number()
            self.bill_number = bill_no
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.bill_number} ({self.payment_method} - {self.payment_status})"
