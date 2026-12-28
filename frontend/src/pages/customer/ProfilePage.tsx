import React, { useEffect, useState } from "react";
import { KeyRound, Save, ShieldCheck, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { extractApiError } from "../../api/client";
import { authApi } from "../../api/services";
import { RoleBadge } from "../../components/StatusBadge";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { FormField, Input, Textarea } from "../../components/ui/FormControls";
import { InlineDivider } from "../../components/ui/InlineDivider";
import { PasswordInput } from "../../components/ui/PasswordInput";
import { useAuth } from "../../context/AuthContext";
import { useRestaurantSettings } from "../../hooks/useRestaurantSettings";
import { formatCurrency, formatDate } from "../../utils/format";

const PROTECTED_DEMO_USERNAMES = new Set(["admin", "staff", "liam", "customer"]);

export const ProfilePage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const { settings } = useRestaurantSettings();

  const [profileForm, setProfileForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({
    old_password: "",
    new_password: "",
  });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user) {
      setProfileForm({
        first_name: user.first_name || "",
        last_name: user.last_name || "",
        email: user.email || "",
        phone: user.phone || "",
        address: user.address || "",
      });
    }
  }, [user]);

  if (!user) return null;

  const isProtectedDemoAccount = Boolean(
    settings.demo_mode && PROTECTED_DEMO_USERNAMES.has(user.username.toLowerCase())
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await authApi.updateProfile(profileForm);
      await refreshProfile();
      toast.success("Profile updated successfully");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      await authApi.changePassword(pwForm);
      setPwForm({ old_password: "", new_password: "" });
      toast.success("Password changed successfully");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <Breadcrumb
        className="mb-0"
        items={[
          { label: "Home", to: "/" },
          { label: "Account Profile" },
        ]}
      />
      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
            <UserIcon className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-slate-900">
                {user.first_name || user.last_name
                  ? `${user.first_name} ${user.last_name}`.trim()
                  : user.username}
              </h1>
              <RoleBadge role={user.role} />
            </div>
            <p className="text-sm text-slate-500 flex items-center">
              <span>@{user.username}</span>
              <InlineDivider size="xs" spaced />
              <span>Joined {formatDate(user.date_joined)}</span>
            </p>
          </div>
        </div>

        {user.role === "CUSTOMER" && (
          <div className="flex gap-6 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Total Orders</p>
              <p className="text-lg font-extrabold text-slate-900">{user.orders_count ?? 0}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Total Spent</p>
              <p className="text-lg font-extrabold text-brand-600">
                {formatCurrency(user.total_spent ?? 0)}
              </p>
            </div>
          </div>
        )}
      </div>

      {isProtectedDemoAccount && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900"
        >
          <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong>Protected Demo Account:</strong> Editing profile credentials or changing the
            password for <code>@{user.username}</code> is disabled in public demo mode so all
            visitors can sign in reliably. Register a new account to test profile &amp; password
            updates.
          </p>
        </div>
      )}

      {/* Profile Details */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-extrabold text-slate-900">Personal & Contact Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="First Name">
            <Input
              disabled={isProtectedDemoAccount}
              value={profileForm.first_name}
              onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
            />
          </FormField>
          <FormField label="Last Name">
            <Input
              disabled={isProtectedDemoAccount}
              value={profileForm.last_name}
              onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
            />
          </FormField>
          <FormField label="Email Address">
            <Input
              type="email"
              required
              disabled={isProtectedDemoAccount}
              value={profileForm.email}
              onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
            />
          </FormField>
          <FormField label="Phone Number">
            <Input
              disabled={isProtectedDemoAccount}
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
            />
          </FormField>
        </div>
        <FormField label="Default Delivery Address">
          <Textarea
            rows={2}
            disabled={isProtectedDemoAccount}
            value={profileForm.address}
            onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
          />
        </FormField>
        <button
          type="submit"
          disabled={savingProfile || isProtectedDemoAccount}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {savingProfile ? "Saving..." : "Save Profile Changes"}
        </button>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handlePasswordChange}
        className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-extrabold text-slate-900">Change Password</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Current Password
            </label>
            <PasswordInput
              required
              disabled={isProtectedDemoAccount}
              value={pwForm.old_password}
              onChange={(e) => setPwForm({ ...pwForm, old_password: e.target.value })}
              toggleLabel="current password"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
              New Password
            </label>
            <PasswordInput
              required
              minLength={8}
              disabled={isProtectedDemoAccount}
              value={pwForm.new_password}
              onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
              toggleLabel="new password"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingPw || isProtectedDemoAccount}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          <KeyRound className="h-4 w-4" />
          {savingPw ? "Updating..." : "Update Password"}
        </button>
      </form>
    </div>
  );
};
