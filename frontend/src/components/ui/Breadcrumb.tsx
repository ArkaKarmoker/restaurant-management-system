import React from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { ChevronRight, Home } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
  hideOnPrint?: boolean;
}

/**
 * Accessible WAI-ARIA breadcrumb trail for deep customer and order detail pages.
 */
export const Breadcrumb: React.FC<BreadcrumbProps> = ({
  items,
  className,
  hideOnPrint = false,
}) => {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className={clsx("mb-5", hideOnPrint && "no-print", className)}
    >
      <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] text-slate-500">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const isHome = idx === 0 && item.to === "/";

          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5 min-w-0">
              {idx > 0 && (
                <ChevronRight
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
              )}
              {isLast || !item.to ? (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={clsx(
                    "truncate max-w-[210px] sm:max-w-md",
                    isLast ? "font-semibold text-slate-900" : "font-medium text-slate-500"
                  )}
                  title={item.label}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  to={item.to}
                  className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-brand-600 transition-colors whitespace-nowrap"
                >
                  {isHome && <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span>{item.label}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
