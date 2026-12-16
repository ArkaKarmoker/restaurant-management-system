import React from "react";
import { Link } from "react-router-dom";
import { Clock, Flame, ShoppingBag } from "lucide-react";
import { useAddToCart } from "../hooks/useAddToCart";
import { Button } from "./ui/Button";
import { DishImage } from "./ui/DishImage";
import type { FoodItem } from "../types";
import { formatCurrency } from "../utils/format";
import { stripHtmlTags } from "../utils/richText";

export const FoodCard: React.FC<{ food: FoodItem }> = ({ food }) => {
  const { addToCart, isPending } = useAddToCart();

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    addToCart({ foodId: food.id, foodName: food.name, redirectTo: "/menu" });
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
        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span className="rounded-full bg-slate-900/80 backdrop-blur px-2.5 py-1 text-xs font-medium text-white">
            {food.category_name}
          </span>
          {food.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white">
              <Flame className="h-3 w-3" /> Popular
            </span>
          )}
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
          <span className="text-base font-extrabold text-brand-600 shrink-0">
            {formatCurrency(food.price)}
          </span>
        </div>

        <p className="mt-2 font-editorial text-[13.5px] leading-relaxed text-slate-600 line-clamp-3 flex-1">
          {stripHtmlTags(food.description) ||
            "Freshly prepared by our culinary team with premium seasonal ingredients."}
        </p>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            ~{food.preparation_time} mins
          </span>

          <Button
            variant="dark"
            size="sm"
            className="px-3.5 py-2 font-semibold"
            disabled={!food.is_available || isPending}
            onClick={handleAdd}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {isPending ? "Adding..." : "Add to Cart"}
          </Button>
        </div>
      </div>
    </div>
  );
};
