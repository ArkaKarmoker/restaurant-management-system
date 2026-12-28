import uuid
from decimal import Decimal
from typing import Iterable, Optional

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from config.cache_utils import bump_menu_cache
from menu.models import FoodAddOn, FoodItem, FoodVariation
from tables.models import RestaurantTable

from .models import Cart, Coupon, Order, OrderItem, Payment, PaymentMethodConfig, RestaurantSettings
from .serializers import resolve_variation_for_food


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
    discount_percent: Decimal = Decimal("0.00"),
    coupon_code: str = "",
    is_pos: bool = False,
    complete_immediately: bool = False,
    cash_received: Optional[Decimal] = None,
) -> Order:
    """
    Atomically validates availability and quantities, snapshots food names and unit prices
    from the database (never trusting client prices), calculates totals on the backend,
    creates Order + OrderItems + Payment, updates table occupancy if Dine-In, and clears
    the user's cart when ordering from cart.
    """
    cart = None
    # Each entry: (
    #   food_obj, qty, unit_price, original_unit_price, item_discount_amount,
    #   discount_label, addons_snapshot, variation_name, variation_price
    # )
    normalized_items: list[
        tuple[
            FoodItem,
            int,
            Decimal,
            Decimal,
            Decimal,
            str,
            list[dict],
            str,
            Optional[Decimal],
        ]
    ] = []

    if explicit_items is not None:
        raw_list = list(explicit_items)
        if not raw_list:
            raise ValidationError({"items": "Order must contain at least one item."})

        aggregated: dict[
            tuple[int, Optional[int], str],
            tuple[
                FoodItem,
                int,
                Decimal,
                Decimal,
                Decimal,
                str,
                list[dict],
                str,
                Optional[Decimal],
            ],
        ] = {}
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

            variation_obj: Optional[FoodVariation] = resolve_variation_for_food(
                food_obj,
                entry.get("variation_id"),
            )
            orig_base, eff_base, saved_base, discount_label = food_obj.get_effective_pricing(
                variation=variation_obj
            )
            var_name = variation_obj.name if variation_obj is not None else ""
            var_price = eff_base if variation_obj is not None else None

            addon_ids = sorted(set(entry.get("addon_ids") or []))
            addons_snapshot: list[dict] = []
            addons_total = Decimal("0.00")
            if addon_ids:
                addons = list(
                    food_obj.addons.filter(
                        id__in=addon_ids,
                        is_available=True,
                    ).order_by("id")
                )
                if len(addons) != len(addon_ids):
                    raise ValidationError(
                        {"items": f"One or more add-ons for '{food_obj.name}' are unavailable."}
                    )
                for a in addons:
                    addons_total += a.price
                    addons_snapshot.append(
                        {"id": a.id, "name": a.name, "price": f"{a.price:.2f}"}
                    )

            original_unit_price = (orig_base + addons_total).quantize(Decimal("0.01"))
            unit_price = (eff_base + addons_total).quantize(Decimal("0.01"))
            sig = ",".join(str(aid) for aid in addon_ids)
            key = (food_obj.pk, variation_obj.pk if variation_obj else None, sig)
            if key in aggregated:
                (
                    prev_food,
                    prev_qty,
                    prev_price,
                    prev_orig,
                    prev_disc,
                    prev_label,
                    prev_snap,
                    prev_vname,
                    prev_vprice,
                ) = aggregated[key]
                aggregated[key] = (
                    prev_food,
                    prev_qty + qty,
                    prev_price,
                    prev_orig,
                    prev_disc,
                    prev_label,
                    prev_snap,
                    prev_vname,
                    prev_vprice,
                )
            else:
                aggregated[key] = (
                    food_obj,
                    qty,
                    unit_price,
                    original_unit_price,
                    saved_base,
                    discount_label,
                    addons_snapshot,
                    var_name,
                    var_price,
                )

        normalized_items = list(aggregated.values())
    else:
        cart, _ = Cart.objects.get_or_create(user=user)
        cart_items = list(
            cart.items.select_related("food_item", "variation").prefetch_related("addons").all()
        )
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

            variation_obj = cart_item.variation
            if cart_item.variation_id:
                if variation_obj is None or not variation_obj.is_available:
                    raise ValidationError(
                        {
                            "items": (
                                f"Selected size for '{food_obj.name}' is no longer available. "
                                "Please update your cart."
                            )
                        }
                    )
            else:
                variation_obj = resolve_variation_for_food(food_obj, None)

            orig_base, eff_base, saved_base, discount_label = food_obj.get_effective_pricing(
                variation=variation_obj
            )
            var_name = variation_obj.name if variation_obj is not None else ""
            var_price = eff_base if variation_obj is not None else None

            addons_snapshot = []
            addons_total = Decimal("0.00")
            for addon in cart_item.addons.all().order_by("id"):
                if not addon.is_available:
                    raise ValidationError(
                        {"items": f"Add-on '{addon.name}' for '{food_obj.name}' is no longer available."}
                    )
                addons_total += addon.price
                addons_snapshot.append(
                    {"id": addon.id, "name": addon.name, "price": f"{addon.price:.2f}"}
                )

            original_unit_price = (orig_base + addons_total).quantize(Decimal("0.01"))
            unit_price = (eff_base + addons_total).quantize(Decimal("0.01"))
            normalized_items.append(
                (
                    food_obj,
                    cart_item.quantity,
                    unit_price,
                    original_unit_price,
                    saved_base,
                    discount_label,
                    addons_snapshot,
                    var_name,
                    var_price,
                )
            )

    # Lock all referenced FoodItem rows in deterministic PK order to prevent deadlocks
    # and enforce atomic fixed-stock checks across duplicate lines (same dish with different add-ons/sizes).
    qty_by_food_id: dict[int, int] = {}
    foods_by_id: dict[int, FoodItem] = {}
    for food_obj, qty, *_ in normalized_items:
        qty_by_food_id[food_obj.pk] = qty_by_food_id.get(food_obj.pk, 0) + qty

    locked_foods = list(
        FoodItem.objects.select_for_update()
        .filter(pk__in=sorted(qty_by_food_id.keys()))
        .order_by("pk")
    )
    for locked_food in locked_foods:
        foods_by_id[locked_food.pk] = locked_food
        total_req_qty = qty_by_food_id[locked_food.pk]
        if not locked_food.is_available:
            raise ValidationError(
                {"items": f"'{locked_food.name}' is currently unavailable."}
            )
        if locked_food.stock_quantity is not None:
            if locked_food.stock_quantity <= 0:
                raise ValidationError(
                    {"items": f"'{locked_food.name}' is currently out of stock."}
                )
            if locked_food.stock_quantity < total_req_qty:
                raise ValidationError(
                    {
                        "items": (
                            f"Only {locked_food.stock_quantity} left in stock for '{locked_food.name}'."
                        )
                    }
                )

    if table is not None:
        locked_table = RestaurantTable.objects.select_for_update().get(pk=table.pk)
        if locked_table.status == RestaurantTable.TableStatus.OCCUPIED:
            raise ValidationError({"table": f"Table {locked_table.table_number} is currently occupied."})
        table = locked_table

    if order_type != Order.OrderType.DINE_IN:
        table = None

    if not PaymentMethodConfig.is_method_active(payment_method):
        raise ValidationError(
            {"payment_method": f"Payment method '{payment_method}' is currently unavailable."}
        )

    subtotal = sum(
        (unit_price * qty for _, qty, unit_price, *_ in normalized_items),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))

    safe_discount_pct = Decimal(discount_percent or Decimal("0.00"))
    if safe_discount_pct < Decimal("0.00") or safe_discount_pct > Decimal("50.00"):
        raise ValidationError({"discount_percent": "Discount must be between 0% and 50%."})
    pos_discount = (subtotal * safe_discount_pct / Decimal("100")).quantize(Decimal("0.01"))

    applied_coupon: Optional[Coupon] = None
    applied_coupon_code = ""
    coupon_discount = Decimal("0.00")
    cleaned_code = (coupon_code or "").strip().upper()
    if cleaned_code:
        applied_coupon = (
            Coupon.objects.select_for_update().filter(code=cleaned_code).first()
        )
        if applied_coupon is None:
            raise ValidationError({"coupon_code": f"Invalid promo code '{cleaned_code}'."})
        coupon_err = applied_coupon.get_validation_error(subtotal)
        if coupon_err:
            raise ValidationError({"coupon_code": coupon_err})
        coupon_discount = applied_coupon.calculate_discount(subtotal)
        applied_coupon_code = applied_coupon.code

    discount_amount = min(subtotal, (pos_discount + coupon_discount).quantize(Decimal("0.01")))
    taxable_base = max(Decimal("0.00"), (subtotal - discount_amount).quantize(Decimal("0.01")))

    cfg = RestaurantSettings.load()
    service_charge_amount = (
        (taxable_base * cfg.service_charge_percentage / Decimal("100")).quantize(Decimal("0.01"))
        if order_type == Order.OrderType.DINE_IN
        else Decimal("0.00")
    )
    vat_amount = (
        (taxable_base + service_charge_amount) * cfg.vat_percentage / Decimal("100")
    ).quantize(Decimal("0.01"))

    if order_type == Order.OrderType.DELIVERY:
        if (
            cfg.free_delivery_threshold is not None
            and taxable_base >= cfg.free_delivery_threshold
        ):
            delivery_fee_amount = Decimal("0.00")
        else:
            delivery_fee_amount = Decimal(cfg.delivery_fee).quantize(Decimal("0.01"))
    else:
        delivery_fee_amount = Decimal("0.00")

    total_amount = (
        taxable_base + service_charge_amount + vat_amount + delivery_fee_amount
    ).quantize(Decimal("0.01"))

    if is_pos and pay_now and payment_method == Payment.PaymentMethod.CASH and cash_received is not None:
        if Decimal(cash_received) < total_amount:
            raise ValidationError(
                {"cash_received": "Cash received cannot be less than the total payable amount."}
            )

    if is_pos:
        initial_status = (
            Order.OrderStatus.COMPLETED
            if (complete_immediately and pay_now)
            else Order.OrderStatus.CONFIRMED
        )
    else:
        initial_status = Order.OrderStatus.PENDING

    order = Order.objects.create(
        customer=user,
        table=table,
        order_type=order_type,
        notes=notes,
        delivery_address=delivery_address,
        subtotal=subtotal,
        coupon=applied_coupon,
        coupon_code=applied_coupon_code,
        discount_amount=discount_amount,
        vat_percentage_snapshot=cfg.vat_percentage,
        vat_amount=vat_amount,
        service_charge_amount=service_charge_amount,
        delivery_fee_amount=delivery_fee_amount,
        total_amount=total_amount,
        status=initial_status,
    )

    # Atomically deduct stock for stock-tracked items
    any_stock_changed = False
    for food_pk, req_qty in qty_by_food_id.items():
        locked_food = foods_by_id[food_pk]
        if locked_food.stock_quantity is not None:
            locked_food.stock_quantity = max(0, locked_food.stock_quantity - req_qty)
            locked_food.save(update_fields=["stock_quantity", "updated_at"])
            any_stock_changed = True
    if any_stock_changed:
        bump_menu_cache()

    if applied_coupon is not None:
        applied_coupon.used_count += 1
        applied_coupon.save(update_fields=["used_count", "updated_at"])

    OrderItem.objects.bulk_create(
        [
            OrderItem(
                order=order,
                food_item=food,
                food_name=food.name,
                variation_name=var_name,
                variation_price=var_price,
                quantity=qty,
                original_unit_price=orig_unit,
                unit_price=unit_price,
                item_discount_amount=item_disc,
                discount_label=disc_label,
                addons_snapshot=addons_snapshot,
                stock_deducted=(foods_by_id[food.pk].stock_quantity is not None),
            )
            for (
                food,
                qty,
                unit_price,
                orig_unit,
                item_disc,
                disc_label,
                addons_snapshot,
                var_name,
                var_price,
            ) in normalized_items
        ]
    )

    if is_pos:
        is_instant_paid = bool(pay_now)
        tx_ref = f"POS-{uuid.uuid4().hex[:10].upper()}" if is_instant_paid else ""
    else:
        is_instant_paid = bool(
            pay_now and payment_method in (Payment.PaymentMethod.CARD, Payment.PaymentMethod.MOBILE_BANKING)
        )
        tx_ref = f"SIM-{uuid.uuid4().hex[:10].upper()}" if is_instant_paid else ""

    Payment.objects.create(
        order=order,
        payment_method=payment_method,
        payment_status=Payment.PaymentStatus.PAID if is_instant_paid else Payment.PaymentStatus.PENDING,
        amount=total_amount,
        transaction_reference=tx_ref,
        paid_at=timezone.now() if is_instant_paid else None,
    )

    if table is not None and initial_status != Order.OrderStatus.COMPLETED:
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

    previous_status = order.status
    order.status = new_status
    order.save(update_fields=["status", "updated_at"])

    if new_status == Order.OrderStatus.CANCELLED and previous_status != Order.OrderStatus.CANCELLED:
        deducted_items = list(
            order.items.filter(stock_deducted=True, food_item_id__isnull=False).order_by("food_item_id")
        )
        if deducted_items:
            restore_map: dict[int, int] = {}
            for item in deducted_items:
                restore_map[item.food_item_id] = restore_map.get(item.food_item_id, 0) + item.quantity
            locked_foods = list(
                FoodItem.objects.select_for_update()
                .filter(pk__in=sorted(restore_map.keys()))
                .order_by("pk")
            )
            for locked_food in locked_foods:
                if locked_food.stock_quantity is not None:
                    locked_food.stock_quantity += restore_map[locked_food.pk]
                    locked_food.save(update_fields=["stock_quantity", "updated_at"])
            order.items.filter(id__in=[i.id for i in deducted_items]).update(stock_deducted=False)
            bump_menu_cache()

        if order.coupon_id:
            locked_coupon = Coupon.objects.select_for_update().filter(pk=order.coupon_id).first()
            if locked_coupon and locked_coupon.used_count > 0:
                locked_coupon.used_count -= 1
                locked_coupon.save(update_fields=["used_count", "updated_at"])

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
