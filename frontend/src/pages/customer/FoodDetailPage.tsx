import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, Flame, ShoppingBag, Star, Tag } from "lucide-react";
import { menuApi } from "../../api/services";
import { FoodCard } from "../../components/FoodCard";
import { FoodReviewsSection } from "../../components/FoodReviewsSection";
import { ErrorState } from "../../components/StateViews";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { Button, buttonVariants } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { DishImage } from "../../components/ui/DishImage";
import { PageContainer } from "../../components/ui/PageContainer";
import { QuantityStepper } from "../../components/ui/QuantityStepper";
import { FoodDetailSkeleton } from "../../components/ui/Skeleton";
import { useAuth } from "../../context/AuthContext";
import { useAddToCart } from "../../hooks/useAddToCart";
import { formatCurrency } from "../../utils/format";
import {
  getFoodEffectiveBasePrice,
  getVariationDiscountPercentage,
  getVariationEffectivePrice,
  getVariationHasDiscount,
  getVariationOriginalPrice,
} from "../../utils/pricing";
import { sanitizeRichTextHtml } from "../../utils/richText";

export const FoodDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, isCustomer } = useAuth();
  const { addToCart, isPending } = useAddToCart();
  const [quantity, setQuantity] = useState(1);
  const [selectedVariationId, setSelectedVariationId] = useState<number | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);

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

  useEffect(() => {
    if (!food) return;
    const availVars = (food.variations ?? []).filter((v) => v.is_available);
    const defaultVar = availVars.find((v) => v.is_default) ?? availVars[0] ?? null;
    setSelectedVariationId(defaultVar ? defaultVar.id : null);
    setSelectedAddonIds([]);
    setQuantity(1);
  }, [food?.id]);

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

  const isSoldOut =
    !food.is_available ||
    Boolean(food.is_out_of_stock) ||
    (food.stock_quantity !== null && food.stock_quantity !== undefined && food.stock_quantity <= 0);
  const maxOrderQty =
    food.stock_quantity !== null && food.stock_quantity !== undefined && food.stock_quantity > 0
      ? Math.min(25, food.stock_quantity)
      : 25;
  const moreDishes = relatedFoods.filter((item) => item.id !== food.id).slice(0, 3);
  const availableVariations = (food.variations ?? []).filter((v) => v.is_available);
  const activeVariation =
    availableVariations.find((v) => v.id === selectedVariationId) ??
    availableVariations.find((v) => v.is_default) ??
    availableVariations[0] ??
    null;
  const originalBasePrice = activeVariation
    ? getVariationOriginalPrice(activeVariation)
    : Number(food.price);
  const effectiveBasePrice = activeVariation
    ? getVariationEffectivePrice(activeVariation)
    : getFoodEffectiveBasePrice(food);
  const baseSavings = Math.max(0, Math.round((originalBasePrice - effectiveBasePrice) * 100) / 100);
  const activeDiscountPct =
    baseSavings > 0 && originalBasePrice > 0
      ? activeVariation
        ? getVariationDiscountPercentage(activeVariation)
        : Math.max(1, Math.round((baseSavings / originalBasePrice) * 100))
      : 0;
  const availableAddons = (food.addons ?? []).filter((a) => a.is_available);
  const selectedAddonsTotal = availableAddons
    .filter((a) => selectedAddonIds.includes(a.id))
    .reduce((sum, a) => sum + Number(a.price), 0);
  const unitPriceWithAddons = effectiveBasePrice + selectedAddonsTotal;

  const toggleAddon = (addonId: number) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleAddToCart = () => {
    addToCart({
      foodId: food.id,
      foodName: food.name,
      quantity,
      addonIds: selectedAddonIds,
      variationId: activeVariation?.id ?? undefined,
      variationName: activeVariation?.name ?? undefined,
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
              {baseSavings > 0 && activeDiscountPct > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                  <Tag className="h-3 w-3" aria-hidden="true" />
                  {activeDiscountPct}% OFF
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" /> ~{food.preparation_time} mins prep
              </span>
              {food.stock_quantity !== null && food.stock_quantity !== undefined && (
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
                    food.stock_quantity <= 0
                      ? "bg-rose-100 text-rose-700"
                      : food.stock_quantity <= 5
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {food.stock_quantity <= 0
                    ? "Sold Out"
                    : food.stock_quantity <= 5
                      ? `Only ${food.stock_quantity} left in stock`
                      : `${food.stock_quantity} in stock`}
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold text-slate-900">
              {food.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-2xl font-extrabold text-brand-600 tabular-nums">
                {formatCurrency(effectiveBasePrice)}
              </p>
              {baseSavings > 0 && (
                <>
                  <span className="text-base font-semibold text-slate-400 line-through tabular-nums">
                    {formatCurrency(originalBasePrice)}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                    Save {formatCurrency(baseSavings)}
                  </span>
                </>
              )}
              {food.average_rating != null && (food.review_count ?? 0) > 0 && (
                <a
                  href="#reviews"
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span>{food.average_rating.toFixed(1)}</span>
                  <span className="font-medium text-amber-700/80">
                    ({food.review_count} {food.review_count === 1 ? "review" : "reviews"})
                  </span>
                </a>
              )}
            </div>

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
            {availableVariations.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">
                    Choose Size / Portion{" "}
                    <span className="font-semibold text-[11px] text-brand-600">(Required)</span>
                  </span>
                  {activeVariation && (
                    <span className="text-xs font-bold text-slate-600">
                      {activeVariation.name}
                    </span>
                  )}
                </div>
                <div
                  role="radiogroup"
                  aria-label="Choose dish variation"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  {availableVariations.map((variation) => {
                    const selected = activeVariation?.id === variation.id;
                    const varEffective = getVariationEffectivePrice(variation);
                    const varOrig = getVariationOriginalPrice(variation);
                    const varDiscounted = getVariationHasDiscount(variation);
                    const varPct = getVariationDiscountPercentage(variation);
                    return (
                      <button
                        key={variation.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setSelectedVariationId(variation.id)}
                        className={`flex flex-col items-start justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                          selected
                            ? "border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/20"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-slate-900 leading-snug">
                            {variation.name}
                          </span>
                          {varDiscounted && varPct > 0 && (
                            <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700 shrink-0">
                              -{varPct}%
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                          <span className="text-xs font-extrabold text-brand-600">
                            {formatCurrency(varEffective)}
                          </span>
                          {varDiscounted && (
                            <span className="text-[11px] font-medium text-slate-400 line-through">
                              {formatCurrency(varOrig)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {availableAddons.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">
                    Customize with Add-ons{" "}
                    <span className="font-normal text-xs text-slate-400">(Optional)</span>
                  </span>
                  {selectedAddonIds.length > 0 && (
                    <span className="text-xs font-bold text-brand-600">
                      +{formatCurrency(selectedAddonsTotal)} each
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableAddons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition ${
                          checked
                            ? "border-brand-600 bg-brand-50/60 ring-1 ring-brand-500/20"
                            : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 font-semibold text-slate-800 min-w-0">
                          <Checkbox
                            checked={checked}
                            onChange={() => toggleAddon(addon.id)}
                            aria-label={addon.name}
                          />
                          <span className="truncate">{addon.name}</span>
                        </span>
                        <span className="font-bold text-slate-600 shrink-0">
                          {Number(addon.price) > 0 ? `+${formatCurrency(addon.price)}` : "Free"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-4">
              <span className="text-sm font-bold text-slate-700">Quantity:</span>
              <QuantityStepper
                value={Math.min(quantity, maxOrderQty)}
                min={1}
                max={maxOrderQty}
                size="md"
                onDecrement={() => setQuantity((q) => Math.max(1, q - 1))}
                onIncrement={() => setQuantity((q) => Math.min(maxOrderQty, q + 1))}
              />
              <span className="text-sm text-slate-500">
                Line Total:{" "}
                <strong className="text-slate-900">
                  {formatCurrency(unitPriceWithAddons * quantity)}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                size="xl"
                disabled={isSoldOut || isPending}
                onClick={handleAddToCart}
                className="flex-1 px-6"
              >
                <ShoppingBag className="h-4 w-4" />
                {isSoldOut
                  ? "Currently Sold Out"
                  : isPending
                    ? "Adding to Cart..."
                    : "Add to Shopping Cart"}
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

      <FoodReviewsSection foodId={food.id} foodName={food.name} />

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
