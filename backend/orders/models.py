import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from config.cache_utils import (
    RESTAURANT_SETTINGS_CACHE_KEY,
    invalidate_settings_cache,
    safe_cache_get,
    safe_cache_set,
)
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
    def original_subtotal(self) -> Decimal:
        total = sum(
            (
                item.original_subtotal
                for item in self.items.select_related("food_item", "variation").all()
            ),
            Decimal("0.00"),
        )
        return total.quantize(Decimal("0.01"))

    @property
    def item_discount_total(self) -> Decimal:
        total = sum(
            (
                item.item_discount_subtotal
                for item in self.items.select_related("food_item", "variation").all()
            ),
            Decimal("0.00"),
        )
        return total.quantize(Decimal("0.01"))

    @property
    def subtotal(self) -> Decimal:
        total = sum(
            (item.subtotal for item in self.items.select_related("food_item", "variation").all()),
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
    variation = models.ForeignKey(
        "menu.FoodVariation",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cart_items",
    )
    variation_key = models.CharField(max_length=32, blank=True, default="")
    quantity = models.PositiveIntegerField(
        default=1,
        validators=[MinValueValidator(1)],
    )
    addons = models.ManyToManyField(
        "menu.FoodAddOn",
        blank=True,
        related_name="cart_items",
    )
    addons_signature = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["cart", "food_item", "variation_key", "addons_signature"],
                name="unique_cart_food_item_variation_addons",
            )
        ]

    def save(self, *args, **kwargs):
        self.variation_key = str(self.variation_id or "")
        super().save(*args, **kwargs)

    def _pricing_breakdown(self) -> tuple[Decimal, Decimal, Decimal, str]:
        variation = self.variation if (self.variation_id and self.variation is not None) else None
        orig_base, eff_base, saved_base, label = self.food_item.get_effective_pricing(
            variation=variation
        )
        addons_total = sum(
            (addon.price for addon in self.addons.all()),
            Decimal("0.00"),
        )
        original_unit = (orig_base + addons_total).quantize(Decimal("0.01"))
        effective_unit = (eff_base + addons_total).quantize(Decimal("0.01"))
        return original_unit, effective_unit, saved_base, label

    @property
    def original_unit_price(self) -> Decimal:
        return self._pricing_breakdown()[0]

    @property
    def unit_price(self) -> Decimal:
        return self._pricing_breakdown()[1]

    @property
    def item_discount_amount(self) -> Decimal:
        return self._pricing_breakdown()[2]

    @property
    def discount_label(self) -> str:
        return self._pricing_breakdown()[3]

    @property
    def original_subtotal(self) -> Decimal:
        return (self.original_unit_price * self.quantity).quantize(Decimal("0.01"))

    @property
    def item_discount_subtotal(self) -> Decimal:
        return (self.item_discount_amount * self.quantity).quantize(Decimal("0.01"))

    @property
    def subtotal(self) -> Decimal:
        return (self.unit_price * self.quantity).quantize(Decimal("0.01"))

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
    coupon = models.ForeignKey(
        "Coupon",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    coupon_code = models.CharField(max_length=32, blank=True, default="")
    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    vat_percentage_snapshot = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    vat_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    service_charge_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    delivery_fee_amount = models.DecimalField(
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

    @property
    def item_discount_total(self) -> Decimal:
        total = sum(
            (item.item_discount_subtotal for item in self.items.all()),
            Decimal("0.00"),
        )
        return total.quantize(Decimal("0.01"))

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
    variation_name = models.CharField(max_length=80, blank=True, default="")
    variation_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        default=None,
    )
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    original_unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        default=None,
    )
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    item_discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    discount_label = models.CharField(max_length=40, blank=True, default="")
    addons_snapshot = models.JSONField(default=list, blank=True)
    stock_deducted = models.BooleanField(default=False)

    class Meta:
        ordering = ["id"]

    @property
    def item_discount_subtotal(self) -> Decimal:
        return (self.item_discount_amount * self.quantity).quantize(Decimal("0.01"))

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
        STRIPE = "Stripe", "Stripe"
        BKASH = "bKash", "bKash"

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
    gateway_provider = models.CharField(max_length=30, blank=True, default="", db_index=True)
    gateway_payment_id = models.CharField(max_length=255, blank=True, default="", db_index=True)
    gateway_response = models.JSONField(null=True, blank=True)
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


class PaymentMethodConfig(models.Model):
    DEFAULT_ORDER = [
        (Payment.PaymentMethod.STRIPE, 1),
        (Payment.PaymentMethod.BKASH, 2),
        (Payment.PaymentMethod.CARD, 3),
        (Payment.PaymentMethod.MOBILE_BANKING, 4),
        (Payment.PaymentMethod.CASH, 5),
    ]

    method = models.CharField(
        max_length=25,
        choices=Payment.PaymentMethod.choices,
        unique=True,
    )
    is_active = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "method"]

    @classmethod
    def ensure_defaults(cls):
        existing = set(cls.objects.values_list("method", flat=True))
        missing = [
            cls(method=method, is_active=True, display_order=order)
            for method, order in cls.DEFAULT_ORDER
            if method not in existing
        ]
        if missing:
            cls.objects.bulk_create(missing, ignore_conflicts=True)
        return cls.objects.all()

    @classmethod
    def is_method_active(cls, method: str) -> bool:
        cls.ensure_defaults()
        cfg = cls.objects.filter(method=method).first()
        return bool(cfg and cfg.is_active)

    def __str__(self) -> str:
        state = "Active" if self.is_active else "Inactive"
        return f"{self.method} ({state})"


class RestaurantSettings(models.Model):
    """Singleton configuration for branding, currency, NBR VAT/BIN, service charge, and delivery fees."""

    DEFAULT_RATES_FROM_BDT = {
        "BDT": Decimal("1.000000"),
        "USD": Decimal("0.008200"),
        "EUR": Decimal("0.007600"),
        "GBP": Decimal("0.006500"),
        "INR": Decimal("0.695000"),
        "AED": Decimal("0.030100"),
        "SAR": Decimal("0.030700"),
        "CAD": Decimal("0.011400"),
        "AUD": Decimal("0.012600"),
    }

    restaurant_name = models.CharField(max_length=120, default="Saffron Lounge")
    tagline = models.CharField(max_length=160, blank=True, default="Kitchen & Fine Dining")
    phone = models.CharField(max_length=40, blank=True, default="+880 1711-234890")
    email = models.CharField(max_length=120, blank=True, default="hello@saffronlounge.com")
    address = models.CharField(
        max_length=255,
        blank=True,
        default="Rupayan Shopping Square, Block-G, Basundhara RA, Dhaka - 1229, Bangladesh",
    )
    currency_code = models.CharField(max_length=10, default="USD")
    currency_symbol = models.CharField(max_length=8, default="$")
    auto_exchange_rate = models.BooleanField(
        default=False,
        help_text="Automatically sync exchange rate from free ExchangeRate-API (Redis cached).",
    )
    currency_exchange_rate = models.DecimalField(
        max_digits=12,
        decimal_places=6,
        default=Decimal("1.000000"),
        validators=[MinValueValidator(Decimal("0.000001"))],
        help_text="Multiplier from stored base prices (BDT) into the active display currency.",
    )
    exchange_rate_updated_at = models.DateTimeField(null=True, blank=True, default=None)
    bin_number = models.CharField(
        max_length=40,
        blank=True,
        default="",
        help_text="Business Identification Number (BIN) printed on NBR Mushak-6.3 VAT receipts.",
    )
    vat_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("30.00"))],
    )
    service_charge_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("25.00"))],
    )
    delivery_fee = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    free_delivery_threshold = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        default=None,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    receipt_footer = models.CharField(
        max_length=200,
        blank=True,
        default="Thank you for dining with us!",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Restaurant Settings"
        verbose_name_plural = "Restaurant Settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
        invalidate_settings_cache()

    @classmethod
    def load(cls) -> "RestaurantSettings":
        cached = safe_cache_get(RESTAURANT_SETTINGS_CACHE_KEY)
        if isinstance(cached, cls):
            return cached
        obj, _ = cls.objects.get_or_create(pk=1)
        safe_cache_set(RESTAURANT_SETTINGS_CACHE_KEY, obj, timeout=3600)
        return obj

    def __str__(self) -> str:
        return f"{self.restaurant_name} Settings ({self.currency_code})"


class Coupon(models.Model):
    class DiscountType(models.TextChoices):
        PERCENTAGE = "PERCENTAGE", "Percentage"
        FIXED = "FIXED", "Fixed Amount"

    code = models.CharField(max_length=32, unique=True, db_index=True)
    description = models.CharField(max_length=160, blank=True, default="")
    discount_type = models.CharField(
        max_length=16,
        choices=DiscountType.choices,
        default=DiscountType.PERCENTAGE,
    )
    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    min_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    max_discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        default=None,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    usage_limit = models.PositiveIntegerField(null=True, blank=True, default=None)
    used_count = models.PositiveIntegerField(default=0)
    valid_from = models.DateTimeField(null=True, blank=True, default=None)
    valid_until = models.DateTimeField(null=True, blank=True, default=None)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_active", "-created_at"]

    def save(self, *args, **kwargs):
        self.code = (self.code or "").strip().upper()
        super().save(*args, **kwargs)

    def get_validation_error(self, subtotal: Decimal) -> str | None:
        now = timezone.now()
        if not self.is_active:
            return f"Promo code '{self.code}' is currently inactive."
        if self.valid_from and now < self.valid_from:
            return f"Promo code '{self.code}' is not active yet."
        if self.valid_until and now > self.valid_until:
            return f"Promo code '{self.code}' has expired."
        if self.usage_limit is not None and self.used_count >= self.usage_limit:
            return f"Promo code '{self.code}' has reached its maximum usage limit."
        if subtotal < self.min_order_amount:
            return f"Minimum order of {self.min_order_amount:.2f} required for promo code '{self.code}'."
        return None

    def calculate_discount(self, subtotal: Decimal) -> Decimal:
        if subtotal <= Decimal("0.00"):
            return Decimal("0.00")
        if self.discount_type == self.DiscountType.PERCENTAGE:
            raw = (subtotal * self.discount_value / Decimal("100")).quantize(Decimal("0.01"))
        else:
            raw = Decimal(self.discount_value).quantize(Decimal("0.01"))
        if self.max_discount_amount is not None:
            raw = min(raw, Decimal(self.max_discount_amount).quantize(Decimal("0.01")))
        return min(raw, subtotal).quantize(Decimal("0.01"))

    def __str__(self) -> str:
        return f"{self.code} ({self.discount_type}: {self.discount_value})"


class IdempotencyRecord(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="idempotency_records",
    )
    endpoint = models.CharField(max_length=80)
    key = models.CharField(max_length=128)
    request_hash = models.CharField(max_length=64)
    response_status = models.PositiveSmallIntegerField(default=201)
    response_body = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "endpoint", "key"],
                name="unique_user_endpoint_idempotency_key",
            )
        ]

    def __str__(self) -> str:
        return f"{self.endpoint} [{self.key}] ({self.user_id})"
