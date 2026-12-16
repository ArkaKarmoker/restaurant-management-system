import * as React from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export type TableVariant = "default" | "flush";

const TableVariantContext = React.createContext<TableVariant>("default");

const HEADER_CLASSES: Record<TableVariant, string> = {
  default: "bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500",
  flush: "border-b border-slate-200 text-xs font-bold uppercase text-slate-400",
};

const HEAD_PADDING_CLASSES: Record<TableVariant, string> = {
  default: "px-2.5 py-3.5 first:pl-5 last:pr-5 whitespace-nowrap",
  flush: "pb-3 pr-3 whitespace-nowrap",
};

const CELL_PADDING_CLASSES: Record<TableVariant, string> = {
  default: "px-2.5 py-3.5 first:pl-5 last:pr-5",
  flush: "py-3 pr-3",
};

export interface TableContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Optional contextual bar rendered above the table (e.g. BulkActionBar). */
  header?: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Outer card wrapper providing rounded borders, horizontal table scroll on narrow screens,
 * and an optional pinned footer bar (e.g., TablePagination) that stays fixed horizontally.
 */
export const TableContainer = React.forwardRef<HTMLDivElement, TableContainerProps>(
  ({ className, children, header, footer, ...props }, ref) => (
    <div
      ref={ref}
      className={clsx(
        "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm",
        className
      )}
      {...props}
    >
      {header}
      <div className="overflow-x-auto">{children}</div>
      {footer && (
        <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3">
          {footer}
        </div>
      )}
    </div>
  )
);
TableContainer.displayName = "TableContainer";

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  variant?: TableVariant;
}

/** Shared data table component used across admin management pages. */
export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ className, variant = "default", ...props }, ref) => (
    <TableVariantContext.Provider value={variant}>
      <table ref={ref} className={clsx("w-full text-left text-sm", className)} {...props} />
    </TableVariantContext.Provider>
  )
);
Table.displayName = "Table";

export interface TableHeaderProps extends React.HTMLAttributes<HTMLTableSectionElement> {}

export const TableHeader = React.forwardRef<HTMLTableSectionElement, TableHeaderProps>(
  ({ className, ...props }, ref) => {
    const variant = React.useContext(TableVariantContext);
    return <thead ref={ref} className={clsx(HEADER_CLASSES[variant], className)} {...props} />;
  }
);
TableHeader.displayName = "TableHeader";

export interface TableBodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {}

export const TableBody = React.forwardRef<HTMLTableSectionElement, TableBodyProps>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={clsx("divide-y divide-slate-100", className)} {...props} />
  )
);
TableBody.displayName = "TableBody";

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {}

export const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(
  ({ className, ...props }, ref) => (
    <tr ref={ref} className={clsx("hover:bg-slate-50/70 transition-colors", className)} {...props} />
  )
);
TableRow.displayName = "TableRow";

export interface TableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  sortable?: boolean;
  sortDirection?: "asc" | "desc" | null;
  onSort?: () => void;
}

const DataTableSortIcon: React.FC<{ direction: "asc" | "desc" | null }> = ({ direction }) => {
  if (direction === "asc") {
    return (
      <ArrowUp
        aria-hidden="true"
        strokeWidth={2.25}
        className="h-3.5 w-3.5 shrink-0 text-brand-600 transition-colors"
      />
    );
  }
  if (direction === "desc") {
    return (
      <ArrowDown
        aria-hidden="true"
        strokeWidth={2.25}
        className="h-3.5 w-3.5 shrink-0 text-brand-600 transition-colors"
      />
    );
  }
  return (
    <ArrowUpDown
      aria-hidden="true"
      strokeWidth={1.9}
      className="h-3.5 w-3.5 shrink-0 text-slate-400/80 transition-colors group-hover:text-slate-600"
    />
  );
};

export const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(
  ({ className, children, sortable, sortDirection = null, onSort, onClick, ...props }, ref) => {
    const variant = React.useContext(TableVariantContext);
    const isSortable = Boolean(sortable || onSort);
    const isActive = sortDirection === "asc" || sortDirection === "desc";

    if (!isSortable) {
      return (
        <th
          ref={ref}
          onClick={onClick}
          className={clsx(HEAD_PADDING_CLASSES[variant], className)}
          {...props}
        >
          {children}
        </th>
      );
    }

    const ariaSort: React.AriaAttributes["aria-sort"] =
      sortDirection === "asc"
        ? "ascending"
        : sortDirection === "desc"
          ? "descending"
          : "none";

    return (
      <th
        ref={ref}
        aria-sort={ariaSort}
        onClick={(e) => {
          onClick?.(e);
          if (onSort && !(e.target as HTMLElement).closest("button")) {
            onSort();
          }
        }}
        className={clsx(
          HEAD_PADDING_CLASSES[variant],
          "group cursor-pointer select-none transition-colors",
          variant === "default" ? "hover:bg-slate-100/80" : "hover:text-slate-700",
          isActive && "text-slate-900",
          className
        )}
        {...props}
      >
        <button
          type="button"
          onClick={onSort}
          className={clsx(
            "inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-normal transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded",
            isActive ? "text-slate-900" : "text-inherit group-hover:text-slate-700"
          )}
        >
          <span>{children}</span>
          <DataTableSortIcon direction={sortDirection} />
        </button>
      </th>
    );
  }
);
TableHead.displayName = "TableHead";

export interface TableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {}

export const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, ...props }, ref) => {
    const variant = React.useContext(TableVariantContext);
    return <td ref={ref} className={clsx(CELL_PADDING_CLASSES[variant], className)} {...props} />;
  }
);
TableCell.displayName = "TableCell";
