import React from "react";
import {
  CakeSlice,
  ChefHat,
  Coffee,
  CookingPot,
  Croissant,
  CupSoda,
  Drumstick,
  Fish,
  Flame,
  IceCreamBowl,
  Pizza,
  Salad,
  Soup,
  Utensils,
} from "lucide-react";
import type { CategoryIconKey } from "../types";

const BurgerIcon: React.FC<{ className?: string }> = ({ className = "h-5 w-5" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {/* Top sesame brioche bun */}
    <path d="M4 11c0-3.8 3.6-6.5 8-6.5s8 2.7 8 6.5H4z" />
    <path d="M9 7.8h.01" />
    <path d="M12 7h.01" />
    <path d="M15 7.8h.01" />
    {/* Patty & melted wave */}
    <path d="M3.5 14h17" />
    <path d="M5 14c1.2 1.1 2.4 1.1 3.6 0s2.4-1.1 3.6 0 2.4 1.1 3.6 0 2.4-1.1 3.2 0" />
    {/* Bottom bun */}
    <path d="M4.5 17.5h15a1.5 1.5 0 0 1-1.5 2H6a1.5 1.5 0 0 1-1.5-2z" />
  </svg>
);

export interface CategoryIconOption {
  key: CategoryIconKey;
  label: string;
  shortLabel: string;
  Component: React.ComponentType<{ className?: string }>;
  keywords: string[];
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  {
    key: "pizza",
    label: "Pizza",
    shortLabel: "Pizza",
    Component: Pizza,
    keywords: ["pizza", "flatbread", "neapolitan"],
  },
  {
    key: "burger",
    label: "Burger",
    shortLabel: "Burger",
    Component: BurgerIcon,
    keywords: ["burger", "brioche", "slider", "sandwich", "melt"],
  },
  {
    key: "drumstick",
    label: "Fast Food & Chicken",
    shortLabel: "Fast Food",
    Component: Drumstick,
    keywords: ["fast food", "wings", "chicken", "tenders", "fries", "crispy", "snack"],
  },
  {
    key: "soup",
    label: "Rice & Meals",
    shortLabel: "Rice & Meals",
    Component: Soup,
    keywords: ["rice", "meal", "biryani", "bowl", "platter", "noodle", "pasta"],
  },
  {
    key: "cup-soda",
    label: "Drinks & Mocktails",
    shortLabel: "Drinks",
    Component: CupSoda,
    keywords: ["drink", "beverage", "mocktail", "juice", "soda", "sparkler", "mojito", "shake"],
  },
  {
    key: "coffee",
    label: "Coffee & Tea",
    shortLabel: "Coffee",
    Component: Coffee,
    keywords: ["coffee", "espresso", "latte", "mocha", "tea", "chai", "cafe"],
  },
  {
    key: "cake-slice",
    label: "Desserts & Cakes",
    shortLabel: "Desserts",
    Component: CakeSlice,
    keywords: ["dessert", "cake", "cheesecake", "tiramisu", "brownie", "sweet"],
  },
  {
    key: "ice-cream-bowl",
    label: "Ice Cream & Gelato",
    shortLabel: "Ice Cream",
    Component: IceCreamBowl,
    keywords: ["ice cream", "gelato", "sundae", "sorbet"],
  },
  {
    key: "cooking-pot",
    label: "Curries & Bowls",
    shortLabel: "Curries",
    Component: CookingPot,
    keywords: ["curry", "rogan", "stew", "gravy", "masala"],
  },
  {
    key: "salad",
    label: "Salads & Greens",
    shortLabel: "Salads",
    Component: Salad,
    keywords: ["salad", "vegan", "vegetarian", "healthy", "greens"],
  },
  {
    key: "fish",
    label: "Seafood",
    shortLabel: "Seafood",
    Component: Fish,
    keywords: ["seafood", "fish", "salmon", "shrimp", "prawn"],
  },
  {
    key: "croissant",
    label: "Bakery & Pastries",
    shortLabel: "Bakery",
    Component: Croissant,
    keywords: ["bakery", "bread", "naan", "pastry", "croissant"],
  },
  {
    key: "flame",
    label: "Grill & BBQ",
    shortLabel: "Grill & BBQ",
    Component: Flame,
    keywords: ["grill", "bbq", "smoked", "tandoori", "kebab", "roast"],
  },
  {
    key: "chef-hat",
    label: "Chef Specials",
    shortLabel: "Specials",
    Component: ChefHat,
    keywords: ["special", "signature", "chef"],
  },
  {
    key: "utensils",
    label: "Utensils & Dining",
    shortLabel: "General",
    Component: Utensils,
    keywords: [],
  },
];

const ICON_LOOKUP: Record<string, CategoryIconOption> = Object.fromEntries(
  CATEGORY_ICON_OPTIONS.map((opt) => [opt.key, opt])
);

export function suggestCategoryIcon(name: string): CategoryIconKey {
  const lower = name.toLowerCase();
  for (const opt of CATEGORY_ICON_OPTIONS) {
    if (opt.keywords.some((kw) => lower.includes(kw))) {
      return opt.key;
    }
  }
  return "utensils";
}

export function getCategoryIconOption(
  icon?: string | null,
  categoryName?: string
): CategoryIconOption {
  if (icon && ICON_LOOKUP[icon]) {
    return ICON_LOOKUP[icon];
  }
  if (categoryName) {
    return ICON_LOOKUP[suggestCategoryIcon(categoryName)] || ICON_LOOKUP.utensils;
  }
  return ICON_LOOKUP.utensils;
}

export const CategoryIcon: React.FC<{
  icon?: string | null;
  name?: string;
  className?: string;
}> = ({ icon, name, className = "h-5 w-5" }) => {
  const { Component } = getCategoryIconOption(icon, name);
  return <Component className={className} />;
};
