import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, Receipt, ShoppingBag } from "lucide-react";
import { ordersApi } from "../../api/services";
import { EmptyState, ErrorState } from "../../components/StateViews";
import { buttonVariants } from "../../components/ui/Button";
import { FilterPills } from "../../components/ui/FilterPills";
import { PageContainer } from "../../components/ui/PageContainer";
import { OrdersListSkeleton } from "../../components/ui/Skeleton";
import { OrderStatusBadge, PaymentStatusBadge } from "../../components/StatusBadge";
import type { OrderStatus } from "../../types";
import { formatCurrency, formatDateTime } from "../../utils/format";

const STATUS_FILTERS: Array<OrderStatus | "ALL"> = [
  "ALL",
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready",
  "Completed",
  "Cancelled",
];

export const MyOrdersPage: React.FC = () => {
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");

  const {
    data: orders = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["orders", { statusFilter }],
    queryFn: () =>
      ordersApi.getOrders({
        status: statusFilter === "ALL" ? undefined : statusFilter,
      }),
    refetchInterval: 15000,
  });

  return (
    <PageContainer maxWidth="6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">My Orders</h1>
          <p className="text-sm text-slate-500 mt-1">
            Track real-time kitchen preparation and access your digital receipts
          </p>
        </div>
        <Link to="/menu" className={buttonVariants({ size: "lg", className: "self-start" })}>
          <ShoppingBag className="h-4 w-4" /> Order More Food
        </Link>
      </div>

      {/* Status Filter Tabs */}
      <FilterPills
        items={STATUS_FILTERS.map((st) => ({
          id: st,
          label: st === "ALL" ? "All Orders" : st,
        }))}
        activeId={statusFilter}
        onSelect={(id) => setStatusFilter(id as OrderStatus | "ALL")}
        className="mb-6"
      />

      {isLoading ? (
        <OrdersListSkeleton withHeading={false} />
      ) : isError ? (
        <ErrorState title="Could not load orders" onRetry={() => refetch()} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders found"
          description={
            statusFilter === "ALL"
              ? "You haven't placed any food orders yet."
              : `You have no orders with status "${statusFilter}".`
          }
          action={
            <Link to="/menu" className={buttonVariants({ size: "lg", className: "px-5" })}>
              Browse Food Menu
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-brand-300 transition"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-extrabold text-slate-900">
                      {order.order_number}
                    </span>
                    <OrderStatusBadge status={order.status} />
                    {order.payment && (
                      <PaymentStatusBadge status={order.payment.payment_status} />
                    )}
                  </div>
                  <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDateTime(order.created_at)} &bull; {order.order_type}
                    {order.table_number && ` (Table ${order.table_number})`}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Total Bill</p>
                    <p className="text-lg font-extrabold text-brand-600">
                      {formatCurrency(order.total_amount)}
                    </p>
                  </div>
                  <Link
                    to={`/orders/${order.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-600 transition"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Track & Bill
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {order.items.map((item) => (
                  <span
                    key={item.id}
                    className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {item.quantity} &times; {item.food_name}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
};
