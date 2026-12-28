import { apiClient } from "./client";
import type {
  AuthResponse,
  Cart,
  Category,
  CategoryTreeNode,
  Coupon,
  CouponValidationResponse,
  DashboardStats,
  ExchangeRatesResponse,
  FoodAddOn,
  FoodItem,
  FoodReview,
  FoodReviewsResponse,
  Order,
  OrderBillResponse,
  OrderStatus,
  OrderType,
  Payment,
  PaymentMethod,
  PaymentMethodConfig,
  PaymentStatus,
  PosOrderResponse,
  RestaurantSettings,
  RestaurantTable,
  ReviewSortOption,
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

  getCategoryTree: async () => {
    const { data } = await apiClient.get<CategoryTreeNode[]>("/categories/tree/");
    return data;
  },

  createCategory: async (payload: {
    name: string;
    description?: string;
    icon?: string;
    parent?: number | null;
  }) => {
    const { data } = await apiClient.post<Category>("/categories/", payload);
    return data;
  },

  updateCategory: async (
    id: number,
    payload: { name: string; description?: string; icon?: string; parent?: number | null }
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
    on_sale?: boolean;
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

  getAddOns: async () => {
    const { data } = await apiClient.get<FoodAddOn[]>("/food-addons/");
    return data;
  },

  createAddOn: async (payload: {
    name: string;
    price: string | number;
    is_available?: boolean;
  }) => {
    const { data } = await apiClient.post<FoodAddOn>("/food-addons/", payload);
    return data;
  },

  updateAddOn: async (
    id: number,
    payload: Partial<{ name: string; price: string | number; is_available: boolean }>
  ) => {
    const { data } = await apiClient.patch<FoodAddOn>(`/food-addons/${id}/`, payload);
    return data;
  },

  deleteAddOn: async (id: number) => {
    await apiClient.delete(`/food-addons/${id}/`);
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

  addItem: async (
    food_item: number,
    quantity = 1,
    addon_ids?: number[],
    variation_id?: number | null
  ) => {
    const payload: {
      food_item: number;
      quantity: number;
      addon_ids?: number[];
      variation_id?: number;
    } = {
      food_item,
      quantity,
    };
    if (addon_ids && addon_ids.length > 0) {
      payload.addon_ids = addon_ids;
    }
    if (variation_id) {
      payload.variation_id = variation_id;
    }
    const { data } = await apiClient.post<Cart>("/cart/items/", payload);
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

  placeOrder: async (
    payload: {
      order_type: OrderType;
      table?: number | null;
      payment_method: PaymentMethod;
      pay_now?: boolean;
      coupon_code?: string;
      notes?: string;
      delivery_address?: string;
      idempotency_key?: string;
    },
    options?: { idempotencyKey?: string }
  ) => {
    const { idempotency_key, ...body } = payload;
    const key = options?.idempotencyKey || idempotency_key;
    const headers = key ? { "Idempotency-Key": key } : undefined;
    const { data } = await apiClient.post<Order>("/orders/", body, { headers });
    return data;
  },

  createPosOrder: async (
    payload: {
      items: {
        food_item: number;
        quantity: number;
        addon_ids?: number[];
        variation_id?: number | null;
      }[];
      order_type: OrderType;
      table?: number | null;
      payment_method: PaymentMethod;
      pay_now?: boolean;
      complete_immediately?: boolean;
      discount_percent?: number;
      coupon_code?: string;
      cash_received?: number | null;
      guest_name?: string;
      guest_phone?: string;
      notes?: string;
      delivery_address?: string;
      idempotency_key?: string;
    },
    options?: { idempotencyKey?: string }
  ) => {
    const { idempotency_key, ...body } = payload;
    const key = options?.idempotencyKey || idempotency_key;
    const headers = key ? { "Idempotency-Key": key } : undefined;
    const { data } = await apiClient.post<PosOrderResponse>("/orders/pos/", body, {
      headers,
    });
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

  getPaymentMethods: async () => {
    const { data } = await apiClient.get<PaymentMethodConfig[]>("/payment-methods/");
    return data;
  },

  initiateGatewayPayment: async (payload: {
    order_id: number;
    provider: "stripe" | "bkash";
  }) => {
    const { data } = await apiClient.post<{
      provider: "stripe" | "bkash";
      mode: "stripe" | "bkash" | "sandbox";
      payment_id: number;
      order_id: number;
      order_number: string;
      amount: string;
      currency: string;
      session_id?: string;
      checkout_url?: string | null;
      payment_intent_id?: string;
      client_secret?: string;
      publishable_key?: string;
      paymentID?: string;
      bkashURL?: string | null;
    }>("/payments/initiate/", payload);
    return data;
  },

  verifyGatewayPayment: async (payload: {
    order_id: number;
    provider: "stripe" | "bkash";
    session_id?: string;
    payment_intent_id?: string;
    paymentID?: string;
    wallet_number?: string;
  }) => {
    const { data } = await apiClient.post<{
      verified: boolean;
      message: string;
      payment: Payment;
      order: Order;
    }>("/payments/verify/", payload);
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
    const { data } = await apiClient.get<User[]>("/users/", { params });
    return data;
  },

  updateCustomer: async (id: number, payload: Partial<User>) => {
    const { data } = await apiClient.patch<User>(`/users/${id}/`, payload);
    return data;
  },

  setCustomerPassword: async (
    id: number,
    payload: { new_password: string; confirm_password: string }
  ) => {
    const { data } = await apiClient.post<{
      message: string;
      user_id: number;
      username: string;
      sessions_revoked: number;
    }>(`/users/${id}/set-password/`, payload);
    return data;
  },

  deleteCustomer: async (id: number) => {
    await apiClient.delete(`/users/${id}/`);
  },

  bulkUpdateCustomerStatus: async (ids: number[], is_active: boolean) => {
    const { data } = await apiClient.patch<{
      updated: number;
      updated_ids: number[];
      not_found_ids: number[];
      is_active: boolean;
    }>("/users/bulk-status/", { ids, is_active });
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

  updatePaymentMethod: async (id: number, payload: { is_active: boolean }) => {
    const { data } = await apiClient.patch<PaymentMethodConfig>(`/payment-methods/${id}/`, payload);
    return data;
  },
};

export const settingsApi = {
  getSettings: async () => {
    const { data } = await apiClient.get<RestaurantSettings>("/settings/");
    return data;
  },

  updateSettings: async (payload: Partial<RestaurantSettings>) => {
    const { data } = await apiClient.patch<RestaurantSettings>("/settings/", payload);
    return data;
  },

  getExchangeRates: async (refresh = false) => {
    const { data } = await apiClient.get<ExchangeRatesResponse>("/settings/exchange-rates/", {
      params: refresh ? { refresh: "true" } : undefined,
    });
    return data;
  },
};

export const couponsApi = {
  getCoupons: async (params?: { search?: string; is_active?: boolean }) => {
    const { data } = await apiClient.get<Coupon[]>("/coupons/", { params });
    return data;
  },

  createCoupon: async (payload: Partial<Coupon>) => {
    const { data } = await apiClient.post<Coupon>("/coupons/", payload);
    return data;
  },

  updateCoupon: async (id: number, payload: Partial<Coupon>) => {
    const { data } = await apiClient.patch<Coupon>(`/coupons/${id}/`, payload);
    return data;
  },

  deleteCoupon: async (id: number) => {
    await apiClient.delete(`/coupons/${id}/`);
  },

  validateCoupon: async (payload: { code: string; subtotal: string | number }) => {
    const { data } = await apiClient.post<CouponValidationResponse>("/coupons/validate/", payload);
    return data;
  },
};

export const reviewsApi = {
  getFoodReviews: async (
    foodId: number | string,
    params?: { rating?: number; verified?: boolean; sort?: ReviewSortOption }
  ) => {
    const { data } = await apiClient.get<FoodReviewsResponse>(`/foods/${foodId}/reviews/`, {
      params,
    });
    return data;
  },

  createFoodReview: async (
    foodId: number | string,
    payload: { rating: number; title?: string; comment: string }
  ) => {
    const { data } = await apiClient.post<FoodReview>(`/foods/${foodId}/reviews/`, payload);
    return data;
  },

  listReviews: async (params?: {
    food_item?: number;
    rating?: number;
    is_approved?: boolean;
    verified?: boolean;
    replied?: boolean;
    search?: string;
  }) => {
    const { data } = await apiClient.get<FoodReview[]>("/reviews/", { params });
    return data;
  },

  updateReview: async (
    id: number,
    payload: {
      rating?: number;
      title?: string;
      comment?: string;
      is_approved?: boolean;
      admin_reply?: string;
    }
  ) => {
    const { data } = await apiClient.patch<FoodReview>(`/reviews/${id}/`, payload);
    return data;
  },

  deleteReview: async (id: number) => {
    await apiClient.delete(`/reviews/${id}/`);
  },

  toggleHelpful: async (id: number) => {
    const { data } = await apiClient.post<{
      review_id: number;
      helpful_count: number;
      is_helpful: boolean;
    }>(`/reviews/${id}/helpful/`);
    return data;
  },
};
