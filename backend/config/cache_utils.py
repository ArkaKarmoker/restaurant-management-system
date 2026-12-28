"""
Centralized Redis / Django cache helpers with generation-versioned keys
and graceful fallback so read-heavy endpoints (category DFS tree, menu catalog,
dashboard statistics, restaurant settings, and bKash OAuth tokens) stay fast
and automatically invalidate on writes.
"""
from __future__ import annotations

from typing import Any, Callable

from django.core.cache import cache

CATEGORY_TREE_CACHE_KEY = "rms:menu:category_tree:v1"
MENU_VERSION_CACHE_KEY = "rms:menu:version"
DASHBOARD_STATS_CACHE_KEY = "rms:dashboard:stats:v1"
RESTAURANT_SETTINGS_CACHE_KEY = "rms:settings:singleton:v1"
EXCHANGE_RATES_CACHE_KEY = "rms:fx:rates:bdt:v1"
BKASH_TOKEN_CACHE_PREFIX = "rms:bkash:id_token"


def safe_cache_get(key: str, default: Any = None) -> Any:
    try:
        return cache.get(key, default)
    except Exception:
        return default


def safe_cache_set(key: str, value: Any, timeout: int = 300) -> None:
    try:
        cache.set(key, value, timeout=timeout)
    except Exception:
        pass


def safe_cache_delete(*keys: str) -> None:
    try:
        for key in keys:
            cache.delete(key)
    except Exception:
        pass


def get_menu_cache_version() -> int:
    version = safe_cache_get(MENU_VERSION_CACHE_KEY)
    if not isinstance(version, int) or version < 1:
        version = 1
        safe_cache_set(MENU_VERSION_CACHE_KEY, version, timeout=86400)
    return version


def bump_menu_cache() -> None:
    """Invalidate category tree, menu catalog versions, and dashboard counters."""
    safe_cache_delete(CATEGORY_TREE_CACHE_KEY, DASHBOARD_STATS_CACHE_KEY)
    current = safe_cache_get(MENU_VERSION_CACHE_KEY)
    next_ver = (current + 1) if isinstance(current, int) and current >= 1 else 2
    safe_cache_set(MENU_VERSION_CACHE_KEY, next_ver, timeout=86400)


def invalidate_dashboard_cache() -> None:
    safe_cache_delete(DASHBOARD_STATS_CACHE_KEY)


def invalidate_settings_cache() -> None:
    safe_cache_delete(RESTAURANT_SETTINGS_CACHE_KEY)


def get_or_set_cached(key: str, builder: Callable[[], Any], timeout: int = 300) -> Any:
    cached = safe_cache_get(key)
    if cached is not None:
        return cached
    value = builder()
    safe_cache_set(key, value, timeout=timeout)
    return value
