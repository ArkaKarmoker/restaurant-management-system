import time

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from config.demo_mode import DemoResetAPIView, DemoStatusAPIView


def health_check(_request):
    db_ok = True
    db_latency_ms = 0.0
    t0 = time.perf_counter()
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    except Exception:
        db_ok = False

    cache_ok = True
    cache_latency_ms = 0.0
    cache_backend = "redis" if getattr(settings, "REDIS_URL", "") else "locmem"
    t1 = time.perf_counter()
    try:
        probe_key = "rms:health:probe"
        cache.set(probe_key, "ok", timeout=10)
        cache_ok = cache.get(probe_key) == "ok"
        cache_latency_ms = round((time.perf_counter() - t1) * 1000, 2)
    except Exception:
        cache_ok = False

    overall_ok = db_ok
    return JsonResponse(
        {
            "status": "ok" if overall_ok else "degraded",
            "service": "restaurant-management-api",
            "checks": {
                "database": {"status": "ok" if db_ok else "error", "latency_ms": db_latency_ms},
                "cache": {
                    "status": "ok" if cache_ok else "degraded",
                    "backend": cache_backend,
                    "latency_ms": cache_latency_ms,
                },
            },
        },
        status=200 if overall_ok else 503,
    )


urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/health/", health_check, name="api-health"),
    path("api/demo/status/", DemoStatusAPIView.as_view(), name="api-demo-status"),
    path("api/demo/reset/", DemoResetAPIView.as_view(), name="api-demo-reset"),
    path("api/schema/", SpectacularAPIView.as_view(), name="api-schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="api-schema"), name="api-docs"),
    path("api/", include("accounts.urls")),
    path("api/", include("menu.urls")),
    path("api/", include("tables.urls")),
    path("api/", include("orders.urls")),
    path("api/", include("dashboard.urls")),
    # Serve uploaded food images in both local dev and Docker Compose setups
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
