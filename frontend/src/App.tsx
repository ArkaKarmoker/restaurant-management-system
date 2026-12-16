import React, { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { TopProgressBar } from "./components/ui/TopProgressBar";
import { AdminLayout } from "./layouts/AdminLayout";
import { CustomerLayout } from "./layouts/CustomerLayout";
import { AdminCategoriesPage } from "./pages/admin/AdminCategoriesPage";
import { AdminCustomersPage } from "./pages/admin/AdminCustomersPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminFoodsPage } from "./pages/admin/AdminFoodsPage";
import { AdminOrdersPage } from "./pages/admin/AdminOrdersPage";
import { AdminPaymentsPage } from "./pages/admin/AdminPaymentsPage";
import { AdminSalesReportPage } from "./pages/admin/AdminSalesReportPage";
import { AdminTablesPage } from "./pages/admin/AdminTablesPage";
import { CartPage } from "./pages/customer/CartPage";
import { CheckoutPage } from "./pages/customer/CheckoutPage";
import { FoodDetailPage } from "./pages/customer/FoodDetailPage";
import { HomePage } from "./pages/customer/HomePage";
import { LegalPolicyPage } from "./pages/customer/LegalPolicyPage";
import { LoginPage } from "./pages/customer/LoginPage";
import { MenuPage } from "./pages/customer/MenuPage";
import { MyOrdersPage } from "./pages/customer/MyOrdersPage";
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

export const App: React.FC = () => {
  return (
    <>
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
        <Route path="orders" element={<AdminOrdersPage />} />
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
          path="payments"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <AdminPaymentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="customers"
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
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
};

export default App;
