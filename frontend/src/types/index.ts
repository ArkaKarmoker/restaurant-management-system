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
  icon?: CategoryIconKey | string;
  description: string;
  food_count: number;
  available_food_count: number;
  created_at: string;
  updated_at: string;
}

export interface FoodItem {
  id: number;
  name: string;
  description: string;
  image: string | null;
  category: number;
  category_name: string;
  price: string;
  is_available: boolean;
  is_featured: boolean;
  preparation_time: number;
  created_at: string;
  updated_at: string;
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
  quantity: number;
  subtotal: string;
  is_available: boolean;
  created_at: string;
  updated_at: string;
}

export interface Cart {
  id: number;
  items: CartItem[];
  total_items: number;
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

export type PaymentMethod = "Cash" | "Card" | "Mobile Banking";
export type PaymentStatus = "Pending" | "Paid";

export interface OrderItem {
  id: number;
  food_item: number | null;
  food_name: string;
  food_image: string | null;
  quantity: number;
  unit_price: string;
  subtotal: string;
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
  total_amount: string;
  status: OrderStatus;
  items: OrderItem[];
  payment: Payment;
  created_at: string;
  updated_at: string;
}

export interface OrderBillResponse {
  restaurant_name: string;
  bill_number: string;
  order: Order;
  payment: Payment;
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
