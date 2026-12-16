import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Edit2, ExternalLink, Eye, EyeOff, ImagePlus, Plus, Star, Trash2 } from "lucide-react";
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
import { ConfirmDialog } from "../../components/ui/Modal";
import { RichTextEditor } from "../../components/ui/RichTextEditor";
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
import type { FoodItem } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatCurrency, formatDateTime, formatDecimal } from "../../utils/format";
import { sanitizeRichTextHtml, stripHtmlTags } from "../../utils/richText";

const FOOD_CSV_COLUMNS: CsvColumn<FoodItem>[] = [
  { header: "ID", value: (f) => f.id },
  { header: "Dish Name", value: (f) => f.name },
  { header: "Category", value: (f) => f.category_name },
  { header: "Description", value: (f) => stripHtmlTags(f.description) },
  { header: "Price ($)", value: (f) => formatDecimal(f.price) },
  { header: "Prep Time (mins)", value: (f) => f.preparation_time },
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
    preparation_time: "15",
    is_available: true,
    is_featured: false,
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => menuApi.getCategories(),
  });

  const { data: foods = [], isLoading } = useQuery({
    queryKey: ["admin-foods", { search, categoryFilter, availFilter }],
    queryFn: () =>
      menuApi.getFoods({
        search: search.trim() || undefined,
        category: categoryFilter || undefined,
        is_available: availFilter === "" ? undefined : availFilter === "true",
      }),
  });

  const {
    sortedItems: sortedFoods,
    sortResetKey,
    getSortProps,
  } = useTableSort(foods, FOOD_SORT_ACCESSORS);

  const { paginatedItems: pagedFoods, paginationProps } = usePagination(sortedFoods, {
    resetDeps: [search, categoryFilter, availFilter, sortResetKey],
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
      fd.append("preparation_time", form.preparation_time || "15");
      fd.append("is_available", String(form.is_available));
      fd.append("is_featured", String(form.is_featured));
      if (imageFile) {
        fd.append("image", imageFile);
      }
      return editing ? menuApi.updateFood(editing.id, fd) : menuApi.createFood(fd);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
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
      preparation_time: "15",
      is_available: true,
      is_featured: false,
    });
    setImageFile(null);
    setPreviewUrl(null);
    setModalOpen(true);
  };

  const openEdit = (food: FoodItem) => {
    setEditing(food);
    setForm({
      name: food.name,
      description: food.description,
      category: String(food.category),
      price: food.price,
      preparation_time: String(food.preparation_time),
      is_available: food.is_available,
      is_featured: food.is_featured,
    });
    setImageFile(null);
    setPreviewUrl(resolveMediaUrl(food.image));
    setModalOpen(true);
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
          <button type="button" onClick={openCreate} className={ADMIN_PRIMARY_ACTION_CLASS}>
            <Plus className="h-4 w-4" /> Add Food Item
          </button>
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
                    <TableCell className="font-extrabold text-slate-900">
                      {formatCurrency(food.price)}
                    </TableCell>
                    <TableCell>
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
                    </TableCell>
                    <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="xs"
                        aria-label={`View ${food.name}`}
                        onClick={() => setViewTarget(food)}
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        aria-label={`Edit ${food.name}`}
                        onClick={() => openEdit(food)}
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        variant="dangerSoft"
                        size="xs"
                        aria-label={`Delete ${food.name}`}
                        onClick={() => setDeleteTarget(food)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Category" required>
              <SelectDropdown
                value={form.category}
                onValueChange={(val) => setForm({ ...form, category: val })}
                placeholder="Select..."
                ariaLabel="Food category"
                className="w-full"
                options={categories.map((c) => ({
                  value: String(c.id),
                  label: c.name,
                }))}
              />
            </FormField>
            <FormField label="Price ($)" required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="h-[42px]"
              />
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
                <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(viewTarget.price)}
                </p>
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
    </div>
  );
};
