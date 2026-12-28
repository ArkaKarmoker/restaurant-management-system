import { useSyncExternalStore } from "react";

export interface ActiveCurrencyState {
  code: string;
  symbol: string;
  rate: number;
}

const CURRENCY_STORAGE_KEY = "saffron_store_currency_v1";
const IS_TEST_MODE = import.meta.env.MODE === "test";

function loadInitialCurrency(): ActiveCurrencyState {
  if (IS_TEST_MODE) {
    return { code: "USD", symbol: "$", rate: 1 };
  }
  try {
    const raw = localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ActiveCurrencyState>;
      const code = (parsed.code || "").trim().toUpperCase();
      const symbol = (parsed.symbol || "").trim();
      const rate = Number(parsed.rate);
      if (code && symbol && Number.isFinite(rate) && rate > 0) {
        return { code, symbol, rate };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { code: "BDT", symbol: "৳", rate: 1 };
}

let currentCurrency: ActiveCurrencyState = loadInitialCurrency();

const listeners = new Set<() => void>();

function emitCurrencyChange(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeCurrency(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCurrencySnapshot(): ActiveCurrencyState {
  return currentCurrency;
}

export function useActiveCurrency(): ActiveCurrencyState {
  return useSyncExternalStore(subscribeCurrency, getCurrencySnapshot, getCurrencySnapshot);
}

export function setActiveCurrency(next: {
  code?: string | null;
  symbol?: string | null;
  rate?: number | string | null;
}): void {
  const code = (next.code || "").trim().toUpperCase() || currentCurrency.code;
  const symbol = (next.symbol || "").trim() || currentCurrency.symbol;
  const parsedRate =
    next.rate !== undefined && next.rate !== null && next.rate !== ""
      ? Number(next.rate)
      : currentCurrency.rate;
  const rate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 1;

  if (
    currentCurrency.code === code &&
    currentCurrency.symbol === symbol &&
    currentCurrency.rate === rate
  ) {
    return;
  }

  currentCurrency = { code, symbol, rate };
  if (!IS_TEST_MODE) {
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(currentCurrency));
    } catch {
      // Ignore storage quota errors
    }
  }
  emitCurrencyChange();
}

export function setActiveCurrencySymbol(symbol?: string | null): void {
  const cleaned = (symbol || "").trim() || "$";
  const nextRate = cleaned === "$" && currentCurrency.code === "USD" ? 1 : currentCurrency.rate;
  setActiveCurrency({ symbol: cleaned, rate: nextRate });
}

export function resetActiveCurrency(): void {
  currentCurrency = { code: "USD", symbol: "$", rate: 1 };
  emitCurrencyChange();
}

export function getActiveCurrencySymbol(): string {
  return currentCurrency.symbol;
}

export function getActiveCurrencyCode(): string {
  return currentCurrency.code;
}

export function getActiveCurrencyRate(): number {
  return currentCurrency.rate;
}

/** Convert a canonical base-currency value into the currently active display currency. */
export function convertCurrency(value: number | string | null | undefined): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * currentCurrency.rate * 100) / 100;
}

/** Convert an amount entered in the active display currency back into the canonical base currency. */
export function toBaseCurrency(displayValue: number | string | null | undefined): number {
  const num = Number(displayValue ?? 0);
  if (!Number.isFinite(num)) return 0;
  if (currentCurrency.rate <= 0) return num;
  return Math.round((num / currentCurrency.rate) * 100) / 100;
}

/**
 * Format a canonical base-currency amount using the active display currency symbol
 * and conversion rate (`৳690.00`, `$5.66`, `€5.24`, `£4.49`).
 */
export function formatCurrency(value: number | string | null | undefined): string {
  const converted = convertCurrency(value);
  return `${currentCurrency.symbol}${converted.toFixed(2)}`;
}

/** Format an amount that is already in the active display currency (no rate multiplication). */
export function formatDisplayCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return `${currentCurrency.symbol}${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
}

/** Format a numeric or string amount as a 2-decimal plain number (e.g. for CSV export). */
export function formatDecimal(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return (Number.isFinite(num) ? num : 0).toFixed(2);
}

export function formatDate(value: string | Date): string {
  return new Date(value).toLocaleDateString();
}

export function formatTime(value: string | Date): string {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateTime(value: string | Date): string {
  return new Date(value).toLocaleString();
}
