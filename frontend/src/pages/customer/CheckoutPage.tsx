import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Armchair,
  Banknote,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Smartphone,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { cartApi, ordersApi, tablesApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { Button, buttonVariants } from "../../components/ui/Button";
import { FormField, Input, Textarea } from "../../components/ui/FormControls";
import { OrderSummaryCard } from "../../components/ui/OrderSummaryCard";
import { PageContainer } from "../../components/ui/PageContainer";
import { CheckoutSkeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import type { OrderType, PaymentMethod } from "../../types";
import { formatCurrency } from "../../utils/format";

export const CheckoutPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [orderType, setOrderType] = useState<OrderType>("Dine-In");
  const [selectedTable, setSelectedTable] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Card");
  const [payNow, setPayNow] = useState<boolean>(true);
  const [simReferenceByMethod, setSimReferenceByMethod] = useState<{
    Card: string;
    "Mobile Banking": string;
  }>({
    Card: "4242 •••• •••• 4242",
    "Mobile Banking": "01711-000000",
  });
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || "");
  const [notes, setNotes] = useState("");

  const { data: cart, isLoading: cartLoading } = useQuery({
    queryKey: ["cart"],
    queryFn: cartApi.getCart,
  });

  const { data: tables = [] } = useQuery({
    queryKey: ["tables"],
    queryFn: () => tablesApi.getTables(),
  });

  const availableTables = tables.filter((t) => t.status === "Available");

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      ordersApi.placeOrder({
        order_type: orderType,
        table: orderType === "Dine-In" ? selectedTable : null,
        payment_method: paymentMethod,
        pay_now: paymentMethod !== "Cash" ? payNow : false,
        notes: notes.trim(),
        delivery_address: orderType === "Delivery" ? deliveryAddress.trim() : "",
      }),
    onSuccess: (createdOrder) => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success(`Order ${createdOrder.order_number} placed successfully!`);
      navigate(`/orders/${createdOrder.id}`, { replace: true });
    },
  });

  if (cartLoading) return <CheckoutSkeleton />;

  if (!cart || cart.items.length === 0) {
    return (
      <PageContainer maxWidth="4xl" className="py-14">
        <EmptyState
          title="Nothing to check out yet"
          description="Add some items from the menu before checking out."
          action={
            <Link to="/menu" className={buttonVariants({ size: "lg" })}>
              Go to Food Menu
            </Link>
          }
        />
      </PageContainer>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (orderType === "Delivery" && !deliveryAddress.trim()) {
      toast.error("Please enter a delivery address.");
      return;
    }
    placeOrderMutation.mutate();
  };

  return (
    <PageContainer maxWidth="7xl">
      <Breadcrumb
        items={[
          { label: "Home", to: "/" },
          { label: "Cart", to: "/cart" },
          { label: "Checkout" },
        ]}
      />
      <h1 className="text-3xl font-extrabold text-slate-900 mb-2">Checkout & Billing</h1>
      <p className="text-sm text-slate-500 mb-8">
        Select your dining preference and preferred payment option
      </p>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Dining Mode */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900 mb-4">1. Dining Preference</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { type: "Dine-In", label: "Dine-In", icon: Armchair, sub: "Select an open table" },
                  { type: "Takeaway", label: "Takeaway", icon: ShoppingBag, sub: "Pick up at counter" },
                  { type: "Delivery", label: "Delivery", icon: Truck, sub: "To your doorstep" },
                ] as const
              ).map(({ type, label, icon: Icon, sub }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setOrderType(type)}
                  className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                    orderType === type
                      ? "border-brand-600 bg-brand-50/60 ring-2 ring-brand-500/20"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 mb-2 ${
                      orderType === type ? "text-brand-600" : "text-slate-500"
                    }`}
                  />
                  <span className="text-sm font-bold text-slate-900">{label}</span>
                  <span className="text-xs text-slate-500 mt-0.5">{sub}</span>
                </button>
              ))}
            </div>

            {orderType === "Dine-In" && (
              <div className="mt-5 pt-5 border-t border-slate-100">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-2.5">
                  Choose an Available Table (Optional)
                </label>
                {availableTables.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-xl p-3">
                    All tables are currently occupied or reserved. Our host will assign the next
                    open table upon arrival.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {availableTables.map((tbl) => (
                      <button
                        key={tbl.id}
                        type="button"
                        onClick={() =>
                          setSelectedTable((cur) => (cur === tbl.id ? null : tbl.id))
                        }
                        className={`rounded-xl border p-3 text-left transition ${
                          selectedTable === tbl.id
                            ? "border-brand-600 bg-brand-50 text-brand-900 ring-2 ring-brand-500/20"
                            : "border-slate-200 bg-slate-50 hover:border-slate-300"
                        }`}
                      >
                        <p className="text-sm font-extrabold truncate">
                          {tbl.table_number}{" "}
                          <span className="font-medium text-xs text-slate-500">
                            ({tbl.location || "Main Dining"})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{tbl.seating_capacity} Seats</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {orderType === "Delivery" && (
              <div className="mt-5 pt-5 border-t border-slate-100">
                <FormField
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> Delivery Address *
                    </span>
                  }
                >
                  <Textarea
                    rows={2}
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Enter full street address, apartment/floor, and landmarks"
                  />
                </FormField>
              </div>
            )}

            <FormField
              htmlFor="kitchen-notes"
              label={
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" /> Special Instructions /
                  Kitchen Notes
                </span>
              }
              className="mt-4"
            >
              <Textarea
                id="kitchen-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Less spicy, extra napkins, allergy notes..."
              />
            </FormField>
          </div>

          {/* Payment Method */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900 mb-4">
              2. Billing & Simulated Payment Method
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { method: "Card", label: "Card", icon: CreditCard, desc: "Visa / Mastercard" },
                  {
                    method: "Mobile Banking",
                    label: "Mobile Banking",
                    icon: Smartphone,
                    desc: "bKash / Nagad / Wallet",
                  },
                  { method: "Cash", label: "Cash", icon: Banknote, desc: "Pay at restaurant/door" },
                ] as const
              ).map(({ method, label, icon: Icon, desc }) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                    paymentMethod === method
                      ? "border-brand-600 bg-brand-50/60 ring-2 ring-brand-500/20"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 mb-2 ${
                      paymentMethod === method ? "text-brand-600" : "text-slate-500"
                    }`}
                  />
                  <span className="text-sm font-bold text-slate-900">{label}</span>
                  <span className="text-xs text-slate-500 mt-0.5">{desc}</span>
                </button>
              ))}
            </div>

            {paymentMethod !== "Cash" ? (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Simulated {paymentMethod} Gateway
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    Sandbox Mode
                  </span>
                </div>
                <Input
                  type={paymentMethod === "Mobile Banking" ? "tel" : "text"}
                  value={simReferenceByMethod[paymentMethod]}
                  onChange={(e) =>
                    setSimReferenceByMethod((prev) => ({
                      ...prev,
                      [paymentMethod]: e.target.value,
                    }))
                  }
                  aria-label={
                    paymentMethod === "Card"
                      ? "Simulated Card Number"
                      : "Mobile Banking Phone Number"
                  }
                  placeholder={
                    paymentMethod === "Card"
                      ? "Simulated Card Number"
                      : "e.g. 01711-000000 (bKash / Nagad)"
                  }
                />
                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payNow}
                    onChange={(e) => setPayNow(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>
                    Complete simulated payment immediately (marks bill as{" "}
                    <strong>Paid</strong>)
                  </span>
                </label>
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                Your bill will be generated with status <strong>Pending</strong> and marked{" "}
                <strong>Paid</strong> when cash is collected by staff.
              </p>
            )}
          </div>
        </div>

        {/* Final Summary */}
        <div className="lg:col-span-1">
          <OrderSummaryCard
            title="Bill Preview"
            rows={[{ label: "Subtotal", value: formatCurrency(cart.subtotal) }]}
            totalLabel="Total Payable"
            totalAmount={cart.total_amount}
            footer={
              <Button
                type="submit"
                fullWidth
                size="xl"
                disabled={placeOrderMutation.isPending}
                className="mt-6"
              >
                <CheckCircle2 className="h-4 w-4" />
                {placeOrderMutation.isPending ? "Placing Order..." : "Confirm & Place Order"}
              </Button>
            }
          >
            <div className="mt-4 divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="pr-3">
                    <p className="font-semibold text-slate-800">{item.food_item_detail.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.quantity} &times; {formatCurrency(item.food_item_detail.price)}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">
                    {formatCurrency(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          </OrderSummaryCard>
        </div>
      </form>
    </PageContainer>
  );
};
