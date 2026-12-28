import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { KeyRound, LogIn, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { extractApiError } from "../../api/client";
import { SaffronLogo } from "../../components/icons/SaffronLogo";
import { FormField, Input } from "../../components/ui/FormControls";
import { PasswordInput } from "../../components/ui/PasswordInput";
import { useAuth } from "../../context/AuthContext";
import { useRestaurantSettings } from "../../hooks/useRestaurantSettings";

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { settings } = useRestaurantSettings();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const loggedInUser = await login(username.trim(), password);
      toast.success(`Welcome back, ${loggedInUser.first_name || loggedInUser.username}!`);
      const redirect = searchParams.get("redirect");
      if (redirect) {
        navigate(redirect, { replace: true });
      } else if (loggedInUser.role === "ADMIN") {
        navigate("/admin", { replace: true });
      } else if (loggedInUser.role === "STAFF") {
        navigate("/admin/pos", { replace: true });
      } else {
        navigate("/menu", { replace: true });
      }
    } catch (err) {
      const msg = extractApiError(err, "Invalid credentials.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoUser: string, demoPass: string) => {
    setUsername(demoUser);
    setPassword(demoPass);
    setErrorMsg("");
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm mb-4">
            <SaffronLogo className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Sign in to Saffron Lounge</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Manage your orders, cart, and dining
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <FormField label="Email or Username" htmlFor="username">
            <Input
              id="username"
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. customer@saffronlounge.local or customer"
            />
          </FormField>

          <FormField label="Password" htmlFor="password">
            <PasswordInput
              id="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </FormField>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60 transition"
          >
            <LogIn className="h-4 w-4" />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {/* Quick Demo Credential Buttons */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 mb-3">
            <KeyRound className="h-3.5 w-3.5" /> Quick-fill seeded demo accounts
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("customer", "Customer@1234")}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-brand-400 hover:bg-brand-50 transition"
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => fillDemo("staff", "Staff@1234")}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400 hover:bg-sky-50 transition"
            >
              Staff
            </button>
            <button
              type="button"
              onClick={() => fillDemo("admin", "Admin@1234")}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-purple-400 hover:bg-purple-50 transition"
            >
              Admin
            </button>
          </div>
          {settings.demo_mode && (
            <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-amber-800">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
              <span>
                Protected demo logins &amp; auto-reset every{" "}
                {settings.demo_reset_interval_hours ?? 6}h
              </span>
            </p>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to Saffron Lounge?{" "}
          <Link to="/register" className="font-bold text-brand-600 hover:text-brand-700">
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
};
