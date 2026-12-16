from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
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


class FoodItem(models.Model):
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
    is_available = models.BooleanField(default=True, db_index=True)
    preparation_time = models.PositiveIntegerField(
        default=15,
        help_text="Estimated preparation time in minutes",
    )
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_featured", "name"]

    def __str__(self) -> str:
        return f"{self.name} (${self.price})"
