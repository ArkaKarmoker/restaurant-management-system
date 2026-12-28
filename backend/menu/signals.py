from django.db.models.signals import m2m_changed, post_delete, post_save
from django.dispatch import receiver

from config.cache_utils import bump_menu_cache

from .models import Category, FoodAddOn, FoodItem, FoodReview, FoodVariation


@receiver([post_save, post_delete], sender=Category)
@receiver([post_save, post_delete], sender=FoodItem)
@receiver([post_save, post_delete], sender=FoodAddOn)
@receiver([post_save, post_delete], sender=FoodVariation)
@receiver([post_save, post_delete], sender=FoodReview)
def _invalidate_menu_caches_on_change(**_kwargs):
    bump_menu_cache()


@receiver(m2m_changed, sender=FoodItem.addons.through)
def _invalidate_menu_caches_on_addon_m2m(action: str, **_kwargs):
    if action in ("post_add", "post_remove", "post_clear"):
        bump_menu_cache()
