import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, ExternalLink, Eye, Receipt, RotateCcw, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { adminApi, ordersApi } from "../../api/services";
import { PAYMENT_METHOD_OPTIONS } from "../../constants/site";
import { EmptyState } from "../../components/StateViews";
import { OrderStatusBadge, PaymentStatusBadge } from "../../components/StatusBadge";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { RowActionButton } from "../../components/ui/RowActionButton";
import { AdminTableSkeleton } from "../../components/ui/Skeleton";
import { StatCard } from "../../components/ui/StatCard";
import { SimpleTooltip } from "../../components/ui/tooltip";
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
import { useTableSort } from "../../hooks/useTableSort";
import type { Payment, PaymentMethod, PaymentStatus } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatCurrency, formatDateTime, formatDecimal } from "../../utils/format";

const PAYMENT_CSV_COLUMNS: CsvColumn<Payment>[] = [
  { header: "Bill #", value: (p) => p.bill_number },
  { header: "Order #", value: (p) => p.order_number },
  { header: "Order Status", value: (p) => p.order_status },
  { header: "Customer Name", value: (p) => p.customer_name },
  { header: "Customer Username", value: (p) => p.customer_username },
  { header: "Payment Method", value: (p) => p.payment_method },
  { header: "Amount ($)", value: (p) => formatDecimal(p.amount) },
  { header: "Payment Status", value: (p) => p.payment_status },
  { header: "Transaction Reference", value: (p) => p.transaction_reference },
  { header: "Paid At", value: (p) => (p.paid_at ? formatDateTime(p.paid_at) : "") },
  { header: "Created At", value: (p) => formatDateTime(p.created_at) },
];

const PAYMENT_SORT_ACCESSORS = {
  bill: (p: Payment) => p.bill_number,
  order: (p: Payment) => p.order_number,
  customer: (p: Payment) => p.customer_name,
  method: (p: Payment) => p.payment_method,
  amount: (p: Payment) => Number(p.amount),
  status: (p: Payment) => p.payment_status,
};

export const AdminPaymentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "">("");
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | "">("");
  const [search, setSearch] = useState("");
  const [viewTarget, setViewTarget] = useState<Payment | null>(null);

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ["payment-methods"],
    queryFn: ordersApi.getPaymentMethods,
  });

  const toggleMethodMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      adminApi.updatePaymentMethod(id, { is_active }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["payment-methods"] });
      toast.success(
        `${updated.label} is now ${updated.is_active ? "Active" : "Inactive"} for customer checkout.`
      );
    },
  });

  const activeMethodCount = paymentMethods.filter((m) => m.is_active).length;

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ["payments", { statusFilter, methodFilter, search }],
    queryFn: () =>
      adminApi.getPayments({
        payment_status: statusFilter || undefined,
        payment_method: methodFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payment_status,
      payment_method,
    }: {
      id: number;
      payment_status?: PaymentStatus;
      payment_method?: PaymentMethod;
    }) => adminApi.updatePayment(id, { payment_status, payment_method }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      toast.success(`Bill ${updated.bill_number} updated to ${updated.payment_status}`);
    },
  });

  const paidTotal = payments
    .filter((p) => p.payment_status === "Paid" && p.order_status !== "Cancelled")
    .reduce((acc, p) => acc + Number(p.amount), 0);

  const pendingTotal = payments
    .filter((p) => p.payment_status === "Pending" && p.order_status !== "Cancelled")
    .reduce((acc, p) => acc + Number(p.amount), 0);

  const {
    sortedItems: sortedPayments,
    sortResetKey,
    getSortProps,
  } = useTableSort(payments, PAYMENT_SORT_ACCESSORS);

  const { paginatedItems: pagedPayments, paginationProps } = usePagination(sortedPayments, {
    resetDeps: [statusFilter, methodFilter, search, sortResetKey],
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Billing & Payment Management"
        description="Review generated order bills, payment methods, and settle pending cash collections"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          label="Collected Bills (Paid)"
          value={formatCurrency(paidTotal)}
          tone="emerald"
          compact
        />
        <StatCard
          label="Unsettled Active Bills (Pending)"
          value={formatCurrency(pendingTotal)}
          tone="amber"
          compact
        />
      </div>

      {paymentMethods.length > 0 && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Checkout Payment Methods
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggle which payment gateways and options customers can use at checkout
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
              {activeMethodCount} of {paymentMethods.length} Active
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {paymentMethods.map((cfg) => {
              const isLastActive = cfg.is_active && activeMethodCount <= 1;
              return (
                <div
                  key={cfg.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition ${
                    cfg.is_active
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-slate-200 bg-slate-50/70 opacity-80"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      {cfg.label}
                    </p>
                    <p
                      className={`text-[11px] font-semibold mt-0.5 ${
                        cfg.is_active ? "text-emerald-700" : "text-slate-500"
                      }`}
                    >
                      {cfg.is_active ? "Active" : "Inactive"}
                    </p>
                  </div>
                  <SimpleTooltip
                    content={
                      isLastActive
                        ? "At least one payment method must remain active"
                        : `Set ${cfg.label} ${cfg.is_active ? "Inactive" : "Active"}`
                    }
                    side="top"
                    wrapDisabled={toggleMethodMutation.isPending || isLastActive}
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cfg.is_active}
                      aria-label={`Toggle ${cfg.label} payment method`}
                      disabled={toggleMethodMutation.isPending || isLastActive}
                      onClick={() =>
                        toggleMethodMutation.mutate({
                          id: cfg.id,
                          is_active: !cfg.is_active,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:opacity-50 ${
                        cfg.is_active ? "bg-emerald-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                          cfg.is_active ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </SimpleTooltip>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by bill ID, order, or ref..."
        filters={[
          {
            id: "payment-status",
            value: statusFilter,
            onValueChange: (val) => setStatusFilter(val as PaymentStatus | ""),
            ariaLabel: "Filter by payment status",
            className: "min-w-[190px]",
            options: [
              { value: "", label: "All Payment Statuses" },
              { value: "Pending", label: "Pending" },
              { value: "Paid", label: "Paid" },
            ],
          },
          {
            id: "payment-method",
            value: methodFilter,
            onValueChange: (val) => setMethodFilter(val as PaymentMethod | ""),
            ariaLabel: "Filter by payment method",
            className: "min-w-[155px]",
            options: [
              { value: "", label: "All Methods" },
              { value: "Stripe", label: "Stripe" },
              { value: "bKash", label: "bKash" },
              { value: "Cash", label: "Cash" },
              { value: "Card", label: "Card" },
              { value: "Mobile Banking", label: "Mobile Banking" },
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading payment ledger"
          columns={[
            { header: "Bill #", kind: "stack" },
            { header: "Order", kind: "stack" },
            { header: "Customer", kind: "text" },
            { header: "Method", kind: "text" },
            { header: "Amount", kind: "text" },
            { header: "Status", kind: "pill" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : payments.length === 0 ? (
        <EmptyState title="No payment records" description="Order bills will appear here." />
      ) : (
        <TableContainer
          footer={
            <TablePagination
              {...paginationProps}
              onExportCsv={() =>
                downloadTableCsv({
                  filename: "saffron-lounge-payments.csv",
                  columns: PAYMENT_CSV_COLUMNS,
                  rows: sortedPayments,
                })
              }
            />
          }
        >
          <Table className="[&_th]:px-1.5 [&_td]:px-1.5 [&_th:first-child]:pl-4 [&_td:first-child]:pl-4 [&_th:last-child]:pr-4 [&_td:last-child]:pr-4">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead {...getSortProps("bill")}>Bill #</TableHead>
                <TableHead {...getSortProps("order")}>Order</TableHead>
                <TableHead {...getSortProps("customer")}>Customer</TableHead>
                <TableHead {...getSortProps("method")}>Method</TableHead>
                <TableHead {...getSortProps("amount")}>Amount</TableHead>
                <TableHead {...getSortProps("status")}>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedPayments.map((pay) => {
                const isCancelled = pay.order_status === "Cancelled";
                return (
                  <TableRow key={pay.id}>
                    <TableCell>
                      <p className="text-xs font-bold text-slate-900 whitespace-nowrap">{pay.bill_number}</p>
                      {pay.transaction_reference && (
                        <p className="text-[11px] text-slate-400 truncate max-w-[115px]">
                          Ref: {pay.transaction_reference}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link
                        to={`/orders/${pay.order}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 whitespace-nowrap"
                      >
                        {pay.order_number}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </Link>
                      <div className="mt-1">
                        <OrderStatusBadge status={pay.order_status} />
                      </div>
                    </TableCell>
                    <TableCell className="font-medium text-slate-800 truncate max-w-[82px]">
                      {pay.customer_name}
                    </TableCell>
                    <TableCell>
                      <SelectDropdown
                        disabled={isCancelled || updateMutation.isPending}
                        value={pay.payment_method}
                        ariaLabel={`Payment method for ${pay.bill_number}`}
                        size="sm"
                        className="w-[124px]"
                        onValueChange={(val) =>
                          updateMutation.mutate({
                            id: pay.id,
                            payment_method: val as PaymentMethod,
                            payment_status: pay.payment_status,
                          })
                        }
                        options={PAYMENT_METHOD_OPTIONS}
                      />
                    </TableCell>
                    <TableCell className="font-extrabold text-slate-900 whitespace-nowrap">
                      {formatCurrency(pay.amount)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <PaymentStatusBadge status={pay.payment_status} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {isCancelled ? (
                          <span className="text-xs text-slate-400 italic px-1">
                            Order Cancelled
                          </span>
                        ) : pay.payment_status === "Pending" ? (
                          <Button
                            variant="successSoft"
                            size="xs"
                            disabled={updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({
                                id: pay.id,
                                payment_status: "Paid",
                                payment_method: pay.payment_method,
                              })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                          </Button>
                        ) : (
                          <SimpleTooltip content="Revert payment to Pending" side="top">
                            <Button
                              variant="ghost"
                              size="xs"
                              disabled={updateMutation.isPending}
                              onClick={() =>
                                updateMutation.mutate({
                                  id: pay.id,
                                  payment_status: "Pending",
                                  payment_method: pay.payment_method,
                                })
                              }
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Set Pending
                            </Button>
                          </SimpleTooltip>
                        )}
                        <RowActionButton
                          label="View Bill"
                          ariaLabel={`View ${pay.bill_number}`}
                          onClick={() => setViewTarget(pay)}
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
      {/* View Payment & Bill Details Modal */}
      <Modal
        open={Boolean(viewTarget)}
        onOpenChange={(open) => !open && setViewTarget(null)}
        title="Payment & Bill Details"
        description={
          viewTarget ? `Ledger record for ${viewTarget.bill_number}` : undefined
        }
        maxWidthClassName="max-w-lg"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-slate-900">
                  {viewTarget.bill_number}
                </p>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  Order {viewTarget.order_number}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <PaymentStatusBadge status={viewTarget.payment_status} />
                <OrderStatusBadge status={viewTarget.order_status} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Amount
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(viewTarget.amount)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Method
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800 flex items-center gap-1">
                  <CreditCard className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {viewTarget.payment_method}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Paid At
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-700 leading-snug">
                  {viewTarget.paid_at ? (
                    formatDateTime(viewTarget.paid_at)
                  ) : (
                    <span className="text-slate-400 italic">Not settled</span>
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <UserIcon className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Customer</p>
                  <p className="font-medium text-slate-900">
                    {viewTarget.customer_name}{" "}
                    <span className="text-xs text-slate-500">(@{viewTarget.customer_username})</span>
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Receipt className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500">Transaction Reference</p>
                  <p className="font-mono text-xs font-semibold text-slate-900 break-all mt-0.5">
                    {viewTarget.transaction_reference || (
                      <span className="font-sans font-normal text-slate-400 italic">
                        No reference recorded
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="pt-1 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap justify-between gap-2">
                <span>Generated: {formatDateTime(viewTarget.created_at)}</span>
                <span>Updated: {formatDateTime(viewTarget.updated_at)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Link
                to={`/orders/${viewTarget.order}`}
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
