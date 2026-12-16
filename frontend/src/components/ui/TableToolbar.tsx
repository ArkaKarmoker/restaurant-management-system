import * as React from "react";
import clsx from "clsx";
import { RotateCcw } from "lucide-react";
import { SearchInput } from "./FormControls";
import { SelectDropdown, type SelectOption } from "./select";

export interface TableFilterConfig {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel: string;
  options: SelectOption[];
  className?: string;
}

export interface TableToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAriaLabel?: string;
  filters?: TableFilterConfig[];
  className?: string;
}

/**
 * Shared search and filter toolbar rendered above admin data tables so every
 * management page shares consistent control sizing, borders, and spacing.
 */
export const TableToolbar: React.FC<TableToolbarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  filters = [],
  className,
}) => {
  const hasActiveControls =
    searchValue.trim().length > 0 || filters.some((filter) => filter.value !== "");

  const handleResetAll = () => {
    onSearchChange("");
    for (const filter of filters) {
      if (filter.value !== "") {
        filter.onValueChange("");
      }
    }
  };

  return (
    <div className={clsx("flex flex-wrap items-center justify-between gap-3", className)}>
      <SearchInput
        value={searchValue}
        onChange={onSearchChange}
        placeholder={searchPlaceholder}
        ariaLabel={searchAriaLabel ?? searchPlaceholder}
        className="w-full sm:w-80 xl:w-96 shrink-0"
      />

      {(filters.length > 0 || hasActiveControls) && (
        <div className="flex flex-wrap items-center gap-3 sm:ml-auto sm:justify-end">
          {filters.map((filter) => (
            <SelectDropdown
              key={filter.id}
              value={filter.value}
              onValueChange={filter.onValueChange}
              ariaLabel={filter.ariaLabel}
              className={filter.className ?? "min-w-[175px]"}
              options={filter.options}
            />
          ))}

          {hasActiveControls && (
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 shadow-sm hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      )}
    </div>
  );
};
