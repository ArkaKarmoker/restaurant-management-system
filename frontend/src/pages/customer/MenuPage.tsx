import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, Tag, Utensils } from "lucide-react";
import { menuApi } from "../../api/services";
import type { Category, CategoryTreeNode } from "../../types";
import { CategoryIcon } from "../../components/CategoryIcon";
import { FoodCard } from "../../components/FoodCard";
import { EmptyState, ErrorState } from "../../components/StateViews";
import { Button } from "../../components/ui/Button";
import { FilterPills } from "../../components/ui/FilterPills";
import { SearchInput } from "../../components/ui/FormControls";
import { PageContainer } from "../../components/ui/PageContainer";
import { SelectDropdown } from "../../components/ui/select";
import { CategoryPillsSkeleton, FoodCardGridSkeleton } from "../../components/ui/Skeleton";

export const MenuPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCategory = searchParams.get("category") || "";
  const urlOnSale = searchParams.get("on_sale") === "true";

  const [selectedCategory, setSelectedCategory] = useState<string>(urlCategory);
  const [onSaleOnly, setOnSaleOnly] = useState<boolean>(urlOnSale);
  const [search, setSearch] = useState<string>("");
  const [ordering, setOrdering] = useState<string>("");

  useEffect(() => {
    setSelectedCategory(urlCategory);
  }, [urlCategory]);

  useEffect(() => {
    setOnSaleOnly(urlOnSale);
  }, [urlOnSale]);

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: () => menuApi.getCategories(),
  });

  const hasHierarchy = useMemo(
    () => categories.some((c) => Boolean(c.parent) || (c.subcategories_count ?? 0) > 0),
    [categories]
  );

  const { data: serverCategoryTree } = useQuery({
    queryKey: ["category-tree"],
    queryFn: () => menuApi.getCategoryTree(),
    enabled: hasHierarchy,
  });

  const categoryTree = useMemo<CategoryTreeNode[]>(() => {
    if (!hasHierarchy) return [];
    if (serverCategoryTree && serverCategoryTree.length > 0) return serverCategoryTree;
    // Instant local DFS fallback while /categories/tree/ resolves
    const byParent = new Map<number | null, Category[]>();
    for (const cat of categories) {
      const pid = cat.parent ?? null;
      const list = byParent.get(pid) ?? [];
      list.push(cat);
      byParent.set(pid, list);
    }
    const visited = new Set<number>();
    const buildNode = (cat: Category): CategoryTreeNode => {
      visited.add(cat.id);
      const children = (byParent.get(cat.id) ?? [])
        .filter((child) => !visited.has(child.id))
        .map(buildNode);
      return {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        icon: cat.icon,
        description: cat.description,
        parent: cat.parent ?? null,
        food_count: cat.food_count,
        available_food_count: cat.available_food_count,
        total_food_count:
          cat.food_count + children.reduce((s, ch) => s + ch.total_food_count, 0),
        total_available_food_count:
          cat.available_food_count +
          children.reduce((s, ch) => s + ch.total_available_food_count, 0),
        children,
      };
    };
    return (byParent.get(null) ?? []).map(buildNode);
  }, [categories, hasHierarchy, serverCategoryTree]);

  const activeRootNode = useMemo(() => {
    if (!hasHierarchy || !selectedCategory) return null;
    const selectedId = Number(selectedCategory);
    for (const root of categoryTree) {
      if (root.id === selectedId) return root;
      const hasDescendant = (nodes: CategoryTreeNode[]): boolean =>
        nodes.some((n) => n.id === selectedId || hasDescendant(n.children));
      if (hasDescendant(root.children)) return root;
    }
    return null;
  }, [categoryTree, hasHierarchy, selectedCategory]);

  const {
    data: foods = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["foods", { category: selectedCategory, search, ordering, onSaleOnly }],
    queryFn: () =>
      menuApi.getFoods({
        category: selectedCategory || undefined,
        search: search.trim() || undefined,
        ordering: ordering || undefined,
        on_sale: onSaleOnly ? true : undefined,
      }),
  });

  const syncParams = (nextCategory: string, nextOnSale: boolean) => {
    const next: Record<string, string> = {};
    if (nextCategory) next.category = nextCategory;
    if (nextOnSale) next.on_sale = "true";
    setSearchParams(next);
  };

  const handleSelectCategory = (catId: string) => {
    setSelectedCategory(catId);
    syncParams(catId, onSaleOnly);
  };

  const handleToggleOnSale = () => {
    const next = !onSaleOnly;
    setOnSaleOnly(next);
    syncParams(selectedCategory, next);
  };

  return (
    <PageContainer maxWidth="7xl">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900">
            Our Food Menu
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Explore freshly prepared dishes available for dine-in, takeaway, and delivery
          </p>
        </div>

        {/* Search, On Offer & Sort Controls */}
        <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search dishes, ingredients..."
            className="flex-1 sm:w-64"
          />

          <button
            type="button"
            aria-pressed={onSaleOnly}
            onClick={handleToggleOnSale}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold whitespace-nowrap transition ${
              onSaleOnly
                ? "border-rose-600 bg-rose-600 text-white shadow-sm hover:bg-rose-700"
                : "border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:text-rose-600"
            }`}
          >
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            On Offer
          </button>

          <SelectDropdown
            value={ordering}
            onValueChange={setOrdering}
            ariaLabel="Sort food items"
            icon={<SlidersHorizontal className="h-4 w-4" />}
            className="w-full sm:w-52"
            options={[
              { value: "", label: "Featured First" },
              { value: "-average_rating", label: "Highest Rated" },
              { value: "price", label: "Price: Low to High" },
              { value: "-price", label: "Price: High to Low" },
              { value: "preparation_time", label: "Fastest Prep Time" },
              { value: "name", label: "Name: A to Z" },
            ]}
          />
        </div>
      </div>

      {/* Category Filter Pills (Hierarchical DFS Parent + Sub-Categories when present) */}
      {categoriesLoading ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-8">
          <CategoryPillsSkeleton count={6} />
        </div>
      ) : hasHierarchy ? (
        <div className="space-y-2.5 mb-8">
          <FilterPills
            items={[
              {
                id: "",
                label: "All Dishes",
                icon: <Utensils className="h-3.5 w-3.5" />,
              },
              ...categoryTree.map((root) => ({
                id: String(root.id),
                label: `${root.name} (${root.total_available_food_count})`,
                icon: <CategoryIcon icon={root.icon} name={root.name} className="h-3.5 w-3.5" />,
              })),
            ]}
            activeId={activeRootNode ? String(activeRootNode.id) : selectedCategory}
            onSelect={handleSelectCategory}
            activeTone="brand"
          />

          {activeRootNode && activeRootNode.children.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pl-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                {activeRootNode.name}:
              </span>
              <button
                type="button"
                onClick={() => handleSelectCategory(String(activeRootNode.id))}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  selectedCategory === String(activeRootNode.id)
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All {activeRootNode.name} ({activeRootNode.total_available_food_count})
              </button>
              {activeRootNode.children.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectCategory(String(sub.id))}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    selectedCategory === String(sub.id)
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {sub.name} ({sub.total_available_food_count})
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <FilterPills
          items={[
            {
              id: "",
              label: "All Dishes",
              icon: <Utensils className="h-3.5 w-3.5" />,
            },
            ...categories.map((cat) => ({
              id: String(cat.id),
              label: `${cat.name} (${cat.available_food_count})`,
              icon: <CategoryIcon icon={cat.icon} name={cat.name} className="h-3.5 w-3.5" />,
            })),
          ]}
          activeId={selectedCategory}
          onSelect={handleSelectCategory}
          activeTone="brand"
          className="mb-8"
        />
      )}

      {isLoading ? (
        <FoodCardGridSkeleton count={6} />
      ) : isError ? (
        <ErrorState
          title="Could not load food menu"
          message="Please make sure the backend API server is running."
          onRetry={() => refetch()}
        />
      ) : foods.length === 0 ? (
        <EmptyState
          title="No matching dishes found"
          description="Try clearing your search filter or selecting a different food category."
          action={
            <Button
              size="md"
              onClick={() => {
                setSearch("");
                setOnSaleOnly(false);
                setSelectedCategory("");
                setSearchParams({});
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {foods.map((food) => (
            <FoodCard key={food.id} food={food} />
          ))}
        </div>
      )}
    </PageContainer>
  );
};
