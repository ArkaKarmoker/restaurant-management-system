import { useEffect, useMemo, useState } from "react";

export const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 25, 50] as const;

interface UsePaginationOptions {
  initialPageSize?: number;
  resetDeps?: readonly unknown[];
}

/**
 * Shared client-side table pagination hook. Clamps the active page when items shrink,
 * resets back to page 1 when filter dependencies or page size change, and computes
 * inclusive 1-based entry range bounds for display.
 */
export function usePagination<T>(
  items: readonly T[],
  { initialPageSize = 10, resetDeps = [] }: UsePaginationOptions = {}
) {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);

  const resetSignature = JSON.stringify(resetDeps);
  useEffect(() => {
    setPageState(1);
  }, [resetSignature]);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPageState(safePage);
    }
  }, [page, safePage]);

  const paginatedItems = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return items.slice(startIdx, startIdx + pageSize);
  }, [items, safePage, pageSize]);

  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = totalItems === 0 ? 0 : Math.min(safePage * pageSize, totalItems);

  const setPage = (nextPage: number) => {
    setPageState(Math.min(Math.max(1, nextPage), totalPages));
  };

  const setPageSize = (nextSize: number) => {
    setPageSizeState(nextSize);
    setPageState(1);
  };

  return {
    paginatedItems,
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
    startItem,
    endItem,
    setPage,
    setPageSize,
    paginationProps: {
      page: safePage,
      pageSize,
      totalItems,
      totalPages,
      startItem,
      endItem,
      onPageChange: setPage,
      onPageSizeChange: setPageSize,
    },
  };
}
