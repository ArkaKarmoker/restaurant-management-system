import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type RowId = number | string;
export type PageSelectionState = "none" | "some" | "all";

/**
 * Shared multi-row selection state for data tables.
 *
 * - Selection persists across pagination (select on page 1, continue on page 2).
 * - Selected IDs that disappear from the dataset (filters, deletes, refetch) are pruned automatically.
 * - Supports page-level "select all", dataset-level "select all N" (Gmail pattern) and
 *   Shift+Click range selection within the visible page.
 */
export function useRowSelection<T>(items: readonly T[], getId: (item: T) => RowId) {
  const [selected, setSelected] = useState<ReadonlySet<RowId>>(() => new Set());
  const lastClickedRef = useRef<RowId | null>(null);
  const getIdRef = useRef(getId);
  getIdRef.current = getId;

  const allIds = useMemo(() => items.map((item) => getIdRef.current(item)), [items]);

  // Drop selections that no longer exist in the (filtered) dataset.
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(allIds);
      let changed = false;
      const next = new Set<RowId>();
      prev.forEach((id) => {
        if (valid.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [allIds]);

  const isSelected = useCallback((id: RowId) => selected.has(id), [selected]);

  const toggle = useCallback(
    (id: RowId, options?: { shiftKey?: boolean; orderedIds?: readonly RowId[] }) => {
      // Capture the anchor synchronously: state updaters may run lazily, after the ref is reassigned.
      const anchor = lastClickedRef.current;
      lastClickedRef.current = id;

      setSelected((prev) => {
        const next = new Set(prev);
        const willSelect = !prev.has(id);
        const ordered = options?.orderedIds;

        if (options?.shiftKey && anchor !== null && ordered) {
          const from = ordered.indexOf(anchor);
          const to = ordered.indexOf(id);
          if (from !== -1 && to !== -1) {
            const [start, end] = from < to ? [from, to] : [to, from];
            for (let i = start; i <= end; i += 1) {
              if (willSelect) next.add(ordered[i]);
              else next.delete(ordered[i]);
            }
            return next;
          }
        }

        if (willSelect) next.add(id);
        else next.delete(id);
        return next;
      });
    },
    []
  );

  const getPageState = useCallback(
    (pageIds: readonly RowId[]): PageSelectionState => {
      if (pageIds.length === 0) return "none";
      const count = pageIds.reduce<number>((n, id) => (selected.has(id) ? n + 1 : n), 0);
      if (count === 0) return "none";
      return count === pageIds.length ? "all" : "some";
    },
    [selected]
  );

  const togglePage = useCallback(
    (pageIds: readonly RowId[]) => {
      setSelected((prev) => {
        const next = new Set(prev);
        const allSelected = pageIds.length > 0 && pageIds.every((id) => prev.has(id));
        pageIds.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
        return next;
      });
      lastClickedRef.current = null;
    },
    []
  );

  const selectAll = useCallback(() => {
    setSelected(new Set(allIds));
    lastClickedRef.current = null;
  }, [allIds]);

  const clear = useCallback(() => {
    setSelected(new Set());
    lastClickedRef.current = null;
  }, []);

  const selectedItems = useMemo(
    () => items.filter((item) => selected.has(getIdRef.current(item))),
    [items, selected]
  );

  return {
    selectedCount: selected.size,
    selectedIds: useMemo(() => Array.from(selected), [selected]),
    selectedItems,
    totalCount: allIds.length,
    allSelected: allIds.length > 0 && selected.size === allIds.length,
    isSelected,
    toggle,
    getPageState,
    togglePage,
    selectAll,
    clear,
  };
}
