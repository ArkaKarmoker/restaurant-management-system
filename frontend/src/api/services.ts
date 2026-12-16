import { apiClient } from "./client";
import type {
  AuthResponse,
  Cart,
  Category,
  DashboardStats,
  FoodItem,
  Order,
  OrderBillResponse,
  OrderStatus,
  OrderType,
  Payment,
  PaymentMethod,
  PaymentStatus,
  RestaurantTable,
  SalesReport,
  TableStatus,
  User,
} from "../types";

export const authApi = {
  register: async (payload: {
    username: string;
    email: string;
    password: string;
    password_confirm: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    address?: string;
  }) => {
    const { data } = await apiClient.post<AuthResponse>("/register/", payload);
    return data;
  },

  login: async (payload: { username: string; password: string }) => {
    const { data } = await apiClient.post<AuthResponse>("/login/", payload);
    return data;
  },

  logout: async (refresh: string | null) => {
    const { data } = await apiClient.post<{ message: string }>("/logout/", { refresh });
    return data;
  },

  getProfile: async () => {
    const { data } = await apiClient.get<User>("/profile/");
    return data;
  },

  updateProfile: async (payload: Partial<Pick<User, "first_name" | "last_name" | "email" | "phone" | "address">>) => {
    const { data } = await apiClient.patch<User>("/profile/", payload);
    return data;
  },

  changePassword: async (payload: { old_password: string; new_password: string }) => {
    const { data } = await apiClient.post<{ message: string }>("/change-password/", payload);
    return data;
  },
};

export const menuApi = {
  getCategories: async (search?: string) => {
    const { data } = await apiClient.get<Category[]>("/categories/", {
      params: search ? { search } : undefined,
    });
    return data;
  },

  createCategory: async (payload: { name: string; description?: string; icon?: string }) => {
    const { data } = await apiClient.post<Category>("/categories/", payload);
    return data;
  },

  updateCategory: async (
    id: number,
    payload: { name: string; description?: string; icon?: string }
  ) => {
    const { data } = await apiClient.put<Category>(`/categories/${id}/`, payload);
    return data;
  },

  deleteCategory: async (id: number) => {
    await apiClient.delete(`/categories/${id}/`);
  },

  getFoods: async (params?: {
    category?: number | string;
    search?: string;
    ordering?: string;
    is_available?: boolean;
    is_featured?: boolean;
  }) => {
    const { data } = await apiClient.get<FoodItem[]>("/foods/", { params });
    return data;
  },

  getFood: async (id: number | string) => {
    const { data } = await apiClient.get<FoodItem>(`/foods/${id}/`);
    return data;
  },

  createFood: async (formData: FormData) => {
    const { data } = await apiClient.post<FoodItem>("/foods/", formData);
    return data;
  },

  updateFood: async (id: number, formData: FormData) => {
    const { data } = await apiClient.patch<FoodItem>(`/foods/${id}/`, formData);
    return data;
  },

  toggleAvailability: async (id: number, is_available?: boolean) => {
    const { data } = await apiClient.patch<FoodItem>(
      `/foods/${id}/availability/`,
      typeof is_available === "boolean" ? { is_available } : {}
    );
    return data;
  },

  deleteFood: async (id: number) => {
    await apiClient.delete(`/foods/${id}/`);
  },

  bulkDeleteFoods: async (ids: number[]) => {
    const { data } = await apiClient.post<{
      deleted: number;
      deleted_ids: number[];
      not_found_ids: number[];
    }>("/foods/bulk-delete/", { ids });
    return data;
  },

  bulkUpdateAvailability: async (ids: number[], is_available: boolean) => {
    const { data } = await apiClient.post<{
      updated: number;
      updated_ids: number[];
      not_found_ids: number[];
      is_available: boolean;
    }>("/foods/bulk-availability/", { ids, is_available });
    return data;
  },
};

export const tablesApi = {
  getTables: async (params?: { status?: TableStatus; search?: string }) => {
    const { data } = await apiClient.get<RestaurantTable[]>("/tables/", { params });
    return data;
  },

  createTable: async (payload: {
    table_number: string;
    seating_capacity: number;
    status: TableStatus;
    location?: string;
  }) => {
    const { data } = await apiClient.post<RestaurantTable>("/tables/", payload);
    return data;
  },

  updateTable: async (
    id: number,
    payload: {
      table_number: string;
      seating_capacity: number;
      status: TableStatus;
      location?: string;
    }
  ) => {
    const { data } = await apiClient.put<RestaurantTable>(`/tables/${id}/`, payload);
    return data;
  },

  updateTableStatus: async (id: number, status: TableStatus) => {
    const { data } = await apiClient.patch<RestaurantTable>(`/tables/${id}/status/`, { status });
    return data;
  },

  deleteTable: async (id: number) => {
    await apiClient.delete(`/tables/${id}/`);
  },
};

export const cartApi = {
  getCart: async () => {
    const { data } = await apiClient.get<Cart>("/cart/");
    return data;
  },

  addItem: async (food_item: number, quantity = 1) => {
    const { data } = await apiClient.post<Cart>("/cart/items/", { food_item, quantity });
    return data;
  },

  updateItem: async (cartItemId: number, quantity: number) => {
    const { data } = await apiClient.patch<Cart>(`/cart/items/${cartItemId}/`, { quantity });
    return data;
  },

  removeItem: async (cartItemId: number) => {
    const { data } = await apiClient.delete<Cart>(`/cart/items/${cartItemId}/`);
    return data;
  },

  clearCart: async () => {
    const { data } = await apiClient.delete<Cart>("/cart/clear/");
    return data;
  },
};

export const ordersApi = {
  getOrders: async (params?: { status?: string; order_type?: string; search?: string }) => {
    const { data } = await apiClient.get<Order[]>("/orders/", { params });
    return data;
  },

  getOrder: async (id: number | string) => {
    const { data } = await apiClient.get<Order>(`/orders/${id}/`);
    return data;
  },

  placeOrder: async (payload: {
    order_type: OrderType;
    table?: number | null;
    payment_method: PaymentMethod;
    pay_now?: boolean;
    notes?: string;
    delivery_address?: string;
  }) => {
    const { data } = await apiClient.post<Order>("/orders/", payload);
    return data;
  },

  updateOrderStatus: async (id: number, status: OrderStatus) => {
    const { data } = await apiClient.patch<Order>(`/orders/${id}/status/`, { status });
    return data;
  },

  getBill: async (id: number | string) => {
    const { data } = await apiClient.get<OrderBillResponse>(`/orders/${id}/bill/`);
    return data;
  },

  payOrder: async (id: number, payload: { payment_method?: PaymentMethod; mark_paid?: boolean }) => {
    const { data } = await apiClient.post<{ message: string; payment: Payment; order: Order }>(
      `/orders/${id}/pay/`,
      payload
    );
    return data;
  },

  bulkUpdateOrderStatus: async (ids: number[], status: OrderStatus) => {
    const { data } = await apiClient.post<{
      updated: number;
      updated_ids: number[];
      not_found_ids: number[];
      status: OrderStatus;
    }>("/orders/bulk-status/", { ids, status });
    return data;
  },
};

export const adminApi = {
  getDashboard: async () => {
    const { data } = await apiClient.get<DashboardStats>("/dashboard/");
    return data;
  },

  getSalesReport: async (params?: { days?: number; start_date?: string; end_date?: string }) => {
    const { data } = await apiClient.get<SalesReport>("/reports/sales/", { params });
    return data;
  },

  getCustomers: async (params?: { role?: string; search?: string; is_active?: boolean }) => {
    const { data } = await apiClient.get<User[]>("/customers/", { params });
    return data;
  },

  updateCustomer: async (id: number, payload: Partial<User>) => {
    const { data } = await apiClient.patch<User>(`/customers/${id}/`, payload);
    return data;
  },

  deleteCustomer: async (id: number) => {
    await apiClient.delete(`/customers/${id}/`);
  },

  bulkUpdateCustomerStatus: async (ids: number[], is_active: boolean) => {
    const { data } = await apiClient.patch<{
      updated: number;
      updated_ids: number[];
      not_found_ids: number[];
      is_active: boolean;
    }>("/customers/bulk-status/", { ids, is_active });
    return data;
  },

  getPayments: async (params?: { payment_status?: PaymentStatus; payment_method?: PaymentMethod; search?: string }) => {
    const { data } = await apiClient.get<Payment[]>("/payments/", { params });
    return data;
  },

  updatePayment: async (
    id: number,
    payload: { payment_status?: PaymentStatus; payment_method?: PaymentMethod }
  ) => {
    const { data } = await apiClient.patch<Payment>(`/payments/${id}/`, payload);
    return data;
  },
};
