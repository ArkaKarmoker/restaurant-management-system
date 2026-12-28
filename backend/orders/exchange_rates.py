"""
Live multi-currency exchange rate service backed by ExchangeRate-API Open Access
(https://open.er-api.com/v6/latest/BDT — free, no API key required, BDT supported)
with Redis caching (6-hour TTL) and graceful offline fallback.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any

import requests
from django.utils import timezone

from config.cache_utils import (
    EXCHANGE_RATES_CACHE_KEY,
    safe_cache_get,
    safe_cache_set,
)

EXCHANGE_RATE_API_URL = "https://open.er-api.com/v6/latest/BDT"
EXCHANGE_RATE_CACHE_TTL_SECONDS = 6 * 3600  # 6 hours (upstream refreshes daily)
EXCHANGE_RATE_FALLBACK_TTL_SECONDS = 300    # 5 minutes when upstream is unreachable

SUPPORTED_CURRENCY_CODES = (
    "BDT",
    "USD",
    "EUR",
    "GBP",
    "INR",
    "AED",
    "SAR",
    "CAD",
    "AUD",
)

# Conservative fallback multipliers (1 BDT -> target currency) used only if live API is offline
FALLBACK_RATES_FROM_BDT: dict[str, float] = {
    "BDT": 1.0,
    "USD": 0.0082,
    "EUR": 0.0076,
    "GBP": 0.0065,
    "INR": 0.695,
    "AED": 0.0301,
    "SAR": 0.0307,
    "CAD": 0.0114,
    "AUD": 0.0126,
}


def fetch_bdt_exchange_rates(force_refresh: bool = False) -> dict[str, Any]:
    """
    Return exchange rates with BDT as base currency (`rates[code] = amount of code per 1 BDT`).
    Caches successful responses in Redis for 6 hours to respect fair-use limits and keep
    latency sub-millisecond across workers.
    """
    if not force_refresh:
        cached = safe_cache_get(EXCHANGE_RATES_CACHE_KEY)
        if isinstance(cached, dict) and isinstance(cached.get("rates"), dict):
            return {**cached, "cached": True}

    now_iso = timezone.now().isoformat()
    try:
        resp = requests.get(
            EXCHANGE_RATE_API_URL,
            timeout=6,
            headers={"Accept": "application/json"},
        )
        resp.raise_for_status()
        data = resp.json()
        raw_rates = data.get("rates") if isinstance(data, dict) else None
        if data.get("result") == "success" and isinstance(raw_rates, dict) and raw_rates.get("USD"):
            normalized_rates: dict[str, float] = {"BDT": 1.0}
            for code in SUPPORTED_CURRENCY_CODES:
                if code == "BDT":
                    continue
                val = raw_rates.get(code)
                if isinstance(val, (int, float)) and val > 0:
                    normalized_rates[code] = round(float(val), 6)
                elif code in FALLBACK_RATES_FROM_BDT:
                    normalized_rates[code] = FALLBACK_RATES_FROM_BDT[code]

            payload: dict[str, Any] = {
                "base_code": "BDT",
                "rates": normalized_rates,
                "source": "live",
                "cached": False,
                "fetched_at": now_iso,
                "provider_updated_at": data.get("time_last_update_utc") or now_iso,
                "attribution": "Rates by ExchangeRate-API",
                "provider_url": "https://www.exchangerate-api.com",
            }
            safe_cache_set(
                EXCHANGE_RATES_CACHE_KEY,
                payload,
                timeout=EXCHANGE_RATE_CACHE_TTL_SECONDS,
            )
            return payload
    except Exception:
        pass

    fallback_payload: dict[str, Any] = {
        "base_code": "BDT",
        "rates": dict(FALLBACK_RATES_FROM_BDT),
        "source": "fallback",
        "cached": False,
        "fetched_at": now_iso,
        "provider_updated_at": None,
        "attribution": "Rates by ExchangeRate-API",
        "provider_url": "https://www.exchangerate-api.com",
    }
    safe_cache_set(
        EXCHANGE_RATES_CACHE_KEY,
        fallback_payload,
        timeout=EXCHANGE_RATE_FALLBACK_TTL_SECONDS,
    )
    return fallback_payload


def get_live_rate_for_currency(
    currency_code: str,
    *,
    force_refresh: bool = False,
) -> tuple[Decimal | None, dict[str, Any]]:
    """Return `(Decimal rate_from_bdt, full_payload)` for a given ISO currency code."""
    normalized = (currency_code or "BDT").strip().upper()
    if normalized == "BDT":
        payload = fetch_bdt_exchange_rates(force_refresh=force_refresh) if force_refresh else {
            "base_code": "BDT",
            "rates": {"BDT": 1.0},
            "source": "base",
            "cached": True,
            "fetched_at": timezone.now().isoformat(),
            "provider_updated_at": None,
            "attribution": "Rates by ExchangeRate-API",
            "provider_url": "https://www.exchangerate-api.com",
        }
        return Decimal("1.000000"), payload

    payload = fetch_bdt_exchange_rates(force_refresh=force_refresh)
    raw_rate = payload.get("rates", {}).get(normalized)
    if isinstance(raw_rate, (int, float)) and raw_rate > 0:
        rate_dec = Decimal(str(raw_rate)).quantize(Decimal("0.000001"))
        return rate_dec, payload
    return None, payload
