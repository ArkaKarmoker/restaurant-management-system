import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Eye, FileText, Mail, MapPin, Phone, Receipt, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { ordersApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { OrderStatusBadge, PaymentStatusBadge } from "../../components/StatusBadge";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { BulkActionBar } from "../../components/ui/BulkActionBar";
import { Checkbox } from "../../components/ui/Checkbox";
import { InlineDivider } from "../../components/ui/InlineDivider";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { RowActionButton } from "../../components/ui/RowActionButton";
import { AdminTableSkeleton } from "../../components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/Table";
import { TableToolbar } from "../../components/ui/TableToolbar";
import { TablePagination } from "../../components/ui/TablePagination";
import { SelectDropdown } from "../../components/ui/select";
import { usePagination } from "../../hooks/usePagination";
import { useRowSelection } from "../../hooks/useRowSelection";
import { useTableSort } from "../../hooks/useTableSort";
import type { Order, OrderStatus } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatCurrency, formatDate, formatDateTime, formatDecimal, formatTime } from "../../utils/format";

const ORDER_CSV_COLUMNS: CsvColumn<Order>[] = [
  { header: "Order #", value: (o) => o.order_number },
  { header: "Dining Mode", value: (o) => o.order_type },
  { header: "Table", value: (o) => o.table_number ?? "" },
  { header: "Customer Name", value: (o) => o.customer_name },
  { header: "Customer Username", value: (o) => o.customer_username },
  { header: "Customer Email", value: (o) => o.customer_email },
  { header: "Customer Phone", value: (o) => o.customer_phone },
  {
    header: "Items",
    value: (o) =>
      o.items.map((it) => `${it.quantity}x ${it.food_name} ($${formatDecimal(it.subtotal)})`).join("; "),
  },
  { header: "Subtotal ($)", value: (o) => formatDecimal(o.subtotal) },
  { header: "Total ($)", value: (o) => formatDecimal(o.total_amount) },
  { header: "Payment Status", value: (o) => o.payment?.payment_status ?? "" },
  { header: "Payment Method", value: (o) => o.payment?.payment_method ?? "" },
  { header: "Order Status", value: (o) => o.status },
  { header: "Delivery Address", value: (o) => o.delivery_address },
  { header: "Kitchen Notes", value: (o) => o.notes },
  { header: "Created At", value: (o) => formatDateTime(o.created_at) },
];

const ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready",
  "Completed",
  "Cancelled",
];

const ORDER_SORT_ACCESSORS = {
  order: (o: Order) => o.order_number,
  customer: (o: Order) => o.customer_name,
  items: (o: Order) => o.items.reduce((sum, it) => sum + it.quantity, 0),
  total: (o: Order) => Number(o.total_amount),
  payment: (o: Order) => o.payment?.payment_status ?? "",
  status: (o: Order) => o.status,
};

export const AdminOrdersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [viewTarget, setViewTarget] = useState<Order | null>(null);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>("Confirmed");
  const [bulkCancelOpen, setBulkCancelOpen] = useState(false);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["orders", { statusFilter, typeFilter, search }],
    queryFn: () =>
      ordersApi.getOrders({
        status: statusFilter || undefined,
        order_type: typeFilter || undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 12000,
  });

  const {
    sortedItems: sortedOrders,
    sortResetKey,
    getSortProps,
  } = useTableSort(orders, ORDER_SORT_ACCESSORS);

  const { paginatedItems: pagedOrders, paginationProps } = usePagination(sortedOrders, {
    resetDeps: [statusFilter, typeFilter, search, sortResetKey],
  });

  // Completed and Cancelled orders are terminal for POS/accounting integrity and cannot be bulk-modified.
  const selectableOrders = sortedOrders.filter(
    (o) => o.status !== "Completed" && o.status !== "Cancelled"
  );
  const selection = useRowSelection(selectableOrders, (o) => o.id);
  const pageIds = pagedOrders
    .filter((o) => o.status !== "Completed" && o.status !== "Cancelled")
    .map((o) => o.id);
  const pageSelectionState = selection.getPageState(pageIds);

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: OrderStatus }) =>
      ordersApi.updateOrderStatus(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      toast.success(`Order ${updated.order_number} marked as ${updated.status}`);
    },
  });

  const bulkStatusMutation = useMutation({
    mutationFn: ({ ids, status }: { ids: number[]; status: OrderStatus }) =>
      ordersApi.bulkUpdateOrderStatus(ids, status),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      setBulkCancelOpen(false);
      selection.clear();
      toast.success(
        `${result.updated} order${result.updated === 1 ? "" : "s"} marked as ${result.status}`
      );
    },
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Order & Kitchen Queue"
        description="Inspect incoming customer orders and update kitchen preparation statuses"
      />

      {/* Filters */}
      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by order ID or customer..."
        filters={[
          {
            id: "status",
            value: statusFilter,
            onValueChange: setStatusFilter,
            ariaLabel: "Filter by order status",
            className: "min-w-[165px]",
            options: [
              { value: "", label: "All Statuses" },
              ...ORDER_STATUSES.map((st) => ({ value: st, label: st })),
            ],
          },
          {
            id: "dining-mode",
            value: typeFilter,
            onValueChange: setTypeFilter,
            ariaLabel: "Filter by dining mode",
            className: "min-w-[175px]",
            options: [
              { value: "", label: "All Dining Modes" },
              { value: "Dine-In", label: "Dine-In" },
              { value: "Takeaway", label: "Takeaway" },
              { value: "Delivery", label: "Delivery" },
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading orders"
          columns={[
            { header: "", kind: "checkbox" },
            { header: "Order", kind: "stack" },
            { header: "Customer", kind: "stack" },
            { header: "Items", kind: "stack" },
            { header: "Total", kind: "text" },
            { header: "Payment", kind: "pill" },
            { header: "Status", kind: "pill" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No matching orders"
          description="Incoming customer orders will appear here automatically."
        />
      ) : (
        <TableContainer
          header={
            <BulkActionBar
              noun="order"
              selectedCount={selection.selectedCount}
              totalCount={selection.totalCount}
              pageSelectedAll={pageSelectionState === "all"}
              onSelectAll={selection.selectAll}
              onClear={selection.clear}
              actions={
                <>
                  <SelectDropdown
                    value={bulkStatus}
                    disabled={bulkStatusMutation.isPending}
                    ariaLabel="Bulk order status"
                    size="sm"
                    className="w-[132px]"
                    onValueChange={(val) => setBulkStatus(val as OrderStatus)}
                    options={ORDER_STATUSES.map((st) => ({ value: st, label: st }))}
                  />
                  <Button
                    variant={bulkStatus === "Cancelled" ? "danger" : "primary"}
                    size="xs"
                    disabled={bulkStatusMutation.isPending}
                    onClick={() => {
                      if (bulkStatus === "Cancelled") {
                        setBulkCancelOpen(true);
                      } else {
                        bulkStatusMutation.mutate({
                          ids: selection.selectedIds as number[],
                          status: bulkStatus,
                        });
                      }
                    }}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {bulkStatusMutation.isPending ? "Updating..." : "Apply Status"}
                  </Button>
                </>
              }
            />
          }
          footer={
            <TablePagination
              {...paginationProps}
              onExportCsv={() =>
                downloadTableCsv({
                  filename: "saffron-lounge-orders.csv",
                  columns: ORDER_CSV_COLUMNS,
                  rows: sortedOrders,
                })
              }
            />
          }
        >
          <Table className="[&_th]:px-1.5 [&_td]:px-1.5 [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 [&_th:last-child]:pr-4 [&_td:last-child]:pr-4">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10">
                  <Checkbox
                    aria-label={
                      pageSelectionState === "all"
                        ? "Deselect all modifiable orders on this page"
                        : "Select all modifiable orders on this page"
                    }
                    checked={pageSelectionState === "all"}
                    indeterminate={pageSelectionState === "some"}
                    disabled={pageIds.length === 0}
                    onChange={() => selection.togglePage(pageIds)}
                  />
                </TableHead>
                <TableHead {...getSortProps("order")}>Order</TableHead>
                <TableHead {...getSortProps("customer")}>Customer</TableHead>
                <TableHead {...getSortProps("items")}>Items</TableHead>
                <TableHead {...getSortProps("total")}>Total</TableHead>
                <TableHead {...getSortProps("payment")}>Payment</TableHead>
                <TableHead {...getSortProps("status")}>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedOrders.map((order) => {
                const isFinal = order.status === "Cancelled" || order.status === "Completed";
                const rowSelected = !isFinal && selection.isSelected(order.id);
                return (
                  <TableRow
                    key={order.id}
                    data-state={rowSelected ? "selected" : undefined}
                    className={rowSelected ? "bg-brand-50/50 hover:bg-brand-50/70" : undefined}
                  >
                    <TableCell className="w-10">
                      <Checkbox
                        aria-label={`Select ${order.order_number}`}
                        checked={rowSelected}
                        disabled={isFinal}
                        title={
                          isFinal
                            ? "Completed and cancelled orders cannot be bulk modified"
                            : undefined
                        }
                        onChange={(e) =>
                          selection.toggle(order.id, {
                            shiftKey: Boolean((e.nativeEvent as MouseEvent).shiftKey),
                            orderedIds: pageIds,
                          })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Link
                        to={`/orders/${order.id}`}
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900 hover:text-brand-600 whitespace-nowrap"
                      >
                        {order.order_number}
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                      </Link>
                      <p className="text-xs text-slate-500 mt-0.5 whitespace-nowrap">
                        {order.order_type}
                        {order.table_number && (
                          <>
                            <InlineDivider size="xs" spaced />
                            {order.table_number}
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 whitespace-nowrap">
                        {formatDate(order.created_at)} {formatTime(order.created_at)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 truncate max-w-[96px]">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-slate-500 truncate max-w-[96px]">
                        {order.customer_email}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5 text-xs text-slate-700 max-w-[96px]">
                        {order.items.map((it) => (
                          <p key={it.id} className="truncate" title={`${it.quantity}× ${it.food_name}`}>
                            <strong>{it.quantity}&times;</strong> {it.food_name}
                          </p>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="font-extrabold text-slate-900 whitespace-nowrap">
                      {formatCurrency(order.total_amount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {order.payment && (
                        <div className="space-y-1">
                          <PaymentStatusBadge status={order.payment.payment_status} />
                          <p className="text-[11px] text-slate-500">
                            {order.payment.payment_method}
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <OrderStatusBadge status={order.status} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <SelectDropdown
                          value={order.status}
                          disabled={isFinal || statusMutation.isPending}
                          ariaLabel={`Change status for ${order.order_number}`}
                          size="sm"
                          className="w-[106px]"
                          onValueChange={(val) =>
                            statusMutation.mutate({
                              id: order.id,
                              status: val as OrderStatus,
                            })
                          }
                          options={ORDER_STATUSES.map((st) => ({
                            value: st,
                            label: st,
                            disabled: order.status === "Completed" && st === "Cancelled",
                          }))}
                        />
                        <RowActionButton
                          label="View Order"
                          ariaLabel={`View ${order.order_number}`}
                          onClick={() => setViewTarget(order)}
                        >
                          <Eye className="h-4 w-4" />
                        </RowActionButton>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <ConfirmDialog
        open={bulkCancelOpen}
        onOpenChange={(open) =>
          !open && !bulkStatusMutation.isPending && setBulkCancelOpen(false)
        }
        title={`Cancel ${selection.selectedCount} Selected Order${selection.selectedCount === 1 ? "" : "s"}`}
        confirmLabel={`Cancel ${selection.selectedCount} Order${selection.selectedCount === 1 ? "" : "s"}`}
        pendingLabel="Cancelling..."
        description={(() => {
          const nums = selection.selectedItems.map((o) => o.order_number);
          const preview = nums.slice(0, 3).join(", ");
          const extra = nums.length > 3 ? ` and ${nums.length - 3} more` : "";
          return `Mark ${nums.length} selected order${nums.length === 1 ? "" : "s"} (${preview}${extra}) as Cancelled? Paid bills for cancelled orders will revert to Pending and occupied Dine-In tables will be freed.`;
        })()}
        isPending={bulkStatusMutation.isPending}
        onConfirm={() =>
          bulkStatusMutation.mutate({
            ids: selection.selectedIds as number[],
            status: "Cancelled",
          })
        }
      />

      {/* View Order Details Modal */}
      <Modal
        open={Boolean(viewTarget)}
        onOpenChange={(open) => !open && setViewTarget(null)}
        title="Order Details"
        description={
          viewTarget ? `Full ticket summary for ${viewTarget.order_number}` : undefined
        }
        maxWidthClassName="max-w-xl"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-slate-900">
                  {viewTarget.order_number}
                </p>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  {viewTarget.order_type}
                  {viewTarget.table_number && (
                    <>
                      <InlineDivider size="xs" spaced />
                      Table {viewTarget.table_number}
                    </>
                  )}
                  <InlineDivider size="xs" spaced />
                  Placed {formatDateTime(viewTarget.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <OrderStatusBadge status={viewTarget.status} />
                {viewTarget.payment && (
                  <PaymentStatusBadge status={viewTarget.payment.payment_status} />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 text-sm">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                  <UserIcon className="h-3.5 w-3.5 text-slate-400" /> Customer
                </p>
                <p className="font-bold text-slate-900">
                  {viewTarget.customer_name}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    (@{viewTarget.customer_username})
                  </span>
                </p>
                <p className="text-xs text-slate-600 flex items-center gap-1.5 break-all">
                  <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {viewTarget.customer_email}
                </p>
                {viewTarget.customer_phone && (
                  <p className="text-xs text-slate-600 flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    {viewTarget.customer_phone}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 text-sm">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5 text-slate-400" /> Billing & Fulfillment
                </p>
                <p className="text-xs text-slate-700">
                  Method:{" "}
                  <span className="font-semibold text-slate-900">
                    {viewTarget.payment?.payment_method ?? "Not assigned"}
                  </span>
                </p>
                {viewTarget.payment?.bill_number && (
                  <p className="text-xs text-slate-700">
                    Bill #{" "}
                    <span className="font-semibold text-slate-900">
                      {viewTarget.payment.bill_number}
                    </span>
                  </p>
                )}
                {viewTarget.delivery_address ? (
                  <p className="text-xs text-slate-600 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{viewTarget.delivery_address}</span>
                  </p>
                ) : viewTarget.table_number ? (
                  <p className="text-xs text-slate-600">
                    Assigned Table:{" "}
                    <span className="font-semibold text-slate-900">
                      {viewTarget.table_number}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">{viewTarget.order_type} fulfillment</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Order Items ({viewTarget.items.reduce((sum, it) => sum + it.quantity, 0)})
                </p>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Subtotal</p>
              </div>
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto px-4">
                {viewTarget.items.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {item.quantity} &times; {item.food_name}
                        {item.variation_name && (
                          <span className="ml-1.5 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 align-middle">
                            {item.variation_name}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatCurrency(item.unit_price)} each
                      </p>
                    </div>
                    <p className="font-bold text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(item.subtotal)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-3 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-700">Total Amount</span>
                <span className="text-base font-extrabold text-brand-700 tabular-nums">
                  {formatCurrency(viewTarget.total_amount)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-400" /> Kitchen Notes
              </p>
              <p className="text-slate-800 whitespace-pre-line">
                {viewTarget.notes || (
                  <span className="text-slate-400 italic">No special instructions provided.</span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Link
                to={`/orders/${viewTarget.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Printable Bill
              </Link>
              <Button variant="secondary" size="md" onClick={() => setViewTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
