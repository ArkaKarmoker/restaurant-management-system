from decimal import Decimal

import django_filters
from django.db.models import Exists, F, OuterRef, Q
from django.utils import timezone

from .models import Category, FoodItem, FoodVariation
from .tree import get_descendant_category_ids


class FoodItemFilter(django_filters.FilterSet):
    category = django_filters.NumberFilter(method="filter_category")
    category_slug = django_filters.CharFilter(method="filter_category_slug")
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")
    on_sale = django_filters.BooleanFilter(method="filter_on_sale")

    class Meta:
        model = FoodItem
        fields = [
            "category",
            "category_slug",
            "is_available",
            "is_featured",
            "min_price",
            "max_price",
            "on_sale",
        ]

    def filter_category(self, queryset, _name, value):
        if value is None:
            return queryset
        cat_ids = get_descendant_category_ids(int(value))
        return queryset.filter(category_id__in=cat_ids)

    def filter_category_slug(self, queryset, _name, value):
        if not value:
            return queryset
        cat = Category.objects.filter(slug__iexact=value).only("id").first()
        if not cat:
            return queryset.none()
        cat_ids = get_descendant_category_ids(cat.id)
        return queryset.filter(category_id__in=cat_ids)

    def filter_on_sale(self, queryset, _name, value):
        if value is None:
            return queryset
        now = timezone.now()
        in_window = (
            (Q(discount_starts_at__isnull=True) | Q(discount_starts_at__lte=now))
            & (Q(discount_ends_at__isnull=True) | Q(discount_ends_at__gte=now))
        )
        dish_discount = (
            ~Q(discount_type=FoodItem.DiscountType.NONE)
            & Q(discount_value__gt=Decimal("0.00"))
        )
        variation_sale_exists = Exists(
            FoodVariation.objects.filter(
                food_item_id=OuterRef("pk"),
                is_available=True,
                sale_price__isnull=False,
                sale_price__lt=F("price"),
            )
        )
        qs = queryset.annotate(_has_variation_sale=variation_sale_exists)
        active_offer_q = in_window & (dish_discount | Q(_has_variation_sale=True))
        if value:
            return qs.filter(active_offer_q)
        return qs.exclude(active_offer_q)
