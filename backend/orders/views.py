from django.db import transaction
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminOrStaffRole, IsAdminRole, IsCustomerRole

from .models import Cart, CartItem, Order, Payment
from .serializers import (
    BulkOrderStatusSerializer,
    CartItemAddSerializer,
    CartItemUpdateSerializer,
    CartSerializer,
    OrderCreateSerializer,
    OrderPaySerializer,
    OrderSerializer,
    OrderStatusUpdateSerializer,
    PaymentSerializer,
)
from .services import (
    create_order_for_user,
    process_simulated_payment,
    transition_order_status,
)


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
        quantity = serializer.validated_data["quantity"]

        cart_item, created = CartItem.objects.get_or_create(
            cart=cart,
            food_item=food,
            defaults={"quantity": quantity},
        )
        if not created:
            cart_item.quantity += quantity
            cart_item.save(update_fields=["quantity", "updated_at"])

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

        cart_item.quantity = serializer.validated_data["quantity"]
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
        if self.action in ("update_status", "bulk_status"):
            return [IsAdminOrStaffRole()]
        if self.action in ("update", "partial_update"):
            return [IsAdminRole()]
        return [IsAuthenticated(), IsOrderOwnerOrStaffOrAdmin()]

    def create(self, request, *args, **kwargs):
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
            notes=data.get("notes", ""),
            delivery_address=data.get("delivery_address", ""),
        )
        output = OrderSerializer(order, context={"request": request})
        return Response(output.data, status=status.HTTP_201_CREATED)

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
        return Response(
            {
                "restaurant_name": "Saffron Lounge",
                "bill_number": payment.bill_number,
                "order": OrderSerializer(order, context={"request": request}).data,
                "payment": PaymentSerializer(payment).data,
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
