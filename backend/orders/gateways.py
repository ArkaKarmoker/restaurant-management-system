"""
Payment gateway strategy implementations for Stripe and bKash.
Supports live/sandbox API credentials when configured, with an optional
local sandbox fallback for offline/demo environments.
"""
from __future__ import annotations

import json
import uuid
from abc import ABC, abstractmethod
from decimal import Decimal
from typing import Any

import requests
import stripe
from django.conf import settings
from django.utils import timezone

from config.cache_utils import BKASH_TOKEN_CACHE_PREFIX, safe_cache_get, safe_cache_set

from .models import Order, Payment, RestaurantSettings


def _to_json_dict(obj: Any) -> dict[str, Any]:
    """Safely convert a StripeObject, mock, or dict into a JSON-serializable dict."""
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, "to_dict_recursive"):
        return obj.to_dict_recursive()
    try:
        return json.loads(str(obj))
    except Exception:
        return {
            "id": getattr(obj, "id", str(obj)),
            "client_secret": getattr(obj, "client_secret", ""),
            "status": getattr(obj, "status", ""),
        }


def _is_configured(value: str, placeholder_prefix: str = "") -> bool:
    if not value:
        return False
    if placeholder_prefix and value.startswith(placeholder_prefix):
        return False
    if value.startswith("your_"):
        return False
    return True


class PaymentStrategy(ABC):
    @abstractmethod
    def create_payment(
        self,
        order: Order,
        payment: Payment,
        callback_base_url: str | None = None,
    ) -> dict[str, Any]:
        """Initialize a payment session/intent with the provider."""

    @abstractmethod
    def verify_payment(
        self,
        payment: Payment,
        request_data: dict[str, Any],
    ) -> bool:
        """Verify and finalize payment status with the provider."""


class StripePaymentStrategy(PaymentStrategy):
    def _is_live_configured(self) -> bool:
        return _is_configured(
            getattr(settings, "STRIPE_SECRET_KEY", ""),
            placeholder_prefix="sk_test_your_",
        )

    def create_payment(
        self,
        order: Order,
        payment: Payment,
        callback_base_url: str | None = None,
    ) -> dict[str, Any]:
        cfg = RestaurantSettings.load()
        stripe_currency = (cfg.currency_code or "USD").strip().lower()
        exchange_rate = Decimal(cfg.currency_exchange_rate or Decimal("1.000000"))
        if exchange_rate <= Decimal("0"):
            exchange_rate = Decimal("1.000000")

        converted_total = (Decimal(order.total_amount) * exchange_rate).quantize(Decimal("0.01"))
        amount_cents = int((converted_total * 100).quantize(Decimal("1")))
        frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")

        if self._is_live_configured():
            stripe.api_key = settings.STRIPE_SECRET_KEY
            order_items = list(order.items.all())
            items_base_sum = sum((Decimal(item.subtotal) for item in order_items), Decimal("0.00"))
            has_adjustments = (
                Decimal(order.discount_amount or 0) > 0
                or Decimal(order.vat_amount or 0) > 0
                or Decimal(order.service_charge_amount or 0) > 0
                or Decimal(order.delivery_fee_amount or 0) > 0
                or items_base_sum != Decimal(order.total_amount)
            )
            if order_items and not has_adjustments:
                line_items = [
                    {
                        "price_data": {
                            "currency": stripe_currency,
                            "product_data": {"name": item.food_name},
                            "unit_amount": int(
                                (
                                    (Decimal(item.unit_price) * exchange_rate).quantize(Decimal("0.01"))
                                    * 100
                                ).quantize(Decimal("1"))
                            ),
                        },
                        "quantity": item.quantity,
                    }
                    for item in order_items
                ]
            else:
                line_items = [
                    {
                        "price_data": {
                            "currency": stripe_currency,
                            "product_data": {
                                "name": f"{cfg.restaurant_name} Order {order.order_number}"
                            },
                            "unit_amount": amount_cents,
                        },
                        "quantity": 1,
                    }
                ]

            session_kwargs: dict[str, Any] = {
                "mode": "payment",
                "line_items": line_items,
                "metadata": {
                    "order_id": str(order.id),
                    "order_number": order.order_number,
                    "bill_number": payment.bill_number,
                },
                "success_url": (
                    f"{frontend_url}/orders/{order.id}"
                    "?payment=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}"
                ),
                "cancel_url": f"{frontend_url}/orders/{order.id}?payment=cancelled&provider=stripe",
            }
            if order.customer and order.customer.email:
                session_kwargs["customer_email"] = order.customer.email

            session = stripe.checkout.Session.create(**session_kwargs)
            session_dict = _to_json_dict(session)
            session_id = getattr(session, "id", None) or session_dict.get("id", "")
            checkout_url = getattr(session, "url", None) or session_dict.get("url")
            mode = "stripe"
        elif getattr(settings, "PAYMENT_SANDBOX_FALLBACK", True):
            session_id = f"cs_sandbox_{uuid.uuid4().hex[:18]}"
            checkout_url = None
            session_dict = {
                "id": session_id,
                "amount_total": amount_cents,
                "currency": stripe_currency,
                "payment_status": "unpaid",
                "sandbox": True,
            }
            mode = "sandbox"
        else:
            raise RuntimeError("Stripe is not configured on this server.")

        payment.payment_method = Payment.PaymentMethod.STRIPE
        payment.amount = order.total_amount
        payment.gateway_provider = "stripe"
        payment.gateway_payment_id = session_id
        payment.transaction_reference = session_id[:80]
        payment.gateway_response = session_dict
        payment.payment_status = Payment.PaymentStatus.PENDING
        payment.paid_at = None
        payment.save()

        return {
            "provider": "stripe",
            "mode": mode,
            "payment_id": payment.id,
            "order_id": order.id,
            "order_number": order.order_number,
            "session_id": session_id,
            "checkout_url": checkout_url,
            "payment_intent_id": session_id,
            "publishable_key": getattr(settings, "STRIPE_PUBLISHABLE_KEY", ""),
            "amount": str(converted_total),
            "currency": stripe_currency,
        }

    def verify_payment(
        self,
        payment: Payment,
        request_data: dict[str, Any],
    ) -> bool:
        gateway_id = (
            request_data.get("session_id")
            or request_data.get("payment_intent_id")
            or payment.gateway_payment_id
        )
        if not gateway_id or gateway_id != payment.gateway_payment_id:
            return False

        if (
            gateway_id.startswith("cs_sandbox_")
            or gateway_id.startswith("pi_sandbox_")
            or not self._is_live_configured()
        ):
            if not getattr(settings, "PAYMENT_SANDBOX_FALLBACK", True):
                return False
            payment.payment_method = Payment.PaymentMethod.STRIPE
            payment.payment_status = Payment.PaymentStatus.PAID
            payment.paid_at = payment.paid_at or timezone.now()
            payment.transaction_reference = gateway_id[:80]
            payment.gateway_response = {
                **(payment.gateway_response or {}),
                "payment_status": "paid",
                "status": "complete",
                "sandbox_verified_at": timezone.now().isoformat(),
            }
            payment.save()
            return True

        stripe.api_key = settings.STRIPE_SECRET_KEY
        if gateway_id.startswith("cs_"):
            session = stripe.checkout.Session.retrieve(gateway_id)
            session_dict = _to_json_dict(session)
            pay_status = getattr(session, "payment_status", None) or session_dict.get("payment_status")
            pi_id = getattr(session, "payment_intent", None) or session_dict.get("payment_intent")

            if pay_status == "paid":
                payment.payment_method = Payment.PaymentMethod.STRIPE
                payment.payment_status = Payment.PaymentStatus.PAID
                payment.paid_at = payment.paid_at or timezone.now()
                payment.transaction_reference = str(pi_id or gateway_id)[:80]
                payment.gateway_response = session_dict
                payment.save()
                return True

            payment.gateway_response = session_dict
            payment.save(update_fields=["gateway_response", "updated_at"])
            return False

        intent = stripe.PaymentIntent.retrieve(gateway_id)
        intent_dict = _to_json_dict(intent)
        intent_status = getattr(intent, "status", None) or intent_dict.get("status")

        if intent_status == "succeeded":
            payment.payment_method = Payment.PaymentMethod.STRIPE
            payment.payment_status = Payment.PaymentStatus.PAID
            payment.paid_at = payment.paid_at or timezone.now()
            payment.transaction_reference = gateway_id[:80]
            payment.gateway_response = intent_dict
            payment.save()
            return True

        payment.gateway_response = intent_dict
        payment.save(update_fields=["gateway_response", "updated_at"])
        return False


class BkashPaymentStrategy(PaymentStrategy):
    def __init__(self) -> None:
        self.base_url = getattr(
            settings,
            "BKASH_BASE_URL",
            "https://tokenized.sandbox.bka.sh/v1.2.0-beta",
        ).rstrip("/")
        self.app_key = getattr(settings, "BKASH_APP_KEY", "")
        self.app_secret = getattr(settings, "BKASH_APP_SECRET", "")
        self.username = getattr(settings, "BKASH_USERNAME", "")
        self.password = getattr(settings, "BKASH_PASSWORD", "")

    def _is_live_configured(self) -> bool:
        return all(
            [
                _is_configured(self.base_url),
                _is_configured(self.app_key),
                _is_configured(self.app_secret),
                _is_configured(self.username),
                _is_configured(self.password),
            ]
        )

    def _get_token(self) -> str:
        cache_key = f"{BKASH_TOKEN_CACHE_PREFIX}:{self.app_key or 'default'}"
        cached_token = safe_cache_get(cache_key)
        if cached_token:
            return cached_token

        url = f"{self.base_url}/tokenized/checkout/token/grant"
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "username": self.username,
            "password": self.password,
        }
        body = {
            "app_key": self.app_key,
            "app_secret": self.app_secret,
        }
        response = requests.post(url, json=body, headers=headers, timeout=15)
        response.raise_for_status()
        data = response.json()
        token = data.get("id_token")
        if not token:
            raise RuntimeError(f"bKash token grant failed: {data}")
        # bKash id_tokens remain valid for 60 minutes; cache for 55 minutes (3300s).
        safe_cache_set(cache_key, token, timeout=3300)
        return token

    def create_payment(
        self,
        order: Order,
        payment: Payment,
        callback_base_url: str | None = None,
    ) -> dict[str, Any]:
        base = (callback_base_url or getattr(settings, "BACKEND_URL", "http://127.0.0.1:8000")).rstrip("/")
        callback_url = f"{base}/api/payments/bkash/callback/?order_id={order.id}"

        if self._is_live_configured():
            token = self._get_token()
            url = f"{self.base_url}/tokenized/checkout/create"
            headers = {
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Authorization": token,
                "x-app-key": self.app_key,
            }
            body = {
                "mode": "0011",
                "payerReference": str(order.customer_id),
                "callbackURL": callback_url,
                "amount": str(order.total_amount),
                "currency": "BDT",
                "intent": "sale",
                "merchantInvoiceNumber": order.order_number,
            }
            response = requests.post(url, json=body, headers=headers, timeout=15)
            response.raise_for_status()
            data = response.json()
            bkash_payment_id = data.get("paymentID")
            bkash_url = data.get("bkashURL")
            if not bkash_payment_id:
                raise RuntimeError(f"Failed to create bKash payment: {data}")
            mode = "bkash"
        elif getattr(settings, "PAYMENT_SANDBOX_FALLBACK", True):
            bkash_payment_id = f"BKASH-SANDBOX-{uuid.uuid4().hex[:10].upper()}"
            bkash_url = None
            data = {
                "paymentID": bkash_payment_id,
                "amount": str(order.total_amount),
                "currency": "BDT",
                "merchantInvoiceNumber": order.order_number,
                "callbackURL": callback_url,
                "sandbox": True,
            }
            mode = "sandbox"
        else:
            raise RuntimeError("bKash is not configured on this server.")

        payment.payment_method = Payment.PaymentMethod.BKASH
        payment.amount = order.total_amount
        payment.gateway_provider = "bkash"
        payment.gateway_payment_id = bkash_payment_id
        payment.transaction_reference = bkash_payment_id[:80]
        payment.gateway_response = data
        payment.payment_status = Payment.PaymentStatus.PENDING
        payment.paid_at = None
        payment.save()

        return {
            "provider": "bkash",
            "mode": mode,
            "payment_id": payment.id,
            "order_id": order.id,
            "order_number": order.order_number,
            "paymentID": bkash_payment_id,
            "bkashURL": bkash_url,
            "amount": str(order.total_amount),
            "currency": "BDT",
        }

    def verify_payment(
        self,
        payment: Payment,
        request_data: dict[str, Any],
    ) -> bool:
        bkash_payment_id = request_data.get("paymentID") or request_data.get("payment_id") or payment.gateway_payment_id
        if not bkash_payment_id or bkash_payment_id != payment.gateway_payment_id:
            return False

        if bkash_payment_id.startswith("BKASH-SANDBOX-") or not self._is_live_configured():
            if not getattr(settings, "PAYMENT_SANDBOX_FALLBACK", True):
                return False
            trx_id = f"TRX{uuid.uuid4().hex[:8].upper()}"
            wallet_number = str(request_data.get("wallet_number") or "01711-000000").strip()
            payment.payment_method = Payment.PaymentMethod.BKASH
            payment.payment_status = Payment.PaymentStatus.PAID
            payment.paid_at = payment.paid_at or timezone.now()
            payment.transaction_reference = trx_id
            payment.gateway_response = {
                **(payment.gateway_response or {}),
                "transactionStatus": "Completed",
                "trxID": trx_id,
                "customerMsisdn": wallet_number,
                "sandbox_verified_at": timezone.now().isoformat(),
            }
            payment.save()
            return True

        token = self._get_token()
        url = f"{self.base_url}/tokenized/checkout/execute"
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": token,
            "x-app-key": self.app_key,
        }
        body = {"paymentID": bkash_payment_id}
        response = requests.post(url, json=body, headers=headers, timeout=15)
        response.raise_for_status()
        data = response.json()

        if data.get("transactionStatus") == "Completed":
            trx_id = data.get("trxID") or bkash_payment_id
            payment.payment_method = Payment.PaymentMethod.BKASH
            payment.payment_status = Payment.PaymentStatus.PAID
            payment.paid_at = payment.paid_at or timezone.now()
            payment.transaction_reference = str(trx_id)[:80]
            payment.gateway_response = data
            payment.save()
            return True

        payment.gateway_response = data
        payment.save(update_fields=["gateway_response", "updated_at"])
        return False


class PaymentContext:
    def __init__(self, provider: str) -> None:
        normalized = (provider or "").strip().lower()
        if normalized == "stripe":
            self.strategy: PaymentStrategy = StripePaymentStrategy()
        elif normalized == "bkash":
            self.strategy = BkashPaymentStrategy()
        else:
            raise ValueError(f"Unsupported payment provider: '{provider}'.")

    def create_payment(
        self,
        order: Order,
        payment: Payment,
        callback_base_url: str | None = None,
    ) -> dict[str, Any]:
        return self.strategy.create_payment(order, payment, callback_base_url=callback_base_url)

    def verify_payment(self, payment: Payment, request_data: dict[str, Any]) -> bool:
        return self.strategy.verify_payment(payment, request_data)
