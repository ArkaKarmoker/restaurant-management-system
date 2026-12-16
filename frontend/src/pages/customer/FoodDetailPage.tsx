import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, Flame, ShoppingBag } from "lucide-react";
import { menuApi } from "../../api/services";
import { FoodCard } from "../../components/FoodCard";
import { ErrorState } from "../../components/StateViews";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { Button, buttonVariants } from "../../components/ui/Button";
import { DishImage } from "../../components/ui/DishImage";
import { PageContainer } from "../../components/ui/PageContainer";
import { QuantityStepper } from "../../components/ui/QuantityStepper";
import { FoodDetailSkeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useAddToCart } from "../../hooks/useAddToCart";
import { formatCurrency } from "../../utils/format";
import { sanitizeRichTextHtml } from "../../utils/richText";

export const FoodDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, isCustomer } = useAuth();
  const { addToCart, isPending } = useAddToCart();
  const [quantity, setQuantity] = useState(1);

  const {
    data: food,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["food", id],
    queryFn: () => menuApi.getFood(id!),
    enabled: Boolean(id),
  });

  const { data: relatedFoods = [] } = useQuery({
    queryKey: ["foods", { category: food?.category }],
    queryFn: () => menuApi.getFoods({ category: food!.category }),
    enabled: Boolean(food?.category),
  });

  if (isLoading) return <FoodDetailSkeleton />;
  if (isError || !food) {
    return (
      <PageContainer maxWidth="5xl" className="py-12">
        <ErrorState
          title="Dish not found or unavailable"
          message="This item may no longer be on the active menu."
          onRetry={() => refetch()}
        />
      </PageContainer>
    );
  }

  const moreDishes = relatedFoods.filter((item) => item.id !== food.id).slice(0, 3);

  const handleAddToCart = () => {
    addToCart({
      foodId: food.id,
      foodName: food.name,
      quantity,
      redirectTo: `/menu/${food.id}`,
    });
  };

  return (
    <PageContainer maxWidth="7xl">
      <Breadcrumb
        items={[
          { label: "Home", to: "/" },
          { label: "Food Menu", to: "/menu" },
          ...(food.category_name
            ? [{ label: food.category_name, to: `/menu?category=${food.category}` }]
            : []),
          { label: food.name },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <DishImage
          src={food.image}
          alt={food.name}
          className="aspect-[16/11] rounded-2xl"
          variant="detail"
        />

        <div className="flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
                {food.category_name}
              </span>
              {food.is_featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                  <Flame className="h-3.5 w-3.5" /> Chef's Signature
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" /> ~{food.preparation_time} mins prep
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold text-slate-900">
              {food.name}
            </h1>
            <p className="mt-3 text-2xl font-extrabold text-brand-600">
              {formatCurrency(food.price)}
            </p>

            {food.description ? (
              <div
                className="mt-5 rich-description text-[15.5px]"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRichTextHtml(food.description),
                }}
              />
            ) : (
              <p className="mt-5 rich-description text-[15.5px]">
                Prepared fresh to order using high-quality seasonal ingredients from our kitchen.
              </p>
            )}
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-4">
              <span className="text-sm font-bold text-slate-700">Quantity:</span>
              <QuantityStepper
                value={quantity}
                min={1}
                max={25}
                size="md"
                onDecrement={() => setQuantity((q) => Math.max(1, q - 1))}
                onIncrement={() => setQuantity((q) => Math.min(25, q + 1))}
              />
              <span className="text-sm text-slate-500">
                Line Total:{" "}
                <strong className="text-slate-900">
                  {formatCurrency(Number(food.price) * quantity)}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                size="xl"
                disabled={!food.is_available || isPending}
                onClick={handleAddToCart}
                className="flex-1 px-6"
              >
                <ShoppingBag className="h-4 w-4" />
                {isPending ? "Adding to Cart..." : "Add to Shopping Cart"}
              </Button>
              {isAuthenticated && isCustomer && (
                <Link
                  to="/cart"
                  className={buttonVariants({ variant: "secondary", size: "xl", className: "shadow-none" })}
                >
                  View Cart
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {moreDishes.length > 0 && (
        <div className="mt-14">
          <h2 className="text-xl font-extrabold text-slate-900 mb-5">
            More from {food.category_name}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {moreDishes.map((item) => (
              <FoodCard key={item.id} food={item} />
            ))}
          </div>
        </div>
      )}
    </PageContainer>
  );
};
