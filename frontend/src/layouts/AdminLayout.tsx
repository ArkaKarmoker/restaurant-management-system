import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Armchair,
  BarChart3,
  Calculator,
  ChefHat,
  ClipboardList,
  CreditCard,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Star,
  TicketPercent,
  User,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ordersApi } from "../api/services";
import { BrandMark } from "../components/icons/BrandMark";
import { SaffronLogo } from "../components/icons/SaffronLogo";
import { RoleBadge } from "../components/StatusBadge";
import { SimpleTooltip } from "../components/ui/tooltip";
import { useAuth } from "../context/AuthContext";
import { useRestaurantSettings } from "../hooks/useRestaurantSettings";

const ADMIN_SIDEBAR_STORAGE_KEY = "saffron_admin_sidebar_collapsed";

export const AdminLayout: React.FC = () => {
  const { user, isAdmin, logout } = useAuth();
  const { settings: restaurantSettings } = useRestaurantSettings();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ADMIN_SIDEBAR_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(ADMIN_SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "b") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSidebarCollapsed((prev) => !prev);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out of management portal");
    navigate("/login");
  };

  const { data: pendingOrders = [] } = useQuery({
    queryKey: ["admin-orders", "pending-count"],
    queryFn: () => ordersApi.getOrders({ status: "Pending" }),
    enabled: Boolean(user && (isAdmin || user.role === "STAFF")),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
  const pendingOrdersCount = pendingOrders.length;

  const navItems = [
    ...(isAdmin
      ? [{ to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true, badge: 0 }]
      : []),
    { to: "/admin/pos", label: "POS Terminal", icon: Calculator, end: false, badge: 0 },
    {
      to: "/admin/orders",
      label: "Order Management",
      icon: ClipboardList,
      end: false,
      badge: pendingOrdersCount,
    },
    { to: "/admin/kds", label: "Kitchen Display", icon: ChefHat, end: false, badge: 0 },
    ...(isAdmin
      ? [
          { to: "/admin/categories", label: "Categories", icon: FolderKanban, end: false, badge: 0 },
          { to: "/admin/foods", label: "Food Menu", icon: Utensils, end: false, badge: 0 },
          { to: "/admin/reviews", label: "Reviews", icon: Star, end: false, badge: 0 },
          { to: "/admin/coupons", label: "Promo Coupons", icon: TicketPercent, end: false, badge: 0 },
        ]
      : []),
    { to: "/admin/tables", label: "Tables & Floor", icon: Armchair, end: false, badge: 0 },
    ...(isAdmin
      ? [
          { to: "/admin/payments", label: "Billing & Payments", icon: CreditCard, end: false, badge: 0 },
          { to: "/admin/users", label: "Users", icon: Users, end: false, badge: 0 },
          { to: "/admin/reports", label: "Sales Reports", icon: BarChart3, end: false, badge: 0 },
          { to: "/admin/settings", label: "Settings", icon: Settings, end: false, badge: 0 },
        ]
      : []),
  ];

  const navLinkClass =
    (compact = false) =>
    ({ isActive }: { isActive: boolean }) =>
      `flex items-center rounded-xl text-sm font-semibold transition ${
        compact ? "mx-auto h-10 w-10 justify-center px-0" : "gap-3 px-3.5 py-2.5"
      } ${
        isActive
          ? "bg-brand-600 text-white shadow-sm"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`;

  return (
    <div className="min-h-screen bg-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Admin sidebar"
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white z-30 no-print transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? "lg:w-[72px]" : "lg:w-64"
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200 ${
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          {sidebarCollapsed ? (
            <SimpleTooltip content="Open sidebar (Ctrl+B)" side="right">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Open sidebar"
                aria-expanded={false}
                className="group relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0">
                  <SaffronLogo className="h-5 w-5" />
                </span>
                <PanelLeftOpen className="absolute h-5 w-5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" />
              </button>
            </SimpleTooltip>
          ) : (
            <>
              <BrandMark
                iconSize="sm"
                subtitle={isAdmin ? "Admin Panel" : "Staff POS & Operations"}
              />
              <SimpleTooltip content="Close sidebar (Ctrl+B)" side="right">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  aria-label="Close sidebar"
                  aria-expanded={true}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <PanelLeftClose className="h-5 w-5" />
                </button>
              </SimpleTooltip>
            </>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const tooltipLabel =
              item.badge > 0 ? `${item.label} (${item.badge} pending)` : item.label;
            return (
              <SimpleTooltip
                key={item.to}
                content={tooltipLabel}
                side="right"
                enabled={sidebarCollapsed}
              >
                <span className="block">
                  <NavLink
                    to={item.to}
                    end={item.end}
                    aria-label={tooltipLabel}
                    className={(state) => `relative ${navLinkClass(sidebarCollapsed)(state)}`}
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className="h-4 w-4 shrink-0" />
                        {!sidebarCollapsed && (
                          <>
                            <span className="truncate">{item.label}</span>
                            {item.badge > 0 && (
                              <span
                                className={`ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums ${
                                  isActive
                                    ? "bg-white/20 text-white"
                                    : "bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-600/20"
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </>
                        )}
                        {sidebarCollapsed && item.badge > 0 && (
                          <span
                            className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${
                              isActive ? "bg-white" : "bg-amber-500 ring-2 ring-white"
                            }`}
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                </span>
              </SimpleTooltip>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-2.5">
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <SimpleTooltip content="View Public Storefront" side="right">
                <Link
                  to="/menu"
                  aria-label="View Public Storefront"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition"
                >
                  <ExternalLink className="h-4 w-4" />
                </Link>
              </SimpleTooltip>
              <SimpleTooltip content="Sign out" side="right">
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </SimpleTooltip>
            </div>
          ) : (
            <>
              <Link
                to="/menu"
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                View Public Storefront
              </Link>
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {user?.first_name || user?.username}
                  </p>
                  {user && (
                    <span className="shrink-0">
                      <RoleBadge role={user.role} />
                    </span>
                  )}
                </div>
                <SimpleTooltip content="Sign out" side="top">
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Sign out"
                    className="shrink-0 rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </SimpleTooltip>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative flex w-72 max-w-xs flex-1 flex-col bg-white p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-900">
                Saffron Lounge Console
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={navLinkClass(false)}
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                        {item.badge > 0 && (
                          <span
                            className={`ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding-left] duration-200 ease-out ${
          sidebarCollapsed ? "lg:pl-[72px]" : "lg:pl-64"
        }`}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-xl p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-sm sm:text-base font-bold text-slate-800">
              Restaurant Operations Management
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <SimpleTooltip content="Open account profile" side="bottom">
              <Link
                to="/profile"
                className="group inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50/60 hover:text-brand-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/20"
              >
                <User
                  className="h-4 w-4 shrink-0 text-brand-600 transition-colors group-hover:text-brand-700"
                  aria-hidden="true"
                />
                <span className="truncate max-w-[160px] sm:max-w-[240px]">{user?.email}</span>
              </Link>
            </SimpleTooltip>
          </div>
        </header>

        {restaurantSettings.demo_mode && (
          <div
            role="status"
            className="border-b border-amber-200/80 bg-amber-50/90 px-4 py-2 sm:px-6 lg:px-8 no-print"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-950 shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Public Demo Mode
                </span>
                <span className="font-medium text-amber-900/90">
                  Core catalog, site branding &amp; demo logins are protected. Feel free to create new test items, use POS/KDS &amp; test payments.
                </span>
              </div>
              <span className="text-[11px] font-bold text-amber-800 shrink-0">
                Auto-resets every {restaurantSettings.demo_reset_interval_hours ?? 6}h
              </span>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
