/** Format a numeric or string monetary value as `$0.00`. */
export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return `$${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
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
