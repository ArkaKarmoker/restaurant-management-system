import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import { adminApi } from "../../api/services";
import { ErrorState } from "../../components/StateViews";
import { ADMIN_PRIMARY_ACTION_CLASS, AdminPageHeader } from "../../components/ui/AdminPageHeader";
import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_WRAPPER_STYLE,
  ChartCard,
  ChartTooltip,
  formatCurrencyAxisTick,
} from "../../components/ui/ChartCard";
import { AdminSalesReportSkeleton } from "../../components/ui/Skeleton";
import { StatCard } from "../../components/ui/StatCard";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/Table";
import { useTableSort } from "../../hooks/useTableSort";
import type { SalesReport } from "../../types";
import { buildCsvContent, triggerCsvDownload } from "../../utils/csv";
import { formatCurrency, formatDecimal } from "../../utils/format";

type TopSellingItem = SalesReport["top_selling_items"][number];
const EMPTY_TOP_ITEMS: TopSellingItem[] = [];

const TOP_ITEM_SORT_ACCESSORS = {
  dish: (item: TopSellingItem) => item.food_name,
  units: (item: TopSellingItem) => item.quantity_sold,
  revenue: (item: TopSellingItem) => Number(item.revenue),
};

export const AdminSalesReportPage: React.FC = () => {
  const [days, setDays] = useState<number>(30);

  const {
    data: report,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["sales-report", days],
    queryFn: () => adminApi.getSalesReport({ days }),
  });

  const { sortedItems: sortedTopItems, getSortProps } = useTableSort(
    report?.top_selling_items ?? EMPTY_TOP_ITEMS,
    TOP_ITEM_SORT_ACCESSORS
  );

  if (isLoading) return <AdminSalesReportSkeleton />;
  if (isError || !report) {
    return <ErrorState title="Unable to load sales report" onRetry={() => refetch()} />;
  }

  const exportCsv = () => {
    const csvContent = buildCsvContent(
      ["Date", "Valid Orders", "Revenue ($)"],
      report.daily_sales.map((d) => [d.date, d.orders_count, formatDecimal(d.revenue)])
    );
    triggerCsvDownload(
      `saffron-lounge-sales-report-${report.start_date}-to-${report.end_date}.csv`,
      csvContent
    );
  };

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Sales & Revenue Report"
        description={`Period: ${report.start_date} to ${report.end_date} (Cancelled orders strictly excluded)`}
        className="sm:flex-col sm:items-start xl:flex-row xl:items-center"
        actions={
          <>
            <div
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
              role="group"
              aria-label="Report period"
            >
              {[7, 30, 90].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`inline-flex h-full items-center rounded-lg px-3 text-xs font-bold whitespace-nowrap transition ${
                    days === d
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Last {d} Days
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={exportCsv}
              className={`${ADMIN_PRIMARY_ACTION_CLASS} h-10`}
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Net Valid Revenue"
          value={formatCurrency(report.summary.total_revenue)}
          valueClassName="text-emerald-600"
        />
        <StatCard
          label="Completed / Paid Sales"
          value={report.summary.valid_sales_count}
        />
        <StatCard
          label="Average Order Value"
          value={formatCurrency(report.summary.average_order_value)}
          valueClassName="text-brand-600"
        />
        <StatCard
          label="Cancelled (Excluded)"
          value={report.summary.cancelled_orders_count}
          valueClassName="text-rose-600"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard
          title="Daily Revenue ($)"
          subtitle={`${report.daily_sales.length} active revenue ${
            report.daily_sales.length === 1 ? "day" : "days"
          } in period`}
          isEmpty={report.daily_sales.length === 0}
          emptyTitle="No daily revenue recorded"
          emptyDescription="Completed & paid orders in this date range will populate daily revenue bars."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={report.daily_sales}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid {...CHART_GRID_PROPS} vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tickMargin={10}
                minTickGap={16}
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
                cursor={CHART_BAR_CURSOR}
                wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    valueLabel="Revenue"
                    valueFormatter={formatCurrency}
                    color="#ea580c"
                    metaFormatter={(row) => [
                      { label: "Orders", value: String(row.orders_count ?? 0) },
                    ]}
                  />
                )}
              />
              <Bar dataKey="revenue" fill="#ea580c" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Revenue by Food Category ($)"
          subtitle="Gross sales ranked by category"
          isEmpty={report.category_sales.length === 0}
          emptyTitle="No category revenue recorded"
          emptyDescription="Menu category totals will appear once paid orders fall within this period."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={report.category_sales}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid {...CHART_GRID_PROPS} horizontal={false} />
              <XAxis
                type="number"
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                tick={CHART_AXIS_TICK_STYLE}
                tickFormatter={formatCurrencyAxisTick}
              />
              <YAxis
                type="category"
                dataKey="category"
                interval={0}
                width={126}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                tick={CHART_AXIS_TICK_STYLE}
                tickFormatter={(val: string) =>
                  val.length > 16 ? `${val.slice(0, 15)}…` : val
                }
              />
              <Tooltip
                cursor={CHART_BAR_CURSOR}
                wrapperStyle={CHART_TOOLTIP_WRAPPER_STYLE}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    valueLabel="Revenue"
                    valueFormatter={formatCurrency}
                    color="#0f172a"
                    metaFormatter={(row) => [
                      { label: "Items sold", value: String(row.items_sold ?? 0) },
                    ]}
                  />
                )}
              />
              <Bar dataKey="revenue" fill="#0f172a" radius={[0, 6, 6, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Payment Breakdown & Top Items */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-extrabold text-slate-900 mb-4">
            Payment Method Breakdown
          </h3>
          {report.payment_methods.length === 0 ? (
            <p className="text-sm text-slate-500">No payment data in selected period.</p>
          ) : (
            <div className="space-y-3">
              {report.payment_methods.map((pm) => (
                <div
                  key={pm.payment_method}
                  className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{pm.payment_method}</p>
                    <p className="text-xs text-slate-500">{pm.count} transactions</p>
                  </div>
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatCurrency(pm.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-extrabold text-slate-900 mb-4">
            Top Performing Menu Items
          </h3>
          <Table variant="flush">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pr-0" {...getSortProps("dish")}>
                  Dish Name
                </TableHead>
                <TableHead className="pr-0 text-center" {...getSortProps("units")}>
                  Units Sold
                </TableHead>
                <TableHead className="pr-0 text-right" {...getSortProps("revenue")}>
                  Gross Revenue
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedTopItems.map((item) => (
                <TableRow key={item.food_name}>
                  <TableCell className="pr-0 font-bold text-slate-900">{item.food_name}</TableCell>
                  <TableCell className="pr-0 text-center text-slate-700">{item.quantity_sold}</TableCell>
                  <TableCell className="pr-0 text-right font-extrabold text-emerald-700">
                    {formatCurrency(item.revenue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
};
