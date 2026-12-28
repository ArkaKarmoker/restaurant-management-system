import React, { useEffect, useRef, useState } from "react";
import { loadStripe, type Stripe, type StripeElements } from "@stripe/stripe-js";
import { CreditCard, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { ordersApi } from "../api/services";
import type { Order, PaymentProvider } from "../types";
import { formatCurrency } from "../utils/format";
import { Button } from "./ui/Button";
import { Input } from "./ui/FormControls";
import { InlineDivider } from "./ui/InlineDivider";
import { Modal } from "./ui/Modal";

interface PaymentGatewayModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order;
  provider: PaymentProvider;
  onSuccess: (updatedOrder: Order, message: string) => void;
}

export const PaymentGatewayModal: React.FC<PaymentGatewayModalProps> = ({
  isOpen,
  onClose,
  order,
  provider,
  onSuccess,
}) => {
  const [initiating, setInitiating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gatewayMode, setGatewayMode] = useState<"stripe" | "bkash" | "sandbox">("sandbox");
  const [paymentIntentId, setPaymentIntentId] = useState<string>("");
  const [stripeClientSecret, setStripeClientSecret] = useState<string>("");
  const [stripePublishableKey, setStripePublishableKey] = useState<string>("");
  const [bkashPaymentId, setBkashPaymentId] = useState<string>("");
  const [walletNumber, setWalletNumber] = useState("01711-000000");
  const [sandboxPin, setSandboxPin] = useState("12345");

  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const cardMountRef = useRef<HTMLDivElement | null>(null);
  const initiatedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      initiatedKeyRef.current = null;
      setStripeClientSecret("");
      setStripePublishableKey("");
      stripeRef.current = null;
      elementsRef.current = null;
      return;
    }

    const requestKey = `${order.id}:${provider}`;
    if (initiatedKeyRef.current === requestKey) {
      return;
    }
    initiatedKeyRef.current = requestKey;

    const init = async () => {
      setInitiating(true);
      setError(null);
      try {
        const res = await ordersApi.initiateGatewayPayment({
          order_id: order.id,
          provider,
        });

        setGatewayMode(res.mode);
        if (provider === "stripe") {
          setPaymentIntentId(res.payment_intent_id || "");
          setStripeClientSecret(res.client_secret || "");
          setStripePublishableKey(res.publishable_key || "");
        } else if (provider === "bkash") {
          setBkashPaymentId(res.paymentID || "");
          if (res.mode === "bkash" && res.bkashURL) {
            toast.info("Redirecting to bKash checkout...");
            window.location.href = res.bkashURL;
          }
        }
      } catch (err: unknown) {
        initiatedKeyRef.current = null;
        const msg =
          (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
          `Failed to initialize ${provider} payment.`;
        setError(msg);
      } finally {
        setInitiating(false);
      }
    };

    init();
  }, [isOpen, order.id, provider]);

  useEffect(() => {
    if (
      !isOpen ||
      initiating ||
      provider !== "stripe" ||
      gatewayMode !== "stripe" ||
      !stripeClientSecret ||
      !stripePublishableKey ||
      !cardMountRef.current
    ) {
      return;
    }

    let unmounted = false;
    const mountStripeElement = async () => {
      const stripe = await loadStripe(stripePublishableKey);
      if (!stripe || unmounted || !cardMountRef.current) return;
      stripeRef.current = stripe;
      const elements = stripe.elements({ clientSecret: stripeClientSecret });
      elementsRef.current = elements;
      const paymentElement = elements.create("payment");
      cardMountRef.current.innerHTML = "";
      paymentElement.mount(cardMountRef.current);
    };

    mountStripeElement();
    return () => {
      unmounted = true;
    };
  }, [isOpen, initiating, provider, gatewayMode, stripeClientSecret, stripePublishableKey]);

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (provider === "stripe") {
        if (gatewayMode === "stripe" && stripeRef.current && elementsRef.current) {
          const { error: stripeErr } = await stripeRef.current.confirmPayment({
            elements: elementsRef.current,
            confirmParams: {
              return_url: `${window.location.origin}/orders/${order.id}?payment=success&provider=stripe`,
            },
            redirect: "if_required",
          });
          if (stripeErr) {
            setError(stripeErr.message || "Stripe payment failed.");
            setSubmitting(false);
            return;
          }
        }

        const verified = await ordersApi.verifyGatewayPayment({
          order_id: order.id,
          provider: "stripe",
          payment_intent_id: paymentIntentId,
        });
        onSuccess(verified.order, verified.message);
        onClose();
      } else {
        if (!walletNumber.trim()) {
          setError("Please enter a valid bKash wallet number.");
          setSubmitting(false);
          return;
        }
        const verified = await ordersApi.verifyGatewayPayment({
          order_id: order.id,
          provider: "bkash",
          paymentID: bkashPaymentId,
          wallet_number: walletNumber.trim(),
        });
        onSuccess(verified.order, verified.message);
        onClose();
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Payment verification failed.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isStripe = provider === "stripe";

  return (
    <Modal
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={isStripe ? "Stripe Secure Checkout" : "bKash Mobile Wallet Checkout"}
      description={
        <span className="inline-flex items-center gap-2">
          <span>Order {order.order_number}</span>
          <InlineDivider size="xs" />
          <span className="font-semibold text-slate-700">
            {formatCurrency(order.total_amount)}
          </span>
        </span>
      }
      maxWidthClassName="max-w-md"
    >
      <form onSubmit={handleConfirmPayment} className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            {isStripe ? (
              <CreditCard className="h-5 w-5 text-indigo-600" />
            ) : (
              <Smartphone className="h-5 w-5 text-pink-600" />
            )}
            <div>
              <p className="text-sm font-bold text-slate-900">
                {isStripe ? "Stripe Card Payment" : "bKash Tokenized Checkout"}
              </p>
              <p className="text-xs text-slate-500">
                {gatewayMode === "sandbox"
                  ? "Sandbox Fallback Mode (No live keys configured)"
                  : `Live ${isStripe ? "Stripe" : "bKash"} Gateway`}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            {formatCurrency(order.total_amount)}
          </span>
        </div>

        {initiating ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Connecting to {isStripe ? "Stripe" : "bKash"} gateway...
          </div>
        ) : (
          <>
            {isStripe ? (
              gatewayMode === "stripe" ? (
                <div
                  ref={cardMountRef}
                  className="rounded-2xl border border-slate-200 bg-white p-4 min-h-[120px]"
                />
              ) : (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Test Card</span>
                    <span className="font-mono font-semibold text-slate-700">
                      4242 •••• •••• 4242
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                        Expiry
                      </label>
                      <Input value="12/28" readOnly className="bg-slate-50 font-mono text-xs" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                        CVC
                      </label>
                      <Input value="424" readOnly className="bg-slate-50 font-mono text-xs" />
                    </div>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-3 rounded-2xl border border-pink-200 bg-pink-50/40 p-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    bKash Account Number
                  </label>
                  <Input
                    type="tel"
                    value={walletNumber}
                    onChange={(e) => setWalletNumber(e.target.value)}
                    placeholder="01711-000000"
                    required
                  />
                </div>
                {gatewayMode === "sandbox" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Sandbox PIN
                    </label>
                    <Input
                      type="password"
                      value={sandboxPin}
                      onChange={(e) => setSandboxPin(e.target.value)}
                      placeholder="12345"
                      required
                    />
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3.5 w-3.5" /> Encrypted payment verification
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={initiating || submitting}
              className={!isStripe ? "bg-pink-600 hover:bg-pink-700 text-white" : ""}
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting
                ? "Verifying..."
                : `Pay ${formatCurrency(order.total_amount)}`}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
