import React from "react";
import { formatCurrency } from "../../utils/format";

interface SummaryRow {
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
}

interface OrderSummaryCardProps {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  rows?: SummaryRow[];
  totalLabel: string;
  totalAmount: number | string;
  footer?: React.ReactNode;
}

/** Shared sticky summary card for CartPage and CheckoutPage. */
export const OrderSummaryCard: React.FC<OrderSummaryCardProps> = ({
  title,
  subtitle,
  children,
  rows = [],
  totalLabel,
  totalAmount,
  footer,
}) => (
  <div className="sticky top-24 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
    <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
    {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}

    {children}

    <div className="mt-4 border-t border-slate-200 pt-4 space-y-2.5 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex justify-between text-slate-600">
          <span>{row.label}</span>
          <span className={row.valueClassName ?? "font-semibold text-slate-900"}>{row.value}</span>
        </div>
      ))}
      <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-100">
        <span>{totalLabel}</span>
        <span className="text-brand-600">{formatCurrency(totalAmount)}</span>
      </div>
    </div>

    {footer}
  </div>
);
