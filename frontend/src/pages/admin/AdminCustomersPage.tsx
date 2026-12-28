import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Check,
  Copy,
  Edit2,
  Eye,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { extractApiError } from "../../api/client";
import { adminApi } from "../../api/services";
import { EmptyState } from "../../components/StateViews";
import { RoleBadge } from "../../components/StatusBadge";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { BulkActionBar } from "../../components/ui/BulkActionBar";
import { Checkbox } from "../../components/ui/Checkbox";
import { FormField, Input, Textarea } from "../../components/ui/FormControls";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { PasswordInput } from "../../components/ui/PasswordInput";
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
import { useAuth } from "../../context/AuthContext";
import { usePagination } from "../../hooks/usePagination";
import { useRowSelection } from "../../hooks/useRowSelection";
import { useTableSort } from "../../hooks/useTableSort";
import type { User, UserRole } from "../../types";
import { downloadTableCsv, type CsvColumn } from "../../utils/csv";
import { formatCurrency, formatDate, formatDateTime, formatDecimal } from "../../utils/format";

function getUserDisplayName(user: Pick<User, "first_name" | "last_name" | "username">): string {
  return user.first_name || user.last_name
    ? `${user.first_name} ${user.last_name}`.trim()
    : user.username;
}

function generateStrongPassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$!%&*";
  const all = upper + lower + digits + symbols;

  const pick = (charset: string) => {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return charset[buf[0] % charset.length];
    }
    return charset[Math.floor(Math.random() * charset.length)];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

const CUSTOMER_CSV_COLUMNS: CsvColumn<User>[] = [
  { header: "ID", value: (u) => u.id },
  {
    header: "Full Name",
    value: (u) =>
      u.first_name || u.last_name ? `${u.first_name} ${u.last_name}`.trim() : u.username,
  },
  { header: "Username", value: (u) => u.username },
  { header: "Email", value: (u) => u.email },
  { header: "Phone", value: (u) => u.phone },
  { header: "Address", value: (u) => u.address },
  { header: "Role", value: (u) => u.role },
  { header: "Status", value: (u) => (u.is_active ? "Active" : "Disabled") },
  { header: "Orders Count", value: (u) => u.orders_count ?? 0 },
  { header: "Valid Spend ($)", value: (u) => formatDecimal(u.total_spent ?? 0) },
  { header: "Date Joined", value: (u) => formatDateTime(u.date_joined) },
];

const CUSTOMER_SORT_ACCESSORS = {
  user: (u: User) =>
    u.first_name || u.last_name ? `${u.first_name} ${u.last_name}`.trim() : u.username,
  contact: (u: User) => u.email,
  orders: (u: User) => u.orders_count ?? 0,
  spend: (u: User) => Number(u.total_spent ?? 0),
  role: (u: User) => u.role,
  status: (u: User) => (u.is_active ? "Active" : "Disabled"),
};

export const AdminCustomersPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [viewTarget, setViewTarget] = useState<User | null>(null);
  const [editTarget, setEditTarget] = useState<User | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<User | null>(null);
  const [passwordForm, setPasswordForm] = useState<{
    new_password: string;
    confirm_password: string;
  }>({
    new_password: "",
    confirm_password: "",
  });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [bulkDisableOpen, setBulkDisableOpen] = useState(false);
  const [editForm, setEditForm] = useState<{
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    address: string;
    role: UserRole;
    is_active: boolean;
  }>({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    role: "CUSTOMER",
    is_active: true,
  });

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["customers", { roleFilter, search }],
    queryFn: () =>
      adminApi.getCustomers({
        role: roleFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const {
    sortedItems: sortedUsers,
    sortResetKey,
    getSortProps,
  } = useTableSort(users, CUSTOMER_SORT_ACCESSORS);

  const { paginatedItems: pagedUsers, paginationProps } = usePagination(sortedUsers, {
    resetDeps: [roleFilter, search, sortResetKey],
  });

  // Never allow bulk selection of the logged-in administrator's own row.
  const selectableUsers = sortedUsers.filter((u) => currentUser?.id !== u.id);
  const selection = useRowSelection(selectableUsers, (u) => u.id);
  const pageIds = pagedUsers.filter((u) => currentUser?.id !== u.id).map((u) => u.id);
  const pageSelectionState = selection.getPageState(pageIds);

  const bulkStatusMutation = useMutation({
    mutationFn: ({ ids, isActive }: { ids: number[]; isActive: boolean }) =>
      adminApi.bulkUpdateCustomerStatus(ids, isActive),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      setBulkDisableOpen(false);
      selection.clear();
      toast.success(
        `${result.updated} account${result.updated === 1 ? "" : "s"} ${
          result.is_active ? "activated" : "disabled"
        }`
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<User> }) =>
      adminApi.updateCustomer(id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      if (viewTarget?.id === updated.id) {
        setViewTarget(updated);
      }
      if (editTarget?.id === updated.id) {
        setEditTarget(null);
      }
      toast.success("Account updated");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.deleteCustomer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      setDeleteTarget(null);
      toast.success("Account deleted");
    },
  });

  const setPasswordMutation = useMutation({
    mutationFn: ({
      id,
      new_password,
      confirm_password,
    }: {
      id: number;
      new_password: string;
      confirm_password: string;
    }) => adminApi.setCustomerPassword(id, { new_password, confirm_password }),
    onSuccess: (result) => {
      setPasswordTarget(null);
      setPasswordForm({ new_password: "", confirm_password: "" });
      setPasswordError(null);
      setCopiedPassword(false);
      toast.success(
        result.sessions_revoked > 0
          ? `Password updated for @${result.username} (${result.sessions_revoked} active session${
              result.sessions_revoked === 1 ? "" : "s"
            } revoked)`
          : `Password updated for @${result.username}`
      );
    },
    onError: (err) => {
      setPasswordError(extractApiError(err, "Unable to update user password."));
    },
  });

  const openEdit = (u: User) => {
    setEditTarget(u);
    setEditForm({
      first_name: u.first_name || "",
      last_name: u.last_name || "",
      email: u.email || "",
      phone: u.phone || "",
      address: u.address || "",
      role: u.role,
      is_active: u.is_active,
    });
  };

  const openPasswordModal = (u: User) => {
    setPasswordTarget(u);
    setPasswordForm({ new_password: "", confirm_password: "" });
    setPasswordError(null);
    setCopiedPassword(false);
  };

  const handleGeneratePassword = () => {
    const generated = generateStrongPassword(12);
    setPasswordForm({ new_password: generated, confirm_password: generated });
    setPasswordError(null);
    setCopiedPassword(false);
  };

  const handleCopyPassword = async () => {
    if (!passwordForm.new_password) return;
    try {
      await navigator.clipboard.writeText(passwordForm.new_password);
      setCopiedPassword(true);
      toast.success("Password copied to clipboard");
      window.setTimeout(() => setCopiedPassword(false), 2000);
    } catch {
      toast.error("Could not copy password to clipboard");
    }
  };

  const passwordHasMinLength = passwordForm.new_password.length >= 8;
  const passwordNotAllNumeric =
    passwordForm.new_password.length > 0 && !/^\d+$/.test(passwordForm.new_password);
  const passwordsMatch =
    passwordForm.new_password.length > 0 &&
    passwordForm.new_password === passwordForm.confirm_password;
  const passwordMismatch =
    passwordForm.confirm_password.length > 0 &&
    passwordForm.new_password !== passwordForm.confirm_password;
  const canSubmitPassword =
    passwordHasMinLength && passwordNotAllNumeric && passwordsMatch && !setPasswordMutation.isPending;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Users Directory"
        description="Manage admins, staff, and customer accounts, order activity, and role permissions"
      />

      <TableToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, email, or phone..."
        filters={[
          {
            id: "role",
            value: roleFilter,
            onValueChange: setRoleFilter,
            ariaLabel: "Filter by role",
            className: "min-w-[170px]",
            options: [
              { value: "", label: "All Roles" },
              { value: "CUSTOMER", label: "Customers" },
              { value: "STAFF", label: "Staff" },
              { value: "ADMIN", label: "Administrators" },
            ],
          },
        ]}
      />

      {isLoading ? (
        <AdminTableSkeleton
          label="Loading user directory"
          columns={[
            { header: "", kind: "checkbox" },
            { header: "User", kind: "stack" },
            { header: "Contact", kind: "stack" },
            { header: "Orders", kind: "text", align: "center" },
            { header: "Valid Spend", kind: "text", align: "right" },
            { header: "Role", kind: "pill" },
            { header: "Status", kind: "pill", align: "center" },
            { header: "Actions", kind: "action", align: "right" },
          ]}
        />
      ) : users.length === 0 ? (
        <EmptyState title="No users found" description="Try clearing your search filters." />
      ) : (
        <TableContainer
          header={
            <BulkActionBar
              noun="account"
              selectedCount={selection.selectedCount}
              totalCount={selection.totalCount}
              pageSelectedAll={pageSelectionState === "all"}
              onSelectAll={selection.selectAll}
              onClear={selection.clear}
              actions={
                <>
                  <Button
                    variant="successSoft"
                    size="xs"
                    disabled={bulkStatusMutation.isPending}
                    onClick={() =>
                      bulkStatusMutation.mutate({
                        ids: selection.selectedIds as number[],
                        isActive: true,
                      })
                    }
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> Activate Selected
                  </Button>
                  <Button
                    variant="dangerSoft"
                    size="xs"
                    disabled={bulkStatusMutation.isPending}
                    onClick={() => setBulkDisableOpen(true)}
                  >
                    <UserX className="h-3.5 w-3.5" aria-hidden="true" /> Disable Selected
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
                  filename: "saffron-lounge-users.csv",
                  columns: CUSTOMER_CSV_COLUMNS,
                  rows: sortedUsers,
                })
              }
            />
          }
        >
          <Table className="[&_th]:px-1.5 [&_td]:px-1.5 [&_th:first-child]:pl-3 [&_td:first-child]:pl-3 [&_th:last-child]:pr-3 [&_td:last-child]:pr-3">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-9">
                  <Checkbox
                    aria-label={
                      pageSelectionState === "all"
                        ? "Deselect all accounts on this page"
                        : "Select all accounts on this page"
                    }
                    checked={pageSelectionState === "all"}
                    indeterminate={pageSelectionState === "some"}
                    disabled={pageIds.length === 0}
                    onChange={() => selection.togglePage(pageIds)}
                  />
                </TableHead>
                <TableHead {...getSortProps("user")}>User</TableHead>
                <TableHead {...getSortProps("contact")}>Contact</TableHead>
                <TableHead className="text-center" {...getSortProps("orders")}>
                  Orders
                </TableHead>
                <TableHead className="text-right" {...getSortProps("spend")}>
                  Valid Spend
                </TableHead>
                <TableHead {...getSortProps("role")}>Role</TableHead>
                <TableHead className="text-center" {...getSortProps("status")}>
                  Status
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedUsers.map((u) => {
                const isSelf = currentUser?.id === u.id;
                const displayName = getUserDisplayName(u);
                const rowSelected = !isSelf && selection.isSelected(u.id);
                return (
                  <TableRow
                    key={u.id}
                    data-state={rowSelected ? "selected" : undefined}
                    className={rowSelected ? "bg-brand-50/50 hover:bg-brand-50/70" : undefined}
                  >
                    <TableCell className="w-9">
                      <Checkbox
                        aria-label={`Select ${displayName}`}
                        checked={rowSelected}
                        disabled={isSelf}
                        title={isSelf ? "You cannot bulk modify your own account" : undefined}
                        onChange={(e) =>
                          selection.toggle(u.id, {
                            shiftKey: Boolean((e.nativeEvent as MouseEvent).shiftKey),
                            orderedIds: pageIds,
                          })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <p className="font-bold text-slate-900 truncate max-w-[120px]" title={displayName}>
                        {displayName}
                        {isSelf && (
                          <span className="ml-1.5 text-xs font-semibold text-brand-600">(You)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500 truncate max-w-[120px]">@{u.username}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs sm:text-sm text-slate-700 truncate max-w-[116px]" title={u.email}>
                        {u.email}
                      </p>
                      {u.phone && (
                        <p className="text-xs text-slate-500 truncate max-w-[116px]">{u.phone}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-bold text-slate-800 whitespace-nowrap">
                      {u.orders_count ?? 0}
                    </TableCell>
                    <TableCell className="text-right font-extrabold text-emerald-700 whitespace-nowrap">
                      {formatCurrency(u.total_spent ?? 0)}
                    </TableCell>
                    <TableCell>
                      {isSelf ? (
                        <RoleBadge role={u.role} />
                      ) : (
                        <SelectDropdown
                          value={u.role}
                          onValueChange={(val) =>
                            updateMutation.mutate({
                              id: u.id,
                              payload: { role: val as UserRole },
                            })
                          }
                          ariaLabel={`Role for ${u.username}`}
                          size="sm"
                          className="w-[120px] !text-[11px]"
                          options={[
                            { value: "CUSTOMER", label: "CUSTOMER" },
                            { value: "STAFF", label: "STAFF" },
                            { value: "ADMIN", label: "ADMIN" },
                          ]}
                        />
                      )}
                    </TableCell>
                    <TableCell className="text-center whitespace-nowrap">
                      <Button
                        variant={u.is_active ? "successSoft" : "dangerSoft"}
                        size="xs"
                        className="disabled:opacity-40"
                        disabled={isSelf || updateMutation.isPending}
                        onClick={() =>
                          updateMutation.mutate({
                            id: u.id,
                            payload: { is_active: !u.is_active },
                          })
                        }
                      >
                        {u.is_active ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" /> Active
                          </>
                        ) : (
                          <>
                            <UserX className="h-3.5 w-3.5" /> Disabled
                          </>
                        )}
                      </Button>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <RowActionButton
                          label="View"
                          ariaLabel={`View ${displayName}`}
                          onClick={() => setViewTarget(u)}
                        >
                          <Eye className="h-4 w-4" />
                        </RowActionButton>
                        <RowActionButton
                          label="Edit"
                          ariaLabel={`Edit ${displayName}`}
                          onClick={() => openEdit(u)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </RowActionButton>
                        <RowActionButton
                          label="Change Password"
                          ariaLabel={`Change password for ${displayName}`}
                          onClick={() => openPasswordModal(u)}
                        >
                          <KeyRound className="h-4 w-4" />
                        </RowActionButton>
                        <RowActionButton
                          label={isSelf ? "You cannot delete your own account" : "Delete"}
                          ariaLabel={`Delete ${displayName}`}
                          variant="danger"
                          disabled={isSelf || deleteMutation.isPending}
                          onClick={() => setDeleteTarget(u)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </RowActionButton>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* View Account Details Modal */}
      <Modal
        open={Boolean(viewTarget)}
        onOpenChange={(open) => !open && setViewTarget(null)}
        title="Account Details"
        description={viewTarget ? `Member profile & activity for @${viewTarget.username}` : undefined}
        maxWidthClassName="max-w-lg"
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-slate-900 truncate">
                  {getUserDisplayName(viewTarget)}
                  {currentUser?.id === viewTarget.id && (
                    <span className="ml-2 text-xs font-semibold text-brand-600">(You)</span>
                  )}
                </p>
                <p className="text-xs text-slate-500">@{viewTarget.username}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <RoleBadge role={viewTarget.role} />
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                    viewTarget.is_active
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                      : "bg-rose-50 text-rose-700 ring-rose-600/20"
                  }`}
                >
                  {viewTarget.is_active ? "Active" : "Disabled"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Orders
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                  {viewTarget.orders_count ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Valid Spend
                </p>
                <p className="mt-1 text-lg font-extrabold text-emerald-700 tabular-nums">
                  {formatCurrency(viewTarget.total_spent ?? 0)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Joined
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  {formatDate(viewTarget.date_joined)}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Email Address</p>
                  <p className="font-medium text-slate-900">{viewTarget.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Phone Number</p>
                  <p className="font-medium text-slate-900">
                    {viewTarget.phone || <span className="text-slate-400 italic">Not provided</span>}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Delivery Address</p>
                  <p className="font-medium text-slate-900 whitespace-pre-line">
                    {viewTarget.address || (
                      <span className="text-slate-400 italic">No saved address</span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-1">
              <Button variant="secondary" size="md" onClick={() => setViewTarget(null)}>
                Close
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  const target = viewTarget;
                  setViewTarget(null);
                  openPasswordModal(target);
                }}
              >
                <KeyRound className="h-4 w-4" /> Change Password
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
                <Edit2 className="h-4 w-4" /> Edit Account
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Account Modal */}
      <Modal
        open={Boolean(editTarget)}
        onOpenChange={(open) => !open && setEditTarget(null)}
        title="Edit Account"
        description={
          editTarget ? `Update profile, role, and access for @${editTarget.username}` : undefined
        }
        maxWidthClassName="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editTarget) return;
            const isSelf = currentUser?.id === editTarget.id;
            updateMutation.mutate({
              id: editTarget.id,
              payload: {
                first_name: editForm.first_name.trim(),
                last_name: editForm.last_name.trim(),
                email: editForm.email.trim(),
                phone: editForm.phone.trim(),
                address: editForm.address.trim(),
                ...(isSelf ? {} : { role: editForm.role, is_active: editForm.is_active }),
              },
            });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="First Name" htmlFor="edit-user-first-name">
              <Input
                id="edit-user-first-name"
                value={editForm.first_name}
                onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })}
                placeholder="First name"
              />
            </FormField>
            <FormField label="Last Name" htmlFor="edit-user-last-name">
              <Input
                id="edit-user-last-name"
                value={editForm.last_name}
                onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })}
                placeholder="Last name"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Email Address" htmlFor="edit-user-email" required>
              <Input
                id="edit-user-email"
                type="email"
                required
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                placeholder="user@saffronlounge.local"
              />
            </FormField>
            <FormField label="Phone Number" htmlFor="edit-user-phone">
              <Input
                id="edit-user-phone"
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                placeholder="+1-555-0100"
              />
            </FormField>
          </div>

          <FormField label="Delivery Address" htmlFor="edit-user-address">
            <Textarea
              id="edit-user-address"
              rows={2}
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              placeholder="Street, apartment, city..."
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Role">
              <SelectDropdown
                value={editForm.role}
                disabled={currentUser?.id === editTarget?.id}
                onValueChange={(val) => setEditForm({ ...editForm, role: val as UserRole })}
                ariaLabel="Edit account role"
                className="w-full"
                options={[
                  { value: "CUSTOMER", label: "CUSTOMER" },
                  { value: "STAFF", label: "STAFF" },
                  { value: "ADMIN", label: "ADMIN" },
                ]}
              />
            </FormField>
            <FormField label="Account Status">
              <SelectDropdown
                value={editForm.is_active ? "active" : "disabled"}
                disabled={currentUser?.id === editTarget?.id}
                onValueChange={(val) =>
                  setEditForm({ ...editForm, is_active: val === "active" })
                }
                ariaLabel="Edit account status"
                className="w-full"
                options={[
                  { value: "active", label: "Active" },
                  { value: "disabled", label: "Disabled" },
                ]}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="secondary" size="md" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Change User Password Modal */}
      <Modal
        open={Boolean(passwordTarget)}
        onOpenChange={(open) => {
          if (!open && !setPasswordMutation.isPending) {
            setPasswordTarget(null);
            setPasswordError(null);
            setCopiedPassword(false);
          }
        }}
        title="Change User Password"
        description={
          passwordTarget
            ? `Set a new sign-in password for @${passwordTarget.username}`
            : undefined
        }
        maxWidthClassName="max-w-md"
      >
        {passwordTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSubmitPassword) return;
              setPasswordError(null);
              setPasswordMutation.mutate({
                id: passwordTarget.id,
                new_password: passwordForm.new_password,
                confirm_password: passwordForm.confirm_password,
              });
            }}
            className="space-y-4"
          >
            {/* Target Account Strip */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {getUserDisplayName(passwordTarget)}
                  {currentUser?.id === passwordTarget.id && (
                    <span className="ml-1.5 text-xs font-semibold text-brand-600">(You)</span>
                  )}
                </p>
                <p className="text-xs text-slate-500 truncate">{passwordTarget.email}</p>
              </div>
              <RoleBadge role={passwordTarget.role} />
            </div>

            {passwordError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
              >
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{passwordError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-set-new-password"
                  className="text-xs font-semibold text-slate-700"
                >
                  New Password <span className="text-rose-500">*</span>
                </label>
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-brand-600 hover:bg-brand-50 hover:text-brand-700 transition"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Generate strong
                  </button>
                  {passwordForm.new_password && (
                    <button
                      type="button"
                      onClick={handleCopyPassword}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                    >
                      {copiedPassword ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
              <PasswordInput
                id="admin-set-new-password"
                toggleLabel="new password"
                autoComplete="new-password"
                required
                value={passwordForm.new_password}
                onChange={(e) => {
                  setPasswordForm({ ...passwordForm, new_password: e.target.value });
                  setPasswordError(null);
                  setCopiedPassword(false);
                }}
                placeholder="Minimum 8 characters"
              />
            </div>

            <FormField
              label="Confirm New Password"
              htmlFor="admin-set-confirm-password"
              required
            >
              <PasswordInput
                id="admin-set-confirm-password"
                toggleLabel="confirm new password"
                autoComplete="new-password"
                required
                value={passwordForm.confirm_password}
                onChange={(e) => {
                  setPasswordForm({ ...passwordForm, confirm_password: e.target.value });
                  setPasswordError(null);
                }}
                placeholder="Re-enter new password"
              />
              {passwordMismatch && (
                <p className="mt-1 text-xs font-medium text-rose-600">
                  Passwords do not match.
                </p>
              )}
            </FormField>

            {/* Compact Password Policy Checklist */}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500">
              <span className={passwordHasMinLength ? "text-emerald-700 font-semibold" : undefined}>
                {passwordHasMinLength ? "✓" : "•"} 8+ characters
              </span>
              <span
                className={passwordNotAllNumeric ? "text-emerald-700 font-semibold" : undefined}
              >
                {passwordNotAllNumeric ? "✓" : "•"} Not entirely numeric
              </span>
              <span className={passwordsMatch ? "text-emerald-700 font-semibold" : undefined}>
                {passwordsMatch ? "✓" : "•"} Matches confirmation
              </span>
            </div>

            {/* Session Revocation Notice */}
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 leading-relaxed">
              {currentUser?.id === passwordTarget.id
                ? "You are updating your own administrator password. Your current session will stay signed in."
                : "Any active refresh tokens for this user will be revoked immediately so they must sign in with the new password."}
            </p>

            <div className="flex justify-end gap-2.5 pt-1">
              <Button
                variant="secondary"
                size="md"
                disabled={setPasswordMutation.isPending}
                onClick={() => setPasswordTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={!canSubmitPassword}>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {setPasswordMutation.isPending ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Bulk Disable Accounts Confirmation */}
      <ConfirmDialog
        open={bulkDisableOpen}
        onOpenChange={(open) =>
          !open && !bulkStatusMutation.isPending && setBulkDisableOpen(false)
        }
        title={`Disable ${selection.selectedCount} User Account${selection.selectedCount === 1 ? "" : "s"}`}
        confirmLabel={`Disable ${selection.selectedCount} Account${selection.selectedCount === 1 ? "" : "s"}`}
        pendingLabel="Disabling..."
        description={(() => {
          const names = selection.selectedItems.map(getUserDisplayName);
          const preview = names.slice(0, 3).join(", ");
          const extra = names.length > 3 ? ` and ${names.length - 3} more` : "";
          return `Disable sign-in access for ${names.length} selected account${names.length === 1 ? "" : "s"} (${preview}${extra})? Their order history will remain preserved and accounts can be re-activated anytime.`;
        })()}
        isPending={bulkStatusMutation.isPending}
        onConfirm={() =>
          bulkStatusMutation.mutate({
            ids: selection.selectedIds as number[],
            isActive: false,
          })
        }
      />

      {/* Delete Account Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete User Account"
        description={
          deleteTarget
            ? `Permanently delete ${getUserDisplayName(deleteTarget)} (@${deleteTarget.username})? ${
                (deleteTarget.orders_count ?? 0) > 0
                  ? `Their ${deleteTarget.orders_count} linked order record(s) will also be removed.`
                  : "This action cannot be undone."
              }`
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
