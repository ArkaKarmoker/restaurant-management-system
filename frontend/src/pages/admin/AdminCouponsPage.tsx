import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, Plus, TicketPercent, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { couponsApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { ADMIN_PRIMARY_ACTION_CLASS, AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { FormField, Input } from "../../components/ui/FormControls";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { RowActionButton } from "../../components/ui/RowActionButton";
import { SelectDropdown } from "../../components/ui/select";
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
import type { Coupon, DiscountType } from "../../types";
import { formatCurrency } from "../../utils/format";

export const AdminCouponsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);

  const [form, setForm] = useState({
    code: "",
    description: "",
    discount_type: "PERCENTAGE" as DiscountType,
    discount_value: "10.00",
    min_order_amount: "0.00",
    max_discount_amount: "",
    usage_limit: "",
    is_active: true,
  });

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ["coupons", { search, statusFilter }],
    queryFn: () =>
      couponsApi.getCoupons({
        search: search.trim() || undefined,
        is_active: statusFilter === "" ? undefined : statusFilter === "true",
      }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: "",
      description: "",
      discount_type: "PERCENTAGE",
      discount_value: "10.00",
      min_order_amount: "15.00",
      max_discount_amount: "",
      usage_limit: "",
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (coupon: Coupon) => {
    setEditing(coupon);
    setForm({
      code: coupon.code,
      description: coupon.description,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      min_order_amount: coupon.min_order_amount,
      max_discount_amount: coupon.max_discount_amount ?? "",
      usage_limit: coupon.usage_limit !== null ? String(coupon.usage_limit) : "",
      is_active: coupon.is_active,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim(),
        discount_type: form.discount_type,
        discount_value: form.discount_value,
        min_order_amount: form.min_order_amount || "0.00",
        max_discount_amount:
          form.max_discount_amount.trim() === "" ? null : form.max_discount_amount,
        usage_limit: form.usage_limit.trim() === "" ? null : Number(form.usage_limit),
        is_active: form.is_active,
      };
      return editing
        ? couponsApi.updateCoupon(editing.id, payload)
        : couponsApi.createCoupon(payload);
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
      setModalOpen(false);
      toast.success(
        editing ? `Coupon ${saved.code} updated.` : `Coupon ${saved.code} created.`
      );
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (coupon: Coupon) =>
      couponsApi.updateCoupon(coupon.id, { is_active: !coupon.is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => couponsApi.deleteCoupon(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
      setDeleteTarget(null);
      toast.success("Promo coupon deleted.");
    },
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Promo Codes & Coupons"
        description="Create percentage or flat discount codes with minimum spend, discount caps, and usage limits"
        actions={
          <button type="button" onClick={openCreate} className={ADMIN_PRIMARY_ACTION_CLASS}>
            <Plus className="h-4 w-4" /> Create Coupon
          </button>
        }
      />

      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by coupon code or description..."
        filters={[
          {
            id: "status",
            value: statusFilter,
            onValueChange: setStatusFilter,
            ariaLabel: "Filter coupon status",
            options: [
              { value: "", label: "All Statuses" },
              { value: "true", label: "Active Only" },
              { value: "false", label: "Paused Only" },
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading promo coupons"
          rows={4}
          columns={[
            { header: "Code", kind: "text" },
            { header: "Discount", kind: "pill" },
            { header: "Min Order", kind: "text" },
            { header: "Usage", kind: "text" },
            { header: "Status", kind: "pill" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : coupons.length === 0 ? (
        <EmptyState
          title="No promo codes found"
          description="Create promotional codes like WELCOME10 or EID15 for online checkout and counter POS."
        />
      ) : (
        <TableContainer>
          <Table>
            <TableHeader>
              <tr>
                <TableHead>CODE</TableHead>
                <TableHead>DISCOUNT</TableHead>
                <TableHead>MIN ORDER</TableHead>
                <TableHead>USAGE</TableHead>
                <TableHead>STATUS</TableHead>
                <TableHead className="text-right">ACTIONS</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {coupons.map((coupon) => (
                <TableRow key={coupon.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                        <TicketPercent className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-mono text-sm font-extrabold text-slate-900">
                          {coupon.code}
                        </p>
                        {coupon.description && (
                          <p className="text-xs text-slate-500 line-clamp-1 max-w-xs">
                            {coupon.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-extrabold text-slate-900">
                    {coupon.discount_type === "PERCENTAGE"
                      ? `${Number(coupon.discount_value)}% OFF`
                      : `${formatCurrency(coupon.discount_value)} OFF`}
                    {coupon.max_discount_amount && (
                      <span className="block text-[11px] font-medium text-slate-500">
                        Cap: {formatCurrency(coupon.max_discount_amount)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-slate-700 font-semibold">
                    {formatCurrency(coupon.min_order_amount)}
                  </TableCell>
                  <TableCell className="text-slate-700 font-semibold tabular-nums">
                    {coupon.used_count}
                    {coupon.usage_limit !== null ? ` / ${coupon.usage_limit}` : " (Unlimited)"}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => toggleActiveMutation.mutate(coupon)}
                      className={`h-8 rounded-lg px-3 text-xs font-bold ring-1 ring-inset transition ${
                        coupon.is_active
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 hover:bg-emerald-100"
                          : "bg-slate-100 text-slate-600 ring-slate-500/20 hover:bg-slate-200"
                      }`}
                    >
                      {coupon.is_active ? "Active" : "Paused"}
                    </button>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <RowActionButton
                        label="Edit"
                        ariaLabel={`Edit ${coupon.code}`}
                        onClick={() => openEdit(coupon)}
                      >
                        <Edit2 className="h-4 w-4" />
                      </RowActionButton>
                      <RowActionButton
                        label="Delete"
                        ariaLabel={`Delete ${coupon.code}`}
                        variant="danger"
                        onClick={() => setDeleteTarget(coupon)}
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
        onOpenChange={setModalOpen}
        title={editing ? `Edit Coupon ${editing.code}` : "Create Promo Coupon"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Coupon Code" required>
              <Input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="e.g. WELCOME10"
                className="font-mono uppercase"
              />
            </FormField>
            <FormField label="Discount Type">
              <SelectDropdown
                value={form.discount_type}
                ariaLabel="Discount type"
                onValueChange={(val) =>
                  setForm({ ...form, discount_type: val as DiscountType })
                }
                options={[
                  { value: "PERCENTAGE", label: "Percentage (%)" },
                  { value: "FIXED", label: "Fixed Amount" },
                ]}
              />
            </FormField>
          </div>

          <FormField label="Short Description">
            <Input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g. 10% off on orders above 15.00"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField
              label={form.discount_type === "PERCENTAGE" ? "Discount (%)" : "Discount Amount"}
              required
            >
              <Input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.discount_value}
                onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
              />
            </FormField>
            <FormField label="Minimum Order">
              <Input
                type="number"
                step="0.01"
                min="0"
                value={form.min_order_amount}
                onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
              />
            </FormField>
            <FormField label="Max Discount Cap">
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={form.max_discount_amount}
                onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })}
                placeholder="Optional"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <FormField label="Total Usage Limit">
              <Input
                type="number"
                min="1"
                value={form.usage_limit}
                onChange={(e) => setForm({ ...form, usage_limit: e.target.value })}
                placeholder="Leave blank for unlimited"
              />
            </FormField>
            <label className="flex h-[42px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="h-4 w-4 rounded text-brand-600"
              />
              Coupon is Active
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? "Saving..." : "Save Coupon"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Promo Coupon"
        description={
          deleteTarget
            ? `Delete coupon "${deleteTarget.code}"? Past orders using this code will keep their discount snapshot.`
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
