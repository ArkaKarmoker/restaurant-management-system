import React, { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CreditCard,
  Printer,
  Receipt,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { ordersApi } from "../../api/services";
import { ErrorState } from "../../components/StateViews";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { Button } from "../../components/ui/Button";
import { PageContainer } from "../../components/ui/PageContainer";
import { OrderDetailSkeleton } from "../../components/ui/Skeleton";
import { OrderStatusBadge, PaymentStatusBadge } from "../../components/StatusBadge";
import { SelectDropdown } from "../../components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/Table";
import { PAYMENT_METHOD_OPTIONS } from "../../constants/site";
import { useAuth } from "../../context/AuthContext";
import type { OrderStatus, PaymentMethod } from "../../types";
import { formatCurrency, formatDateTime } from "../../utils/format";

const PROGRESS_STEPS: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready",
  "Completed",
];

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAdmin, isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [selectedPayMethod, setSelectedPayMethod] = useState<PaymentMethod>("Card");

  const {
    data: billData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["order-bill", id],
    queryFn: () => ordersApi.getBill(id!),
    enabled: Boolean(id),
    refetchInterval: 10000,
  });

  const payMutation = useMutation({
    mutationFn: () =>
      ordersApi.payOrder(Number(id), {
        payment_method: selectedPayMethod,
        mark_paid: true,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["order-bill", id] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success(res.message);
    },
  });

  if (isLoading) return <OrderDetailSkeleton />;
  if (isError || !billData) {
    return (
      <PageContainer maxWidth="4xl" className="py-12">
        <ErrorState
          title="Unable to view this order"
          message="You can only view orders belonging to your own account."
          onRetry={() => refetch()}
        />
      </PageContainer>
    );
  }

  const { order, payment, bill_number, restaurant_name } = billData;
  const currentStepIdx = PROGRESS_STEPS.indexOf(order.status);

  return (
    <PageContainer maxWidth="5xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 no-print">
        <Breadcrumb
          hideOnPrint
          className="mb-0"
          items={
            isAdmin || isStaff
              ? [
                  { label: "Admin Console", to: "/admin" },
                  { label: "Order Management", to: "/admin/orders" },
                  { label: order.order_number },
                ]
              : [
                  { label: "Home", to: "/" },
                  { label: "My Orders", to: "/orders" },
                  { label: order.order_number },
                ]
          }
        />

        <Button
          variant="secondary"
          size="md"
          onClick={() => window.print()}
          className="text-xs font-bold shadow-none"
        >
          <Printer className="h-4 w-4" /> Print Order Bill
        </Button>
      </div>

      {/* Live Status Tracker */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm mb-6 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Live Order Progress
            </p>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
              {order.order_number}
            </h1>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        {order.status === "Cancelled" ? (
          <div className="flex items-center gap-3 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-rose-800">
            <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
            <div>
              <p className="text-sm font-bold">This order was cancelled</p>
              <p className="text-xs text-rose-700 mt-0.5">
                Cancelled orders are voided and excluded from completed sales billing.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {PROGRESS_STEPS.map((step, index) => {
              const completed = index <= currentStepIdx;
              return (
                <div key={step} className="flex flex-col items-center text-center">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold transition ${
                      completed
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {completed ? <Check className="h-4 w-4" /> : index + 1}
                  </div>
                  <span
                    className={`mt-2 text-[11px] sm:text-xs font-bold ${
                      completed ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Official Printable Order Bill / Invoice */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <div className="inline-flex items-center gap-2 text-brand-600 font-extrabold text-lg">
              <Receipt className="h-5 w-5" />
              <span>{restaurant_name}</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">Official Customer Tax & Order Bill</p>
          </div>
          <div className="sm:text-right text-xs text-slate-600 space-y-1">
            <p>
              Bill No: <strong className="text-slate-900">{bill_number}</strong>
            </p>
            <p>
              Order No: <strong className="text-slate-900">{order.order_number}</strong>
            </p>
            <p>Date: {formatDateTime(order.created_at)}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-100 text-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
              Customer Details
            </p>
            <p className="font-bold text-slate-900">{order.customer_name}</p>
            <p className="text-slate-600 text-xs">{order.customer_email}</p>
            {order.customer_phone && (
              <p className="text-slate-600 text-xs">{order.customer_phone}</p>
            )}
            {order.delivery_address && (
              <p className="text-slate-600 text-xs mt-1">
                Delivery: {order.delivery_address}
              </p>
            )}
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
              Service & Payment Info
            </p>
            <p className="font-semibold text-slate-800">
              {order.order_type}
              {order.table_number ? ` — Table ${order.table_number}` : ""}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              Method: <strong>{payment.payment_method}</strong>
            </p>
            <div className="mt-1.5">
              <PaymentStatusBadge status={payment.payment_status} />
            </div>
            {payment.transaction_reference && (
              <p className="text-[11px] text-slate-400 mt-1">
                Ref: {payment.transaction_reference}
              </p>
            )}
          </div>
        </div>

        {/* Itemized Lines with Historical Unit Prices */}
        <div className="py-6">
          <Table variant="flush">
            <TableHeader className="text-slate-500">
              <tr className="border-b border-slate-200">
                <TableHead>Ordered Item</TableHead>
                <TableHead className="text-center">Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right pr-0">Subtotal</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="py-3.5 font-semibold text-slate-900">
                    {item.food_name}
                  </TableCell>
                  <TableCell className="py-3.5 text-center text-slate-700">
                    {item.quantity}
                  </TableCell>
                  <TableCell className="py-3.5 text-right text-slate-700">
                    {formatCurrency(item.unit_price)}
                  </TableCell>
                  <TableCell className="py-3.5 pr-0 text-right font-bold text-slate-900">
                    {formatCurrency(item.subtotal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="border-t border-slate-200 pt-4 flex flex-col items-end space-y-1.5 text-sm">
          <div className="flex justify-between w-full max-w-xs text-slate-600">
            <span>Subtotal</span>
            <span className="font-semibold">{formatCurrency(order.subtotal)}</span>
          </div>
          <div className="flex justify-between w-full max-w-xs text-base font-extrabold text-slate-900 pt-2 border-t border-slate-100">
            <span>Grand Total</span>
            <span className="text-brand-600">{formatCurrency(order.total_amount)}</span>
          </div>
        </div>

        {order.notes && (
          <p className="mt-6 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 whitespace-pre-line">
            <strong>Kitchen Notes:</strong> {order.notes}
          </p>
        )}

        {/* Simulated Payment Settlement Box if still Pending */}
        {payment.payment_status === "Pending" && order.status !== "Cancelled" && (
          <div className="mt-8 rounded-2xl border border-brand-200 bg-brand-50/50 p-5 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Settle Your Pending Bill ({formatCurrency(order.total_amount)})
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Choose Card or Mobile Banking to simulate instant digital payment, or select Cash.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <SelectDropdown
                  value={selectedPayMethod}
                  onValueChange={(val) => setSelectedPayMethod(val as PaymentMethod)}
                  ariaLabel="Payment method"
                  size="sm"
                  className="min-w-[155px] h-9 rounded-xl text-xs font-bold"
                  options={PAYMENT_METHOD_OPTIONS}
                />
                <Button
                  size="md"
                  disabled={payMutation.isPending}
                  onClick={() => payMutation.mutate()}
                  className="text-xs font-bold shadow-none"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  {payMutation.isPending ? "Processing..." : "Pay Now"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  );
};
