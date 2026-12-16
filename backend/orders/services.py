import uuid
from decimal import Decimal
from typing import Iterable, Optional

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from menu.models import FoodItem
from tables.models import RestaurantTable

from .models import Cart, Order, OrderItem, Payment


@transaction.atomic
def create_order_for_user(
    *,
    user,
    explicit_items: Optional[Iterable[dict]] = None,
    table: Optional[RestaurantTable] = None,
    order_type: str = Order.OrderType.DINE_IN,
    payment_method: str = Payment.PaymentMethod.CASH,
    pay_now: bool = False,
    notes: str = "",
    delivery_address: str = "",
) -> Order:
    """
    Atomically validates availability and quantities, snapshots food names and unit prices
    from the database (never trusting client prices), calculates totals on the backend,
    creates Order + OrderItems + Payment, updates table occupancy if Dine-In, and clears
    the user's cart when ordering from cart.
    """
    cart = None
    normalized_items: list[tuple[FoodItem, int]] = []

    if explicit_items is not None:
        raw_list = list(explicit_items)
        if not raw_list:
            raise ValidationError({"items": "Order must contain at least one item."})

        aggregated: dict[int, int] = {}
        food_lookup: dict[int, FoodItem] = {}
        for entry in raw_list:
            food_obj = entry["food_item"]
            if isinstance(food_obj, int):
                try:
                    food_obj = FoodItem.objects.select_for_update().get(pk=food_obj)
                except FoodItem.DoesNotExist as exc:
                    raise ValidationError({"items": f"Food item {entry['food_item']} does not exist."}) from exc
            else:
                food_obj = FoodItem.objects.select_for_update().get(pk=food_obj.pk)

            qty = int(entry["quantity"])
            if qty <= 0:
                raise ValidationError({"items": "Order quantities must be greater than zero."})
            if not food_obj.is_available:
                raise ValidationError(
                    {"items": f"'{food_obj.name}' is currently unavailable and cannot be ordered."}
                )

            aggregated[food_obj.pk] = aggregated.get(food_obj.pk, 0) + qty
            food_lookup[food_obj.pk] = food_obj

        for food_id, qty in aggregated.items():
            normalized_items.append((food_lookup[food_id], qty))
    else:
        cart, _ = Cart.objects.get_or_create(user=user)
        cart_items = list(cart.items.select_related("food_item").all())
        if not cart_items:
            raise ValidationError({"detail": "Cannot place an order with an empty cart."})

        for cart_item in cart_items:
            food_obj = FoodItem.objects.select_for_update().get(pk=cart_item.food_item_id)
            if cart_item.quantity <= 0:
                raise ValidationError({"items": "Order quantities must be greater than zero."})
            if not food_obj.is_available:
                raise ValidationError(
                    {"items": f"'{food_obj.name}' is currently unavailable. Please remove it from your cart."}
                )
            normalized_items.append((food_obj, cart_item.quantity))

    if table is not None:
        locked_table = RestaurantTable.objects.select_for_update().get(pk=table.pk)
        if locked_table.status == RestaurantTable.TableStatus.OCCUPIED:
            raise ValidationError({"table": f"Table {locked_table.table_number} is currently occupied."})
        table = locked_table

    if order_type != Order.OrderType.DINE_IN:
        table = None

    subtotal = sum(
        (food.price * qty for food, qty in normalized_items),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))

    order = Order.objects.create(
        customer=user,
        table=table,
        order_type=order_type,
        notes=notes,
        delivery_address=delivery_address,
        subtotal=subtotal,
        total_amount=subtotal,
        status=Order.OrderStatus.PENDING,
    )

    OrderItem.objects.bulk_create(
        [
            OrderItem(
                order=order,
                food_item=food,
                food_name=food.name,
                quantity=qty,
                unit_price=food.price,
            )
            for food, qty in normalized_items
        ]
    )

    is_instant_paid = bool(
        pay_now and payment_method in (Payment.PaymentMethod.CARD, Payment.PaymentMethod.MOBILE_BANKING)
    )
    Payment.objects.create(
        order=order,
        payment_method=payment_method,
        payment_status=Payment.PaymentStatus.PAID if is_instant_paid else Payment.PaymentStatus.PENDING,
        amount=subtotal,
        transaction_reference=(
            f"SIM-{uuid.uuid4().hex[:10].upper()}" if is_instant_paid else ""
        ),
        paid_at=timezone.now() if is_instant_paid else None,
    )

    if table is not None:
        table.status = RestaurantTable.TableStatus.OCCUPIED
        table.save(update_fields=["status", "updated_at"])

    if cart is not None:
        cart.items.all().delete()

    return order


@transaction.atomic
def transition_order_status(*, order: Order, new_status: str) -> Order:
    """
    Updates an order's status while enforcing business rules:
    - Cancelled orders cannot become Completed sales (and Completed orders cannot be Cancelled).
    - Completing an order settles any pending bill as Paid.
    - Cancelling an order ensures its payment is reverted to Pending (not counted as Paid revenue)
      and frees an occupied table if no other active orders share it.
    """
    valid_statuses = {choice[0] for choice in Order.OrderStatus.choices}
    if new_status not in valid_statuses:
        raise ValidationError({"status": f"Invalid order status '{new_status}'."})

    if order.status == Order.OrderStatus.CANCELLED and new_status != Order.OrderStatus.CANCELLED:
        raise ValidationError({"status": "A cancelled order cannot be reopened or marked as completed."})

    if order.status == Order.OrderStatus.COMPLETED and new_status == Order.OrderStatus.CANCELLED:
        raise ValidationError({"status": "A completed order cannot be cancelled."})

    order.status = new_status
    order.save(update_fields=["status", "updated_at"])

    payment = getattr(order, "payment", None)
    if payment is not None:
        if new_status == Order.OrderStatus.COMPLETED and payment.payment_status != Payment.PaymentStatus.PAID:
            payment.payment_status = Payment.PaymentStatus.PAID
            payment.paid_at = timezone.now()
            if not payment.transaction_reference:
                payment.transaction_reference = f"SETTLED-{uuid.uuid4().hex[:8].upper()}"
            payment.save(update_fields=["payment_status", "paid_at", "transaction_reference", "updated_at"])
        elif new_status == Order.OrderStatus.CANCELLED and payment.payment_status == Payment.PaymentStatus.PAID:
            payment.payment_status = Payment.PaymentStatus.PENDING
            payment.paid_at = None
            payment.save(update_fields=["payment_status", "paid_at", "updated_at"])

    if order.table_id and new_status in (Order.OrderStatus.COMPLETED, Order.OrderStatus.CANCELLED):
        still_active = Order.objects.filter(
            table_id=order.table_id,
            status__in=Order.ACTIVE_STATUSES,
        ).exclude(pk=order.pk).exists()
        if not still_active:
            RestaurantTable.objects.filter(pk=order.table_id).update(
                status=RestaurantTable.TableStatus.AVAILABLE,
                updated_at=timezone.now(),
            )

    return order


@transaction.atomic
def process_simulated_payment(
    *,
    order: Order,
    payment_method: Optional[str] = None,
    mark_paid: bool = True,
) -> Payment:
    if order.status == Order.OrderStatus.CANCELLED:
        raise ValidationError({"detail": "Cannot process payment for a cancelled order."})

    payment, _ = Payment.objects.get_or_create(
        order=order,
        defaults={
            "payment_method": payment_method or Payment.PaymentMethod.CASH,
            "payment_status": Payment.PaymentStatus.PENDING,
            "amount": order.total_amount,
        },
    )

    if payment_method:
        valid_methods = {choice[0] for choice in Payment.PaymentMethod.choices}
        if payment_method not in valid_methods:
            raise ValidationError({"payment_method": f"Invalid payment method '{payment_method}'."})
        payment.payment_method = payment_method

    payment.amount = order.total_amount

    if mark_paid:
        payment.payment_status = Payment.PaymentStatus.PAID
        if not payment.paid_at:
            payment.paid_at = timezone.now()
        if not payment.transaction_reference:
            payment.transaction_reference = f"SIM-{uuid.uuid4().hex[:10].upper()}"
    else:
        payment.payment_status = Payment.PaymentStatus.PENDING
        payment.paid_at = None

    payment.save()
    return payment
