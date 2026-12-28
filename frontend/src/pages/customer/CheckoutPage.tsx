import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Armchair,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  MessageSquare,
  ShoppingBag,
  Smartphone,
  TicketPercent,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { extractApiError } from "../../api/client";
import { cartApi, couponsApi, ordersApi, tablesApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { PaymentDemoCredentialsCard } from "../../components/PaymentDemoCredentialsCard";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { Button, buttonVariants } from "../../components/ui/Button";
import { FormField, Input, Textarea } from "../../components/ui/FormControls";
import { OrderSummaryCard } from "../../components/ui/OrderSummaryCard";
import { PageContainer } from "../../components/ui/PageContainer";
import { CheckoutSkeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useRestaurantSettings } from "../../hooks/useRestaurantSettings";
import type { CouponValidationResponse, OrderType, PaymentMethod } from "../../types";
import { formatCurrency } from "../../utils/format";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const CheckoutPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [orderType, setOrderType] = useState<OrderType>("Dine-In");
  const [selectedTable, setSelectedTable] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Stripe");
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
  const [couponInput, setCouponInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<CouponValidationResponse | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const { settings } = useRestaurantSettings();

  const { data: cart, isLoading: cartLoading } = useQuery({
    queryKey: ["cart"],
    queryFn: cartApi.getCart,
  });

  const { data: tables = [] } = useQuery({
    queryKey: ["tables"],
    queryFn: () => tablesApi.getTables(),
  });

  const { data: paymentMethodConfigs } = useQuery({
    queryKey: ["payment-methods"],
    queryFn: ordersApi.getPaymentMethods,
  });

  const allPaymentOptions = [
    { method: "Stripe" as const, label: "Stripe (Card)", icon: CreditCard, desc: "Visa / Mastercard / Amex" },
    { method: "bKash" as const, label: "bKash", icon: Smartphone, desc: "bKash Mobile Wallet" },
    { method: "Card" as const, label: "Card (Simulated)", icon: CreditCard, desc: "Instant sandbox card" },
    { method: "Mobile Banking" as const, label: "Mobile Banking (Sim)", icon: Smartphone, desc: "Simulated MFS wallet" },
    { method: "Cash" as const, label: "Cash", icon: Banknote, desc: "Pay at restaurant/door" },
  ];

  const activePaymentOptions =
    paymentMethodConfigs && paymentMethodConfigs.length > 0
      ? allPaymentOptions.filter((opt) =>
          paymentMethodConfigs.some((cfg) => cfg.method === opt.method && cfg.is_active)
        )
      : allPaymentOptions;

  useEffect(() => {
    if (
      activePaymentOptions.length > 0 &&
      !activePaymentOptions.some((opt) => opt.method === paymentMethod)
    ) {
      setPaymentMethod(activePaymentOptions[0].method);
    }
  }, [activePaymentOptions, paymentMethod]);

  const availableTables = tables.filter((t) => t.status === "Available");

  const [redirectingGateway, setRedirectingGateway] = useState<"Stripe" | "bKash" | null>(null);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      const pendingOrderId = sessionStorage.getItem("pending_gateway_order_id");
      if (event.persisted || pendingOrderId) {
        setRedirectingGateway(null);
        if (pendingOrderId) {
          sessionStorage.removeItem("pending_gateway_order_id");
          queryClient.invalidateQueries({ queryKey: ["cart"] });
          navigate(`/orders/${pendingOrderId}`, { replace: true });
        }
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [navigate, queryClient]);

  // Regenerate idempotency key when checkout inputs change so distinct orders get distinct keys
  // while double-clicks on the exact same checkout submission share the same Idempotency-Key.
  useEffect(() => {
    idempotencyKeyRef.current = generateIdempotencyKey();
  }, [
    orderType,
    selectedTable,
    paymentMethod,
    payNow,
    notes,
    deliveryAddress,
    appliedPromo?.coupon.code,
    cart?.subtotal,
  ]);

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      ordersApi.placeOrder({
        order_type: orderType,
        table: orderType === "Dine-In" ? selectedTable : null,
        payment_method: paymentMethod,
        pay_now:
          paymentMethod === "Card" || paymentMethod === "Mobile Banking" ? payNow : false,
        ...(appliedPromo ? { coupon_code: appliedPromo.coupon.code } : {}),
        notes: notes.trim(),
        delivery_address: orderType === "Delivery" ? deliveryAddress.trim() : "",
        idempotency_key: idempotencyKeyRef.current,
      }),
    onSuccess: async (createdOrder) => {
      if (paymentMethod === "Stripe" || paymentMethod === "bKash") {
        const provider = paymentMethod === "Stripe" ? "stripe" : "bkash";
        setRedirectingGateway(paymentMethod);
        try {
          const gatewayRes = await ordersApi.initiateGatewayPayment({
            order_id: createdOrder.id,
            provider,
          });
          const redirectUrl =
            provider === "stripe" ? gatewayRes.checkout_url : gatewayRes.bkashURL;
          if (redirectUrl) {
            sessionStorage.setItem("pending_gateway_order_id", String(createdOrder.id));
            window.history.replaceState(null, "", `/orders/${createdOrder.id}`);
            window.location.href = redirectUrl;
            return;
          }
          queryClient.invalidateQueries({ queryKey: ["cart"] });
          queryClient.invalidateQueries({ queryKey: ["orders"] });
          queryClient.invalidateQueries({ queryKey: ["tables"] });
          toast.error(`${paymentMethod} gateway URL is unavailable right now. You can retry from your order page.`);
          navigate(`/orders/${createdOrder.id}`, { replace: true });
        } catch {
          setRedirectingGateway(null);
          queryClient.invalidateQueries({ queryKey: ["cart"] });
          queryClient.invalidateQueries({ queryKey: ["orders"] });
          queryClient.invalidateQueries({ queryKey: ["tables"] });
          toast.error(`Order placed, but could not open ${paymentMethod}. You can retry from your order page.`);
          navigate(`/orders/${createdOrder.id}`, { replace: true });
        }
        return;
      }

      queryClient.invalidateQueries({ queryKey: ["cart"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success(`Order ${createdOrder.order_number} placed!`);
      navigate(`/orders/${createdOrder.id}`, { replace: true });
    },
  });

  const subtotalNum = Number(cart?.subtotal || 0);
  const promoDiscountNum = appliedPromo ? Math.min(subtotalNum, Number(appliedPromo.discount_amount || 0)) : 0;
  const taxableBase = Math.max(0, Math.round((subtotalNum - promoDiscountNum) * 100) / 100);
  const serviceChargePct = Number(settings.service_charge_percentage || 0);
  const vatPct = Number(settings.vat_percentage || 0);
  const configuredDeliveryFee = Number(settings.delivery_fee || 0);
  const freeThreshold =
    settings.free_delivery_threshold !== null && settings.free_delivery_threshold !== ""
      ? Number(settings.free_delivery_threshold)
      : null;

  const serviceChargeNum =
    orderType === "Dine-In" && serviceChargePct > 0
      ? Math.round(taxableBase * (serviceChargePct / 100) * 100) / 100
      : 0;
  const vatAmountNum =
    vatPct > 0 ? Math.round((taxableBase + serviceChargeNum) * (vatPct / 100) * 100) / 100 : 0;
  const isFreeDelivery =
    orderType === "Delivery" && freeThreshold !== null && taxableBase >= freeThreshold;
  const deliveryFeeNum =
    orderType === "Delivery" && configuredDeliveryFee > 0 && !isFreeDelivery
      ? Math.round(configuredDeliveryFee * 100) / 100
      : 0;
  const finalTotalNum =
    Math.round((taxableBase + serviceChargeNum + vatAmountNum + deliveryFeeNum) * 100) / 100;

  const itemDiscountSavingsNum = Number(cart?.item_discount_total || 0);
  const originalSubtotalNum = Number(cart?.original_subtotal || subtotalNum);

  const summaryRows = useMemo(() => {
    const rows: { label: string; value: string; valueClassName?: string }[] =
      itemDiscountSavingsNum > 0
        ? [
            { label: "Regular Subtotal", value: formatCurrency(originalSubtotalNum) },
            {
              label: "Menu Offer Savings",
              value: `-${formatCurrency(itemDiscountSavingsNum)}`,
              valueClassName: "font-bold text-emerald-600",
            },
            { label: "Discounted Subtotal", value: formatCurrency(subtotalNum) },
          ]
        : [{ label: "Subtotal", value: formatCurrency(subtotalNum) }];
    if (promoDiscountNum > 0 && appliedPromo) {
      rows.push({
        label: `Promo (${appliedPromo.coupon.code})`,
        value: `-${formatCurrency(promoDiscountNum)}`,
        valueClassName: "font-bold text-emerald-600",
      });
    }
    if (serviceChargeNum > 0) {
      rows.push({
        label: `Service Charge (${serviceChargePct}%)`,
        value: formatCurrency(serviceChargeNum),
      });
    }
    if (vatAmountNum > 0) {
      rows.push({
        label: `VAT (${vatPct}%)`,
        value: formatCurrency(vatAmountNum),
      });
    }
    if (orderType === "Delivery" && configuredDeliveryFee > 0) {
      rows.push({
        label: "Delivery Fee",
        value: isFreeDelivery ? "Free" : formatCurrency(deliveryFeeNum),
      });
    }
    return rows;
  }, [
    appliedPromo,
    configuredDeliveryFee,
    deliveryFeeNum,
    isFreeDelivery,
    itemDiscountSavingsNum,
    orderType,
    originalSubtotalNum,
    promoDiscountNum,
    serviceChargeNum,
    serviceChargePct,
    subtotalNum,
    vatAmountNum,
    vatPct,
  ]);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code || !cart) return;
    setApplyingCoupon(true);
    try {
      const res = await couponsApi.validateCoupon({ code, subtotal: cart.subtotal });
      setAppliedPromo(res);
      setCouponInput(res.coupon.code);
      toast.success(`Promo code ${res.coupon.code} applied (-${formatCurrency(res.discount_amount)})!`);
    } catch (err) {
      setAppliedPromo(null);
      toast.error(extractApiError(err, "Invalid or expired promo code."));
    } finally {
      setApplyingCoupon(false);
    }
  };

  if (cartLoading) return <CheckoutSkeleton />;

  if (!cart || (!redirectingGateway && cart.items.length === 0)) {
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
              2. Billing &amp; Payment Method
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activePaymentOptions.map(({ method, label, icon: Icon, desc }) => (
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

            {paymentMethod === "Stripe" || paymentMethod === "bKash" ? (
              <PaymentDemoCredentialsCard provider={paymentMethod} className="mt-5" />
            ) : paymentMethod === "Card" || paymentMethod === "Mobile Banking" ? (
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
            rows={summaryRows}
            totalLabel="Total Payable"
            totalAmount={finalTotalNum.toFixed(2)}
            footer={
              <Button
                type="submit"
                fullWidth
                size="xl"
                disabled={placeOrderMutation.isPending || Boolean(redirectingGateway)}
                className="mt-6"
              >
                {redirectingGateway || placeOrderMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {redirectingGateway
                  ? `Redirecting to ${redirectingGateway}...`
                  : placeOrderMutation.isPending
                    ? "Placing Order..."
                    : paymentMethod === "Stripe"
                      ? "Proceed to Stripe Payment"
                      : paymentMethod === "bKash"
                        ? "Proceed to bKash Payment"
                        : "Confirm & Place Order"}
              </Button>
            }
          >
            {/* Promo Coupon Box */}
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <label
                htmlFor="checkout-promo-code"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700"
              >
                <TicketPercent className="h-3.5 w-3.5 text-brand-600" />
                Promo / Coupon Code
              </label>
              {appliedPromo ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                  <div>
                    <span className="font-extrabold text-emerald-800">
                      {appliedPromo.coupon.code}
                    </span>
                    <span className="ml-1.5 text-emerald-700">
                      (-{formatCurrency(promoDiscountNum)})
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove promo code"
                    onClick={() => {
                      setAppliedPromo(null);
                      setCouponInput("");
                    }}
                    className="inline-flex items-center gap-1 font-bold text-rose-600 hover:text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    id="checkout-promo-code"
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="e.g. WELCOME10"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold uppercase text-slate-800 placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!couponInput.trim() || applyingCoupon}
                    onClick={handleApplyCoupon}
                  >
                    {applyingCoupon ? "Checking..." : "Apply"}
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-4 divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="pr-3">
                    <p className="font-semibold text-slate-800">{item.food_item_detail.name}</p>
                    {item.selected_addons && item.selected_addons.length > 0 && (
                      <p className="text-[11px] text-brand-700 font-medium mt-0.5">
                        + {item.selected_addons.map((a) => a.name).join(", ")}
                      </p>
                    )}
                    <p className="text-xs text-slate-500">
                      {item.quantity} &times;{" "}
                      {formatCurrency(item.unit_price ?? item.food_item_detail.price)}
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
