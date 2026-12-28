import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Edit2, ExternalLink, Eye, EyeOff, ImagePlus, Layers, Plus, Search, Star, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { resolveMediaUrl } from "../../api/client";
import { menuApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { ADMIN_PRIMARY_ACTION_CLASS, AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { BulkActionBar } from "../../components/ui/BulkActionBar";
import { Checkbox } from "../../components/ui/Checkbox";
import { DishImage } from "../../components/ui/DishImage";
import { FormField, Input } from "../../components/ui/FormControls";
import { InlineDivider } from "../../components/ui/InlineDivider";
import { ConfirmDialog } from "../../components/ui/Modal";
import { RichTextEditor } from "../../components/ui/RichTextEditor";
import { RowActionButton } from "../../components/ui/RowActionButton";
import { AdminTableSkeleton } from "../../components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/Table";
import { TableToolbar } from "../../components/ui/TableToolbar";
import { TablePagination } from "../../components/ui/TablePagination";
import { SelectDropdown } from "../../components/ui/select";
import { Sheet } from "../../components/ui/Sheet";
import { usePagination } from "../../hooks/usePagination";
import { useRowSelection } from "../../hooks/useRowSelection";
import { useTableSort } from "../../hooks/useTableSort";
import type { FoodAddOn, FoodDiscountType, FoodItem } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatCurrency, formatDateTime, formatDecimal } from "../../utils/format";
import {
  getFoodDisplayPricing,
  getVariationEffectivePrice,
  getVariationHasDiscount,
  previewHybridDiscountPrice,
} from "../../utils/pricing";
import { sanitizeRichTextHtml, stripHtmlTags } from "../../utils/richText";

function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocalValue(localVal: string): string {
  if (!localVal.trim()) return "";
  const d = new Date(localVal);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
}

const FOOD_CSV_COLUMNS: CsvColumn<FoodItem>[] = [
  { header: "ID", value: (f) => f.id },
  { header: "Dish Name", value: (f) => f.name },
  { header: "Category", value: (f) => f.category_name },
  { header: "Description", value: (f) => stripHtmlTags(f.description) },
  { header: "Price ($)", value: (f) => formatDecimal(f.price) },
  { header: "Offer", value: (f) => f.discount_badge || "None" },
  { header: "Prep Time (mins)", value: (f) => f.preparation_time },
  {
    header: "Stock",
    value: (f) =>
      f.stock_quantity === null || f.stock_quantity === undefined
        ? "Unlimited"
        : f.stock_quantity,
  },
  { header: "Availability", value: (f) => (f.is_available ? "Available" : "Unavailable") },
  { header: "Featured", value: (f) => (f.is_featured ? "Yes" : "No") },
  { header: "Created At", value: (f) => formatDateTime(f.created_at) },
];

const FOOD_SORT_ACCESSORS = {
  dish: (f: FoodItem) => f.name,
  category: (f: FoodItem) => f.category_name,
  price: (f: FoodItem) => Number(f.price),
  availability: (f: FoodItem) => (f.is_available ? "Available" : "Unavailable"),
};

export const AdminFoodsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [availFilter, setAvailFilter] = useState<string>("");
  const [offerFilter, setOfferFilter] = useState<string>("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FoodItem | null>(null);
  const [viewTarget, setViewTarget] = useState<FoodItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FoodItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    category: "",
    price: "",
    discount_type: "NONE" as FoodDiscountType,
    discount_value: "",
    discount_starts_at: "",
    discount_ends_at: "",
    preparation_time: "15",
    stock_quantity: "",
    is_available: true,
    is_featured: false,
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);
  const [variationsDraft, setVariationsDraft] = useState<
    {
      id?: number;
      name: string;
      price: string;
      sale_price: string;
      is_default: boolean;
      is_available: boolean;
    }[]
  >([]);
  const [newVarName, setNewVarName] = useState("");
  const [newVarPrice, setNewVarPrice] = useState("");
  const [newVarSalePrice, setNewVarSalePrice] = useState("");
  const [addonLibraryOpen, setAddonLibraryOpen] = useState(false);
  const [addonName, setAddonName] = useState("");
  const [addonPrice, setAddonPrice] = useState("1.50");
  const [dishAddonSearch, setDishAddonSearch] = useState("");
  const [libraryAddonSearch, setLibraryAddonSearch] = useState("");
  const [deleteAddonTarget, setDeleteAddonTarget] = useState<FoodAddOn | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => menuApi.getCategories(),
  });

  const { data: foods = [], isLoading } = useQuery({
    queryKey: ["admin-foods", { search, categoryFilter, availFilter, offerFilter }],
    queryFn: () =>
      menuApi.getFoods({
        search: search.trim() || undefined,
        category: categoryFilter || undefined,
        is_available: availFilter === "" ? undefined : availFilter === "true",
        on_sale: offerFilter === "" ? undefined : offerFilter === "true",
      }),
  });

  const { data: allAddons = [] } = useQuery({
    queryKey: ["food-addons"],
    queryFn: menuApi.getAddOns,
  });

  const normalizedDishAddonQuery = dishAddonSearch.trim().toLowerCase();
  const filteredDishAddons = normalizedDishAddonQuery
    ? allAddons.filter((addon) => addon.name.toLowerCase().includes(normalizedDishAddonQuery))
    : allAddons;

  const normalizedLibraryAddonQuery = libraryAddonSearch.trim().toLowerCase();
  const filteredLibraryAddons = normalizedLibraryAddonQuery
    ? allAddons.filter((addon) => addon.name.toLowerCase().includes(normalizedLibraryAddonQuery))
    : allAddons;

  const createAddonMutation = useMutation({
    mutationFn: () =>
      menuApi.createAddOn({
        name: addonName.trim(),
        price: addonPrice || "0.00",
        is_available: true,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["food-addons"] });
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      if (modalOpen) {
        setSelectedAddonIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      }
      setAddonName("");
      setAddonPrice("1.50");
      toast.success(`"${created.name}" added to Add-on Library`);
    },
  });

  const toggleAddonMutation = useMutation({
    mutationFn: ({ id, is_available }: { id: number; is_available: boolean }) =>
      menuApi.updateAddOn(id, { is_available }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["food-addons"] });
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
    },
  });

  const deleteAddonMutation = useMutation({
    mutationFn: (id: number) => menuApi.deleteAddOn(id),
    onSuccess: (_data, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ["food-addons"] });
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      setSelectedAddonIds((prev) => prev.filter((id) => id !== deletedId));
      setDeleteAddonTarget(null);
      toast.success("Add-on removed from library");
    },
  });

  const {
    sortedItems: sortedFoods,
    sortResetKey,
    getSortProps,
  } = useTableSort(foods, FOOD_SORT_ACCESSORS);

  const { paginatedItems: pagedFoods, paginationProps } = usePagination(sortedFoods, {
    resetDeps: [search, categoryFilter, availFilter, offerFilter, sortResetKey],
  });

  // Multi-row selection scoped to the filtered dataset and persisted across pages.
  const selection = useRowSelection(sortedFoods, (food) => food.id);
  const pageIds = pagedFoods.map((food) => food.id);
  const pageSelectionState = selection.getPageState(pageIds);
  const saveMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("name", form.name.trim());
      fd.append("description", form.description.trim());
      fd.append("category", form.category);
      fd.append("price", form.price);
      fd.append("discount_type", form.discount_type);
      fd.append(
        "discount_value",
        form.discount_type === "NONE" ? "0.00" : form.discount_value.trim() || "0.00"
      );
      fd.append("discount_starts_at", fromDateTimeLocalValue(form.discount_starts_at));
      fd.append("discount_ends_at", fromDateTimeLocalValue(form.discount_ends_at));
      fd.append("preparation_time", form.preparation_time || "15");
      fd.append("stock_quantity", form.stock_quantity.trim());
      fd.append("is_available", String(form.is_available));
      fd.append("is_featured", String(form.is_featured));
      fd.append("addon_ids_json", JSON.stringify(selectedAddonIds));
      fd.append(
        "variations_json",
        JSON.stringify(
          variationsDraft
            .filter((v) => v.name.trim() && Number(v.price) > 0)
            .map((v, idx) => ({
              ...(v.id ? { id: v.id } : {}),
              name: v.name.trim(),
              price: Number(v.price).toFixed(2),
              sale_price:
                v.sale_price.trim() && Number(v.sale_price) > 0
                  ? Number(v.sale_price).toFixed(2)
                  : null,
              is_default: v.is_default,
              is_available: v.is_available,
              display_order: idx,
            }))
        )
      );
      if (imageFile) {
        fd.append("image", imageFile);
      }
      return editing ? menuApi.updateFood(editing.id, fd) : menuApi.createFood(fd);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["pos-foods"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["category-tree"] });
      toast.success(editing ? "Menu item updated" : "Menu item added");
      setModalOpen(false);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (food: FoodItem) => menuApi.toggleAvailability(food.id, !food.is_available),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast.success(
        `"${updated.name}" marked as ${updated.is_available ? "Available" : "Unavailable"}`
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => menuApi.deleteFood(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setDeleteTarget(null);
      toast.success("Food item deleted");
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: number[]) => menuApi.bulkDeleteFoods(ids),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setBulkDeleteOpen(false);
      selection.clear();
      toast.success(
        `${result.deleted} menu item${result.deleted === 1 ? "" : "s"} deleted`
      );
    },
  });

  const bulkAvailabilityMutation = useMutation({
    mutationFn: ({ ids, isAvailable }: { ids: number[]; isAvailable: boolean }) =>
      menuApi.bulkUpdateAvailability(ids, isAvailable),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      selection.clear();
      toast.success(
        `${result.updated} menu item${result.updated === 1 ? "" : "s"} marked as ${
          result.is_available ? "Available" : "Unavailable"
        }`
      );
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: "",
      description: "",
      category: categories[0] ? String(categories[0].id) : "",
      price: "",
      discount_type: "NONE",
      discount_value: "",
      discount_starts_at: "",
      discount_ends_at: "",
      preparation_time: "15",
      stock_quantity: "",
      is_available: true,
      is_featured: false,
    });
    setImageFile(null);
    setPreviewUrl(null);
    setSelectedAddonIds([]);
    setVariationsDraft([]);
    setNewVarName("");
    setNewVarPrice("");
    setNewVarSalePrice("");
    setDishAddonSearch("");
    setModalOpen(true);
  };

  const openEdit = (food: FoodItem) => {
    setEditing(food);
    setForm({
      name: food.name,
      description: food.description,
      category: String(food.category),
      price: food.price,
      discount_type: food.discount_type ?? "NONE",
      discount_value:
        food.discount_type && food.discount_type !== "NONE" && Number(food.discount_value || 0) > 0
          ? String(food.discount_value)
          : "",
      discount_starts_at: toDateTimeLocalValue(food.discount_starts_at),
      discount_ends_at: toDateTimeLocalValue(food.discount_ends_at),
      preparation_time: String(food.preparation_time),
      stock_quantity:
        food.stock_quantity !== null && food.stock_quantity !== undefined
          ? String(food.stock_quantity)
          : "",
      is_available: food.is_available,
      is_featured: food.is_featured,
    });
    setImageFile(null);
    setPreviewUrl(resolveMediaUrl(food.image));
    setSelectedAddonIds((food.addons ?? []).map((a) => a.id));
    setVariationsDraft(
      (food.variations ?? []).map((v) => ({
        id: v.id,
        name: v.name,
        price: v.price,
        sale_price: v.sale_price ?? "",
        is_default: v.is_default,
        is_available: v.is_available,
      }))
    );
    setNewVarName("");
    setNewVarPrice("");
    setNewVarSalePrice("");
    setDishAddonSearch("");
    setModalOpen(true);
  };

  const handleAddVariationDraft = () => {
    const trimmed = newVarName.trim();
    const numericPrice = Number(newVarPrice);
    const trimmedSale = newVarSalePrice.trim();
    const numericSale = trimmedSale ? Number(trimmedSale) : null;
    if (!trimmed) {
      toast.error("Please enter a variation name (e.g. Medium 10\").");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      toast.error("Please enter a valid positive variation price.");
      return;
    }
    if (numericSale !== null && (!Number.isFinite(numericSale) || numericSale <= 0 || numericSale >= numericPrice)) {
      toast.error("Variation sale price must be greater than 0 and lower than its regular price.");
      return;
    }
    if (variationsDraft.some((v) => v.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error(`Variation "${trimmed}" already exists on this dish.`);
      return;
    }
    setVariationsDraft((prev) => [
      ...prev,
      {
        name: trimmed,
        price: numericPrice.toFixed(2),
        sale_price: numericSale !== null ? numericSale.toFixed(2) : "",
        is_default: prev.length === 0,
        is_available: true,
      },
    ]);
    setNewVarName("");
    setNewVarPrice("");
    setNewVarSalePrice("");
  };

  const toggleDishAddon = (addonId: number) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setImageFile(file);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Food & Menu Management"
        description="Add dishes, upload photos, update prices, and control real-time availability"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setLibraryAddonSearch("");
                setAddonLibraryOpen(true);
              }}
            >
              <Layers className="h-4 w-4" /> Add-on Library ({allAddons.length})
            </Button>
            <button type="button" onClick={openCreate} className={ADMIN_PRIMARY_ACTION_CLASS}>
              <Plus className="h-4 w-4" /> Add Food Item
            </button>
          </div>
        }
      />

      {/* Filters */}
      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by dish name or category..."
        filters={[
          {
            id: "category",
            value: categoryFilter,
            onValueChange: setCategoryFilter,
            ariaLabel: "Filter by category",
            className: "min-w-[175px]",
            options: [
              { value: "", label: "All Categories" },
              ...categories.map((cat) => ({ value: String(cat.id), label: cat.name })),
            ],
          },
          {
            id: "availability",
            value: availFilter,
            onValueChange: setAvailFilter,
            ariaLabel: "Filter by availability",
            className: "min-w-[175px]",
            options: [
              { value: "", label: "All Availability" },
              { value: "true", label: "Available Only" },
              { value: "false", label: "Unavailable Only" },
            ],
          },
          {
            id: "offer",
            value: offerFilter,
            onValueChange: setOfferFilter,
            ariaLabel: "Filter by discount offer",
            className: "min-w-[160px]",
            options: [
              { value: "", label: "All Offers" },
              { value: "true", label: "On Offer Only" },
              { value: "false", label: "Regular Price" },
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading menu items"
          columns={[
            { header: "", kind: "checkbox" },
            { header: "Dish", kind: "media" },
            { header: "Category", kind: "pill" },
            { header: "Price", kind: "text" },
            { header: "Availability", kind: "pill" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : foods.length === 0 ? (
        <EmptyState
          title="No food items found"
          description="Add a new dish or clear your current filters."
        />
      ) : (
        <TableContainer
          header={
            <BulkActionBar
              noun="dish"
              pluralNoun="dishes"
              selectedCount={selection.selectedCount}
              totalCount={selection.totalCount}
              pageSelectedAll={pageSelectionState === "all"}
              onSelectAll={selection.selectAll}
              onClear={selection.clear}
              onDelete={() => setBulkDeleteOpen(true)}
              disabled={bulkDeleteMutation.isPending || bulkAvailabilityMutation.isPending}
              actions={
                <>
                  <Button
                    variant="successSoft"
                    size="xs"
                    disabled={bulkDeleteMutation.isPending || bulkAvailabilityMutation.isPending}
                    onClick={() =>
                      bulkAvailabilityMutation.mutate({
                        ids: selection.selectedIds as number[],
                        isAvailable: true,
                      })
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Mark Available
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={bulkDeleteMutation.isPending || bulkAvailabilityMutation.isPending}
                    onClick={() =>
                      bulkAvailabilityMutation.mutate({
                        ids: selection.selectedIds as number[],
                        isAvailable: false,
                      })
                    }
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Mark Unavailable
                  </Button>
                </>
              }
            />
          }
          footer={
            <TablePagination
              {...paginationProps}
              onExportCsv={() =>
                downloadTableCsv({
                  filename: "saffron-lounge-food-menu.csv",
                  columns: FOOD_CSV_COLUMNS,
                  rows: sortedFoods,
                })
              }
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12">
                  <Checkbox
                    aria-label={
                      pageSelectionState === "all"
                        ? "Deselect all dishes on this page"
                        : "Select all dishes on this page"
                    }
                    checked={pageSelectionState === "all"}
                    indeterminate={pageSelectionState === "some"}
                    onChange={() => selection.togglePage(pageIds)}
                  />
                </TableHead>
                <TableHead {...getSortProps("dish")}>Dish</TableHead>
                <TableHead {...getSortProps("category")}>Category</TableHead>
                <TableHead {...getSortProps("price")}>Price</TableHead>
                <TableHead {...getSortProps("availability")}>Availability</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedFoods.map((food) => (
                  <TableRow
                    key={food.id}
                    data-state={selection.isSelected(food.id) ? "selected" : undefined}
                    className={selection.isSelected(food.id) ? "bg-brand-50/50 hover:bg-brand-50/70" : undefined}
                  >
                    <TableCell className="w-12">
                      <Checkbox
                        aria-label={`Select ${food.name}`}
                        checked={selection.isSelected(food.id)}
                        onChange={(e) =>
                          selection.toggle(food.id, {
                            shiftKey: Boolean((e.nativeEvent as MouseEvent).shiftKey),
                            orderedIds: pageIds,
                          })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3.5">
                        <DishImage
                          src={food.image}
                          alt={food.name}
                          className="h-12 w-16 shrink-0 rounded-lg"
                          variant="thumb"
                        />
                        <div>
                          <p className="font-bold text-slate-900">
                            {food.name}
                            {food.is_featured && (
                              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Featured
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 line-clamp-1 max-w-xs">
                            {stripHtmlTags(food.description)}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-slate-600 font-medium">{food.category_name}</TableCell>
                    <TableCell className="tabular-nums">
                      {(() => {
                        const pricing = getFoodDisplayPricing(food);
                        return (
                          <div className="space-y-0.5">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-extrabold text-slate-900">
                                {pricing.hasMultipleVariations && (
                                  <span className="mr-0.5 text-[10px] font-semibold text-slate-400">
                                    From{" "}
                                  </span>
                                )}
                                {formatCurrency(pricing.startingEffectivePrice)}
                              </span>
                              {pricing.showStrikethrough && (
                                <span className="text-xs font-medium text-slate-400 line-through">
                                  {formatCurrency(pricing.startingOriginalPrice)}
                                </span>
                              )}
                            </div>
                            {pricing.hasActiveDiscount && pricing.discountBadge && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                                <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                                {pricing.discountBadge}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleMutation.mutate(food)}
                          className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset transition ${
                            food.is_available
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-600 ring-slate-500/20 hover:bg-slate-200"
                          }`}
                        >
                          {food.is_available ? "Available" : "Unavailable"}
                        </button>
                        {food.stock_quantity !== null && food.stock_quantity !== undefined && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${
                              food.stock_quantity <= 0
                                ? "bg-rose-50 text-rose-700 ring-rose-600/20"
                                : food.stock_quantity <= 5
                                  ? "bg-amber-50 text-amber-800 ring-amber-600/20"
                                  : "bg-sky-50 text-sky-700 ring-sky-600/20"
                            }`}
                          >
                            {food.stock_quantity <= 0
                              ? "Sold Out (0)"
                              : food.stock_quantity <= 5
                                ? `Low: ${food.stock_quantity} left`
                                : `${food.stock_quantity} in stock`}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <RowActionButton
                          label="View"
                          ariaLabel={`View ${food.name}`}
                          onClick={() => setViewTarget(food)}
                        >
                          <Eye className="h-4 w-4" />
                        </RowActionButton>
                        <RowActionButton
                          label="Edit"
                          ariaLabel={`Edit ${food.name}`}
                          onClick={() => openEdit(food)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </RowActionButton>
                        <RowActionButton
                          label="Delete"
                          ariaLabel={`Delete ${food.name}`}
                          variant="danger"
                          onClick={() => setDeleteTarget(food)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </RowActionButton>
                      </div>
                    </TableCell>
                  </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Sheet
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? "Edit Food Item" : "Add New Food Item"}
        description={
          editing
            ? `Update pricing, category, rich description, and availability for ${editing.name}.`
            : "Create a new dish for the Saffron Lounge menu."
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="food-item-form"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50 transition"
            >
              {saveMutation.isPending ? "Saving..." : "Save Dish"}
            </button>
          </div>
        }
      >
        <form
          id="food-item-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.category) {
              toast.error("Please select a category.");
              return;
            }
            saveMutation.mutate();
          }}
          className="space-y-5"
        >
          <FormField label="Food Name" required>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Margherita Classica Pizza"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Category" required>
              <SelectDropdown
                value={form.category}
                onValueChange={(val) => setForm({ ...form, category: val })}
                placeholder="Select..."
                ariaLabel="Food category"
                className="w-full"
                options={categories.map((c) => ({
                  value: String(c.id),
                  label: c.parent_name ? `${c.parent_name} → ${c.name}` : c.name,
                }))}
              />
            </FormField>
            <FormField label="Base Price (BDT ৳)" required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="h-[42px]"
              />
              {Number(form.price) > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Shows as {formatCurrency(form.price)}
                </p>
              )}
            </FormField>
            <FormField label="Prep Time (min)">
              <Input
                type="number"
                min="1"
                value={form.preparation_time}
                onChange={(e) => setForm({ ...form, preparation_time: e.target.value })}
                className="h-[42px]"
              />
            </FormField>
            <FormField label="Fixed Stock (blank = Unlimited)">
              <Input
                type="number"
                min="0"
                step="1"
                value={form.stock_quantity}
                onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                placeholder="Unlimited (made to order)"
                className="h-[42px]"
              />
            </FormField>
          </div>

          {/* Promotional Dish Discount (Hybrid Default Rule) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                  Dish Discount / Offer
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Applies to this dish and automatically inherited by any variation without a custom Sale Price.
                </p>
              </div>
              {form.discount_type !== "NONE" && (
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      discount_type: "NONE",
                      discount_value: "",
                      discount_starts_at: "",
                      discount_ends_at: "",
                    })
                  }
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-700 shrink-0"
                >
                  Clear Offer
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Discount Type">
                <SelectDropdown
                  value={form.discount_type}
                  onValueChange={(val) =>
                    setForm({
                      ...form,
                      discount_type: val as FoodDiscountType,
                      discount_value: val === "NONE" ? "" : form.discount_value,
                    })
                  }
                  ariaLabel="Dish discount type"
                  className="w-full"
                  options={[
                    { value: "NONE", label: "No Dish Discount" },
                    { value: "PERCENTAGE", label: "Percentage (% OFF)" },
                    { value: "FIXED", label: "Fixed Amount (BDT ৳ OFF)" },
                  ]}
                />
              </FormField>

              {form.discount_type !== "NONE" && (
                <FormField
                  label={
                    form.discount_type === "PERCENTAGE"
                      ? "Discount Percentage (%)"
                      : "Discount Amount (BDT ৳)"
                  }
                  required
                >
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={form.discount_type === "PERCENTAGE" ? "99.99" : undefined}
                    required
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                    placeholder={form.discount_type === "PERCENTAGE" ? "e.g. 15" : "e.g. 70"}
                    aria-label="Dish discount value"
                    className="h-[42px]"
                  />
                </FormField>
              )}
            </div>

            {(form.discount_type !== "NONE" || variationsDraft.some((v) => v.sale_price.trim())) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <FormField label="Starts At (Optional)">
                  <Input
                    type="datetime-local"
                    value={form.discount_starts_at}
                    onChange={(e) => setForm({ ...form, discount_starts_at: e.target.value })}
                    aria-label="Discount start time"
                    className="h-[40px] text-xs"
                  />
                </FormField>
                <FormField label="Ends At (Optional)">
                  <Input
                    type="datetime-local"
                    value={form.discount_ends_at}
                    onChange={(e) => setForm({ ...form, discount_ends_at: e.target.value })}
                    aria-label="Discount end time"
                    className="h-[40px] text-xs"
                  />
                </FormField>
              </div>
            )}

            {form.discount_type !== "NONE" && Number(form.price) > 0 && Number(form.discount_value) > 0 && (() => {
              const preview = previewHybridDiscountPrice({
                regularPrice: Number(form.price),
                discountType: form.discount_type,
                discountValue: Number(form.discount_value),
              });
              if (preview.savedAmount <= 0) return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                  <span className="font-semibold text-emerald-800">
                    Live Base Preview:{" "}
                    <span className="line-through text-slate-400 mr-1.5">
                      {formatCurrency(form.price)}
                    </span>
                    <strong className="text-emerald-900">
                      {formatCurrency(preview.effectivePrice)}
                    </strong>
                  </span>
                  <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {preview.discountPct}% OFF · Save {formatCurrency(preview.savedAmount)}
                  </span>
                </div>
              );
            })()}
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Description (Rich Text)
            </label>
            <RichTextEditor
              value={form.description}
              onChange={(html) => setForm({ ...form, description: html })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
              Food Image
            </label>
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="h-16 w-24 shrink-0 rounded-xl object-cover border border-slate-200 bg-white"
                />
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition">
                <ImagePlus className="h-4 w-4 text-brand-600" />
                <span>{imageFile ? imageFile.name : "Choose Image File"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.is_available}
                onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
                className="h-4 w-4 rounded text-brand-600"
              />
              Available for customers
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                className="h-4 w-4 rounded text-brand-600"
              />
              Feature on Home Page
            </label>
          </div>
        </form>

        {/* Dish Variations (Size / Portion / Combo Options) */}
        <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Dish Variations (Size / Portion)
              </h3>
              <p className="text-xs text-slate-500">
                Optional size or portion tiers (e.g. Regular 8&quot;, Full 1:2, Meal Combo)
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {variationsDraft.length} {variationsDraft.length === 1 ? "option" : "options"}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={newVarName}
              onChange={(e) => setNewVarName(e.target.value)}
              placeholder='Variation name (e.g. Large 12")'
              aria-label="New variation name"
              className="flex-1"
            />
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={newVarPrice}
              onChange={(e) => setNewVarPrice(e.target.value)}
              placeholder="Regular"
              aria-label="New variation price"
              className="w-full sm:w-24"
            />
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={newVarSalePrice}
              onChange={(e) => setNewVarSalePrice(e.target.value)}
              placeholder="Sale (opt.)"
              aria-label="New variation sale price"
              className="w-full sm:w-24"
            />
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={!newVarName.trim() || !newVarPrice}
              onClick={handleAddVariationDraft}
            >
              <Plus className="h-4 w-4" /> Add Size
            </Button>
          </div>

          {variationsDraft.length > 0 && (
            <div className="space-y-2">
              {variationsDraft.map((v, idx) => {
                const varPreview = previewHybridDiscountPrice({
                  regularPrice: Number(v.price),
                  discountType: form.discount_type,
                  discountValue: Number(form.discount_value || 0),
                  variationSalePrice: v.sale_price.trim() ? Number(v.sale_price) : null,
                });
                return (
                  <div
                    key={v.id ?? `draft-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <Input
                        value={v.name}
                        aria-label={`Variation ${idx + 1} name`}
                        onChange={(e) =>
                          setVariationsDraft((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                          )
                        }
                        className="flex-1 h-9 text-xs"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={v.price}
                        aria-label={`Variation ${idx + 1} price`}
                        placeholder="Regular"
                        onChange={(e) =>
                          setVariationsDraft((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, price: e.target.value } : row))
                          )
                        }
                        className="w-24 h-9 text-xs tabular-nums"
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={v.sale_price}
                        aria-label={`Variation ${idx + 1} sale price`}
                        placeholder="Sale (opt.)"
                        onChange={(e) =>
                          setVariationsDraft((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, sale_price: e.target.value } : row
                            )
                          )
                        }
                        className="w-24 h-9 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVariationsDraft((prev) =>
                            prev.map((row, i) => ({ ...row, is_default: i === idx }))
                          )
                        }
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition shrink-0 ${
                          v.is_default
                            ? "bg-brand-600 text-white"
                            : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {v.is_default ? "Default" : "Set Default"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setVariationsDraft((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, is_available: !row.is_available } : row
                            )
                          )
                        }
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition shrink-0 ${
                          v.is_available
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        }`}
                      >
                        {v.is_available ? "Active" : "Off"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove variation ${v.name}`}
                        onClick={() =>
                          setVariationsDraft((prev) => {
                            const next = prev.filter((_, i) => i !== idx);
                            if (next.length > 0 && !next.some((r) => r.is_default)) {
                              next[0] = { ...next[0], is_default: true };
                            }
                            return next;
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {varPreview.source !== "none" && (
                      <div className="flex items-center justify-between text-[11px] px-1">
                        <span className={varPreview.source === "override" ? "font-bold text-rose-700" : "font-semibold text-emerald-700"}>
                          {varPreview.source === "override"
                            ? "Custom Variation Sale Override"
                            : "Inherits Dish Discount"}
                        </span>
                        <span className="tabular-nums font-bold text-slate-700">
                          <span className="line-through text-slate-400 font-normal mr-1">
                            {formatCurrency(v.price)}
                          </span>
                          {formatCurrency(varPreview.effectivePrice)} (-{varPreview.discountPct}%)
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Dish Add-ons
              </h3>
              <p className="text-xs text-slate-500">
                Select add-ons for this dish or create a new one
              </p>
            </div>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
              {selectedAddonIds.length} selected
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={addonName}
              onChange={(e) => setAddonName(e.target.value)}
              placeholder="Quick-create add-on (e.g. Extra Cheese)"
              aria-label="New add-on name"
              className="flex-1"
            />
            <Input
              type="number"
              step="0.01"
              min="0"
              value={addonPrice}
              onChange={(e) => setAddonPrice(e.target.value)}
              placeholder="1.50"
              aria-label="New add-on price"
              className="w-full sm:w-28"
            />
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={!addonName.trim() || createAddonMutation.isPending}
              onClick={() => createAddonMutation.mutate()}
            >
              <Plus className="h-4 w-4" /> Create
            </Button>
          </div>

          {allAddons.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
              No add-ons yet. Create one above to assign it to dishes.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={dishAddonSearch}
                  onChange={(e) => setDishAddonSearch(e.target.value)}
                  placeholder="Search add-ons..."
                  aria-label="Search dish add-ons"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                {dishAddonSearch && (
                  <button
                    type="button"
                    aria-label="Clear add-on search"
                    onClick={() => setDishAddonSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {filteredDishAddons.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                  <span>No add-ons match "{dishAddonSearch.trim()}".</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAddonName(dishAddonSearch.trim());
                      setDishAddonSearch("");
                    }}
                    className="font-bold text-brand-600 hover:text-brand-700"
                  >
                    Create "{dishAddonSearch.trim()}"
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {filteredDishAddons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                          checked
                            ? "border-brand-600 bg-brand-50/60 ring-1 ring-brand-500/20"
                            : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0 font-semibold text-slate-800">
                          <Checkbox
                            checked={checked}
                            onChange={() => toggleDishAddon(addon.id)}
                            aria-label={`Assign ${addon.name}`}
                          />
                          <span className="truncate">{addon.name}</span>
                        </span>
                        <span className="shrink-0 font-bold text-slate-600">
                          {Number(addon.price) > 0 ? `+${formatCurrency(addon.price)}` : "Free"}
                          {!addon.is_available && (
                            <span className="ml-1 text-[10px] text-amber-700">(Paused)</span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </Sheet>

      <Sheet
        open={addonLibraryOpen}
        onOpenChange={setAddonLibraryOpen}
        title="Add-on Library"
        description="Manage shared add-ons across your menu. Price and availability updates apply everywhere."
        footer={
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              {allAddons.length} {allAddons.length === 1 ? "add-on" : "add-ons"} in library
            </span>
            <Button variant="secondary" size="md" onClick={() => setAddonLibraryOpen(false)}>
              Done
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={addonName}
              onChange={(e) => setAddonName(e.target.value)}
              placeholder="Add-on name (e.g. Truffle Mayo Dip)"
              aria-label="Library add-on name"
              className="flex-1"
            />
            <Input
              type="number"
              step="0.01"
              min="0"
              value={addonPrice}
              onChange={(e) => setAddonPrice(e.target.value)}
              placeholder="1.50"
              aria-label="Library add-on price"
              className="w-full sm:w-28"
            />
            <Button
              type="button"
              size="md"
              disabled={!addonName.trim() || createAddonMutation.isPending}
              onClick={() => createAddonMutation.mutate()}
            >
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>

          {allAddons.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
              No add-ons in library yet.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={libraryAddonSearch}
                  onChange={(e) => setLibraryAddonSearch(e.target.value)}
                  placeholder="Search add-on library..."
                  aria-label="Search add-on library"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                {libraryAddonSearch && (
                  <button
                    type="button"
                    aria-label="Clear library add-on search"
                    onClick={() => setLibraryAddonSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {filteredLibraryAddons.length === 0 ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                  <span>No add-ons match "{libraryAddonSearch.trim()}".</span>
                  <button
                    type="button"
                    onClick={() => setLibraryAddonSearch("")}
                    className="font-bold text-brand-600 hover:text-brand-700"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredLibraryAddons.map((addon) => (
                    <div
                      key={addon.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{addon.name}</p>
                        <p className="text-[11px] text-slate-500">
                          <span className="font-semibold text-brand-600">
                            {Number(addon.price) > 0 ? `+${formatCurrency(addon.price)}` : "Free"}
                          </span>
                          <InlineDivider size="xs" spaced />
                          Used on {addon.food_count ?? 0}{" "}
                          {(addon.food_count ?? 0) === 1 ? "dish" : "dishes"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            toggleAddonMutation.mutate({
                              id: addon.id,
                              is_available: !addon.is_available,
                            })
                          }
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                            addon.is_available
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                          }`}
                        >
                          {addon.is_available ? "Active" : "Paused"}
                        </button>
                        <RowActionButton
                          label="Delete add-on"
                          ariaLabel={`Delete add-on ${addon.name}`}
                          variant="danger"
                          onClick={() => setDeleteAddonTarget(addon)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </RowActionButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Sheet>

      {/* View Dish Details Sheet */}
      <Sheet
        open={Boolean(viewTarget)}
        onOpenChange={(open) => !open && setViewTarget(null)}
        title="Dish Details"
        description={
          viewTarget ? `${viewTarget.category_name} menu specification` : undefined
        }
        footer={
          viewTarget && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to={`/menu/${viewTarget.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                <ExternalLink className="h-3.5 w-3.5" /> View on Public Menu
              </Link>
              <div className="flex items-center gap-2.5">
                <Button variant="secondary" size="md" onClick={() => setViewTarget(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    const target = viewTarget;
                    setViewTarget(null);
                    openEdit(target);
                  }}
                >
                  <Edit2 className="h-4 w-4" /> Edit Dish
                </Button>
              </div>
            </div>
          )
        }
      >
        {viewTarget && (
          <div className="space-y-5">
            <DishImage
              src={viewTarget.image}
              alt={viewTarget.name}
              variant="card"
              fallbackTitle={viewTarget.name}
              className="h-52 w-full rounded-xl border border-slate-200"
            />

            <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-slate-900">{viewTarget.name}</p>
                <p className="text-xs font-semibold text-slate-500 mt-0.5">
                  Category: {viewTarget.category_name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {viewTarget.is_featured && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" /> Featured
                  </span>
                )}
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                    viewTarget.is_available
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                      : "bg-rose-50 text-rose-700 ring-rose-600/20"
                  }`}
                >
                  {viewTarget.is_available ? "Available" : "Unavailable"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Price
                </p>
                {(() => {
                  const vp = getFoodDisplayPricing(viewTarget);
                  return (
                    <div className="mt-1">
                      <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                        {formatCurrency(vp.startingEffectivePrice)}
                      </p>
                      {vp.showStrikethrough && (
                        <p className="text-xs text-slate-400 line-through tabular-nums">
                          {formatCurrency(vp.startingOriginalPrice)}
                        </p>
                      )}
                      {vp.hasActiveDiscount && vp.discountBadge && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                          <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                          {vp.discountBadge}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Prep Time
                </p>
                <p className="mt-1 text-sm font-bold text-slate-800 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {viewTarget.preparation_time} mins
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Updated
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-700 leading-snug">
                  {formatDateTime(viewTarget.updated_at)}
                </p>
              </div>
            </div>

            {viewTarget.variations && viewTarget.variations.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Size / Portion Pricing
                </p>
                <div className="space-y-1.5">
                  {viewTarget.variations.map((v) => {
                    const vEff = getVariationEffectivePrice(v);
                    const vDisc = getVariationHasDiscount(v);
                    return (
                      <div
                        key={v.id}
                        className="flex items-center justify-between text-xs rounded-lg bg-slate-50 px-3 py-2"
                      >
                        <span className="font-bold text-slate-800">
                          {v.name}
                          {v.is_default && (
                            <span className="ml-1.5 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">
                              Default
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums font-extrabold text-slate-900">
                          {vDisc && (
                            <span className="mr-1.5 font-medium text-slate-400 line-through">
                              {formatCurrency(v.price)}
                            </span>
                          )}
                          {formatCurrency(vEff)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Full Description
              </p>
              {sanitizeRichTextHtml(viewTarget.description) ? (
                <div
                  className="rich-description text-sm text-slate-700"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeRichTextHtml(viewTarget.description),
                  }}
                />
              ) : (
                <p className="text-slate-400 italic">No description provided.</p>
              )}
            </div>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => !open && !bulkDeleteMutation.isPending && setBulkDeleteOpen(false)}
        title={`Delete ${selection.selectedCount} Menu Item${selection.selectedCount === 1 ? "" : "s"}`}
        confirmLabel={`Delete ${selection.selectedCount} Item${selection.selectedCount === 1 ? "" : "s"}`}
        description={(() => {
          const names = selection.selectedItems.map((f) => f.name);
          const preview = names.slice(0, 3).join(", ");
          const extra = names.length > 3 ? ` and ${names.length - 3} more` : "";
          return `Permanently delete ${names.length} selected dish${names.length === 1 ? "" : "es"} (${preview}${extra}) from the menu? This action cannot be undone. Historical orders will still keep their itemized bill snapshot.`;
        })()}
        isPending={bulkDeleteMutation.isPending}
        onConfirm={() => bulkDeleteMutation.mutate(selection.selectedIds as number[])}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Menu Item"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}" from the menu? Historical orders will still keep their itemized bill snapshot.`
            : ""
        }
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteAddonTarget)}
        onOpenChange={(open) => !open && !deleteAddonMutation.isPending && setDeleteAddonTarget(null)}
        title="Delete Add-on"
        confirmLabel="Delete Add-on"
        description={
          deleteAddonTarget
            ? (() => {
                const count = deleteAddonTarget.food_count ?? 0;
                const usageText =
                  count > 0
                    ? ` It is currently assigned to ${count} ${count === 1 ? "dish" : "dishes"} and will be removed from ${count === 1 ? "it" : "them"}.`
                    : "";
                return `Delete "${deleteAddonTarget.name}" from the Add-on Library?${usageText} Historical orders will still keep their itemized bill snapshot.`;
              })()
            : ""
        }
        isPending={deleteAddonMutation.isPending}
        onConfirm={() => {
          if (deleteAddonTarget) deleteAddonMutation.mutate(deleteAddonTarget.id);
        }}
      />
    </div>
  );
};
