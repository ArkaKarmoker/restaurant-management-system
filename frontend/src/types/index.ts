export type UserRole = "ADMIN" | "STAFF" | "CUSTOMER";

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  phone: string;
  address: string;
  is_active: boolean;
  date_joined: string;
  orders_count?: number;
  total_spent?: string;
}

export interface AuthResponse {
  message: string;
  user: User;
  access: string;
  refresh: string;
}

export type CategoryIconKey =
  | "utensils"
  | "pizza"
  | "burger"
  | "drumstick"
  | "soup"
  | "cup-soda"
  | "coffee"
  | "cake-slice"
  | "ice-cream-bowl"
  | "flame"
  | "salad"
  | "fish"
  | "croissant"
  | "cooking-pot"
  | "chef-hat";

export interface Category {
  id: number;
  name: string;
  slug: string;
  parent?: number | null;
  parent_name?: string | null;
  subcategories_count?: number;
  icon?: CategoryIconKey | string;
  description: string;
  food_count: number;
  available_food_count: number;
  created_at: string;
  updated_at: string;
}

export interface CategoryTreeNode {
  id: number;
  name: string;
  slug: string;
  icon?: CategoryIconKey | string;
  description: string;
  parent: number | null;
  food_count: number;
  available_food_count: number;
  total_food_count: number;
  total_available_food_count: number;
  children: CategoryTreeNode[];
}

export interface FoodAddOn {
  id: number;
  name: string;
  price: string;
  is_available: boolean;
  food_count?: number;
  created_at?: string;
  updated_at?: string;
}

export type FoodDiscountType = "NONE" | "PERCENTAGE" | "FIXED";

export interface FoodVariation {
  id: number;
  name: string;
  price: string;
  sale_price?: string | null;
  effective_price?: string;
  has_discount?: boolean;
  discount_percentage?: number;
  is_default: boolean;
  is_available: boolean;
  display_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface OrderItemAddOnSnapshot {
  id: number;
  name: string;
  price: string;
}

export interface FoodItem {
  id: number;
  name: string;
  description: string;
  image: string | null;
  category: number;
  category_name: string;
  price: string;
  discount_type?: FoodDiscountType;
  discount_value?: string;
  discount_starts_at?: string | null;
  discount_ends_at?: string | null;
  effective_price?: string;
  is_dish_discount_active?: boolean;
  has_active_discount?: boolean;
  max_discount_percentage?: number;
  discount_badge?: string;
  is_available: boolean;
  stock_quantity?: number | null;
  track_stock?: boolean;
  is_out_of_stock?: boolean;
  is_low_stock?: boolean;
  is_featured: boolean;
  preparation_time: number;
  average_rating?: number | null;
  review_count?: number;
  addons?: FoodAddOn[];
  variations?: FoodVariation[];
  created_at: string;
  updated_at: string;
}

export type ReviewSortOption = "newest" | "helpful" | "highest" | "lowest";

export interface FoodReview {
  id: number;
  food_item: number;
  food_name: string;
  food_image?: string | null;
  user: number;
  user_name: string;
  user_username: string;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: boolean;
  is_approved: boolean;
  admin_reply: string;
  admin_replied_at: string | null;
  helpful_count: number;
  is_helpful: boolean;
  is_owner: boolean;
  created_at: string;
  updated_at: string;
}

export interface FoodReviewsResponse {
  food_id: number;
  average_rating: number | null;
  review_count: number;
  rating_breakdown: Record<"1" | "2" | "3" | "4" | "5", number>;
  my_review: FoodReview | null;
  can_review: boolean;
  has_verified_purchase: boolean;
  reviews: FoodReview[];
}

export type TableStatus = "Available" | "Reserved" | "Occupied";

export interface RestaurantTable {
  id: number;
  table_number: string;
  seating_capacity: number;
  status: TableStatus;
  location: string;
  created_at: string;
  updated_at: string;
}

export interface CartItem {
  id: number;
  food_item: number;
  food_item_detail: FoodItem;
  variation?: number | null;
  selected_variation?: FoodVariation | null;
  selected_addons?: FoodAddOn[];
  quantity: number;
  original_unit_price?: string;
  unit_price?: string;
  item_discount_amount?: string;
  discount_label?: string;
  subtotal: string;
  is_available: boolean;
  created_at: string;
  updated_at: string;
}

export interface Cart {
  id: number;
  items: CartItem[];
  total_items: number;
  original_subtotal?: string;
  item_discount_total?: string;
  subtotal: string;
  total_amount: string;
  has_unavailable_items: boolean;
  updated_at: string;
}

export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Preparing"
  | "Ready"
  | "Completed"
  | "Cancelled";

export type OrderType = "Dine-In" | "Takeaway" | "Delivery";

export type PaymentMethod = "Cash" | "Card" | "Mobile Banking" | "Stripe" | "bKash";
export type PaymentProvider = "stripe" | "bkash";
export type PaymentStatus = "Pending" | "Paid";

export interface PaymentMethodConfig {
  id: number;
  method: PaymentMethod;
  label: string;
  is_active: boolean;
  display_order: number;
  updated_at: string;
}

export interface OrderItem {
  id: number;
  food_item: number | null;
  food_name: string;
  food_image: string | null;
  variation_name?: string;
  variation_price?: string | null;
  quantity: number;
  original_unit_price?: string | null;
  unit_price: string;
  item_discount_amount?: string;
  discount_label?: string;
  subtotal: string;
  addons_snapshot?: OrderItemAddOnSnapshot[];
}

export interface Payment {
  id: number;
  bill_number: string;
  order: number;
  order_number: string;
  order_status: OrderStatus;
  customer_name: string;
  customer_username: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  amount: string;
  transaction_reference: string;
  gateway_provider?: string;
  gateway_payment_id?: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  customer: number;
  customer_username: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  table: number | null;
  table_number: string | null;
  order_type: OrderType;
  notes: string;
  delivery_address: string;
  subtotal: string;
  item_discount_total?: string;
  coupon?: number | null;
  coupon_code?: string;
  discount_amount?: string;
  vat_percentage_snapshot?: string;
  vat_amount?: string;
  service_charge_amount?: string;
  delivery_fee_amount?: string;
  total_amount: string;
  status: OrderStatus;
  items: OrderItem[];
  payment: Payment;
  created_at: string;
  updated_at: string;
}

export interface PosOrderMeta {
  cashier_name: string;
  guest_name: string;
  guest_phone: string;
  discount_percent: string;
  discount_amount: string;
  cash_received: string | null;
  change_due: string | null;
}

export interface PosOrderResponse extends Order {
  pos_meta: PosOrderMeta;
}

export interface OrderBillResponse {
  restaurant_name: string;
  bill_number: string;
  order: Order;
  payment: Payment;
  settings?: RestaurantSettings;
}

export interface RestaurantSettings {
  restaurant_name: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  currency_code: string;
  currency_symbol: string;
  auto_exchange_rate?: boolean;
  currency_exchange_rate?: string;
  exchange_rate_updated_at?: string | null;
  bin_number: string;
  vat_percentage: string;
  service_charge_percentage: string;
  delivery_fee: string;
  free_delivery_threshold: string | null;
  receipt_footer: string;
  demo_mode?: boolean;
  demo_reset_interval_hours?: number;
  updated_at?: string;
}

export interface ExchangeRatesResponse {
  base_code: string;
  rates: Record<string, number>;
  source: "live" | "fallback" | "base";
  cached: boolean;
  fetched_at: string;
  provider_updated_at: string | null;
  attribution: string;
  provider_url: string;
}

export type DiscountType = "PERCENTAGE" | "FIXED";

export interface Coupon {
  id: number;
  code: string;
  description: string;
  discount_type: DiscountType;
  discount_value: string;
  min_order_amount: string;
  max_discount_amount: string | null;
  usage_limit: number | null;
  used_count: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  is_currently_valid?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CouponValidationResponse {
  valid: boolean;
  coupon: Coupon;
  discount_amount: string;
  subtotal_after_discount: string;
}

export interface DashboardStats {
  total_food_items: number;
  available_food_items: number;
  total_categories: number;
  total_customers: number;
  total_tables: number;
  available_tables: number;
  total_orders: number;
  todays_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  total_sales: string;
  todays_sales: string;
  orders_by_status: { status: OrderStatus; count: number }[];
  sales_trend: { date: string; label: string; sales: number; orders: number }[];
  top_foods: { food_name: string; quantity_sold: number; revenue: string }[];
  recent_orders: Order[];
}

export interface SalesReport {
  start_date: string;
  end_date: string;
  summary: {
    total_revenue: string;
    valid_sales_count: number;
    total_orders_in_period: number;
    cancelled_orders_count: number;
    average_order_value: string;
  };
  daily_sales: { date: string; label: string; orders_count: number; revenue: number }[];
  category_sales: { category: string; items_sold: number; revenue: number }[];
  payment_methods: { payment_method: PaymentMethod; count: number; revenue: number }[];
  top_selling_items: { food_name: string; quantity_sold: number; revenue: string }[];
}
