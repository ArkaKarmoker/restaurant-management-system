from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class Category(models.Model):
    ICON_CHOICES = [
        ("utensils", "Utensils & Dining"),
        ("pizza", "Pizza"),
        ("burger", "Burger"),
        ("drumstick", "Fast Food & Chicken"),
        ("soup", "Rice & Meals"),
        ("cup-soda", "Drinks & Mocktails"),
        ("coffee", "Coffee & Tea"),
        ("cake-slice", "Desserts & Cakes"),
        ("ice-cream-bowl", "Ice Cream & Gelato"),
        ("flame", "Grill & BBQ"),
        ("salad", "Salads & Greens"),
        ("fish", "Seafood"),
        ("croissant", "Bakery & Pastries"),
        ("cooking-pot", "Curries & Bowls"),
        ("chef-hat", "Chef Specials"),
    ]

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subcategories",
    )
    icon = models.CharField(max_length=40, choices=ICON_CHOICES, default="utensils", blank=True)
    description = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "Categories"

    def save(self, *args, **kwargs):
        if not self.icon:
            self.icon = "utensils"
        if not self.slug:
            base_slug = slugify(self.name) or "category"
            slug = base_slug
            counter = 1
            while Category.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base_slug}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class FoodAddOn(models.Model):
    name = models.CharField(max_length=120, unique=True)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    is_available = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} (${self.price})"


class FoodItem(models.Model):
    class DiscountType(models.TextChoices):
        NONE = "NONE", "No Discount"
        PERCENTAGE = "PERCENTAGE", "Percentage (%)"
        FIXED = "FIXED", "Fixed Amount"

    category = models.ForeignKey(
        Category,
        on_delete=models.CASCADE,
        related_name="foods",
    )
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default="")
    image = models.ImageField(upload_to="foods/", null=True, blank=True)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    discount_type = models.CharField(
        max_length=16,
        choices=DiscountType.choices,
        default=DiscountType.NONE,
        db_index=True,
    )
    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    discount_starts_at = models.DateTimeField(null=True, blank=True, default=None)
    discount_ends_at = models.DateTimeField(null=True, blank=True, default=None)
    is_available = models.BooleanField(default=True, db_index=True)
    stock_quantity = models.PositiveIntegerField(
        null=True,
        blank=True,
        default=None,
        help_text="Null means made-to-order (unlimited); integer tracks fixed inventory.",
    )
    preparation_time = models.PositiveIntegerField(
        default=15,
        help_text="Estimated preparation time in minutes",
    )
    is_featured = models.BooleanField(default=False)
    addons = models.ManyToManyField(
        FoodAddOn,
        blank=True,
        related_name="food_items",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_featured", "name"]

    @property
    def track_stock(self) -> bool:
        return self.stock_quantity is not None

    @property
    def is_out_of_stock(self) -> bool:
        return self.stock_quantity is not None and self.stock_quantity <= 0

    @property
    def is_low_stock(self) -> bool:
        return self.stock_quantity is not None and 0 < self.stock_quantity <= 5

    def is_within_discount_window(self, now=None) -> bool:
        ts = now or timezone.now()
        if self.discount_starts_at is not None and ts < self.discount_starts_at:
            return False
        if self.discount_ends_at is not None and ts > self.discount_ends_at:
            return False
        return True

    def is_dish_discount_active(self, now=None) -> bool:
        if self.discount_type == self.DiscountType.NONE:
            return False
        if self.discount_value is None or self.discount_value <= Decimal("0.00"):
            return False
        return self.is_within_discount_window(now=now)

    def compute_dish_discounted_price(self, original_price: Decimal, now=None) -> Decimal:
        base = Decimal(original_price).quantize(Decimal("0.01"))
        if not self.is_dish_discount_active(now=now):
            return base
        if self.discount_type == self.DiscountType.PERCENTAGE:
            factor = max(Decimal("0.00"), Decimal("100.00") - self.discount_value) / Decimal("100.00")
            discounted = (base * factor).quantize(Decimal("0.01"))
        elif self.discount_type == self.DiscountType.FIXED:
            discounted = (base - self.discount_value).quantize(Decimal("0.01"))
        else:
            discounted = base
        if discounted < Decimal("0.01"):
            return Decimal("0.01")
        return min(base, discounted)

    @property
    def effective_price(self) -> Decimal:
        return self.compute_dish_discounted_price(self.price)

    def get_effective_pricing(
        self,
        variation: "FoodVariation | None" = None,
        now=None,
    ) -> tuple[Decimal, Decimal, Decimal, str]:
        """
        Return (original_price, effective_price, discount_amount, discount_label)
        applying hybrid priority:
        1. Explicit variation.sale_price override (within schedule window) — no stacking.
        2. Otherwise inherit active dish-level percentage/fixed discount.
        """
        ts = now or timezone.now()
        if variation is not None:
            original = Decimal(variation.price).quantize(Decimal("0.01"))
            if (
                variation.sale_price is not None
                and variation.sale_price < variation.price
                and self.is_within_discount_window(now=ts)
            ):
                effective = Decimal(variation.sale_price).quantize(Decimal("0.01"))
                saved = max(Decimal("0.00"), (original - effective).quantize(Decimal("0.01")))
                pct = int(round((saved / original) * Decimal("100"))) if original > 0 else 0
                label = f"{pct}% OFF" if pct >= 1 else "Special Offer"
                return original, effective, saved, label
            effective = self.compute_dish_discounted_price(original, now=ts)
        else:
            original = Decimal(self.price).quantize(Decimal("0.01"))
            effective = self.compute_dish_discounted_price(original, now=ts)

        saved = max(Decimal("0.00"), (original - effective).quantize(Decimal("0.01")))
        if saved <= Decimal("0.00"):
            return original, original, Decimal("0.00"), ""

        if self.discount_type == self.DiscountType.PERCENTAGE:
            val = self.discount_value
            pct_str = str(int(val)) if val == int(val) else f"{val.normalize()}"
            label = f"{pct_str}% OFF"
        else:
            pct = int(round((saved / original) * Decimal("100"))) if original > 0 else 0
            label = f"{pct}% OFF" if pct >= 1 else "Special Offer"
        return original, effective, saved, label

    def get_discount_summary(self, now=None) -> tuple[bool, int, str]:
        """
        Return (has_active_discount, max_discount_percentage, discount_badge)
        across the dish and its available variations.
        """
        ts = now or timezone.now()
        avail_vars = [v for v in self.variations.all() if v.is_available]
        if avail_vars:
            pcts: list[int] = []
            any_discounted = False
            any_non_discounted = False
            for var in avail_vars:
                orig, eff, saved, _ = self.get_effective_pricing(variation=var, now=ts)
                if saved > Decimal("0.00") and orig > 0:
                    any_discounted = True
                    pcts.append(max(1, int(round((saved / orig) * Decimal("100")))))
                else:
                    any_non_discounted = True
            if not any_discounted:
                return False, 0, ""
            max_pct = max(pcts)
            min_pct = min(pcts)
            if not any_non_discounted and max_pct == min_pct:
                return True, max_pct, f"{max_pct}% OFF"
            return True, max_pct, f"Up to {max_pct}% OFF"

        orig, eff, saved, label = self.get_effective_pricing(variation=None, now=ts)
        if saved <= Decimal("0.00") or orig <= 0:
            return False, 0, ""
        pct = max(1, int(round((saved / orig) * Decimal("100"))))
        return True, pct, label or f"{pct}% OFF"

    def __str__(self) -> str:
        return f"{self.name} (${self.price})"


class FoodVariation(models.Model):
    food_item = models.ForeignKey(
        FoodItem,
        on_delete=models.CASCADE,
        related_name="variations",
    )
    name = models.CharField(max_length=80)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    sale_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        default=None,
        validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Optional discounted price override for this variation (takes priority over dish discount).",
    )
    is_default = models.BooleanField(default=False)
    is_available = models.BooleanField(default=True, db_index=True)
    display_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "price", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["food_item", "name"],
                name="unique_food_variation_name",
            )
        ]

    def get_effective_price(self, now=None) -> Decimal:
        _, effective, _, _ = self.food_item.get_effective_pricing(variation=self, now=now)
        return effective

    @property
    def effective_price(self) -> Decimal:
        return self.get_effective_price()

    @property
    def has_discount(self) -> bool:
        return self.effective_price < self.price

    @property
    def discount_percentage(self) -> int:
        if self.price <= Decimal("0.00"):
            return 0
        saved = self.price - self.effective_price
        if saved <= Decimal("0.00"):
            return 0
        return max(1, int(round((saved / self.price) * Decimal("100"))))

    def __str__(self) -> str:
        return f"{self.food_item.name} — {self.name} (${self.price})"


class FoodReview(models.Model):
    food_item = models.ForeignKey(
        FoodItem,
        on_delete=models.CASCADE,
        related_name="reviews",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="food_reviews",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)],
        db_index=True,
    )
    title = models.CharField(max_length=120, blank=True, default="")
    comment = models.TextField(blank=True, default="")
    is_verified_purchase = models.BooleanField(default=False, db_index=True)
    is_approved = models.BooleanField(default=True, db_index=True)
    admin_reply = models.TextField(blank=True, default="")
    admin_replied_at = models.DateTimeField(null=True, blank=True, default=None)
    helpful_voters = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name="helpful_reviews",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["food_item", "user"],
                name="unique_user_food_review",
            )
        ]
        indexes = [
            models.Index(fields=["food_item", "is_approved", "-created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.food_item.name} — {self.rating}★ by {self.user.username}"
