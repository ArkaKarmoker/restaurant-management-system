import * as React from "react";
import clsx from "clsx";
import { buttonVariants } from "./Button";

export const ADMIN_PRIMARY_ACTION_CLASS = buttonVariants({ variant: "primary", size: "lg" });

export const ADMIN_SECONDARY_ACTION_CLASS = buttonVariants({ variant: "secondary", size: "lg" });

export interface AdminPageHeaderProps {
  title: string;
  description: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Shared header block rendered across admin management pages so titles,
 * subtitles, optional eyebrows, and CTA buttons maintain uniform spacing and typography.
 */
export const AdminPageHeader: React.FC<AdminPageHeaderProps> = ({
  title,
  description,
  eyebrow,
  actions,
  className,
}) => (
  <div
    className={clsx(
      "flex flex-col sm:flex-row sm:items-center justify-between gap-4",
      className
    )}
  >
    <div className="min-w-0 flex-1">
      {eyebrow && (
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600 mb-1">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-extrabold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>

    {actions && (
      <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
        {actions}
      </div>
    )}
  </div>
);
