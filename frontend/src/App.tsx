import React, { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { TooltipProvider } from "./components/ui/tooltip";
import { TopProgressBar } from "./components/ui/TopProgressBar";
import { AdminLayout } from "./layouts/AdminLayout";
import { CustomerLayout } from "./layouts/CustomerLayout";
import { settingsApi } from "./api/services";
import { applySettingsCurrency } from "./hooks/useRestaurantSettings";
import { useActiveCurrency } from "./utils/format";
import { AdminCategoriesPage } from "./pages/admin/AdminCategoriesPage";
import { AdminCouponsPage } from "./pages/admin/AdminCouponsPage";
import { AdminCustomersPage } from "./pages/admin/AdminCustomersPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminFoodsPage } from "./pages/admin/AdminFoodsPage";
import { AdminKdsPage } from "./pages/admin/AdminKdsPage";
import { AdminOrdersPage } from "./pages/admin/AdminOrdersPage";
import { AdminPaymentsPage } from "./pages/admin/AdminPaymentsPage";
import { AdminPosPage } from "./pages/admin/AdminPosPage";
import { AdminReviewsPage } from "./pages/admin/AdminReviewsPage";
import { AdminSalesReportPage } from "./pages/admin/AdminSalesReportPage";
import { AdminSettingsPage } from "./pages/admin/AdminSettingsPage";
import { AdminTablesPage } from "./pages/admin/AdminTablesPage";
import { CartPage } from "./pages/customer/CartPage";
import { CheckoutPage } from "./pages/customer/CheckoutPage";
import { FoodDetailPage } from "./pages/customer/FoodDetailPage";
import { HomePage } from "./pages/customer/HomePage";
import { LegalPolicyPage } from "./pages/customer/LegalPolicyPage";
import { LoginPage } from "./pages/customer/LoginPage";
import { MenuPage } from "./pages/customer/MenuPage";
import { MyOrdersPage } from "./pages/customer/MyOrdersPage";
import { NotFoundPage } from "./pages/customer/NotFoundPage";
import { OrderDetailPage } from "./pages/customer/OrderDetailPage";
import { ProfilePage } from "./pages/customer/ProfilePage";
import { RegisterPage } from "./pages/customer/RegisterPage";

export const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) return;
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
};

const RestaurantSettingsSync: React.FC = () => {
  const { data } = useQuery({
    queryKey: ["restaurant-settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60_000,
    retry: 3,
    retryDelay: 1000,
    enabled: import.meta.env.MODE !== "test",
  });

  useEffect(() => {
    if (data?.currency_symbol) {
      applySettingsCurrency(data);
    }
  }, [data, data?.currency_code, data?.currency_symbol, data?.currency_exchange_rate]);

  return null;
};

export const App: React.FC = () => {
  // Subscribing at the root ensures every page/table/chart re-renders immediately
  // when currency or conversion rate switches in Admin Settings or Storefront Switcher.
  useActiveCurrency();

  return (
    <TooltipProvider delayDuration={120} skipDelayDuration={300}>
      <RestaurantSettingsSync />
      <TopProgressBar />
      <ScrollToTop />
      <Routes>
      {/* Public & Customer Storefront Routes */}
      <Route element={<CustomerLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/menu/:id" element={<FoodDetailPage />} />
        <Route path="/terms" element={<LegalPolicyPage policy="terms" />} />
        <Route path="/privacy" element={<LegalPolicyPage policy="privacy" />} />
        <Route path="/refund-policy" element={<LegalPolicyPage policy="refund" />} />

        <Route
          path="/cart"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <CartPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <MyOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN", "STAFF"]}>
              <OrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Admin & Staff Operations Console */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={["ADMIN", "STAFF"]}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="pos" element={<AdminPosPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="kds" element={<AdminKdsPage />} />
        <Route path="tables" element={<AdminTablesPage />} />
        <Route
          path="categories"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminCategoriesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="foods"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminFoodsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reviews"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminReviewsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="coupons"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminCouponsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="payments"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminPaymentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="users"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminCustomersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminSalesReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </TooltipProvider>
  );
};

export default App;
