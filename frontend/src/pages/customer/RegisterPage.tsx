import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { extractApiError } from "../../api/client";
import { FormField, Input, Textarea } from "../../components/ui/FormControls";
import { PasswordInput } from "../../components/ui/PasswordInput";
import { useAuth } from "../../context/AuthContext";

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    phone: "",
    address: "",
    password: "",
    password_confirm: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (form.password !== form.password_confirm) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await register(form);
      toast.success("Account created! Welcome to Saffron Lounge.");
      navigate("/menu", { replace: true });
    } catch (err) {
      const msg = extractApiError(err, "Registration failed.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-center">
          <h1 className="text-2xl font-extrabold text-slate-900">Create Customer Account</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Order your favorite dishes and track preparation live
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="First Name">
              <Input
                name="first_name"
                value={form.first_name}
                onChange={handleChange}
                placeholder="John"
              />
            </FormField>
            <FormField label="Last Name">
              <Input
                name="last_name"
                value={form.last_name}
                onChange={handleChange}
                placeholder="Doe"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Username" required>
              <Input
                name="username"
                required
                value={form.username}
                onChange={handleChange}
                placeholder="johndoe"
              />
            </FormField>
            <FormField label="Email" required>
              <Input
                name="email"
                type="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="john@example.com"
              />
            </FormField>
          </div>

          <FormField label="Phone Number">
            <Input
              name="phone"
              value={form.phone}
              onChange={handleChange}
              placeholder="+1-555-0199"
            />
          </FormField>

          <FormField label="Delivery Address">
            <Textarea
              name="address"
              rows={2}
              value={form.address}
              onChange={handleChange}
              placeholder="Street, Apartment, City"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Password *
              </label>
              <PasswordInput
                name="password"
                required
                minLength={8}
                value={form.password}
                onChange={handleChange}
                placeholder="Min 8 characters"
                toggleLabel="password"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Confirm Password *
              </label>
              <PasswordInput
                name="password_confirm"
                required
                minLength={8}
                value={form.password_confirm}
                onChange={handleChange}
                placeholder="Repeat password"
                toggleLabel="confirm password"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60 transition"
          >
            <UserPlus className="h-4 w-4" />
            {submitting ? "Creating Account..." : "Register & Start Ordering"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link to="/login" className="font-bold text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
