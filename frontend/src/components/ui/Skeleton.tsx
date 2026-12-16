import React from "react";

interface SkeletonProps {
  className?: string;
}

/** GPU-composited shimmer block for zero-layout-shift loading placeholders. */
export const Skeleton: React.FC<SkeletonProps> = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`skeleton-shimmer rounded-lg bg-slate-200/80 ${className}`}
  />
);

export const CategoryGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    role="status"
    aria-label="Loading food categories"
    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm"
      >
        <Skeleton className="mx-auto h-11 w-11 rounded-xl" />
        <Skeleton className="mx-auto mt-3 h-4 w-24" />
        <Skeleton className="mx-auto mt-1.5 h-3 w-16" />
      </div>
    ))}
  </div>
);

const PILL_SKELETON_WIDTHS = ["w-24", "w-20", "w-28", "w-32", "w-24", "w-28"];

export const CategoryPillsSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div role="status" aria-label="Loading category filters" className="contents">
    {Array.from({ length: count }).map((_, idx) => (
      <Skeleton
        key={idx}
        className={`h-8 shrink-0 rounded-full ${
          PILL_SKELETON_WIDTHS[idx % PILL_SKELETON_WIDTHS.length]
        }`}
      />
    ))}
  </div>
);

export const FoodCardGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    role="status"
    aria-label="Loading dishes"
    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <Skeleton className="aspect-[4/3] w-full rounded-none" />
        <div className="flex flex-1 flex-col p-5">
          <div className="flex items-start justify-between gap-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-5 w-14 shrink-0" />
          </div>
          <Skeleton className="mt-3 h-3.5 w-full" />
          <Skeleton className="mt-2 h-3.5 w-5/6" />
          <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4 mt-4">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const TableFloorSkeleton: React.FC<{ count?: number }> = ({ count = 16 }) => (
  <div
    role="status"
    aria-label="Loading live dining tables"
    className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm"
  >
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div className="flex items-start sm:items-center gap-3.5">
        <Skeleton className="h-11 w-11 shrink-0 rounded-2xl" />
        <div>
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-1.5 h-4 w-72 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-8 w-44 rounded-full" />
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-center"
        >
          <Skeleton className="mx-auto h-4 w-10" />
          <Skeleton className="mx-auto mt-1.5 h-3 w-12" />
          <Skeleton className="mx-auto mt-1 mb-2.5 h-3 w-16" />
          <Skeleton className="mx-auto h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  </div>
);

export const FoodDetailSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading dish details" className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
    <Skeleton className="mb-6 h-4 w-32" />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
      <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
      <div className="flex flex-col justify-between space-y-5">
        <div>
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="mt-4 h-9 w-3/4" />
          <Skeleton className="mt-3 h-7 w-24" />
          <div className="mt-5 space-y-2.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
        <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
          <Skeleton className="h-11 w-32 rounded-xl" />
          <Skeleton className="h-11 flex-1 rounded-xl" />
        </div>
      </div>
    </div>
  </div>
);

export const CartSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading your shopping cart" className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
    <Skeleton className="mb-6 h-8 w-48" />
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <Skeleton className="h-20 w-24 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 h-fit">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    </div>
  </div>
);

export const CheckoutSkeleton: React.FC = () => (
  <div role="status" aria-label="Preparing checkout" className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
    <Skeleton className="mb-2 h-8 w-56" />
    <Skeleton className="mb-8 h-4 w-80 max-w-full" />
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
        <Skeleton className="h-5 w-44" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 rounded-xl" />
          ))}
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 h-fit">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    </div>
  </div>
);

export const OrdersListSkeleton: React.FC<{ withHeading?: boolean }> = ({
  withHeading = true,
}) => (
  <div role="status" aria-label="Loading orders" className="space-y-4">
    {withHeading && <Skeleton className="mb-6 h-8 w-44" />}
    {Array.from({ length: 4 }).map((_, idx) => (
      <div
        key={idx}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-6 w-20" />
        </div>
      </div>
    ))}
  </div>
);

export const OrderDetailSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading order details" className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
    <Skeleton className="h-4 w-32" />
    <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-8 w-28 rounded-full" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-slate-100 py-5">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-14 rounded-xl" />
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </div>
  </div>
);

export const AdminDashboardSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading restaurant analytics" className="space-y-8">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <Skeleton className="mb-1.5 h-3.5 w-36" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-1.5 h-4 w-80 max-w-full" />
      </div>
      <div className="flex gap-2.5">
        <Skeleton className="h-9 w-28 rounded-xl" />
        <Skeleton className="h-9 w-28 rounded-xl" />
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-3.5 w-36" />
            </div>
            <Skeleton className="h-11 w-11 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-1.5 h-3.5 w-60" />
        <Skeleton className="mt-5 h-64 w-full rounded-xl" />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-1.5 h-3.5 w-52" />
        <Skeleton className="mt-5 h-64 w-full rounded-xl" />
      </div>
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-3 items-center py-1">
            <Skeleton className="col-span-3 h-4" />
            <Skeleton className="col-span-3 h-4" />
            <Skeleton className="col-span-2 h-6 rounded-full" />
            <Skeleton className="col-span-2 h-6 rounded-full" />
            <Skeleton className="col-span-2 h-4" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export type AdminTableCellKind =
  | "checkbox"
  | "media"
  | "icon"
  | "stack"
  | "pill"
  | "text"
  | "action";

export interface AdminTableColumnSpec {
  header: string;
  kind: AdminTableCellKind;
  align?: "left" | "center" | "right";
}

export const AdminTableSkeleton: React.FC<{
  label: string;
  columns: AdminTableColumnSpec[];
  rows?: number;
}> = ({ label, columns, rows = 6 }) => (
  <div
    role="status"
    aria-label={label}
    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
  >
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
          <tr>
            {columns.map((col, idx) => (
              <th
                key={idx}
                className={`px-4 py-3.5 ${
                  col.align === "center"
                    ? "text-center"
                    : col.align === "right"
                      ? "text-right"
                      : ""
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <tr key={rowIdx}>
              {columns.map((col, colIdx) => (
                <td key={colIdx} className="px-4 py-3.5">
                  {col.kind === "checkbox" && <Skeleton className="h-[18px] w-[18px] rounded-[5px]" />}
                  {col.kind === "media" && (
                    <div className="flex items-center gap-3.5">
                      <Skeleton className="h-12 w-16 shrink-0 rounded-lg" />
                      <div className="space-y-1.5">
                        <Skeleton className="h-4 w-36" />
                        <Skeleton className="h-3 w-48 max-w-full" />
                      </div>
                    </div>
                  )}
                  {col.kind === "icon" && (
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
                      <div className="space-y-1.5">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                  )}
                  {col.kind === "stack" && (
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  )}
                  {col.kind === "pill" && (
                    <Skeleton
                      className={`h-6 w-20 rounded-full ${
                        col.align === "center"
                          ? "mx-auto"
                          : col.align === "right"
                            ? "ml-auto"
                            : ""
                      }`}
                    />
                  )}
                  {col.kind === "text" && (
                    <Skeleton
                      className={`h-4 w-20 ${
                        col.align === "center"
                          ? "mx-auto"
                          : col.align === "right"
                            ? "ml-auto"
                            : ""
                      }`}
                    />
                  )}
                  {col.kind === "action" && (
                    <div className="flex justify-end gap-2">
                      <Skeleton className="h-8 w-8 rounded-lg" />
                      <Skeleton className="h-8 w-8 rounded-lg" />
                    </div>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const AdminTablesSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div
    role="status"
    aria-label="Loading floor tables"
    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-12" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="mt-4 h-3.5 w-28" />
        </div>
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            <Skeleton className="h-7 rounded-lg" />
            <Skeleton className="h-7 rounded-lg" />
            <Skeleton className="h-7 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <Skeleton className="h-7 w-14 rounded-lg" />
            <Skeleton className="h-7 w-7 rounded-lg" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const AdminSalesReportSkeleton: React.FC = () => (
  <div role="status" aria-label="Generating sales report" className="space-y-8">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-1.5 h-4 w-72 max-w-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Skeleton className="h-9 w-24 rounded-xl" />
        <Skeleton className="h-9 w-24 rounded-xl" />
        <Skeleton className="h-9 w-24 rounded-xl" />
        <Skeleton className="h-9 w-28 rounded-xl" />
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="mt-3 h-8 w-24" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Skeleton className="h-5 w-40 mb-4" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Skeleton className="h-5 w-48 mb-4" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <Skeleton className="h-5 w-48 mb-2" />
        {Array.from({ length: 3 }).map((_, idx) => (
          <Skeleton key={idx} className="h-14 w-full rounded-xl" />
        ))}
      </div>
      <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <Skeleton className="h-5 w-44 mb-2" />
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </div>
  </div>
);

export const GenericPageSkeleton: React.FC<{ label?: string }> = ({
  label = "Loading content...",
}) => (
  <div role="status" aria-label={label} className="space-y-4 py-4">
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-8 w-28 rounded-xl" />
      </div>
      <div className="space-y-3 pt-2">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-3 items-center">
            <Skeleton className="col-span-4 h-4" />
            <Skeleton className="col-span-3 h-4" />
            <Skeleton className="col-span-3 h-4" />
            <Skeleton className="col-span-2 h-7 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  </div>
);
