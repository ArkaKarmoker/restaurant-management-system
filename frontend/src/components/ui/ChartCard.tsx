import * as React from "react";
import clsx from "clsx";
import { BarChart3 } from "lucide-react";
import { convertCurrency, getActiveCurrencySymbol } from "../../utils/format";

export const CHART_AXIS_TICK_STYLE = {
  fontSize: 11,
  fill: "#64748b",
  fontWeight: 500,
} as const;

export const CHART_GRID_PROPS = {
  strokeDasharray: "3 3",
  stroke: "#e2e8f0",
  strokeOpacity: 0.75,
} as const;

export const CHART_BAR_CURSOR = {
  fill: "rgba(148, 163, 184, 0.12)",
  radius: 6,
} as const;

export const CHART_AREA_CURSOR = {
  stroke: "#cbd5e1",
  strokeWidth: 1,
  strokeDasharray: "4 4",
} as const;

export const CHART_TOOLTIP_WRAPPER_STYLE: React.CSSProperties = {
  outline: "none",
  zIndex: 30,
};

/**
 * Formats numeric currency axis ticks compactly (`$0`, `$15`, `$1.2k`, `৳1.2k`)
 * using the active display currency and conversion rate.
 */
export function formatCurrencyAxisTick(value: number): string {
  const sym = getActiveCurrencySymbol();
  if (!Number.isFinite(value)) return `${sym}0`;
  const converted = convertCurrency(value);
  if (Math.abs(converted) >= 1000) {
    const k = converted / 1000;
    return `${sym}${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return Number.isInteger(converted) ? `${sym}${converted}` : `${sym}${converted.toFixed(2)}`;
}

export interface ChartTooltipMetaRow {
  label: string;
  value: string;
}

export interface ChartTooltipEntry {
  value?: number | string | ReadonlyArray<number | string> | null;
  name?: string | number;
  color?: string;
  payload?: Record<string, unknown>;
}

export interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ChartTooltipEntry[];
  valueLabel: string;
  valueFormatter: (value: number) => string;
  color?: string;
  resolveColor?: (datum: Record<string, unknown>) => string;
  metaFormatter?: (datum: Record<string, unknown>) => ChartTooltipMetaRow[];
}

/**
 * Shared production-grade Recharts tooltip matching card radii, typography,
 * tabular numerals, and brand/semantic indicator dots.
 */
export const ChartTooltip: React.FC<ChartTooltipProps> = ({
  active,
  label,
  payload,
  valueLabel,
  valueFormatter,
  color = "#ea580c",
  resolveColor,
  metaFormatter,
}) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const primary = payload[0];
  const datum = primary.payload ?? {};
  const rawValue = Array.isArray(primary.value) ? primary.value[0] : primary.value;
  const numericValue = Number(rawValue ?? 0);
  const indicatorColor = resolveColor ? resolveColor(datum) : primary.color || color;
  const metaRows = metaFormatter ? metaFormatter(datum) : [];

  return (
    <div
      role="status"
      className="min-w-[164px] rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-xs shadow-lg ring-1 ring-slate-900/5 backdrop-blur-sm"
    >
      {label !== undefined && label !== null && String(label) !== "" && (
        <p className="mb-1.5 border-b border-slate-100 pb-1.5 text-xs font-extrabold text-slate-900">
          {String(label)}
        </p>
      )}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: indicatorColor }}
            />
            {valueLabel}
          </span>
          <span className="font-extrabold tabular-nums text-slate-900">
            {valueFormatter(Number.isFinite(numericValue) ? numericValue : 0)}
          </span>
        </div>

        {metaRows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4">
            <span className="pl-3.5 font-medium text-slate-500">{row.label}</span>
            <span className="font-bold tabular-nums text-slate-700">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  heightClassName?: string;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}

/**
 * Shared responsive chart container card with consistent padding, heading hierarchy,
 * and graceful empty-state fallback across admin analytics pages.
 */
export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  headerRight,
  children,
  className,
  heightClassName = "h-64",
  isEmpty = false,
  emptyTitle = "No chart data available",
  emptyDescription = "Activity matching this range will appear here automatically.",
}) => (
  <div className={clsx("rounded-2xl border border-slate-200 bg-white p-6 shadow-sm", className)}>
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {headerRight}
    </div>

    <div className={heightClassName}>
      {isEmpty ? (
        <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center">
          <BarChart3 className="mb-2 h-6 w-6 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-bold text-slate-700">{emptyTitle}</p>
          <p className="mt-0.5 max-w-xs text-xs text-slate-500">{emptyDescription}</p>
        </div>
      ) : (
        children
      )}
    </div>
  </div>
);
