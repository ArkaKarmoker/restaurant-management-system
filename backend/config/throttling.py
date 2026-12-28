"""
API rate-limiting / throttling classes backed by Django's configured cache
(Redis in production / Docker, LocMemCache in local fallback).
"""
from django.conf import settings
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, UserRateThrottle


class ConfigurableAnonRateThrottle(AnonRateThrottle):
    def allow_request(self, request, view):
        if not getattr(settings, "API_THROTTLING_ENABLED", True):
            return True
        return super().allow_request(request, view)


class ConfigurableUserRateThrottle(UserRateThrottle):
    def allow_request(self, request, view):
        if not getattr(settings, "API_THROTTLING_ENABLED", True):
            return True
        return super().allow_request(request, view)


class ConfigurableScopedRateThrottle(ScopedRateThrottle):
    def allow_request(self, request, view):
        if not getattr(settings, "API_THROTTLING_ENABLED", True):
            return True
        return super().allow_request(request, view)
