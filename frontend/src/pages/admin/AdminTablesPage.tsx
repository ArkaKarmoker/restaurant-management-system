import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Armchair, Edit2, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { tablesApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { TableStatusBadge } from "../../components/StatusBadge";
import { ADMIN_PRIMARY_ACTION_CLASS, AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { FormField, Input } from "../../components/ui/FormControls";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { AdminTablesSkeleton } from "../../components/ui/Skeleton";
import { StatCard } from "../../components/ui/StatCard";
import { TableToolbar } from "../../components/ui/TableToolbar";
import { SelectDropdown } from "../../components/ui/select";
import { useAuth } from "../../context/AuthContext";
import type { RestaurantTable, TableStatus } from "../../types";

const TABLE_STATUSES: TableStatus[] = ["Available", "Reserved", "Occupied"];

export const AdminTablesPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TableStatus | "">("");
  const [zoneFilter, setZoneFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RestaurantTable | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RestaurantTable | null>(null);
  const [form, setForm] = useState<{
    table_number: string;
    seating_capacity: number;
    status: TableStatus;
    location: string;
  }>({
    table_number: "",
    seating_capacity: 4,
    status: "Available",
    location: "Main Dining",
  });

  const { data: tables = [], isLoading } = useQuery({
    queryKey: ["tables"],
    queryFn: () => tablesApi.getTables(),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? tablesApi.updateTable(editing.id, form)
        : tablesApi.createTable(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success(editing ? "Table updated" : "Table added");
      setModalOpen(false);
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: TableStatus }) =>
      tablesApi.updateTableStatus(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      toast.success(`Table ${updated.table_number} set to ${updated.status}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => tablesApi.deleteTable(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tables"] });
      setDeleteTarget(null);
      toast.success("Table deleted");
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      table_number: "",
      seating_capacity: 4,
      status: "Available",
      location: "Main Dining",
    });
    setModalOpen(true);
  };

  const openEdit = (tbl: RestaurantTable) => {
    setEditing(tbl);
    setForm({
      table_number: tbl.table_number,
      seating_capacity: tbl.seating_capacity,
      status: tbl.status,
      location: tbl.location,
    });
    setModalOpen(true);
  };

  const counts = {
    Available: tables.filter((t) => t.status === "Available").length,
    Reserved: tables.filter((t) => t.status === "Reserved").length,
    Occupied: tables.filter((t) => t.status === "Occupied").length,
  };

  const zoneOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const tbl of tables) {
      const loc = tbl.location?.trim();
      if (loc) unique.add(loc);
    }
    if (zoneFilter) unique.add(zoneFilter);
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [tables, zoneFilter]);

  const filteredTables = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tables.filter((tbl) => {
      if (statusFilter && tbl.status !== statusFilter) return false;
      if (zoneFilter && tbl.location.trim() !== zoneFilter) return false;
      if (query) {
        const haystack =
          `${tbl.table_number} ${tbl.location} ${tbl.status} ${tbl.seating_capacity} guests`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [tables, search, statusFilter, zoneFilter]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Restaurant Table Management"
        description="Monitor floor seating capacity and switch table occupancy in one click"
        actions={
          isAdmin ? (
            <button type="button" onClick={openCreate} className={ADMIN_PRIMARY_ACTION_CLASS}>
              <Plus className="h-4 w-4" /> Add Table
            </button>
          ) : undefined
        }
      />

      {/* Floor Status Counters */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard
          label="Available"
          value={counts.Available}
          tone="emerald"
          compact
          isLoading={isLoading}
        />
        <StatCard
          label="Reserved"
          value={counts.Reserved}
          tone="amber"
          compact
          isLoading={isLoading}
        />
        <StatCard
          label="Occupied"
          value={counts.Occupied}
          tone="rose"
          compact
          isLoading={isLoading}
        />
      </div>

      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by table, zone, or guests..."
        filters={[
          {
            id: "table-status",
            value: statusFilter,
            onValueChange: (val) => setStatusFilter(val as TableStatus | ""),
            ariaLabel: "Filter by table status",
            className: "min-w-[155px]",
            options: [
              { value: "", label: "All Statuses" },
              ...TABLE_STATUSES.map((st) => ({ value: st, label: st })),
            ],
          },
          {
            id: "table-zone",
            value: zoneFilter,
            onValueChange: setZoneFilter,
            ariaLabel: "Filter by floor zone",
            className: "min-w-[160px]",
            options: [
              { value: "", label: "All Zones" },
              ...zoneOptions.map((zone) => ({ value: zone, label: zone })),
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTablesSkeleton count={8} />
      ) : tables.length === 0 ? (
        <EmptyState
          title="No tables configured"
          description="Add dining tables to track seating capacity and occupancy."
        />
      ) : filteredTables.length === 0 ? (
        <EmptyState
          title="No matching tables"
          description="Try adjusting your search query or floor filters."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredTables.map((tbl) => (
            <div
              key={tbl.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Armchair className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        {tbl.table_number}
                      </h3>
                      <p className="text-xs text-slate-500">{tbl.location}</p>
                    </div>
                  </div>
                  <TableStatusBadge status={tbl.status} />
                </div>

                <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  Capacity: {tbl.seating_capacity} Guests
                </p>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {TABLE_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={tbl.status === st || statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ id: tbl.id, status: st })}
                      className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                        tbl.status === st
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {isAdmin && (
                  <div className="flex items-center justify-center gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(tbl)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
                    >
                      <Edit2 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tbl)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? "Edit Table" : "Add Restaurant Table"}
        maxWidthClassName="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Table Number" required>
              <Input
                required
                value={form.table_number}
                onChange={(e) => setForm({ ...form, table_number: e.target.value })}
                placeholder="e.g. T-09"
              />
            </FormField>
            <FormField label="Seating Capacity" required>
              <Input
                type="number"
                min={1}
                required
                value={form.seating_capacity}
                onChange={(e) =>
                  setForm({ ...form, seating_capacity: Number(e.target.value) })
                }
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Zone / Location">
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Main Dining, Patio..."
              />
            </FormField>
            <FormField label="Initial Status">
              <SelectDropdown
                value={form.status}
                onValueChange={(val) => setForm({ ...form, status: val as TableStatus })}
                ariaLabel="Initial table status"
                className="w-full"
                options={TABLE_STATUSES.map((st) => ({ value: st, label: st }))}
              />
            </FormField>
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
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700"
            >
              Save Table
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Restaurant Table"
        description={
          deleteTarget
            ? `Delete Table ${deleteTarget.table_number}? Active or upcoming dining reservations on this table will lose their reference.`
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
