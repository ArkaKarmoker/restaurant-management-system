from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
import stripe
from django.test import override_settings

from orders.models import Order, OrderItem, Payment


class _DummyStripeObject(dict):
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.__dict__ = self


@pytest.mark.django_db
class TestStripeAndBkashGateways:
    def _create_order_for_customer(self, customer, catalog, total=Decimal("24.50")):
        order = Order.objects.create(
            customer=customer,
            order_type=Order.OrderType.TAKEAWAY,
            total_amount=total,
        )
        OrderItem.objects.create(
            order=order,
            food_item=catalog["margherita"],
            food_name=catalog["margherita"].name,
            quantity=1,
            unit_price=total,
        )
        Payment.objects.create(
            order=order,
            payment_method=Payment.PaymentMethod.STRIPE,
            payment_status=Payment.PaymentStatus.PENDING,
            amount=total,
        )
        return order

    @override_settings(
        STRIPE_SECRET_KEY="sk_test_live_mock_key",
        STRIPE_PUBLISHABLE_KEY="pk_test_live_mock_key",
    )
    @patch("orders.gateways.stripe.checkout.Session.retrieve")
    @patch("orders.gateways.stripe.checkout.Session.create")
    def test_stripe_initiate_and_verify_with_mocked_sdk(
        self,
        mock_create,
        mock_retrieve,
        api_client,
        users,
        catalog,
    ):
        customer_user = users["alice"]
        order = self._create_order_for_customer(customer_user, catalog)
        mock_create.return_value = _DummyStripeObject(
            id="cs_test_999",
            url="https://checkout.stripe.com/c/pay/cs_test_999",
            payment_status="unpaid",
        )
        mock_retrieve.return_value = _DummyStripeObject(
            id="cs_test_999",
            payment_status="paid",
            payment_intent="pi_test_999",
        )

        api_client.force_authenticate(user=customer_user)
        init_res = api_client.post(
            "/api/payments/initiate/",
            {"order_id": order.id, "provider": "stripe"},
            format="json",
        )
        assert init_res.status_code == 200
        assert init_res.data["mode"] == "stripe"
        assert init_res.data["session_id"] == "cs_test_999"
        assert init_res.data["checkout_url"] == "https://checkout.stripe.com/c/pay/cs_test_999"
        mock_create.assert_called_once()
        assert mock_create.call_args.kwargs["line_items"][0]["price_data"]["unit_amount"] == 2450

        verify_res = api_client.post(
            "/api/payments/verify/",
            {
                "order_id": order.id,
                "provider": "stripe",
                "session_id": "cs_test_999",
            },
            format="json",
        )
        assert verify_res.status_code == 200
        assert verify_res.data["verified"] is True
        order.payment.refresh_from_db()
        order.refresh_from_db()
        assert order.payment.payment_status == Payment.PaymentStatus.PAID
        assert order.payment.payment_method == Payment.PaymentMethod.STRIPE
        assert order.payment.gateway_payment_id == "cs_test_999"
        assert order.payment.transaction_reference == "pi_test_999"
        assert order.status == Order.OrderStatus.CONFIRMED

    @override_settings(STRIPE_WEBHOOK_SECRET="whsec_test_secret")
    @patch("orders.views.stripe.Webhook.construct_event")
    def test_stripe_webhook_success_and_invalid_signature(
        self,
        mock_construct_event,
        api_client,
        users,
        catalog,
    ):
        order = self._create_order_for_customer(users["alice"], catalog)
        payment = order.payment
        payment.gateway_provider = "stripe"
        payment.gateway_payment_id = "pi_webhook_123"
        payment.save()

        mock_construct_event.side_effect = stripe.error.SignatureVerificationError(
            "Bad signature",
            sig_header="invalid",
        )
        bad_res = api_client.post("/api/payments/stripe/webhook/", {}, format="json")
        assert bad_res.status_code == 400
        payment.refresh_from_db()
        assert payment.payment_status == Payment.PaymentStatus.PENDING

        mock_construct_event.side_effect = None
        mock_construct_event.return_value = {
            "type": "payment_intent.succeeded",
            "data": {"object": {"id": "pi_webhook_123", "status": "succeeded"}},
        }
        ok_res = api_client.post(
            "/api/payments/stripe/webhook/",
            {},
            format="json",
            HTTP_STRIPE_SIGNATURE="t=1700000000,v1=mocked_valid_signature",
        )
        assert ok_res.status_code == 200
        payment.refresh_from_db()
        assert payment.payment_status == Payment.PaymentStatus.PAID
        assert payment.paid_at is not None

    @override_settings(
        BKASH_BASE_URL="https://tokenized.sandbox.bka.sh/v1.2.0-beta",
        BKASH_APP_KEY="test_app_key",
        BKASH_APP_SECRET="test_app_secret",
        BKASH_USERNAME="test_user",
        BKASH_PASSWORD="test_password",
    )
    @patch("orders.gateways.requests.post")
    def test_bkash_initiate_and_callback_execution(
        self,
        mock_post,
        api_client,
        users,
        catalog,
    ):
        customer_user = users["alice"]
        order = self._create_order_for_customer(customer_user, catalog)

        token_resp = MagicMock()
        token_resp.json.return_value = {"id_token": "bkash_token_abc"}
        create_resp = MagicMock()
        create_resp.json.return_value = {
            "paymentID": "TR0011TESTBKASH",
            "bkashURL": "https://sandbox.payment.bkash.com/redirect/TR0011TESTBKASH",
        }
        exec_resp = MagicMock()
        exec_resp.json.return_value = {
            "paymentID": "TR0011TESTBKASH",
            "transactionStatus": "Completed",
            "trxID": "BKTRX987654",
        }
        from django.core.cache import cache

        cache.clear()
        mock_post.side_effect = [token_resp, create_resp, exec_resp]

        api_client.force_authenticate(user=customer_user)
        init_res = api_client.post(
            "/api/payments/initiate/",
            {"order_id": order.id, "provider": "bkash"},
            format="json",
        )
        assert init_res.status_code == 200
        assert init_res.data["mode"] == "bkash"
        assert init_res.data["paymentID"] == "TR0011TESTBKASH"
        assert "bkashURL" in init_res.data

        api_client.force_authenticate(user=None)
        cb_res = api_client.get(
            f"/api/payments/bkash/callback/?paymentID=TR0011TESTBKASH&status=success&order_id={order.id}&response_format=json"
        )
        assert cb_res.status_code == 200
        order.payment.refresh_from_db()
        order.refresh_from_db()
        assert order.payment.payment_status == Payment.PaymentStatus.PAID
        assert order.payment.payment_method == Payment.PaymentMethod.BKASH
        assert order.payment.transaction_reference == "BKTRX987654"
        assert order.status == Order.OrderStatus.CONFIRMED

    @override_settings(
        STRIPE_SECRET_KEY="",
        BKASH_APP_KEY="",
        PAYMENT_SANDBOX_FALLBACK=True,
    )
    def test_sandbox_fallback_for_stripe_and_bkash_and_idor_guard(
        self,
        api_client,
        users,
        catalog,
    ):
        customer_user = users["alice"]
        other_customer = users["bob"]
        order = self._create_order_for_customer(customer_user, catalog)

        # Unrelated customer cannot access another user's order payment
        api_client.force_authenticate(user=other_customer)
        idor_res = api_client.post(
            "/api/payments/initiate/",
            {"order_id": order.id, "provider": "bkash"},
            format="json",
        )
        assert idor_res.status_code == 404

        api_client.force_authenticate(user=customer_user)
        init_res = api_client.post(
            "/api/payments/initiate/",
            {"order_id": order.id, "provider": "bkash"},
            format="json",
        )
        assert init_res.status_code == 200
        assert init_res.data["mode"] == "sandbox"

        verify_res = api_client.post(
            "/api/payments/verify/",
            {
                "order_id": order.id,
                "provider": "bkash",
                "paymentID": init_res.data["paymentID"],
                "wallet_number": "01711-000000",
            },
            format="json",
        )
        assert verify_res.status_code == 200
        assert verify_res.data["verified"] is True
        order.payment.refresh_from_db()
        assert order.payment.payment_status == Payment.PaymentStatus.PAID

    def test_admin_can_toggle_payment_methods_and_blocks_disabled_checkout_and_last_active(
        self,
        api_client,
        users,
        catalog,
    ):
        # Public list auto-seeds all 5 methods as active
        list_res = api_client.get("/api/payment-methods/")
        assert list_res.status_code == 200
        assert len(list_res.data) == 5
        bkash_cfg = next(item for item in list_res.data if item["method"] == "bKash")

        # Customer cannot toggle payment methods
        api_client.force_authenticate(user=users["alice"])
        forbid_res = api_client.patch(
            f"/api/payment-methods/{bkash_cfg['id']}/",
            {"is_active": False},
            format="json",
        )
        assert forbid_res.status_code == 403

        # Admin disables bKash
        api_client.force_authenticate(user=users["admin"])
        disable_res = api_client.patch(
            f"/api/payment-methods/{bkash_cfg['id']}/",
            {"is_active": False},
            format="json",
        )
        assert disable_res.status_code == 200
        assert disable_res.data["is_active"] is False

        # Customer cannot initiate payment with disabled bKash
        order = self._create_order_for_customer(users["alice"], catalog)
        api_client.force_authenticate(user=users["alice"])
        blocked_init = api_client.post(
            "/api/payments/initiate/",
            {"order_id": order.id, "provider": "bkash"},
            format="json",
        )
        assert blocked_init.status_code == 400

        # Admin cannot disable the last remaining active method
        api_client.force_authenticate(user=users["admin"])
        others = [item for item in list_res.data if item["method"] != "bKash"]
        for item in others[:-1]:
            r = api_client.patch(
                f"/api/payment-methods/{item['id']}/",
                {"is_active": False},
                format="json",
            )
            assert r.status_code == 200
        last_item = others[-1]
        last_disable = api_client.patch(
            f"/api/payment-methods/{last_item['id']}/",
            {"is_active": False},
            format="json",
        )
        assert last_disable.status_code == 400

    @override_settings(STRIPE_WEBHOOK_SECRET="")
    def test_stripe_webhook_rejects_missing_secret_or_signature_cleanly(self, api_client):
        res_no_secret = api_client.post(
            "/api/payments/stripe/webhook/",
            data=b"{}",
            content_type="application/json",
            HTTP_STRIPE_SIGNATURE="t=123,v1=invalid",
        )
        assert res_no_secret.status_code == 400

        with override_settings(STRIPE_WEBHOOK_SECRET="whsec_unit_test_secret"):
            res_no_sig = api_client.post(
                "/api/payments/stripe/webhook/",
                data=b"{}",
                content_type="application/json",
            )
            assert res_no_sig.status_code == 400
