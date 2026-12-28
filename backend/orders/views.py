import hashlib
import json
import stripe
from django.conf import settings
from django.db import IntegrityError, transaction
from django.http import HttpResponse, HttpResponseRedirect
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrStaffRole, IsAdminRole, IsCustomerRole
from config.cache_utils import safe_cache_get, safe_cache_set
from config.demo_mode import (
    CORE_DEMO_COUPON_CODES,
    PROTECTED_PAYMENT_METHODS,
    PROTECTED_SETTINGS_FIELDS,
    is_demo_mode,
    raise_demo_blocked,
)

from .exchange_rates import fetch_bdt_exchange_rates, get_live_rate_for_currency
from .gateways import PaymentContext, _to_json_dict
from .models import (
    Cart,
    CartItem,
    Coupon,
    IdempotencyRecord,
    Order,
    Payment,
    PaymentMethodConfig,
    RestaurantSettings,
)
from .serializers import (
    BulkOrderStatusSerializer,
    CartItemAddSerializer,
    CartItemUpdateSerializer,
    CartSerializer,
    CouponSerializer,
    CouponValidateSerializer,
    OrderCreateSerializer,
    OrderPaySerializer,
    OrderSerializer,
    OrderStatusUpdateSerializer,
    PaymentInitiateSerializer,
    PaymentMethodConfigSerializer,
    PaymentSerializer,
    PaymentVerifySerializer,
    PosOrderCreateSerializer,
    RestaurantSettingsSerializer,
)
from .services import (
    create_order_for_user,
    process_simulated_payment,
    transition_order_status,
)


def _compute_payload_hash(data) -> str:
    try:
        canonical = json.dumps(data, sort_keys=True, default=str)
    except Exception:
        canonical = str(data)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _run_idempotent_order_action(request, endpoint: str, action_fn) -> Response:
    """
    Stripe-style Idempotency-Key handler backed by Redis + PostgreSQL/DB.
    - Same (user, endpoint, key) + same payload -> replays original response (X-Idempotent-Replayed: true).
    - Same (user, endpoint, key) + different payload -> 409 Conflict.
    """
    idem_key = (request.headers.get("Idempotency-Key") or "").strip()[:128]
    if not idem_key:
        return action_fn()

    payload_hash = _compute_payload_hash(request.data)
    cache_key = f"rms:idem:{request.user.id}:{endpoint}:{idem_key}"
    cached = safe_cache_get(cache_key)
    if isinstance(cached, dict):
        if cached.get("request_hash") != payload_hash:
            return Response(
                {"detail": "Idempotency-Key was already used with a different request payload."},
                status=status.HTTP_409_CONFLICT,
            )
        replayed = Response(cached["response_body"], status=cached["response_status"])
        replayed["X-Idempotent-Replayed"] = "true"
        return replayed

    existing = IdempotencyRecord.objects.filter(
        user=request.user,
        endpoint=endpoint,
        key=idem_key,
    ).first()
    if existing is not None:
        if existing.request_hash != payload_hash:
            return Response(
                {"detail": "Idempotency-Key was already used with a different request payload."},
                status=status.HTTP_409_CONFLICT,
            )
        safe_cache_set(
            cache_key,
            {
                "request_hash": existing.request_hash,
                "response_status": existing.response_status,
                "response_body": existing.response_body,
            },
            timeout=3600,
        )
        replayed = Response(existing.response_body, status=existing.response_status)
        replayed["X-Idempotent-Replayed"] = "true"
        return replayed

    resp: Response = action_fn()
    if 200 <= resp.status_code < 300:
        try:
            with transaction.atomic():
                IdempotencyRecord.objects.create(
                    user=request.user,
                    endpoint=endpoint,
                    key=idem_key,
                    request_hash=payload_hash,
                    response_status=resp.status_code,
                    response_body=resp.data,
                )
            safe_cache_set(
                cache_key,
                {
                    "request_hash": payload_hash,
                    "response_status": resp.status_code,
                    "response_body": resp.data,
                },
                timeout=3600,
            )
        except IntegrityError:
            winner = IdempotencyRecord.objects.filter(
                user=request.user,
                endpoint=endpoint,
                key=idem_key,
            ).first()
            if winner is not None:
                if winner.request_hash != payload_hash:
                    return Response(
                        {"detail": "Idempotency-Key was already used with a different request payload."},
                        status=status.HTTP_409_CONFLICT,
                    )
                replayed = Response(winner.response_body, status=winner.response_status)
                replayed["X-Idempotent-Replayed"] = "true"
                return replayed
    return resp


class IsOrderOwnerOrStaffOrAdmin(BasePermission):
    message = "You do not have permission to view or access this order."

    def has_object_permission(self, request, view, obj: Order) -> bool:
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_admin_role or user.is_staff_role:
            return True
        return obj.customer_id == user.id


class BaseCustomerCartAPIView(APIView):
    """Shared cart lookup and serialization helpers for authenticated customer cart views."""

    permission_classes = [IsCustomerRole]

    def get_cart(self, request) -> Cart:
        cart, _ = Cart.objects.get_or_create(user=request.user)
        return cart

    def cart_response(
        self, request, cart: Cart, status_code: int = status.HTTP_200_OK
    ) -> Response:
        return Response(
            CartSerializer(cart, context={"request": request}).data,
            status=status_code,
        )


class CartAPIView(BaseCustomerCartAPIView):
    def get(self, request):
        cart = self.get_cart(request)
        return self.cart_response(request, cart)


class CartItemCreateAPIView(BaseCustomerCartAPIView):
    def post(self, request):
        serializer = CartItemAddSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cart = self.get_cart(request)
        food = serializer.validated_data["food_item"]
        variation = serializer.validated_data.get("variation")
        variation_key = str(variation.id) if variation is not None else ""
        quantity = serializer.validated_data["quantity"]
        addons = serializer.validated_data.get("addons", [])
        addons_sig = ",".join(str(a.id) for a in sorted(addons, key=lambda x: x.id))

        cart_item, created = CartItem.objects.get_or_create(
            cart=cart,
            food_item=food,
            variation_key=variation_key,
            addons_signature=addons_sig,
            defaults={"quantity": quantity, "variation": variation},
        )
        if created and addons:
            cart_item.addons.set(addons)
        elif not created:
            if variation is not None and cart_item.variation_id != variation.id:
                cart_item.variation = variation
            new_qty = cart_item.quantity + quantity
            if food.stock_quantity is not None and new_qty > food.stock_quantity:
                raise ValidationError(
                    {"quantity": f"Only {food.stock_quantity} left in stock for '{food.name}'."}
                )
            cart_item.quantity = new_qty
            cart_item.save(update_fields=["quantity", "variation", "updated_at"])

        return self.cart_response(
            request,
            cart,
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CartItemDetailAPIView(BaseCustomerCartAPIView):
    def patch(self, request, pk: int):
        cart = self.get_cart(request)
        cart_item = get_object_or_404(CartItem, pk=pk, cart=cart)
        serializer = CartItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if not cart_item.food_item.is_available:
            raise ValidationError(
                {"detail": f"'{cart_item.food_item.name}' is no longer available."}
            )
        if cart_item.variation_id and (
            not cart_item.variation or not cart_item.variation.is_available
        ):
            raise ValidationError(
                {
                    "detail": (
                        f"Selected size for '{cart_item.food_item.name}' is no longer available."
                    )
                }
            )
        new_qty = serializer.validated_data["quantity"]
        if (
            cart_item.food_item.stock_quantity is not None
            and new_qty > cart_item.food_item.stock_quantity
        ):
            raise ValidationError(
                {
                    "quantity": (
                        f"Only {cart_item.food_item.stock_quantity} left in stock "
                        f"for '{cart_item.food_item.name}'."
                    )
                }
            )

        cart_item.quantity = new_qty
        cart_item.save(update_fields=["quantity", "updated_at"])
        return self.cart_response(request, cart)

    def delete(self, request, pk: int):
        cart = self.get_cart(request)
        cart_item = get_object_or_404(CartItem, pk=pk, cart=cart)
        cart_item.delete()
        return self.cart_response(request, cart)


class CartClearAPIView(BaseCustomerCartAPIView):
    def delete(self, request):
        cart = self.get_cart(request)
        cart.items.all().delete()
        return self.cart_response(request, cart)


class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated, IsOrderOwnerOrStaffOrAdmin]
    filterset_fields = ["status", "order_type", "payment__payment_status", "payment__payment_method"]
    search_fields = ["order_number", "customer__username", "customer__email", "customer__first_name", "customer__last_name"]
    ordering_fields = ["created_at", "total_amount", "status"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        base_qs = (
            Order.objects.select_related("customer", "table", "payment")
            .prefetch_related("items", "items__food_item")
            .order_by("-created_at")
        )
        if self.action == "list":
            user = self.request.user
            if not (user.is_admin_role or user.is_staff_role):
                return base_qs.filter(customer=user)
        return base_qs

    def get_permissions(self):
        if self.action == "create":
            return [IsCustomerRole()]
        if self.action in ("update_status", "bulk_status", "pos_create"):
            return [IsAdminOrStaffRole()]
        if self.action in ("update", "partial_update"):
            return [IsAdminRole()]
        return [IsAuthenticated(), IsOrderOwnerOrStaffOrAdmin()]

    def get_throttles(self):
        if getattr(self, "action", None) in ("create", "pos_create"):
            self.throttle_scope = "order_checkout"
        else:
            self.throttle_scope = None
        return super().get_throttles()

    def create(self, request, *args, **kwargs):
        def _do_create() -> Response:
            serializer = OrderCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data

            order = create_order_for_user(
                user=request.user,
                explicit_items=data.get("items") if "items" in data else None,
                table=data.get("table"),
                order_type=data.get("order_type", Order.OrderType.DINE_IN),
                payment_method=data.get("payment_method", Payment.PaymentMethod.CASH),
                pay_now=data.get("pay_now", False),
                coupon_code=data.get("coupon_code", ""),
                notes=data.get("notes", ""),
                delivery_address=data.get("delivery_address", ""),
            )
            output = OrderSerializer(order, context={"request": request})
            return Response(output.data, status=status.HTTP_201_CREATED)

        return _run_idempotent_order_action(request, "orders:create", _do_create)

    @action(
        detail=False,
        methods=["post"],
        url_path="pos",
        permission_classes=[IsAdminOrStaffRole],
    )
    def pos_create(self, request):
        """
        Counter Point-of-Sale (POS) order creation for Admin & Staff.
        Supports walk-in guests or registered customers, add-ons, discounts, coupons,
        immediate payment settlement (Cash/Card/MFS/bKash/Stripe), and change calculation.
        """
        def _do_pos_create() -> Response:
            serializer = PosOrderCreateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data

            order_customer = data.get("customer_id") or request.user
            guest_name = data.get("guest_name", "").strip()
            guest_phone = data.get("guest_phone", "").strip()
            raw_notes = data.get("notes", "").strip()

            guest_parts = [p for p in (guest_name, guest_phone) if p]
            if guest_parts:
                prefix = f"[POS Guest: {' | '.join(guest_parts)}]"
                combined_notes = f"{prefix} {raw_notes}".strip()
            else:
                combined_notes = raw_notes

            discount_percent = data.get("discount_percent") or 0
            cash_received = data.get("cash_received")

            order = create_order_for_user(
                user=order_customer,
                explicit_items=data["items"],
                table=data.get("table"),
                order_type=data.get("order_type", Order.OrderType.DINE_IN),
                payment_method=data.get("payment_method", Payment.PaymentMethod.CASH),
                pay_now=data.get("pay_now", True),
                notes=combined_notes,
                delivery_address=data.get("delivery_address", ""),
                discount_percent=discount_percent,
                coupon_code=data.get("coupon_code", ""),
                is_pos=True,
                complete_immediately=data.get("complete_immediately", False),
                cash_received=cash_received,
            )

            change_due = None
            if cash_received is not None and data.get("pay_now", True):
                change_due = f"{max(cash_received - order.total_amount, 0):.2f}"

            cashier_full = f"{request.user.first_name} {request.user.last_name}".strip()
            payload = dict(OrderSerializer(order, context={"request": request}).data)
            payload["pos_meta"] = {
                "cashier_name": cashier_full or request.user.username,
                "guest_name": guest_name,
                "guest_phone": guest_phone,
                "discount_percent": f"{discount_percent:.2f}",
                "discount_amount": f"{order.discount_amount:.2f}",
                "cash_received": f"{cash_received:.2f}" if cash_received is not None else None,
                "change_due": change_due,
            }
            return Response(payload, status=status.HTTP_201_CREATED)

        return _run_idempotent_order_action(request, "orders:pos", _do_pos_create)

    @action(
        detail=True,
        methods=["patch"],
        url_path="status",
        permission_classes=[IsAdminOrStaffRole],
    )
    def update_status(self, request, pk=None):
        order = self.get_object()
        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = transition_order_status(
            order=order,
            new_status=serializer.validated_data["status"],
        )
        return Response(OrderSerializer(updated, context={"request": request}).data)

    @action(
        detail=False,
        methods=["post"],
        url_path="bulk-status",
        permission_classes=[IsAdminOrStaffRole],
    )
    def bulk_status(self, request):
        """Atomically update statuses of multiple orders enforcing POS transition rules."""
        serializer = BulkOrderStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]
        new_status = serializer.validated_data["status"]

        if is_demo_mode() and new_status == Order.OrderStatus.CANCELLED:
            raise_demo_blocked("Bulk cancelling orders is disabled")

        with transaction.atomic():
            orders = list(
                Order.objects.select_related("table", "payment").filter(id__in=ids).order_by("id")
            )
            found_ids = [order.id for order in orders]
            for order in orders:
                transition_order_status(order=order, new_status=new_status)

        return Response(
            {
                "updated": len(found_ids),
                "updated_ids": found_ids,
                "not_found_ids": sorted(set(ids) - set(found_ids)),
                "status": new_status,
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=True,
        methods=["get"],
        url_path="bill",
    )
    def bill(self, request, pk=None):
        order = self.get_object()
        payment = getattr(order, "payment", None)
        if payment is None:
            payment = Payment.objects.create(
                order=order,
                payment_method=Payment.PaymentMethod.CASH,
                payment_status=Payment.PaymentStatus.PENDING,
                amount=order.total_amount,
            )
        cfg = RestaurantSettings.load()
        return Response(
            {
                "restaurant_name": cfg.restaurant_name,
                "bill_number": payment.bill_number,
                "order": OrderSerializer(order, context={"request": request}).data,
                "payment": PaymentSerializer(payment).data,
                "settings": RestaurantSettingsSerializer(cfg).data,
            }
        )

    @action(
        detail=True,
        methods=["post"],
        url_path="pay",
    )
    def pay(self, request, pk=None):
        order = self.get_object()
        serializer = OrderPaySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        method = serializer.validated_data.get("payment_method")
        requested_mark_paid = serializer.validated_data.get("mark_paid", True)

        user = request.user
        is_privileged = user.is_admin_role or user.is_staff_role
        effective_method = method or (order.payment.payment_method if hasattr(order, "payment") else Payment.PaymentMethod.CASH)

        # Customers can only pay with currently active payment methods.
        if not is_privileged and not PaymentMethodConfig.is_method_active(effective_method):
            raise ValidationError(
                {"payment_method": f"Payment method '{effective_method}' is currently unavailable."}
            )

        # Customers can instantly settle simulated Card / Mobile Banking bills;
        # Cash payments stay Pending until confirmed by Admin/Staff.
        if not is_privileged and effective_method == Payment.PaymentMethod.CASH:
            mark_paid = False
        else:
            mark_paid = requested_mark_paid

        payment = process_simulated_payment(
            order=order,
            payment_method=effective_method,
            mark_paid=mark_paid,
        )
        order.refresh_from_db()
        return Response(
            {
                "message": (
                    "Payment completed successfully."
                    if payment.payment_status == Payment.PaymentStatus.PAID
                    else "Payment method updated. Cash will be collected at the restaurant."
                ),
                "payment": PaymentSerializer(payment).data,
                "order": OrderSerializer(order, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class PaymentViewSet(viewsets.ModelViewSet):
    queryset = Payment.objects.select_related("order", "order__customer").order_by("-created_at")
    serializer_class = PaymentSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["payment_status", "payment_method"]
    search_fields = ["bill_number", "order__order_number", "order__customer__username", "transaction_reference"]
    ordering_fields = ["created_at", "amount", "paid_at"]
    http_method_names = ["get", "patch", "head", "options"]

    def partial_update(self, request, *args, **kwargs):
        payment = self.get_object()
        method = request.data.get("payment_method", payment.payment_method)
        new_status = request.data.get("payment_status", payment.payment_status)
        if new_status not in (Payment.PaymentStatus.PENDING, Payment.PaymentStatus.PAID):
            raise ValidationError({"payment_status": f"Invalid payment status '{new_status}'."})

        updated = process_simulated_payment(
            order=payment.order,
            payment_method=method,
            mark_paid=(new_status == Payment.PaymentStatus.PAID),
        )
        return Response(PaymentSerializer(updated).data)


def _get_accessible_order_for_payment(user, order_id: int) -> Order:
    qs = Order.objects.select_related("payment", "customer")
    if user.is_admin_role or user.is_staff_role:
        return get_object_or_404(qs, pk=order_id)
    return get_object_or_404(qs, pk=order_id, customer=user)


def _confirm_order_after_gateway_payment(order_id: int) -> None:
    """Atomically confirm a Pending order once Stripe or bKash payment is verified."""
    with transaction.atomic():
        locked_order = Order.objects.select_for_update().get(pk=order_id)
        if locked_order.status == Order.OrderStatus.PENDING:
            locked_order.status = Order.OrderStatus.CONFIRMED
            locked_order.save(update_fields=["status", "updated_at"])


class PaymentInitiateAPIView(APIView):
    """Initialize a Stripe PaymentIntent or bKash Checkout session for an order."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PaymentInitiateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order_id = serializer.validated_data["order_id"]
        provider = serializer.validated_data["provider"]

        order = _get_accessible_order_for_payment(request.user, order_id)
        if order.status == Order.OrderStatus.CANCELLED:
            return Response(
                {"detail": "Cannot initiate payment for a cancelled order."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_method = (
            Payment.PaymentMethod.STRIPE
            if provider == "stripe"
            else Payment.PaymentMethod.BKASH
        )
        if not PaymentMethodConfig.is_method_active(target_method):
            return Response(
                {"detail": f"{target_method} payment is currently disabled by the restaurant."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment, _ = Payment.objects.get_or_create(
            order=order,
            defaults={
                "payment_method": (
                    Payment.PaymentMethod.STRIPE
                    if provider == "stripe"
                    else Payment.PaymentMethod.BKASH
                ),
                "payment_status": Payment.PaymentStatus.PENDING,
                "amount": order.total_amount,
            },
        )
        if payment.payment_status == Payment.PaymentStatus.PAID:
            return Response(
                {"detail": "This order has already been paid."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        callback_base_url = request.build_absolute_uri("/").rstrip("/")
        try:
            with transaction.atomic():
                locked_payment = Payment.objects.select_for_update().get(pk=payment.pk)
                context = PaymentContext(provider)
                payload = context.create_payment(
                    order=order,
                    payment=locked_payment,
                    callback_base_url=callback_base_url,
                )
            return Response(payload, status=status.HTTP_200_OK)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            return Response(
                {"detail": f"Failed to initialize {provider} payment: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class PaymentVerifyAPIView(APIView):
    """Verify and finalize a Stripe or bKash payment."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PaymentVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order_id = serializer.validated_data["order_id"]
        provider = serializer.validated_data["provider"]

        order = _get_accessible_order_for_payment(request.user, order_id)
        if order.status == Order.OrderStatus.CANCELLED:
            return Response(
                {"detail": "Cannot verify payment for a cancelled order."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment = get_object_or_404(Payment, order=order)
        if payment.payment_status == Payment.PaymentStatus.PAID:
            return Response(
                {
                    "verified": True,
                    "message": "Payment already completed.",
                    "payment": PaymentSerializer(payment).data,
                    "order": OrderSerializer(order, context={"request": request}).data,
                },
                status=status.HTTP_200_OK,
            )

        try:
            context = PaymentContext(provider)
            is_verified = context.verify_payment(payment, serializer.validated_data)
        except Exception as exc:
            return Response(
                {"detail": f"Payment verification error: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if is_verified:
            _confirm_order_after_gateway_payment(order.id)
            order.refresh_from_db()
            return Response(
                {
                    "verified": True,
                    "message": f"{provider.capitalize()} payment verified and completed.",
                    "payment": PaymentSerializer(payment).data,
                    "order": OrderSerializer(order, context={"request": request}).data,
                },
                status=status.HTTP_200_OK,
            )

        return Response(
            {
                "verified": False,
                "detail": "Payment could not be verified as completed.",
                "payment": PaymentSerializer(payment).data,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )


class StripeWebhookAPIView(APIView):
    """Receive and verify asynchronous Stripe webhook events."""
    permission_classes = [AllowAny]

    def post(self, request):
        payload = request.body
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE")
        endpoint_secret = (getattr(settings, "STRIPE_WEBHOOK_SECRET", "") or "").strip()

        if not endpoint_secret or not sig_header:
            return HttpResponse(status=400)

        try:
            event = stripe.Webhook.construct_event(payload, sig_header, endpoint_secret)
        except (ValueError, TypeError, stripe.error.SignatureVerificationError):
            return HttpResponse(status=400)

        event_type = event.get("type")
        if event_type == "checkout.session.completed":
            session_obj = event["data"]["object"]
            session_id = session_obj.get("id")
            pi_id = session_obj.get("payment_intent")
            try:
                payment = Payment.objects.get(gateway_payment_id=session_id)
                if payment.payment_status != Payment.PaymentStatus.PAID:
                    payment.payment_method = Payment.PaymentMethod.STRIPE
                    payment.payment_status = Payment.PaymentStatus.PAID
                    payment.paid_at = payment.paid_at or timezone.now()
                    payment.transaction_reference = str(pi_id or session_id)[:80]
                    payment.gateway_response = _to_json_dict(session_obj)
                    payment.save()
                _confirm_order_after_gateway_payment(payment.order_id)
            except Payment.DoesNotExist:
                pass
        elif event_type == "payment_intent.succeeded":
            intent = event["data"]["object"]
            intent_id = intent.get("id")
            try:
                payment = Payment.objects.get(gateway_payment_id=intent_id)
                if payment.payment_status != Payment.PaymentStatus.PAID:
                    payment.payment_method = Payment.PaymentMethod.STRIPE
                    payment.payment_status = Payment.PaymentStatus.PAID
                    payment.paid_at = payment.paid_at or timezone.now()
                    payment.transaction_reference = str(intent_id)[:80]
                    payment.gateway_response = _to_json_dict(intent)
                    payment.save()
                _confirm_order_after_gateway_payment(payment.order_id)
            except Payment.DoesNotExist:
                pass
        elif event_type == "payment_intent.payment_failed":
            intent = event["data"]["object"]
            intent_id = intent.get("id")
            try:
                payment = Payment.objects.get(gateway_payment_id=intent_id)
                payment.gateway_response = _to_json_dict(intent)
                payment.save(update_fields=["gateway_response", "updated_at"])
            except Payment.DoesNotExist:
                pass

        return HttpResponse(status=200)


class BkashCallbackAPIView(APIView):
    """Handle bKash Tokenized Checkout callback and execute payment."""
    permission_classes = [AllowAny]

    def get(self, request):
        payment_id = request.GET.get("paymentID")
        status_param = request.GET.get("status", "").lower()
        order_id = request.GET.get("order_id")
        wants_json = (
            request.GET.get("response_format") == "json"
            or "application/json" in request.META.get("HTTP_ACCEPT", "")
        )
        frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173").rstrip("/")

        if not payment_id or not order_id:
            if wants_json:
                return Response(
                    {"detail": "Missing paymentID or order_id parameters."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return HttpResponseRedirect(f"{frontend_url}/orders?payment=failed")

        try:
            payment = Payment.objects.select_related("order").get(
                gateway_payment_id=payment_id,
                order_id=order_id,
            )
        except Payment.DoesNotExist:
            if wants_json:
                return Response({"detail": "Payment record not found."}, status=status.HTTP_404_NOT_FOUND)
            return HttpResponseRedirect(f"{frontend_url}/orders/{order_id}?payment=failed")

        if status_param == "success":
            try:
                is_verified = PaymentContext("bkash").verify_payment(
                    payment,
                    {"paymentID": payment_id},
                )
            except Exception as exc:
                if wants_json:
                    return Response(
                        {"detail": f"bKash execution failed: {exc}"},
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
                return HttpResponseRedirect(f"{frontend_url}/orders/{order_id}?payment=failed")

            if is_verified:
                _confirm_order_after_gateway_payment(payment.order_id)
                if wants_json:
                    return Response(
                        {
                            "message": "bKash payment successful.",
                            "payment": PaymentSerializer(payment).data,
                        },
                        status=status.HTTP_200_OK,
                    )
                return HttpResponseRedirect(f"{frontend_url}/orders/{order_id}?payment=success&provider=bkash")

            if wants_json:
                return Response(
                    {"detail": "bKash payment verification failed."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return HttpResponseRedirect(f"{frontend_url}/orders/{order_id}?payment=failed&provider=bkash")

        if wants_json:
            return Response(
                {"message": f"Payment {status_param or 'cancelled'}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return HttpResponseRedirect(f"{frontend_url}/orders/{order_id}?payment={status_param or 'cancelled'}&provider=bkash")


class PaymentMethodConfigViewSet(viewsets.ModelViewSet):
    """List available payment methods (public) and toggle Active/Inactive (Admin only)."""

    serializer_class = PaymentMethodConfigSerializer
    http_method_names = ["get", "patch", "head", "options"]
    pagination_class = None

    def get_queryset(self):
        return PaymentMethodConfig.ensure_defaults().order_by("display_order", "method")

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        return [IsAdminRole()]

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        new_active = serializer.validated_data.get("is_active", instance.is_active)

        if is_demo_mode() and not new_active and instance.method in PROTECTED_PAYMENT_METHODS:
            raise_demo_blocked(
                f"Disabling core payment method '{instance.method}' is disabled"
            )

        if instance.is_active and not new_active:
            other_active = (
                PaymentMethodConfig.objects.filter(is_active=True)
                .exclude(pk=instance.pk)
                .exists()
            )
            if not other_active:
                raise ValidationError(
                    {"is_active": "At least one payment method must remain active."}
                )

        serializer.save()
        return Response(serializer.data)


class RestaurantSettingsAPIView(APIView):
    """Public read / Admin update for dynamic restaurant branding, currency, VAT/BIN, and fees."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAdminRole()]

    def get(self, _request):
        cfg = RestaurantSettings.load()
        if cfg.auto_exchange_rate and cfg.currency_code != "BDT":
            live_rate, _ = get_live_rate_for_currency(cfg.currency_code)
            if live_rate is not None and live_rate != cfg.currency_exchange_rate:
                cfg.currency_exchange_rate = live_rate
                cfg.exchange_rate_updated_at = timezone.now()
                cfg.save()
        return Response(RestaurantSettingsSerializer(cfg).data)

    def patch(self, request):
        cfg = RestaurantSettings.load()
        serializer = RestaurantSettingsSerializer(cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        if is_demo_mode():
            blocked_fields = [
                field
                for field in PROTECTED_SETTINGS_FIELDS
                if field in serializer.validated_data
                and str(serializer.validated_data[field] or "").strip()
                != str(getattr(cfg, field) or "").strip()
            ]
            if blocked_fields:
                raise_demo_blocked(
                    "Editing restaurant branding, contact details, BIN, or receipt footer is disabled. "
                    "You can still test currency, VAT, service charge, and delivery fee settings"
                )

        saved = serializer.save()

        if saved.auto_exchange_rate:
            live_rate, _ = get_live_rate_for_currency(saved.currency_code)
            if live_rate is not None:
                saved.currency_exchange_rate = live_rate
                saved.exchange_rate_updated_at = timezone.now()
                saved.save()
        elif any(
            field in request.data
            for field in ("currency_code", "currency_exchange_rate", "auto_exchange_rate")
        ):
            saved.exchange_rate_updated_at = timezone.now()
            saved.save()

        return Response(RestaurantSettingsSerializer(saved).data)

    def put(self, request):
        return self.patch(request)


class ExchangeRatesAPIView(APIView):
    """Admin endpoint returning Redis-cached live BDT exchange rates from ExchangeRate-API."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        force_refresh = request.query_params.get("refresh", "").lower() in (
            "1",
            "true",
            "yes",
        )
        return Response(fetch_bdt_exchange_rates(force_refresh=force_refresh))


class CouponViewSet(viewsets.ModelViewSet):
    """Admin CRUD for promotional coupon codes + authenticated validation action."""

    serializer_class = CouponSerializer
    queryset = Coupon.objects.all().order_by("-is_active", "-created_at")
    filterset_fields = ["is_active", "discount_type"]
    search_fields = ["code", "description"]
    ordering_fields = ["code", "discount_value", "used_count", "created_at"]
    pagination_class = None

    def get_permissions(self):
        if self.action == "validate_code":
            return [IsAuthenticated()]
        return [IsAdminRole()]

    def perform_update(self, serializer):
        instance = self.get_object()
        if is_demo_mode() and instance.code in CORE_DEMO_COUPON_CODES:
            new_code = serializer.validated_data.get("code", instance.code)
            new_active = serializer.validated_data.get("is_active", instance.is_active)
            if new_code != instance.code or (instance.is_active and not new_active):
                raise_demo_blocked(
                    f"Renaming or disabling core promo coupon '{instance.code}' is disabled"
                )
        serializer.save()

    def perform_destroy(self, instance):
        if is_demo_mode() and instance.code in CORE_DEMO_COUPON_CODES:
            raise_demo_blocked(
                f"Deleting core promo coupon '{instance.code}' is disabled. Create a new promo code to test deletion"
            )
        instance.delete()

    @action(
        detail=False,
        methods=["post"],
        url_path="validate",
        permission_classes=[IsAuthenticated],
    )
    def validate_code(self, request):
        serializer = CouponValidateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = serializer.validated_data["code"].strip().upper()
        subtotal = serializer.validated_data["subtotal"]

        coupon = Coupon.objects.filter(code=code).first()
        if coupon is None:
            raise ValidationError({"code": f"Invalid promo code '{code}'."})

        err = coupon.get_validation_error(subtotal)
        if err:
            raise ValidationError({"code": err})

        discount_amount = coupon.calculate_discount(subtotal)
        return Response(
            {
                "valid": True,
                "coupon": CouponSerializer(coupon).data,
                "discount_amount": f"{discount_amount:.2f}",
                "subtotal_after_discount": f"{max(subtotal - discount_amount, 0):.2f}",
            }
        )
