import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { extractApiError } from "../api/client";

/**
 * Shared TanStack Query client factory with centralized mutation error toasting.
 * Individual mutations may opt out via `meta: { skipGlobalErrorToast: true }`.
 */
export function createAppQueryClient({ retry = 1 }: { retry?: boolean | number } = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry,
        refetchOnWindowFocus: false,
      },
    },
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.meta?.skipGlobalErrorToast || mutation.options.onError) {
          return;
        }
        toast.error(extractApiError(error));
      },
    }),
  });
}
