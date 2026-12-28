import React from "react";
import { Link } from "react-router-dom";
import { Clock, Flame, ShoppingBag, Star, Tag } from "lucide-react";
import { useAddToCart } from "../hooks/useAddToCart";
import { Button } from "./ui/Button";
import { DishImage } from "./ui/DishImage";
import type { FoodItem } from "../types";
import { formatCurrency } from "../utils/format";
import { getFoodDisplayPricing } from "../utils/pricing";
import { stripHtmlTags } from "../utils/richText";

export const FoodCard: React.FC<{ food: FoodItem }> = ({ food }) => {
  const { addToCart, isPending } = useAddToCart();
  const isSoldOut =
    !food.is_available ||
    Boolean(food.is_out_of_stock) ||
    (food.stock_quantity !== null && food.stock_quantity !== undefined && food.stock_quantity <= 0);
  const isLowStock =
    !isSoldOut &&
    (Boolean(food.is_low_stock) ||
      (food.stock_quantity !== null &&
        food.stock_quantity !== undefined &&
        food.stock_quantity > 0 &&
        food.stock_quantity <= 5));
  const availableVariations = (food.variations ?? []).filter((v) => v.is_available);
  const defaultVariation =
    availableVariations.find((v) => v.is_default) ?? availableVariations[0] ?? null;
  const pricing = getFoodDisplayPricing(food);

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isSoldOut) return;
    addToCart({
      foodId: food.id,
      foodName: food.name,
      variationId: defaultVariation?.id ?? undefined,
      variationName: defaultVariation?.name ?? undefined,
      redirectTo: "/menu",
    });
  };

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition">
      <Link to={`/menu/${food.id}`} className="relative aspect-[16/11] bg-slate-100 overflow-hidden">
        <DishImage
          src={food.image}
          alt={food.name}
          className="h-full w-full"
          imgClassName="group-hover:scale-105 transition duration-300"
          fallbackTitle={`${food.category_name} Special`}
          variant="card"
        />
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-slate-900/80 backdrop-blur px-2.5 py-1 text-xs font-medium text-white">
            {food.category_name}
          </span>
          {food.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white">
              <Flame className="h-3 w-3" /> Popular
            </span>
          )}
        </div>
        <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5">
          {pricing.hasActiveDiscount && pricing.discountBadge && !isSoldOut && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
              <Tag className="h-3 w-3" aria-hidden="true" />
              {pricing.discountBadge}
            </span>
          )}
          {isSoldOut ? (
            <span className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              Sold Out
            </span>
          ) : isLowStock && food.stock_quantity !== null && food.stock_quantity !== undefined ? (
            <span className="rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              Only {food.stock_quantity} left
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link
            to={`/menu/${food.id}`}
            className="font-display text-[17px] font-bold text-slate-900 group-hover:text-brand-600 transition line-clamp-1"
          >
            {food.name}
          </Link>
          <div className="flex flex-col items-end shrink-0 tabular-nums leading-tight">
            <span className="text-base font-extrabold text-brand-600">
              {pricing.hasMultipleVariations && (
                <span className="mr-1 text-[11px] font-semibold text-slate-400">From</span>
              )}
              {formatCurrency(pricing.startingEffectivePrice)}
            </span>
            {pricing.showStrikethrough && (
              <span className="text-[11px] font-semibold text-slate-400 line-through">
                {formatCurrency(pricing.startingOriginalPrice)}
              </span>
            )}
          </div>
        </div>

        <p className="mt-2 font-editorial text-[13.5px] leading-relaxed text-slate-600 line-clamp-3 flex-1">
          {stripHtmlTags(food.description) ||
            "Freshly prepared by our culinary team with premium seasonal ingredients."}
        </p>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            {food.average_rating != null && (food.review_count ?? 0) > 0 && (
              <span
                className="inline-flex items-center gap-1 font-bold text-slate-800"
                title={`Rated ${food.average_rating.toFixed(1)} out of 5 from ${food.review_count} review${food.review_count === 1 ? "" : "s"}`}
              >
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                {food.average_rating.toFixed(1)}
                <span className="font-normal text-slate-400">({food.review_count})</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              ~{food.preparation_time} mins
            </span>
          </div>

          <Button
            variant="dark"
            size="sm"
            className="px-3.5 py-2 font-semibold shrink-0"
            disabled={isSoldOut || isPending}
            onClick={handleAdd}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {isSoldOut ? "Sold Out" : isPending ? "Adding..." : "Add to Cart"}
          </Button>
        </div>
      </div>
    </div>
  );
};
