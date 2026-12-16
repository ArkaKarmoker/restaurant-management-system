import django_filters

from .models import FoodItem


class FoodItemFilter(django_filters.FilterSet):
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")
    category_slug = django_filters.CharFilter(field_name="category__slug", lookup_expr="iexact")

    class Meta:
        model = FoodItem
        fields = ["category", "category_slug", "is_available", "is_featured", "min_price", "max_price"]
