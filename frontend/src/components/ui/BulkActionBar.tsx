import React from "react";
import clsx from "clsx";
import { Trash2, X } from "lucide-react";
import { Button } from "./Button";

interface BulkActionBarProps {
  /** Number of currently selected rows (across all pages). */
  selectedCount: number;
  /** Total rows in the current filtered dataset. */
  totalCount: number;
  /** Rows shown on the current page (used to offer "Select all N"). */
  pageSelectedAll?: boolean;
  /** Singular/plural noun for the entity, e.g. "item" -> "3 items selected". */
  noun?: string;
  /** Irregular plural, e.g. "dishes" (defaults to `${noun}s`). */
  pluralNoun?: string;
  onClear: () => void;
  onSelectAll?: () => void;
  /** Optional contextual action controls rendered on the right (before Delete Selected if present). */
  actions?: React.ReactNode;
  onDelete?: () => void;
  deleteLabel?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Contextual bulk-actions toolbar that appears above a data table while rows are selected.
 * Announces selection changes to screen readers via a polite live region.
 */
export const BulkActionBar: React.FC<BulkActionBarProps> = ({
  selectedCount,
  totalCount,
  pageSelectedAll = false,
  noun = "item",
  pluralNoun,
  onClear,
  onSelectAll,
  actions,
  onDelete,
  deleteLabel = "Delete Selected",
  disabled = false,
  className,
}) => {
  if (selectedCount === 0) return null;

  const plural = (count: number) =>
    `${count} ${count === 1 ? noun : (pluralNoun ?? `${noun}s`)}`;
  const canSelectAll = Boolean(onSelectAll) && pageSelectedAll && selectedCount < totalCount;

  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className={clsx(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-brand-200/70 bg-brand-50/70 px-5 py-2.5",
        className
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <p aria-live="polite" className="font-bold text-slate-900">
          {plural(selectedCount)} selected
        </p>
        {canSelectAll && (
          <button
            type="button"
            onClick={onSelectAll}
            className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
          >
            Select all {totalCount}
          </button>
        )}
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear selection
        </button>
      </div>

      {(actions || onDelete) && (
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {onDelete && (
            <Button variant="danger" size="xs" disabled={disabled} onClick={onDelete}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> {deleteLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
