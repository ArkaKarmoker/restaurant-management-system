import React from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";

export interface FilterPillItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  to?: string;
}

interface FilterPillsProps {
  items: FilterPillItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  activeTone?: "dark" | "brand";
  className?: string;
}

/** Shared horizontal scrollable pill selector used for Menu categories, Order status tabs, and Legal tabs. */
export const FilterPills: React.FC<FilterPillsProps> = ({
  items,
  activeId,
  onSelect,
  activeTone = "dark",
  className,
}) => {
  const pillClass = (isActive: boolean) =>
    clsx(
      "inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition",
      isActive
        ? activeTone === "brand"
          ? "bg-brand-600 text-white shadow-sm"
          : "bg-slate-900 text-white shadow-sm"
        : activeTone === "brand"
          ? "bg-white text-slate-600 border border-slate-200 hover:border-brand-300"
          : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
    );

  return (
    <div className={clsx("flex items-center gap-2 overflow-x-auto pb-3", className)}>
      {items.map((item) => {
        const isActive = item.id === activeId;
        if (item.to) {
          return (
            <Link key={item.id} to={item.to} className={pillClass(isActive)}>
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect?.(item.id)}
            className={pillClass(isActive)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
