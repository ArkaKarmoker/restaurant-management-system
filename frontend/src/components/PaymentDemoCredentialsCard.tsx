import React, { useState } from "react";
import { Check, Copy, CreditCard, Info, Smartphone } from "lucide-react";
import { toast } from "sonner";

export interface PaymentDemoCredentialsCardProps {
  provider: "Stripe" | "bKash";
  compact?: boolean;
  className?: string;
}

interface CredentialTile {
  id: string;
  label: string;
  displayValue: string;
  copyValue: string;
  hint?: string;
  fullWidth?: boolean;
}

const STRIPE_TEST_CREDENTIALS: CredentialTile[] = [
  {
    id: "stripe-card",
    label: "Test Card Number (Visa)",
    displayValue: "4242 4242 4242 4242",
    copyValue: "4242424242424242",
    fullWidth: true,
  },
  {
    id: "stripe-expiry",
    label: "Expiry Date",
    displayValue: "12/28",
    copyValue: "1228",
    hint: "Any future date",
  },
  {
    id: "stripe-cvc",
    label: "CVC",
    displayValue: "424",
    copyValue: "424",
    hint: "Any 3 digits",
  },
  {
    id: "stripe-zip",
    label: "ZIP / Postal",
    displayValue: "1229",
    copyValue: "1229",
    hint: "Any valid code",
  },
];

const BKASH_TEST_CREDENTIALS: CredentialTile[] = [
  {
    id: "bkash-wallet",
    label: "Test bKash Wallet Number",
    displayValue: "01770618575",
    copyValue: "01770618575",
    fullWidth: true,
  },
  {
    id: "bkash-otp",
    label: "Verification OTP",
    displayValue: "123456",
    copyValue: "123456",
    hint: "Sandbox OTP",
  },
  {
    id: "bkash-pin",
    label: "bKash PIN",
    displayValue: "12121",
    copyValue: "12121",
    hint: "Sandbox PIN",
  },
];

export const PaymentDemoCredentialsCard: React.FC<PaymentDemoCredentialsCardProps> = ({
  provider,
  compact = false,
  className = "",
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const isStripe = provider === "Stripe";
  const credentials = isStripe ? STRIPE_TEST_CREDENTIALS : BKASH_TEST_CREDENTIALS;
  const primaryTile = credentials[0];
  const secondaryTiles = credentials.slice(1);

  const handleCopy = async (tile: CredentialTile) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(tile.copyValue);
      }
      setCopiedId(tile.id);
      toast.success(`${tile.label} copied`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === tile.id ? null : prev));
      }, 1800);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50/90 ${
        compact ? "p-3.5" : "p-4"
      } space-y-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${
              isStripe
                ? "bg-indigo-100 text-indigo-700"
                : "bg-pink-100 text-pink-700"
            }`}
          >
            {isStripe ? (
              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
            {isStripe ? "Stripe Hosted Checkout" : "bKash Tokenized Checkout"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            Demo Credentials
          </span>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            Secure Redirect
          </span>
        </div>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        {isStripe
          ? "You will be redirected to Stripe's hosted payment page. Use the test card details below to complete a demo payment:"
          : "You will be redirected to bKash's sandbox payment page. Use the test wallet credentials below to authorize a demo payment:"}
      </p>

      {/* Primary copyable credential tile (Card number / Wallet number) */}
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {primaryTile.label}
          </p>
          <p className="mt-0.5 font-mono text-sm font-extrabold tracking-wide text-slate-900 select-all">
            {primaryTile.displayValue}
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleCopy(primaryTile)}
          aria-label={`Copy ${primaryTile.label}`}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition shrink-0 ${
            copiedId === primaryTile.id
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
          }`}
        >
          {copiedId === primaryTile.id ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
            </>
          )}
        </button>
      </div>

      {/* Secondary copyable tiles (Expiry/CVC/ZIP or OTP/PIN) */}
      <div
        className={`grid gap-2 ${
          isStripe ? "grid-cols-3" : "grid-cols-2"
        }`}
      >
        {secondaryTiles.map((tile) => {
          const isCopied = copiedId === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => handleCopy(tile)}
              aria-label={`Copy ${tile.label}`}
              className={`group rounded-xl border bg-white px-3 py-2 text-left transition ${
                isCopied
                  ? "border-emerald-300 bg-emerald-50/40"
                  : "border-slate-200 hover:border-brand-300 hover:bg-brand-50/30"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                  {tile.label}
                </span>
                {isCopied ? (
                  <Check className="h-3 w-3 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : (
                  <Copy
                    className="h-3 w-3 text-slate-300 group-hover:text-brand-600 transition shrink-0"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-0.5 font-mono text-xs sm:text-sm font-extrabold text-slate-900">
                {tile.displayValue}
              </p>
              {tile.hint && (
                <p className="text-[10px] text-slate-400 mt-0.5 truncate">{tile.hint}</p>
              )}
            </button>
          );
        })}
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
        <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
        <span>
          Sandbox test mode — no real money is charged. Click any field to copy.
        </span>
      </p>
    </div>
  );
};
