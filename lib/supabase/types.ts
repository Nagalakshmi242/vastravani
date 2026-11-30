import type { SupabaseClient, User } from "@supabase/supabase-js";

export type UserRole = "customer" | "weaver" | "admin";

export type PreferredLanguage = "te" | "ta" | "kn" | "en" | "hi";

export type WeaverVerificationStatus = "pending" | "verified" | "rejected" | "suspended";

export type Profile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  preferred_language: PreferredLanguage;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

export type WeaverProfile = {
  id: string;
  user_id: string;
  business_name: string | null;
  description: string | null;
  location: string | null;
  experience_years: number | null;
  verification_status: WeaverVerificationStatus;
  created_at: string;
  updated_at: string;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
};

export type Product = {
  id: string;
  weaver_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number; // integer paise
  material: string | null;
  available_colours: string[];
  customisable: boolean;
  availability_status: string;
  created_at: string;
  updated_at: string;
};

export type ProductImage = {
  id: string;
  product_id: string;
  storage_path: string;
  alt_text: string | null;
  display_order: number;
};

export type Address = {
  id: string;
  user_id: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  created_at: string;
};

export type CurrentAuth = {
  user: User;
  profile: Profile | null;
};

export type AppSupabaseClient = SupabaseClient;

export const USER_ROLES: UserRole[] = ["customer", "weaver", "admin"];
export const PREFERRED_LANGUAGES: PreferredLanguage[] = ["te", "ta", "kn", "en", "hi"];

export type OrderStatus =
  | "pending"
  | "payment_pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentStatus =
  | "payment_pending"
  | "paid"
  | "failed"
  | "cancelled"
  | "refund_pending"
  | "refunded";

export type FulfilmentStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type Order = {
  id: string;
  order_number: string;
  customer_id: string;
  idempotency_key: string;
  total_paise: number;
  currency: string;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  payment_provider: string;
  shipping_address_id: string | null;
  shipping_recipient_name: string | null;
  shipping_address_line: string;
  shipping_city: string;
  shipping_state: string;
  shipping_postal_code: string;
  shipping_country: string;
  notes: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  weaver_id: string;
  product_name: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
  fulfilment_status: FulfilmentStatus;
  created_at: string;
  updated_at: string;
};

export type PaymentTransaction = {
  id: string;
  order_id: string;
  provider: string;
  provider_order_id: string | null;
  provider_payment_id: string | null;
  amount_paise: number;
  currency: string;
  status: string;
  failure_reason: string | null;
  verified_via: string | null;
  created_at: string;
  updated_at: string;
};
