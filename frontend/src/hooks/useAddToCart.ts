import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cartApi } from "../api/services";
import { useAuth } from "../context/AuthContext";

interface AddToCartParams {
  foodId: number;
  foodName: string;
  quantity?: number;
  addonIds?: number[];
  variationId?: number | null;
  variationName?: string;
  redirectTo?: string;
}

/**
 * Shared hook encapsulating customer auth/role checks, login redirect,
 * cart item mutation, cache invalidation, and toast notification.
 */
export function useAddToCart() {
  const { isAuthenticated, isCustomer } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ foodId, quantity = 1, addonIds, variationId }: AddToCartParams) => {
      if (variationId) {
        return cartApi.addItem(foodId, quantity, addonIds, variationId);
      }
      return addonIds && addonIds.length > 0
        ? cartApi.addItem(foodId, quantity, addonIds)
        : cartApi.addItem(foodId, quantity);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      const qty = variables.quantity ?? 1;
      const label = variables.variationName
        ? `${variables.foodName} (${variables.variationName})`
        : variables.foodName;
      toast.success(
        qty > 1 ? `Added ${qty} × "${label}" to your cart` : `Added "${label}" to your cart`
      );
    },
  });

  const addToCart = ({
    foodId,
    foodName,
    quantity = 1,
    addonIds,
    variationId,
    variationName,
    redirectTo = "/menu",
  }: AddToCartParams) => {
    if (!isAuthenticated) {
      toast.info("Please sign in as a customer to add items to your cart.");
      navigate(`/login?redirect=${encodeURIComponent(redirectTo)}`);
      return;
    }
    if (!isCustomer) {
      toast.info("Switch to a Customer account to place food orders.");
      return;
    }
    mutation.mutate({ foodId, foodName, quantity, addonIds, variationId, variationName, redirectTo });
  };

  return {
    addToCart,
    isPending: mutation.isPending,
  };
}
