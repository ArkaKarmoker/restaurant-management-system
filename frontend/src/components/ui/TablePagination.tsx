import * as React from "react";
import clsx from "clsx";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  MoreHorizontal,
} from "lucide-react";
import { DEFAULT_PAGE_SIZE_OPTIONS } from "../../hooks/usePagination";
import { SelectDropdown } from "./select";
import { SimpleTooltip } from "./tooltip";

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startItem: number;
  endItem: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onExportCsv?: () => void;
  exportDisabled?: boolean;
  pageSizeOptions?: readonly number[];
  className?: string;
}

/**
 * Canonical fixed 7-slot pagination range builder (boundaryCount = 1, siblingCount = 1).
 * For total > 7, always returns exactly 7 items so control width never jitters across pages,
 * and never renders an ellipsis that hides only a single page number.
 */
export function buildPageRange(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  if (current <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", total];
  }

  if (current >= total - 3) {
    return [1, "ellipsis", total - 4, total - 3, total - 2, total - 1, total];
  }

  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

/**
 * Unified "Show N entries" selector, visible entry range indicator, and numbered
 * page navigation footer rendered inside admin TableContainers.
 */
export const TablePagination: React.FC<TablePaginationProps> = ({
  page,
  pageSize,
  totalItems,
  totalPages,
  startItem,
  endItem,
  onPageChange,
  onPageSizeChange,
  onExportCsv,
  exportDisabled,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  className,
}) => {
  const pageItems = React.useMemo(() => buildPageRange(page, totalPages), [page, totalPages]);

  const navBtnBase =
    "inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg border text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30";
  const edgeBtnClass = clsx(
    navBtnBase,
    "px-2 border-slate-200 bg-white text-slate-600 enabled:hover:bg-slate-100 enabled:hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
  );

  return (
    <div
      className={clsx(
        "flex flex-wrap items-center justify-between gap-3",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-600">Show</span>
          <SelectDropdown
            value={String(pageSize)}
            onValueChange={(val) => onPageSizeChange(Number(val))}
            ariaLabel="Entries per page"
            size="sm"
            className="w-[70px] bg-white font-semibold text-slate-800"
            options={pageSizeOptions.map((opt) => ({
              value: String(opt),
              label: String(opt),
            }))}
          />
          <span className="font-medium text-slate-600">entries</span>
        </div>

        <span className="hidden xl:inline text-slate-300" aria-hidden="true">
          &bull;
        </span>

        <p className="tabular-nums">
          Showing <span className="font-bold text-slate-800">{startItem}</span>
          {" to "}
          <span className="font-bold text-slate-800">{endItem}</span>
          {" of "}
          <span className="font-bold text-slate-800">{totalItems}</span>{" "}
          {totalItems === 1 ? "entry" : "entries"}
        </p>

        {onExportCsv && (
          <button
            type="button"
            onClick={onExportCsv}
            disabled={exportDisabled ?? totalItems === 0}
            aria-label="Export CSV"
            className="group inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition whitespace-nowrap"
          >
            <Download
              className="h-3.5 w-3.5 text-slate-500 group-hover:text-brand-600 transition-colors"
              aria-hidden="true"
            />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      <nav aria-label="Table pagination" className="flex shrink-0 items-center gap-1 ml-auto">
        <SimpleTooltip content="First page" side="top" wrapDisabled={page <= 1}>
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={page <= 1}
            aria-label="First page"
            className={edgeBtnClass}
          >
            <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </SimpleTooltip>

        <SimpleTooltip content="Previous page" side="top" wrapDisabled={page <= 1}>
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
            className={edgeBtnClass}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </SimpleTooltip>

        {pageItems.map((entry, idx) =>
          entry === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="inline-flex h-8 w-8 items-center justify-center text-slate-400"
              aria-hidden="true"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              onClick={() => onPageChange(entry)}
              aria-label={`Page ${entry}`}
              aria-current={entry === page ? "page" : undefined}
              className={clsx(
                navBtnBase,
                "px-2 tabular-nums",
                entry === page
                  ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )}
            >
              {entry}
            </button>
          )
        )}

        <SimpleTooltip content="Next page" side="top" wrapDisabled={page >= totalPages}>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
            className={edgeBtnClass}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </SimpleTooltip>

        <SimpleTooltip content="Last page" side="top" wrapDisabled={page >= totalPages}>
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={page >= totalPages}
            aria-label="Last page"
            className={edgeBtnClass}
          >
            <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </SimpleTooltip>
      </nav>
    </div>
  );
};
