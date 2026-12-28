import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CalendarCheck,
  DollarSign,
  FolderKanban,
  ShoppingBag,
  Users,
  Utensils,
} from "lucide-react";
import { adminApi } from "../../api/services";
import { ErrorState } from "../../components/StateViews";
import { OrderStatusBadge, PaymentStatusBadge } from "../../components/StatusBadge";
import {
  ADMIN_PRIMARY_ACTION_CLASS,
  ADMIN_SECONDARY_ACTION_CLASS,
  AdminPageHeader,
} from "../../components/ui/AdminPageHeader";
import { InlineDivider } from "../../components/ui/InlineDivider";
import { AdminDashboardSkeleton } from "../../components/ui/Skeleton";
import {
  CHART_AREA_CURSOR,
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_WRAPPER_STYLE,
  ChartCard,
  ChartTooltip,
  formatCurrencyAxisTick,
} from "../../components/ui/ChartCard";
import { StatCard } from "../../components/ui/StatCard";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/Table";
import { useAuth } from "../../context/AuthContext";
import { useTableSort } from "../../hooks/useTableSort";
import type { Order, OrderStatus } from "../../types";
import { formatCurrency } from "../../utils/format";

const ORDER_STATUS_CHART_COLORS: Record<OrderStatus, string> = {
  Pending: "#d97706",
  Confirmed: "#2563eb",
  Preparing: "#4f46e5",
  Ready: "#0d9488",
  Completed: "#059669",
  Cancelled: "#e11d48",
};

const EMPTY_RECENT_ORDERS: Order[] = [];

const RECENT_ORDER_SORT_ACCESSORS = {
  order: (o: Order) => o.order_number,
  customer: (o: Order) => o.customer_name,
  type: (o: Order) => o.order_type,
  amount: (o: Order) => Number(o.total_amount),
  status: (o: Order) => o.status,
  payment: (o: Order) => o.payment?.payment_status ?? "",
};

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const {
    data: stats,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: adminApi.getDashboard,
    refetchInterval: 20000,
  });

  const { sortedItems: sortedRecentOrders, getSortProps } = useTableSort(
    stats?.recent_orders ?? EMPTY_RECENT_ORDERS,
    RECENT_ORDER_SORT_ACCESSORS
  );

  if (isLoading) return <AdminDashboardSkeleton />;
  if (isError || !stats) {
    return <ErrorState title="Could not load dashboard metrics" onRetry={() => refetch()} />;
  }

  const kpiCards = [
    {
      title: "Total Sales",
      value: formatCurrency(stats.total_sales),
      sub: `Today: ${formatCurrency(stats.todays_sales)} (excl. cancelled)`,
      icon: DollarSign,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      title: "Total Orders",
      value: stats.total_orders,
      sub: (
        <span className="inline-flex items-center gap-1.5">
          <span>{stats.pending_orders} active</span>
          <InlineDivider size="xs" />
          <span>{stats.completed_orders} completed</span>
        </span>
      ),
      icon: ShoppingBag,
      color: "bg-brand-50 text-brand-600",
    },
    {
      title: "Today's Orders",
      value: stats.todays_orders,
      sub: `${stats.cancelled_orders} total cancelled`,
      icon: CalendarCheck,
      color: "bg-sky-50 text-sky-600",
    },
    {
      title: "Total Food Items",
      value: stats.total_food_items,
      sub: `${stats.available_food_items} available on menu`,
      icon: Utensils,
      color: "bg-amber-50 text-amber-600",
    },
    {
      title: "Total Categories",
      value: stats.total_categories,
      sub: `${stats.available_tables}/${stats.total_tables} tables open`,
      icon: FolderKanban,
      color: "bg-purple-50 text-purple-600",
    },
    {
      title: "Total Customers",
      value: stats.total_customers,
      sub: "Registered customer accounts",
      icon: Users,
      color: "bg-indigo-50 text-indigo-600",
    },
  ];

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow={`Welcome back, ${user?.first_name || user?.username || "Admin"}`}
        title="Executive Overview"
        description="Real-time operational metrics, revenue performance, and incoming orders"
        actions={
          <>
            <Link to="/admin/orders" className={ADMIN_PRIMARY_ACTION_CLASS}>
              Manage Orders
            </Link>
            <Link to="/admin/reports" className={ADMIN_SECONDARY_ACTION_CLASS}>
              Sales Report
            </Link>
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => (
          <StatCard
            key={card.title}
            label={card.title}
            value={card.value}
            subtext={card.sub}
            icon={card.icon}
            iconClassName={card.color}
          />
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartCard
          className="lg:col-span-2"
          title="7-Day Revenue Trend"
          subtitle="Valid sales revenue across the last 7 days ($)"
          isEmpty={stats.sales_trend.length === 0}
          emptyTitle="No trend data recorded"
          emptyDescription="Recent completed sales will chart daily revenue performance here."
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={stats.sales_trend}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ea580c" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#ea580c" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid {...CHART_GRID_PROPS} vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                tick={CHART_AXIS_TICK_STYLE}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                width={52}
                tick={CHART_AXIS_TICK_STYLE}
                tickFormatter={formatCurrencyAxisTick}
              />
              <Tooltip
                cursor={CHART_AREA_CURSOR}
                wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    valueLabel="Sales"
                    valueFormatter={formatCurrency}
                    color="#ea580c"
                    metaFormatter={(row) => [
                      { label: "Orders", value: String(row.orders ?? 0) },
                    ]}
                  />
                )}
              />
              <Area
                type="monotone"
                dataKey="sales"
                stroke="#ea580c"
                strokeWidth={2.5}
                fill="url(#salesGrad)"
                activeDot={{ r: 5, fill: "#ea580c", stroke: "#ffffff", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Orders by Status"
          subtitle="Distribution across lifecycle stages"
          isEmpty={stats.orders_by_status.length === 0}
          emptyTitle="No order breakdown yet"
          emptyDescription="Status counts will appear once customer orders enter the queue."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={stats.orders_by_status}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid {...CHART_GRID_PROPS} horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                tick={CHART_AXIS_TICK_STYLE}
              />
              <YAxis
                type="category"
                dataKey="status"
                interval={0}
                width={84}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                tick={CHART_AXIS_TICK_STYLE}
              />
              <Tooltip
                cursor={CHART_BAR_CURSOR}
                wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    valueLabel="Orders"
                    valueFormatter={(v) => String(Math.round(v))}
                    resolveColor={(row) =>
                      ORDER_STATUS_CHART_COLORS[String(row.status) as OrderStatus] ?? "#0f172a"
                    }
                  />
                )}
              />
              <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={24}>
                {stats.orders_by_status.map((entry) => (
                  <Cell
                    key={entry.status}
                    fill={ORDER_STATUS_CHART_COLORS[entry.status] ?? "#0f172a"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Top Selling Foods & Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-extrabold text-slate-900 mb-4">Top Selling Dishes</h3>
          {stats.top_foods.length === 0 ? (
            <p className="text-sm text-slate-500">No completed sales recorded yet.</p>
          ) : (
            <div className="space-y-3.5">
              {stats.top_foods.map((item, idx) => (
                <div
                  key={item.food_name}
                  className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-extrabold text-brand-700">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {item.food_name}
                      </p>
                      <p className="text-xs text-slate-500">{item.quantity_sold} sold</p>
                    </div>
                  </div>
                  <span className="text-sm font-extrabold text-emerald-600 shrink-0">
                    {formatCurrency(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-extrabold text-slate-900">Recent Orders</h3>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:text-brand-700"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <Table variant="flush">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead {...getSortProps("order")}>Order #</TableHead>
                  <TableHead {...getSortProps("customer")}>Customer</TableHead>
                  <TableHead {...getSortProps("type")}>Type</TableHead>
                  <TableHead {...getSortProps("amount")}>Amount</TableHead>
                  <TableHead {...getSortProps("status")}>Status</TableHead>
                  <TableHead className="pr-0" {...getSortProps("payment")}>
                    Payment
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRecentOrders.map((ord) => (
                  <TableRow key={ord.id}>
                    <TableCell className="font-bold text-slate-900">
                      <Link to={`/orders/${ord.id}`} className="hover:text-brand-600">
                        {ord.order_number}
                      </Link>
                    </TableCell>
                    <TableCell className="text-slate-700">{ord.customer_name}</TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {ord.order_type}
                      {ord.table_number ? ` (${ord.table_number})` : ""}
                    </TableCell>
                    <TableCell className="font-bold text-slate-900">
                      {formatCurrency(ord.total_amount)}
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={ord.status} />
                    </TableCell>
                    <TableCell className="pr-0">
                      {ord.payment && <PaymentStatusBadge status={ord.payment.payment_status} />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );
};
