import type { FoodDiscountType, FoodItem, FoodVariation } from "../types";

export function getVariationEffectivePrice(variation: FoodVariation): number {
  const effective = variation.effective_price ?? variation.sale_price ?? variation.price;
  return Number(effective);
}

export function getVariationOriginalPrice(variation: FoodVariation): number {
  return Number(variation.price);
}

export function getVariationHasDiscount(variation: FoodVariation): boolean {
  if (typeof variation.has_discount === "boolean") return variation.has_discount;
  return getVariationEffectivePrice(variation) < getVariationOriginalPrice(variation);
}

export function getVariationDiscountPercentage(variation: FoodVariation): number {
  if (typeof variation.discount_percentage === "number" && variation.discount_percentage > 0) {
    return variation.discount_percentage;
  }
  const orig = getVariationOriginalPrice(variation);
  const eff = getVariationEffectivePrice(variation);
  if (orig <= 0 || eff >= orig) return 0;
  return Math.max(1, Math.round(((orig - eff) / orig) * 100));
}

export function getFoodEffectiveBasePrice(food: FoodItem): number {
  return Number(food.effective_price ?? food.price);
}

export interface FoodDisplayPricing {
  startingEffectivePrice: number;
  startingOriginalPrice: number;
  showStrikethrough: boolean;
  hasActiveDiscount: boolean;
  discountBadge: string;
  hasMultipleVariations: boolean;
}

/**
 * Computes consistent storefront card pricing across single-price dishes,
 * dish-wide discounts, and variation-specific sale price overrides.
 */
export function getFoodDisplayPricing(food: FoodItem): FoodDisplayPricing {
  const availableVariations = (food.variations ?? []).filter((v) => v.is_available);
  const hasMultipleVariations = availableVariations.length > 1;

  if (availableVariations.length > 0) {
    let cheapestVar = availableVariations[0];
    let cheapestEffective = getVariationEffectivePrice(cheapestVar);
    for (const v of availableVariations) {
      const eff = getVariationEffectivePrice(v);
      if (eff < cheapestEffective) {
        cheapestEffective = eff;
        cheapestVar = v;
      }
    }
    const startingOriginalPrice = getVariationOriginalPrice(cheapestVar);
    const showStrikethrough = cheapestEffective < startingOriginalPrice;
    const anyVarDiscounted = availableVariations.some((v) => getVariationHasDiscount(v));
    const hasActiveDiscount = Boolean(food.has_active_discount || anyVarDiscounted);

    let discountBadge = food.discount_badge || "";
    if (!discountBadge && anyVarDiscounted) {
      const pcts = availableVariations
        .filter((v) => getVariationHasDiscount(v))
        .map((v) => getVariationDiscountPercentage(v));
      const maxPct = pcts.length > 0 ? Math.max(...pcts) : 0;
      const allSame =
        pcts.length === availableVariations.length &&
        pcts.every((p) => p === maxPct);
      discountBadge =
        maxPct > 0 ? (allSame ? `${maxPct}% OFF` : `Up to ${maxPct}% OFF`) : "";
    }

    return {
      startingEffectivePrice: cheapestEffective,
      startingOriginalPrice,
      showStrikethrough,
      hasActiveDiscount,
      discountBadge,
      hasMultipleVariations,
    };
  }

  const startingOriginalPrice = Number(food.price);
  const startingEffectivePrice = getFoodEffectiveBasePrice(food);
  const showStrikethrough = startingEffectivePrice < startingOriginalPrice;
  const hasActiveDiscount = Boolean(food.has_active_discount || showStrikethrough);
  let discountBadge = food.discount_badge || "";
  if (!discountBadge && showStrikethrough && startingOriginalPrice > 0) {
    const pct = Math.max(
      1,
      Math.round(((startingOriginalPrice - startingEffectivePrice) / startingOriginalPrice) * 100)
    );
    discountBadge = `${pct}% OFF`;
  }

  return {
    startingEffectivePrice,
    startingOriginalPrice,
    showStrikethrough,
    hasActiveDiscount,
    discountBadge,
    hasMultipleVariations: false,
  };
}

/**
 * Live preview helper for AdminForms: computes effective price for a dish or
 * variation given unsaved form inputs (variation sale_price overrides dish discount).
 */
export function previewHybridDiscountPrice(params: {
  regularPrice: number;
  discountType: FoodDiscountType;
  discountValue: number;
  variationSalePrice?: number | null;
}): { effectivePrice: number; savedAmount: number; discountPct: number; source: "none" | "dish" | "override" } {
  const regular = Number.isFinite(params.regularPrice) ? Math.max(0, params.regularPrice) : 0;
  if (regular <= 0) {
    return { effectivePrice: 0, savedAmount: 0, discountPct: 0, source: "none" };
  }

  const sale = params.variationSalePrice;
  if (sale !== undefined && sale !== null && Number.isFinite(sale) && sale > 0 && sale < regular) {
    const effective = Math.round(sale * 100) / 100;
    const saved = Math.round((regular - effective) * 100) / 100;
    const pct = Math.max(1, Math.round((saved / regular) * 100));
    return { effectivePrice: effective, savedAmount: saved, discountPct: pct, source: "override" };
  }

  const dval = Number.isFinite(params.discountValue) ? params.discountValue : 0;
  if (params.discountType === "PERCENTAGE" && dval > 0 && dval < 100) {
    const effective = Math.max(0.01, Math.round(regular * (1 - dval / 100) * 100) / 100);
    const saved = Math.max(0, Math.round((regular - effective) * 100) / 100);
    const pct = Math.max(1, Math.round((saved / regular) * 100));
    return { effectivePrice: effective, savedAmount: saved, discountPct: pct, source: "dish" };
  }

  if (params.discountType === "FIXED" && dval > 0 && dval < regular) {
    const effective = Math.max(0.01, Math.round((regular - dval) * 100) / 100);
    const saved = Math.max(0, Math.round((regular - effective) * 100) / 100);
    const pct = Math.max(1, Math.round((saved / regular) * 100));
    return { effectivePrice: effective, savedAmount: saved, discountPct: pct, source: "dish" };
  }

  return { effectivePrice: regular, savedAmount: 0, discountPct: 0, source: "none" };
}
