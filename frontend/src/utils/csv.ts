import { toast } from "sonner";

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

/**
 * Escapes a single cell according to RFC 4180, quoting strings containing
 * commas, quotes, or line breaks and doubling internal quotes.
 */
export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Builds a UTF-8 BOM-prefixed RFC 4180 CSV payload from headers and row matrices. */
export function buildCsvContent(
  headers: readonly string[],
  matrix: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>
): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...matrix.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}

/** Triggers a browser file download for prebuilt CSV text. */
export function triggerCsvDownload(filename: string, csvContent: string): void {
  const safeName = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Defer revoking the object URL so Chromium/Firefox can finish streaming the blob download.
  window.setTimeout(() => URL.revokeObjectURL?.(url), 1000);
}

/**
 * Converts a full dataset and column definition list into CSV and triggers download.
 * Exports all provided rows (regardless of the active pagination slice).
 */
export function downloadTableCsv<T>({
  filename,
  columns,
  rows,
}: {
  filename: string;
  columns: ReadonlyArray<CsvColumn<T>>;
  rows: readonly T[];
}): void {
  const headers = columns.map((col) => col.header);
  const matrix = rows.map((row) => columns.map((col) => col.value(row)));
  const content = buildCsvContent(headers, matrix);
  triggerCsvDownload(filename, content);
  toast.success(`Exported ${rows.length} ${rows.length === 1 ? "entry" : "entries"} to CSV`);
}
