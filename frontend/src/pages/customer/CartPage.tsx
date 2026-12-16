import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cartApi } from "../../api/services";
import { EmptyState, ErrorState } from "../../components/StateViews";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { Button, buttonVariants } from "../../components/ui/Button";
import { DishImage } from "../../components/ui/DishImage";
import { OrderSummaryCard } from "../../components/ui/OrderSummaryCard";
import { PageContainer } from "../../components/ui/PageContainer";
import { QuantityStepper } from "../../components/ui/QuantityStepper";
import { CartSkeleton } from "../../components/ui/Skeleton";
import { formatCurrency } from "../../utils/format";

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    data: cart,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["cart"],
    queryFn: cartApi.getCart,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, quantity }: { id: number; quantity: number }) =>
      cartApi.updateItem(id, quantity),
    onSuccess: (updated) => queryClient.setQueryData(["cart"], updated),
  });

  const removeMutation = useMutation({
    mutationFn: (id: number) => cartApi.removeItem(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(["cart"], updated);
      toast.success("Item removed from cart");
    },
  });

  const clearMutation = useMutation({
    mutationFn: cartApi.clearCart,
    onSuccess: (updated) => {
      queryClient.setQueryData(["cart"], updated);
      toast.success("Cart cleared");
    },
  });

  if (isLoading) return <CartSkeleton />;
  if (isError || !cart) {
    return (
      <PageContainer maxWidth="5xl" className="py-12">
        <ErrorState title="Unable to load cart" onRetry={() => refetch()} />
      </PageContainer>
    );
  }

  if (cart.items.length === 0) {
    return (
      <PageContainer maxWidth="4xl" className="py-14">
        <EmptyState
          title="Your shopping cart is empty"
          description="Browse our menu and add freshly prepared dishes to start your order."
          action={
            <Link to="/menu" className={buttonVariants({ size: "lg", className: "px-5" })}>
              <ShoppingBag className="h-4 w-4" /> Explore Food Menu
            </Link>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="7xl">
      <Breadcrumb
        items={[
          { label: "Home", to: "/" },
          { label: "Food Menu", to: "/menu" },
          { label: "Shopping Cart" },
        ]}
      />
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">Shopping Cart</h1>
          <p className="text-sm text-slate-500 mt-1">
            {cart.total_items} {cart.total_items === 1 ? "item" : "items"} ready for checkout
          </p>
        </div>
        <button
          type="button"
          onClick={() => clearMutation.mutate()}
          disabled={clearMutation.isPending}
          className="text-xs font-bold text-rose-600 hover:text-rose-700"
        >
          Clear Cart
        </button>
      </div>

      {cart.has_unavailable_items && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Some items in your cart are currently unavailable</p>
            <p className="text-xs text-amber-800 mt-0.5">
              Please remove sold-out items highlighted below before proceeding to checkout.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {cart.items.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border p-4 bg-white shadow-sm ${
                  item.is_available ? "border-slate-200" : "border-rose-300 bg-rose-50/40"
                }`}
              >
                <div className="flex items-center gap-4">
                  <DishImage
                    src={item.food_item_detail.image}
                    alt={item.food_item_detail.name}
                    className="h-20 w-24 shrink-0 rounded-xl"
                    variant="thumb"
                  />
                  <div>
                    <Link
                      to={`/menu/${item.food_item}`}
                      className="text-base font-bold text-slate-900 hover:text-brand-600"
                    >
                      {item.food_item_detail.name}
                    </Link>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.food_item_detail.category_name} &bull;{" "}
                      {formatCurrency(item.food_item_detail.price)} each
                    </p>
                    {!item.is_available && (
                      <span className="mt-1 inline-block rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                        Currently Unavailable
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-5">
                  <QuantityStepper
                    value={item.quantity}
                    min={1}
                    disabled={updateMutation.isPending}
                    decreaseLabel={`Decrease quantity of ${item.food_item_detail.name}`}
                    increaseLabel={`Increase quantity of ${item.food_item_detail.name}`}
                    onDecrement={() =>
                      updateMutation.mutate({ id: item.id, quantity: item.quantity - 1 })
                    }
                    onIncrement={() =>
                      updateMutation.mutate({ id: item.id, quantity: item.quantity + 1 })
                    }
                  />

                  <span className="w-20 text-right text-base font-extrabold text-slate-900">
                    {formatCurrency(item.subtotal)}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(item.id)}
                    aria-label={`Remove ${item.food_item_detail.name}`}
                    className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
          ))}
        </div>

        {/* Backend-calculated Order Summary */}
        <div className="lg:col-span-1">
          <OrderSummaryCard
            title="Order Summary"
            subtitle="Prices verified directly from restaurant server"
            rows={[
              { label: `Items (${cart.total_items})`, value: formatCurrency(cart.subtotal) },
              {
                label: "Service / Platform Fee",
                value: "Free",
                valueClassName: "font-semibold text-emerald-600",
              },
            ]}
            totalLabel="Total Amount"
            totalAmount={cart.total_amount}
            footer={
              <>
                <Button
                  fullWidth
                  size="xl"
                  disabled={cart.has_unavailable_items}
                  onClick={() => navigate("/checkout")}
                  className="mt-6"
                >
                  Proceed to Checkout
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <Link
                  to="/menu"
                  className="mt-3 block text-center text-xs font-semibold text-slate-500 hover:text-brand-600"
                >
                  &larr; Continue adding dishes
                </Link>
              </>
            }
          />
        </div>
      </div>
    </PageContainer>
  );
};
