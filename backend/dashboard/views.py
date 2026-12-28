from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Count, F, Sum, Value
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from config.cache_utils import DASHBOARD_STATS_CACHE_KEY, safe_cache_get, safe_cache_set
from menu.models import Category, FoodItem
from orders.models import Order, OrderItem, Payment
from orders.queries import get_valid_sales_queryset, sum_decimal
from orders.serializers import OrderSerializer
from tables.models import RestaurantTable

User = get_user_model()


class DashboardStatisticsAPIView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        cached_payload = safe_cache_get(DASHBOARD_STATS_CACHE_KEY)
        if cached_payload is not None:
            return Response(cached_payload)

        now = timezone.now()
        today = now.date()

        total_food_items = FoodItem.objects.count()
        available_food_items = FoodItem.objects.filter(is_available=True).count()
        total_categories = Category.objects.count()
        total_customers = User.objects.filter(role=User.Role.CUSTOMER).count()
        total_tables = RestaurantTable.objects.count()
        available_tables = RestaurantTable.objects.filter(
            status=RestaurantTable.TableStatus.AVAILABLE
        ).count()

        total_orders = Order.objects.count()
        todays_orders = Order.objects.filter(created_at__date=today).count()
        pending_orders = Order.objects.filter(status__in=Order.ACTIVE_STATUSES).count()
        completed_orders = Order.objects.filter(status=Order.OrderStatus.COMPLETED).count()
        cancelled_orders = Order.objects.filter(status=Order.OrderStatus.CANCELLED).count()

        sales_qs = get_valid_sales_queryset()
        total_sales = sales_qs.aggregate(total=sum_decimal("total_amount"))["total"]

        todays_sales = sales_qs.filter(created_at__date=today).aggregate(
            total=sum_decimal("total_amount")
        )["total"]

        # Orders breakdown by status
        status_counts_raw = dict(
            Order.objects.values_list("status").annotate(cnt=Count("id"))
        )
        orders_by_status = [
            {"status": choice[0], "count": status_counts_raw.get(choice[0], 0)}
            for choice in Order.OrderStatus.choices
        ]

        # Last 7 days daily sales & order counts
        start_day = today - timedelta(days=6)
        daily_sales_map = {
            row["day"]: row["revenue"]
            for row in sales_qs.filter(created_at__date__gte=start_day)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(revenue=sum_decimal("total_amount"))
        }
        daily_orders_map = {
            row["day"]: row["count"]
            for row in Order.objects.filter(created_at__date__gte=start_day)
            .exclude(status=Order.OrderStatus.CANCELLED)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(count=Count("id"))
        }

        sales_trend = []
        for offset in range(7):
            day = start_day + timedelta(days=offset)
            rev = daily_sales_map.get(day, Decimal("0.00"))
            sales_trend.append(
                {
                    "date": day.isoformat(),
                    "label": day.strftime("%b %d"),
                    "sales": float(rev),
                    "orders": daily_orders_map.get(day, 0),
                }
            )

        top_foods = list(
            OrderItem.objects.filter(order__in=sales_qs)
            .values("food_name")
            .annotate(
                quantity_sold=Sum("quantity"),
                revenue=sum_decimal(F("unit_price") * F("quantity")),
            )
            .order_by("-quantity_sold", "-revenue")[:5]
        )

        recent_orders_qs = (
            Order.objects.select_related("customer", "table", "payment")
            .prefetch_related("items", "items__food_item")
            .order_by("-created_at")[:8]
        )

        payload = {
            "total_food_items": total_food_items,
            "available_food_items": available_food_items,
            "total_categories": total_categories,
            "total_customers": total_customers,
            "total_tables": total_tables,
            "available_tables": available_tables,
            "total_orders": total_orders,
            "todays_orders": todays_orders,
            "pending_orders": pending_orders,
            "completed_orders": completed_orders,
            "cancelled_orders": cancelled_orders,
            "total_sales": f"{total_sales:.2f}",
            "todays_sales": f"{todays_sales:.2f}",
            "orders_by_status": orders_by_status,
            "sales_trend": sales_trend,
            "top_foods": [
                {
                    "food_name": item["food_name"],
                    "quantity_sold": item["quantity_sold"],
                    "revenue": f"{item['revenue']:.2f}",
                }
                for item in top_foods
            ],
            "recent_orders": OrderSerializer(
                recent_orders_qs,
                many=True,
                context={"request": request},
            ).data,
        }
        safe_cache_set(DASHBOARD_STATS_CACHE_KEY, payload, timeout=60)
        return Response(payload)


class SalesReportAPIView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        try:
            days = max(1, min(365, int(request.query_params.get("days", 30))))
        except ValueError:
            days = 30

        today = timezone.now().date()
        start_date_str = request.query_params.get("start_date")
        end_date_str = request.query_params.get("end_date")

        if start_date_str and end_date_str:
            from datetime import date

            try:
                start_date = date.fromisoformat(start_date_str)
                end_date = date.fromisoformat(end_date_str)
            except ValueError:
                start_date = today - timedelta(days=days - 1)
                end_date = today
        else:
            end_date = today
            start_date = today - timedelta(days=days - 1)

        period_orders = Order.objects.filter(
            created_at__date__gte=start_date,
            created_at__date__lte=end_date,
        )
        valid_sales = get_valid_sales_queryset().filter(
            created_at__date__gte=start_date,
            created_at__date__lte=end_date,
        )

        total_revenue = valid_sales.aggregate(total=sum_decimal("total_amount"))["total"]

        valid_count = valid_sales.count()
        cancelled_count = period_orders.filter(status=Order.OrderStatus.CANCELLED).count()
        avg_order_value = (
            (total_revenue / valid_count).quantize(Decimal("0.01"))
            if valid_count > 0
            else Decimal("0.00")
        )

        daily_rows = (
            valid_sales.annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(
                orders_count=Count("id"),
                revenue=sum_decimal("total_amount"),
            )
            .order_by("day")
        )

        category_rows = (
            OrderItem.objects.filter(order__in=valid_sales)
            .values(category_name=Coalesce(F("food_item__category__name"), Value("Uncategorized")))
            .annotate(
                items_sold=Sum("quantity"),
                revenue=sum_decimal(F("unit_price") * F("quantity")),
            )
            .order_by("-revenue")
        )

        payment_rows = (
            Payment.objects.filter(order__in=valid_sales)
            .values("payment_method")
            .annotate(
                count=Count("id"),
                revenue=sum_decimal("amount"),
            )
            .order_by("-revenue")
        )

        top_items = (
            OrderItem.objects.filter(order__in=valid_sales)
            .values("food_name")
            .annotate(
                quantity_sold=Sum("quantity"),
                revenue=sum_decimal(F("unit_price") * F("quantity")),
            )
            .order_by("-revenue")[:10]
        )

        return Response(
            {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "summary": {
                    "total_revenue": f"{total_revenue:.2f}",
                    "valid_sales_count": valid_count,
                    "total_orders_in_period": period_orders.count(),
                    "cancelled_orders_count": cancelled_count,
                    "average_order_value": f"{avg_order_value:.2f}",
                },
                "daily_sales": [
                    {
                        "date": row["day"].isoformat(),
                        "label": row["day"].strftime("%b %d"),
                        "orders_count": row["orders_count"],
                        "revenue": float(row["revenue"]),
                    }
                    for row in daily_rows
                ],
                "category_sales": [
                    {
                        "category": row["category_name"],
                        "items_sold": row["items_sold"],
                        "revenue": float(row["revenue"]),
                    }
                    for row in category_rows
                ],
                "payment_methods": [
                    {
                        "payment_method": row["payment_method"],
                        "count": row["count"],
                        "revenue": float(row["revenue"]),
                    }
                    for row in payment_rows
                ],
                "top_selling_items": [
                    {
                        "food_name": row["food_name"],
                        "quantity_sold": row["quantity_sold"],
                        "revenue": f"{row['revenue']:.2f}",
                    }
                    for row in top_items
                ],
            }
        )
