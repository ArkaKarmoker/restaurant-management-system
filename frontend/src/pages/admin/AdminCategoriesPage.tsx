import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CornerDownRight, Edit2, Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { menuApi } from "../../api/services";
import {
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
  getCategoryIconOption,
  suggestCategoryIcon,
} from "../../components/CategoryIcon";
import { EmptyState } from "../../components/StateViews";
import { ADMIN_PRIMARY_ACTION_CLASS, AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { FormField, Input, Textarea } from "../../components/ui/FormControls";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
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
import { usePagination } from "../../hooks/usePagination";
import { useTableSort } from "../../hooks/useTableSort";
import type { Category, CategoryIconKey } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatDate, formatDateTime } from "../../utils/format";

const CATEGORY_CSV_COLUMNS: CsvColumn<Category>[] = [
  { header: "ID", value: (c) => c.id },
  { header: "Category Name", value: (c) => c.name },
  { header: "Parent Category", value: (c) => c.parent_name ?? "Main Category" },
  { header: "Slug", value: (c) => c.slug },
  { header: "Description", value: (c) => c.description },
  { header: "Available Dishes", value: (c) => c.available_food_count },
  { header: "Total Dishes", value: (c) => c.food_count },
  { header: "Icon Key", value: (c) => c.icon ?? "" },
  { header: "Created At", value: (c) => formatDateTime(c.created_at) },
];

const CATEGORY_SORT_ACCESSORS = {
  name: (c: Category) => c.name,
  description: (c: Category) => c.description ?? "",
  dishes: (c: Category) => c.food_count,
};

export const AdminCategoriesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [viewTarget, setViewTarget] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<CategoryIconKey>("utensils");
  const [hasManualIcon, setHasManualIcon] = useState(false);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["categories", search],
    queryFn: () => menuApi.getCategories(search.trim() || undefined),
  });

  const {
    sortedItems: sortedCategories,
    sortResetKey,
    getSortProps,
  } = useTableSort(categories, CATEGORY_SORT_ACCESSORS);

  const { paginatedItems: pagedCategories, paginationProps } = usePagination(sortedCategories, {
    resetDeps: [search, sortResetKey],
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? menuApi.updateCategory(editing.id, {
            name: name.trim(),
            description: description.trim(),
            icon,
            parent: parentId ? Number(parentId) : null,
          })
        : menuApi.createCategory({
            name: name.trim(),
            description: description.trim(),
            icon,
            ...(parentId ? { parent: Number(parentId) } : {}),
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["category-tree"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      toast.success(editing ? "Category updated" : "Category created");
      closeModal();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => menuApi.deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["category-tree"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      setDeleteTarget(null);
      toast.success("Category deleted");
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName("");
    setParentId("");
    setDescription("");
    setIcon("utensils");
    setHasManualIcon(false);
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setParentId(cat.parent ? String(cat.parent) : "");
    setDescription(cat.description);
    setIcon(getCategoryIconOption(cat.icon, cat.name).key);
    setHasManualIcon(true);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!editing && !hasManualIcon) {
      setIcon(suggestCategoryIcon(value));
    }
  };

  const selectedIconOption = getCategoryIconOption(icon);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Food Categories"
        description="Organize menu items across culinary sections"
        actions={
          <button type="button" onClick={openCreate} className={ADMIN_PRIMARY_ACTION_CLASS}>
            <Plus className="h-4 w-4" /> Add Category
          </button>
        }
      />

      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by category or description..."
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading categories"
          rows={5}
          columns={[
            { header: "Category Name", kind: "icon" },
            { header: "Description", kind: "text" },
            { header: "Dishes", kind: "pill", align: "center" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : categories.length === 0 ? (
        <EmptyState
          title="No categories found"
          description="Create your first food category to start organizing menu dishes."
        />
      ) : (
        <TableContainer
          footer={
            <TablePagination
              {...paginationProps}
              onExportCsv={() =>
                downloadTableCsv({
                  filename: "saffron-lounge-categories.csv",
                  columns: CATEGORY_CSV_COLUMNS,
                  rows: sortedCategories,
                })
              }
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead {...getSortProps("name")}>Category Name</TableHead>
                <TableHead {...getSortProps("description")}>Description</TableHead>
                <TableHead className="text-center" {...getSortProps("dishes")}>
                  Dishes
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedCategories.map((cat) => (
                <TableRow key={cat.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-600/15">
                        <CategoryIcon icon={cat.icon} name={cat.name} className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-slate-900">{cat.name}</p>
                          {cat.parent_name ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              <CornerDownRight className="h-2.5 w-2.5 text-slate-400" />
                              {cat.parent_name}
                            </span>
                          ) : (cat.subcategories_count ?? 0) > 0 ? (
                            <span className="inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">
                              {cat.subcategories_count} sub
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-400">/{cat.slug}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-600 max-w-md">
                    {cat.description || <span className="text-slate-400 italic">No description</span>}
                  </TableCell>
                  <TableCell className="text-center">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                      {cat.available_food_count} / {cat.food_count} active
                    </span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <RowActionButton
                        label="View"
                        ariaLabel={`View ${cat.name}`}
                        onClick={() => setViewTarget(cat)}
                      >
                        <Eye className="h-4 w-4" />
                      </RowActionButton>
                      <RowActionButton
                        label="Edit"
                        ariaLabel={`Edit ${cat.name}`}
                        onClick={() => openEdit(cat)}
                      >
                        <Edit2 className="h-4 w-4" />
                      </RowActionButton>
                      <RowActionButton
                        label="Delete"
                        ariaLabel={`Delete ${cat.name}`}
                        variant="danger"
                        onClick={() => setDeleteTarget(cat)}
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

      <Modal
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open) closeModal();
          else setModalOpen(true);
        }}
        title={editing ? "Update Category" : "Create New Category"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Category Name" required>
              <Input
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Pizza, Desserts, Drinks"
              />
            </FormField>

            <FormField label="Parent Category (Optional)">
              <SelectDropdown
                value={parentId}
                onValueChange={setParentId}
                ariaLabel="Parent category"
                className="w-full h-[42px]"
                options={[
                  { value: "", label: "None (Main Category)" },
                  ...categories
                    .filter((c) => !c.parent && (!editing || c.id !== editing.id))
                    .map((c) => ({
                      value: String(c.id),
                      label: c.name,
                    })),
                ]}
              />
            </FormField>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold uppercase text-slate-600">
                Category Icon
              </label>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/20">
                <selectedIconOption.Component className="h-3.5 w-3.5" />
                {selectedIconOption.label}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Choose category icon"
              className="grid grid-cols-3 sm:grid-cols-5 gap-2"
            >
              {CATEGORY_ICON_OPTIONS.map((opt) => {
                const isSelected = icon === opt.key;
                const IconComp = opt.Component;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={opt.label}
                    title={opt.label}
                    onClick={() => {
                      setIcon(opt.key);
                      setHasManualIcon(true);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                      isSelected
                        ? "border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20 shadow-sm"
                        : "border-slate-200 bg-slate-50/70 text-slate-600 hover:border-brand-300 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    <IconComp className="h-5 w-5 shrink-0" />
                    <span className="text-[11px] font-semibold leading-tight truncate w-full">
                      {opt.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <FormField label="Description">
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description shown on menu..."
            />
          </FormField>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? "Saving..." : "Save Category"}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Category Details Modal */}
      <Modal
        open={Boolean(viewTarget)}
        onOpenChange={(open) => !open && setViewTarget(null)}
        title="Category Details"
        description={viewTarget ? `Menu classification overview for ${viewTarget.name}` : undefined}
        maxWidthClassName="max-w-lg"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-600/15">
                  <CategoryIcon icon={viewTarget.icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-slate-900 truncate">{viewTarget.name}</p>
                  <p className="text-xs font-medium text-slate-500 truncate">/{viewTarget.slug}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 shrink-0">
                <CategoryIcon icon={viewTarget.icon} className="h-3.5 w-3.5 text-brand-600" />
                {getCategoryIconOption(viewTarget.icon).label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Total Dishes
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                  {viewTarget.food_count}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Active Items
                </p>
                <p className="mt-1 text-lg font-extrabold text-emerald-700 tabular-nums">
                  {viewTarget.available_food_count}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Created
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {formatDate(viewTarget.created_at)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Description
              </p>
              <p className="text-slate-800 leading-relaxed whitespace-pre-line">
                {viewTarget.description || (
                  <span className="text-slate-400 italic">No description provided.</span>
                )}
              </p>
              <p className="pt-1 text-xs text-slate-400">
                Last updated: {formatDateTime(viewTarget.updated_at)}
              </p>
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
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
                <Edit2 className="h-4 w-4" /> Edit Category
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Category"
        description={
          deleteTarget
            ? `Delete category "${deleteTarget.name}" and its dishes? This action cannot be undone.`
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
