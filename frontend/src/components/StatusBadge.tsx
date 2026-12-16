import React from "react";
import clsx from "clsx";
import type { OrderStatus, PaymentStatus, TableStatus, UserRole } from "../types";

const ORDER_STYLES: Record<OrderStatus, string> = {
  Pending: "bg-amber-50 text-amber-800 ring-amber-600/20",
  Confirmed: "bg-blue-50 text-blue-800 ring-blue-600/20",
  Preparing: "bg-indigo-50 text-indigo-800 ring-indigo-600/20",
  Ready: "bg-teal-50 text-teal-800 ring-teal-600/20",
  Completed: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  Cancelled: "bg-rose-50 text-rose-800 ring-rose-600/20",
};

const TABLE_STYLES: Record<TableStatus, string> = {
  Available: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  Reserved: "bg-amber-50 text-amber-700 ring-amber-600/20",
  Occupied: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  Pending: "bg-amber-50 text-amber-800 ring-amber-600/20",
  Paid: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
};

const ROLE_STYLES: Record<UserRole, string> = {
  ADMIN: "bg-purple-50 text-purple-700 ring-purple-600/20",
  STAFF: "bg-sky-50 text-sky-700 ring-sky-600/20",
  CUSTOMER: "bg-slate-100 text-slate-700 ring-slate-600/20",
};

interface StatusPillProps {
  label: string;
  toneClassName: string;
  compact?: boolean;
}

const StatusPill: React.FC<StatusPillProps> = ({ label, toneClassName, compact = false }) => (
  <span
    className={clsx(
      "inline-flex items-center rounded-full px-2.5 text-xs font-semibold ring-1 ring-inset",
      compact ? "py-0.5" : "py-1",
      toneClassName
    )}
  >
    {label}
  </span>
);

export const OrderStatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => (
  <StatusPill label={status} toneClassName={ORDER_STYLES[status] || "bg-slate-100 text-slate-700"} />
);

export const TableStatusBadge: React.FC<{ status: TableStatus }> = ({ status }) => (
  <StatusPill label={status} toneClassName={TABLE_STYLES[status]} />
);

export const PaymentStatusBadge: React.FC<{ status: PaymentStatus }> = ({ status }) => (
  <StatusPill label={status} toneClassName={PAYMENT_STYLES[status]} />
);

export const RoleBadge: React.FC<{ role: UserRole }> = ({ role }) => (
  <StatusPill label={role} toneClassName={ROLE_STYLES[role]} compact />
);
