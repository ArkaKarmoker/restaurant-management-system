import { useCallback, useMemo, useRef, useState } from "react";

export type SortDirection = "asc" | "desc";

export interface SortState<K extends string = string> {
  key: K;
  direction: SortDirection;
}

export type SortPrimitive = string | number | boolean | null | undefined;
export type SortAccessor<T> = (item: T) => SortPrimitive;

export interface SortableColumnHeadProps {
  sortable: true;
  sortDirection: SortDirection | null;
  onSort: () => void;
}

interface UseTableSortOptions<K extends string> {
  initialSort?: SortState<K> | null;
}

function isEmptySortValue(value: SortPrimitive): boolean {
  return value === null || value === undefined || value === "";
}

/**
 * Compares two primitive cell values using natural numeric/case-insensitive collation
 * (DataTables-style) while pushing empty/null values consistently after populated values.
 */
export function compareSortValues(
  a: SortPrimitive,
  b: SortPrimitive,
  direction: SortDirection
): number {
  const aEmpty = isEmptySortValue(a);
  const bEmpty = isEmptySortValue(b);
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  const dirSign = direction === "asc" ? 1 : -1;

  if (typeof a === "number" && typeof b === "number") {
    if (Number.isNaN(a) && Number.isNaN(b)) return 0;
    if (Number.isNaN(a)) return 1;
    if (Number.isNaN(b)) return -1;
    return (a - b) * dirSign;
  }

  if (typeof a === "boolean" && typeof b === "boolean") {
    return (Number(a) - Number(b)) * dirSign;
  }

  return (
    String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    }) * dirSign
  );
}

/**
 * Shared client-side DataTables-style column sorting hook.
 * Cycles each column through `asc` -> `desc` -> unsorted (`null`, restoring natural order),
 * and exposes `getSortProps(key)` to spread directly onto `<TableHead>`.
 */
export function useTableSort<T, K extends string>(
  items: readonly T[],
  accessors: Record<K, SortAccessor<T>>,
  { initialSort = null }: UseTableSortOptions<K> = {}
) {
  const [sort, setSort] = useState<SortState<K> | null>(initialSort);

  const toggleSort = useCallback((key: K) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) {
        return { key, direction: "asc" };
      }
      if (prev.direction === "asc") {
        return { key, direction: "desc" };
      }
      return null;
    });
  }, []);

  const resetSort = useCallback(() => {
    setSort(initialSort);
  }, [initialSort]);

  const accessorsRef = useRef(accessors);
  accessorsRef.current = accessors;

  const sortedItems = useMemo(() => {
    if (!sort) {
      return items;
    }
    const accessor = accessorsRef.current[sort.key];
    if (!accessor) {
      return items;
    }
    return [...items].sort((itemA, itemB) =>
      compareSortValues(accessor(itemA), accessor(itemB), sort.direction)
    );
  }, [items, sort]);

  const getSortProps = useCallback(
    (key: K): SortableColumnHeadProps => ({
      sortable: true,
      sortDirection: sort?.key === key ? sort.direction : null,
      onSort: () => toggleSort(key),
    }),
    [sort, toggleSort]
  );

  return {
    sortedItems,
    sort,
    sortResetKey: sort ? `${sort.key}:${sort.direction}` : "",
    toggleSort,
    resetSort,
    getSortProps,
  };
}
