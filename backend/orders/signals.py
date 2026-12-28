from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from config.cache_utils import invalidate_dashboard_cache, invalidate_settings_cache
from tables.models import RestaurantTable

from .models import Order, Payment, RestaurantSettings


@receiver([post_save, post_delete], sender=Order)
@receiver([post_save, post_delete], sender=Payment)
@receiver([post_save, post_delete], sender=RestaurantTable)
def _invalidate_dashboard_on_operational_change(**_kwargs):
    invalidate_dashboard_cache()


@receiver([post_save, post_delete], sender=RestaurantSettings)
def _invalidate_settings_on_change(**_kwargs):
    invalidate_settings_cache()
