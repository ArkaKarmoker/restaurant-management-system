from decimal import Decimal
from typing import Optional

from django.db.models import DecimalField, Q, QuerySet, Sum, Value
from django.db.models.functions import Coalesce

from .models import Order, Payment


def valid_sales_q(prefix: str = "") -> Q:
    """
    Business Rule 10: A cancelled order must never be treated as a completed sale.
    Builds a reusable Q expression matching non-cancelled orders that are either
    Completed or have a Paid payment record. Use `prefix="orders__"` when filtering
    across a reverse relation from User.
    """
    return ~Q(**{f"{prefix}status": Order.OrderStatus.CANCELLED}) & (
        Q(**{f"{prefix}status": Order.OrderStatus.COMPLETED})
        | Q(**{f"{prefix}payment__payment_status": Payment.PaymentStatus.PAID})
    )


def get_valid_sales_queryset() -> QuerySet[Order]:
    """Return all Order rows eligible for completed/paid revenue reporting."""
    return Order.objects.filter(valid_sales_q())


def sum_decimal(expr, *, filter: Optional[Q] = None) -> Coalesce:
    """Aggregate a numeric/F-expression into a 2-decimal Decimal defaulting to 0.00."""
    return Coalesce(
        Sum(expr, filter=filter),
        Value(Decimal("0.00")),
        output_field=DecimalField(max_digits=12, decimal_places=2),
    )
