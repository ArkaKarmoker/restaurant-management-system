import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, Utensils } from "lucide-react";
import { menuApi } from "../../api/services";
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
  const initialCat = searchParams.get("category") || "";

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [search, setSearch] = useState<string>("");
  const [ordering, setOrdering] = useState<string>("");

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: () => menuApi.getCategories(),
  });

  const {
    data: foods = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["foods", { category: selectedCategory, search, ordering }],
    queryFn: () =>
      menuApi.getFoods({
        category: selectedCategory || undefined,
        search: search.trim() || undefined,
        ordering: ordering || undefined,
      }),
  });

  const handleSelectCategory = (catId: string) => {
    setSelectedCategory(catId);
    if (catId) {
      setSearchParams({ category: catId });
    } else {
      setSearchParams({});
    }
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

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search dishes, ingredients..."
            className="flex-1 sm:w-72"
          />

          <SelectDropdown
            value={ordering}
            onValueChange={setOrdering}
            ariaLabel="Sort food items"
            icon={<SlidersHorizontal className="h-4 w-4" />}
            className="w-full sm:w-52"
            options={[
              { value: "", label: "Featured First" },
              { value: "price", label: "Price: Low to High" },
              { value: "-price", label: "Price: High to Low" },
              { value: "preparation_time", label: "Fastest Prep Time" },
              { value: "name", label: "Name: A to Z" },
            ]}
          />
        </div>
      </div>

      {/* Category Filter Pills */}
      {categoriesLoading ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-8">
          <CategoryPillsSkeleton count={6} />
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
                handleSelectCategory("");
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
