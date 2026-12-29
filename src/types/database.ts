export type StaffRole = 'shop' | 'admin';

export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'accepted',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  preparing: 'Preparing',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export interface StaffRoleRow {
  user_id: string;
  email: string;
  role: StaffRole;
  created_at: string;
}

export interface Shop {
  id: string;
  name: string;
  owner_id: string | null;
  active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  sort_order: number;
  active: boolean;
  created_at?: string;
}

export interface Product {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  description: string;
  image_url: string | null;
  price: number;
  in_stock: boolean;
  active: boolean;
  suggested?: boolean;
  created_at?: string;
}

export interface Banner {
  id: string;
  title: string;
  text: string;
  image_url: string | null;
  category_id: string | null;
  sort_order: number;
  active: boolean;
  created_at?: string;
}

export interface CampusOffer {
  id: string;
  title: string;
  text: string;
  image_url: string | null;
  category_id: string | null;
  sort_order: number;
  active: boolean;
  created_at?: string;
}

export interface Settings {
  id: number;
  whatsapp_number: string;
  bw_rate: number;
  color_rate: number;
  delivery_fee: number;
  platform_fee: number;
  delivery_slots: string[];
  hostels: string[];
  updated_at?: string;
}

export interface OrderRecord {
  id: string;
  order_number: number;
  customer_name: string;
  customer_phone: string;
  hostel: string;
  delivery_slot: string;
  subtotal: number;
  delivery_fee: number;
  platform_fee: number;
  total: number;
  created_at: string;
}

export interface ShopOrderRecord {
  id: string;
  order_id: string;
  shop_id: string;
  status: OrderStatus;
  updated_at: string;
}

export interface OrderItemRecord {
  id: string;
  shop_order_id: string;
  product_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
}

export interface ShopOrderView {
  shop_order_id: string;
  order_id: string;
  order_number: number;
  shop_id: string;
  shop_name: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  hostel: string;
  delivery_slot: string;
  created_at: string;
  updated_at: string;
  items: Array<{
    id: string;
    product_id: string | null;
    name: string;
    quantity: number;
    unit_price: number;
  }>;
}

export interface AdminOrderView extends OrderRecord {
  shop_orders: Array<{
    id: string;
    shop_id: string;
    shop_name: string;
    status: OrderStatus;
    items: OrderItemRecord[];
  }>;
}

export interface AdminCustomerSummary {
  customer_phone: string;
  customer_name: string;
  hostel: string;
  order_count: number;
  total_spent: number;
  total_fees: number;
  last_order_at: string;
}

export interface PlaceOrderConfirmation {
  order_id: string;
  order_number: number;
  code: string;
  hostel: string;
  delivery_slot: string;
  customer_name: string;
  customer_phone: string;
  subtotal: number;
  delivery_fee: number;
  platform_fee: number;
  total: number;
  items: Array<{
    product_id: string;
    name: string;
    quantity: number;
    unit_price: number;
  }>;
  created_at: string;
}
