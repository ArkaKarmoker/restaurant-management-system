import type { Category, FoodItem } from "../types";

function isOrderable(food: FoodItem): boolean {
  return food.is_available && !food.is_out_of_stock;
}

function compareDishes(a: FoodItem, b: FoodItem): number {
  const ratingDiff = (b.average_rating ?? 0) - (a.average_rating ?? 0);
  if (ratingDiff !== 0) return ratingDiff;

  const reviewDiff = (b.review_count ?? 0) - (a.review_count ?? 0);
  if (reviewDiff !== 0) return reviewDiff;

  return a.name.localeCompare(b.name);
}

function interleaveByRootCategory(
  items: FoodItem[],
  rootCategoryById: Map<number, number>,
  limit: number
): FoodItem[] {
  if (items.length === 0 || limit <= 0) return [];

  const bucketsMap = new Map<number, FoodItem[]>();
  for (const food of items) {
    const rootId = rootCategoryById.get(food.category) ?? food.category;
    const bucket = bucketsMap.get(rootId);
    if (bucket) {
      bucket.push(food);
    } else {
      bucketsMap.set(rootId, [food]);
    }
  }

  const buckets = Array.from(bucketsMap.values()).map((bucketItems) =>
    [...bucketItems].sort(compareDishes)
  );

  // Order category buckets so multi-dish signature stations lead Row 1,
  // single-dish showcase stations (Burger, Desserts, Drinks) balance Row 2,
  // and second signature dishes fill Row 3 — avoiding side-by-side duplicates.
  buckets.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;

    const ratingDiff = (b[0].average_rating ?? 0) - (a[0].average_rating ?? 0);
    if (ratingDiff !== 0) return ratingDiff;

    const reviewDiff = (b[0].review_count ?? 0) - (a[0].review_count ?? 0);
    if (reviewDiff !== 0) return reviewDiff;

    return a[0].name.localeCompare(b[0].name);
  });

  const result: FoodItem[] = [];
  let round = 0;
  while (result.length < limit) {
    let addedInRound = false;
    for (const bucket of buckets) {
      if (round < bucket.length) {
        result.push(bucket[round]);
        addedInRound = true;
        if (result.length >= limit) break;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return result;
}

/**
 * Selects up to `limit` featured dishes for the storefront showcase while
 * strictly preserving admin manual curation (`is_featured`):
 * - Uses only admin-marked `is_featured` dishes (falling back to all dishes
 *   only when zero featured dishes exist).
 * - Prioritizes available, in-stock dishes ahead of unavailable/out-of-stock
 *   items.
 * - Interleaves round-robin across root categories so no single category
 *   crowds out other stations in the 3x3 grid.
 */
export function selectBalancedFeaturedFoods(
  foods: FoodItem[],
  categories: Category[] = [],
  limit = 9
): FoodItem[] {
  if (foods.length === 0 || limit <= 0) return [];

  const featured = foods.filter((f) => f.is_featured);
  const pool = featured.length > 0 ? featured : foods;

  const rootCategoryById = new Map<number, number>();
  for (const cat of categories) {
    rootCategoryById.set(cat.id, cat.parent ?? cat.id);
  }

  const orderable = pool.filter(isOrderable);
  const unavailable = pool.filter((f) => !isOrderable(f));

  const selected = interleaveByRootCategory(orderable, rootCategoryById, limit);
  if (selected.length < limit && unavailable.length > 0) {
    selected.push(
      ...interleaveByRootCategory(
        unavailable,
        rootCategoryById,
        limit - selected.length
      )
    );
  }

  return selected;
}
