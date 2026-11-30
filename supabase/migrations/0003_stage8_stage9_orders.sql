-- VoiceWeave Stage 9: Shopping cart, orders, order items, and Razorpay sandbox payments.
--
-- NON-DESTRUCTIVE + RERUN-SAFE. This migration:
--   * does NOT modify 0001_stage3_auth_catalogue.sql or 0002_stage4_storage.sql.
--   * does NOT drop, truncate, delete, or overwrite existing tables, columns, or data.
--   * does NOT execute automatically. Review and run manually in VoiceWeaver-staging SQL Editor.
--   * stores NO card numbers, CVVs, UPI PINs, or payment secrets.
--   * restricts direct table writes on orders/order_items/payment_transactions; mutations run via
--     hardened SECURITY DEFINER RPCs or server-side verified payment/webhook handlers (service_role).

-- ---------------------------------------------------------------------------
-- Preflight check: verify Stage 3 prerequisites exist.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.weaver_profiles') IS NULL
     OR to_regclass('public.products') IS NULL
     OR to_regclass('public.addresses') IS NULL
  THEN
    RAISE EXCEPTION 'Stage9 preflight failed: Stage 3 tables do not exist. Apply 0001_stage3_auth_catalogue.sql first.';
  END IF;

  IF to_regprocedure('public.is_admin()') IS NULL
     OR to_regprocedure('public.is_verified_weaver(uuid)') IS NULL
     OR to_regprocedure('public.is_weaver_owner(uuid)') IS NULL
     OR to_regprocedure('public.set_updated_at()') IS NULL
  THEN
    RAISE EXCEPTION 'Stage9 preflight failed: required Stage 3 helper functions do not exist.';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- cart_items (optional DB persistence for signed-in customers)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS cart_items_user_id_idx ON public.cart_items (user_id);

DROP TRIGGER IF EXISTS cart_items_set_updated_at ON public.cart_items;
CREATE TRIGGER cart_items_set_updated_at
BEFORE UPDATE ON public.cart_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- orders
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE
    DEFAULT ('VW-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  customer_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL,
  total_paise integer NOT NULL CHECK (total_paise >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  order_status text NOT NULL DEFAULT 'payment_pending'
    CHECK (order_status IN (
      'pending',
      'payment_pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled'
    )),
  payment_status text NOT NULL DEFAULT 'payment_pending'
    CHECK (payment_status IN (
      'payment_pending',
      'paid',
      'failed',
      'cancelled',
      'refund_pending',
      'refunded'
    )),
  payment_provider text NOT NULL DEFAULT 'razorpay_sandbox'
    CHECK (payment_provider IN ('razorpay_sandbox')),
  shipping_address_id uuid REFERENCES public.addresses (id) ON DELETE SET NULL,
  shipping_recipient_name text,
  shipping_address_line text NOT NULL,
  shipping_city text NOT NULL,
  shipping_state text NOT NULL,
  shipping_postal_code text NOT NULL,
  shipping_country text NOT NULL DEFAULT 'India',
  notes text,
  paid_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS orders_customer_id_created_at_idx ON public.orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_order_status_idx ON public.orders (order_status);
CREATE INDEX IF NOT EXISTS orders_payment_status_idx ON public.orders (payment_status);

DROP TRIGGER IF EXISTS orders_set_updated_at ON public.orders;
CREATE TRIGGER orders_set_updated_at
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- order_items (snapshots product name and unit price at purchase time)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products (id) ON DELETE SET NULL,
  weaver_id uuid NOT NULL REFERENCES public.weaver_profiles (user_id) ON DELETE RESTRICT,
  product_name text NOT NULL,
  unit_price_paise integer NOT NULL CHECK (unit_price_paise >= 0),
  quantity integer NOT NULL CHECK (quantity >= 1 AND quantity <= 20),
  line_total_paise integer NOT NULL CHECK (line_total_paise >= 0),
  fulfilment_status text NOT NULL DEFAULT 'pending'
    CHECK (fulfilment_status IN (
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled'
    )),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_weaver_id_created_at_idx ON public.order_items (weaver_id, created_at DESC);

DROP TRIGGER IF EXISTS order_items_set_updated_at ON public.order_items;
CREATE TRIGGER order_items_set_updated_at
BEFORE UPDATE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- payment_transactions (sandbox gateway references only; no sensitive payment credentials)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'razorpay_sandbox'
    CHECK (provider IN ('razorpay_sandbox')),
  provider_order_id text UNIQUE,
  provider_payment_id text UNIQUE,
  amount_paise integer NOT NULL CHECK (amount_paise >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'attempted', 'paid', 'failed', 'cancelled', 'refund_pending', 'refunded')),
  failure_reason text,
  verified_via text CHECK (verified_via IN ('checkout_signature', 'webhook', 'admin_reconcile')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_transactions_order_id_idx ON public.payment_transactions (order_id);
CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_one_created_per_order_idx
  ON public.payment_transactions (order_id)
  WHERE (status = 'created');

DROP TRIGGER IF EXISTS payment_transactions_set_updated_at ON public.payment_transactions;
CREATE TRIGGER payment_transactions_set_updated_at
BEFORE UPDATE ON public.payment_transactions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- payment_webhook_events (idempotent webhook deduplication)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'razorpay_sandbox'
    CHECK (provider IN ('razorpay_sandbox')),
  provider_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  provider_order_id text,
  provider_payment_id text,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- RLS ownership helpers (SECURITY DEFINER avoids recursive RLS evaluation)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_order_customer(target_order_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = target_order_id
      AND o.customer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_order_weaver(target_order_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
    WHERE o.id = target_order_id
      AND o.payment_status IN ('paid', 'refund_pending', 'refunded')
      AND public.is_weaver_owner(oi.weaver_id)
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_order_customer(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_order_customer(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_order_customer(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_order_customer(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_order_weaver(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_order_weaver(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_order_weaver(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_order_weaver(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Server-enforced order RPCs (never trust browser prices or totals)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_customer_order(
  p_address_id uuid,
  p_items jsonb,
  p_idempotency_key text,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_role text;
  v_full_name text;
  v_clean_key text;
  v_clean_notes text;
  v_existing_order_id uuid;
  v_addr record;
  v_elem jsonb;
  v_raw_pid text;
  v_raw_qty text;
  v_item record;
  v_product record;
  v_order_id uuid;
  v_total_paise bigint := 0;
  v_item_count integer := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.role, p.full_name
    INTO v_role, v_full_name
    FROM public.profiles p
   WHERE p.id = v_user_id;

  IF v_role IS DISTINCT FROM 'customer' THEN
    RAISE EXCEPTION 'Only customer accounts can place orders';
  END IF;

  v_clean_key := trim(coalesce(p_idempotency_key, ''));
  IF length(v_clean_key) < 8 OR length(v_clean_key) > 120 THEN
    RAISE EXCEPTION 'Invalid idempotency key';
  END IF;

  -- Serialize concurrent requests for the same (customer_id, idempotency_key).
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext(v_clean_key));

  -- Idempotent return if this customer already created an order with this key.
  SELECT o.id
    INTO v_existing_order_id
    FROM public.orders o
   WHERE o.customer_id = v_user_id
     AND o.idempotency_key = v_clean_key;

  IF v_existing_order_id IS NOT NULL THEN
    RETURN v_existing_order_id;
  END IF;

  IF p_address_id IS NULL THEN
    RAISE EXCEPTION 'Delivery address is required';
  END IF;

  SELECT a.id, a.address_line, a.city, a.state, a.postal_code, a.country
    INTO v_addr
    FROM public.addresses a
   WHERE a.id = p_address_id
     AND a.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Delivery address not found';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  IF jsonb_array_length(p_items) > 25 THEN
    RAISE EXCEPTION 'Too many line items in a single order';
  END IF;

  -- Validate every JSON element shape and types BEFORE casting to uuid / integer.
  FOR v_elem IN
    SELECT elem FROM jsonb_array_elements(p_items) AS elem
  LOOP
    IF jsonb_typeof(v_elem) <> 'object' THEN
      RAISE EXCEPTION 'Invalid item entry in order payload';
    END IF;

    v_raw_pid := trim(coalesce(v_elem ->> 'product_id', ''));
    IF v_raw_pid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Invalid product_id in order items';
    END IF;

    IF (v_elem -> 'quantity') IS NULL OR jsonb_typeof(v_elem -> 'quantity') <> 'number' THEN
      RAISE EXCEPTION 'Item quantity must be a whole number between 1 and 20';
    END IF;

    v_raw_qty := trim(coalesce(v_elem ->> 'quantity', ''));
    IF v_raw_qty !~ '^[0-9]{1,2}$' OR v_raw_qty::integer < 1 OR v_raw_qty::integer > 20 THEN
      RAISE EXCEPTION 'Item quantity must be a whole number between 1 and 20';
    END IF;
  END LOOP;

  v_clean_notes := nullif(left(trim(coalesce(p_notes, '')), 500), '');

  -- Aggregate quantities per product_id and validate all products before inserting.
  FOR v_item IN
    SELECT
      (elem ->> 'product_id')::uuid AS product_id,
      sum((elem ->> 'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem ->> 'product_id')::uuid
  LOOP
    v_item_count := v_item_count + 1;
    IF v_item.quantity IS NULL OR v_item.quantity < 1 OR v_item.quantity > 20 THEN
      RAISE EXCEPTION 'Item quantity must be between 1 and 20';
    END IF;

    SELECT p.id, p.name, p.price, p.weaver_id, p.availability_status
      INTO v_product
      FROM public.products p
     WHERE p.id = v_item.product_id
     FOR SHARE;

    IF NOT FOUND OR v_product.availability_status <> 'active' OR NOT public.is_verified_weaver(v_product.weaver_id) THEN
      RAISE EXCEPTION 'One or more selected products are no longer available';
    END IF;

    v_total_paise := v_total_paise + (v_product.price::bigint * v_item.quantity::bigint);
  END LOOP;

  IF v_item_count = 0 OR v_total_paise <= 0 OR v_total_paise > 2147483647 THEN
    RAISE EXCEPTION 'Invalid order total';
  END IF;

  INSERT INTO public.orders (
    customer_id,
    idempotency_key,
    total_paise,
    currency,
    order_status,
    payment_status,
    payment_provider,
    shipping_address_id,
    shipping_recipient_name,
    shipping_address_line,
    shipping_city,
    shipping_state,
    shipping_postal_code,
    shipping_country,
    notes
  )
  VALUES (
    v_user_id,
    v_clean_key,
    v_total_paise::integer,
    'INR',
    'payment_pending',
    'payment_pending',
    'razorpay_sandbox',
    v_addr.id,
    nullif(trim(coalesce(v_full_name, '')), ''),
    v_addr.address_line,
    v_addr.city,
    v_addr.state,
    v_addr.postal_code,
    v_addr.country,
    v_clean_notes
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN
    SELECT
      (elem ->> 'product_id')::uuid AS product_id,
      sum((elem ->> 'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem ->> 'product_id')::uuid
  LOOP
    SELECT p.id, p.name, p.price, p.weaver_id
      INTO v_product
      FROM public.products p
     WHERE p.id = v_item.product_id;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      weaver_id,
      product_name,
      unit_price_paise,
      quantity,
      line_total_paise,
      fulfilment_status
    )
    VALUES (
      v_order_id,
      v_product.id,
      v_product.weaver_id,
      v_product.name,
      v_product.price,
      v_item.quantity,
      v_product.price * v_item.quantity,
      'pending'
    );
  END LOOP;

  DELETE FROM public.cart_items
   WHERE user_id = v_user_id
     AND product_id IN (
       SELECT (elem ->> 'product_id')::uuid
       FROM jsonb_array_elements(p_items) AS elem
     );

  RETURN v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.customer_cancel_order(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT o.id, o.customer_id, o.order_status, o.payment_status
    INTO v_order
    FROM public.orders o
   WHERE o.id = p_order_id
   FOR UPDATE;

  IF NOT FOUND OR v_order.customer_id <> auth.uid() THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.order_status NOT IN ('pending', 'payment_pending')
     OR v_order.payment_status NOT IN ('payment_pending', 'failed', 'cancelled')
  THEN
    RAISE EXCEPTION 'Order can no longer be cancelled directly';
  END IF;

  UPDATE public.orders
     SET order_status = 'cancelled',
         payment_status = CASE
           WHEN payment_status = 'payment_pending' THEN 'cancelled'
           ELSE payment_status
         END,
         cancelled_at = now(),
         updated_at = now()
   WHERE id = p_order_id;

  UPDATE public.order_items
     SET fulfilment_status = 'cancelled',
         updated_at = now()
   WHERE order_id = p_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.weaver_update_order_item_status(
  p_order_item_id uuid,
  p_next_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item record;
  v_order record;
  v_derived_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_next_status NOT IN ('confirmed', 'processing', 'shipped', 'delivered') THEN
    RAISE EXCEPTION 'Invalid fulfilment status';
  END IF;

  SELECT oi.id, oi.order_id, oi.weaver_id, oi.fulfilment_status
    INTO v_item
    FROM public.order_items oi
   WHERE oi.id = p_order_item_id
   FOR UPDATE;

  IF NOT FOUND OR NOT public.is_weaver_owner(v_item.weaver_id) THEN
    RAISE EXCEPTION 'Order item not found or not owned by your account';
  END IF;

  SELECT o.id, o.payment_status, o.order_status
    INTO v_order
    FROM public.orders o
   WHERE o.id = v_item.order_id
   FOR UPDATE;

  IF v_order.payment_status <> 'paid' OR v_order.order_status = 'cancelled' THEN
    RAISE EXCEPTION 'Only paid active orders can be fulfilled';
  END IF;

  IF v_item.fulfilment_status = 'cancelled' OR v_item.fulfilment_status = 'delivered' THEN
    RAISE EXCEPTION 'Order item status cannot be changed further';
  END IF;

  IF (v_item.fulfilment_status = 'pending' AND p_next_status NOT IN ('confirmed', 'processing'))
     OR (v_item.fulfilment_status = 'confirmed' AND p_next_status NOT IN ('processing', 'shipped'))
     OR (v_item.fulfilment_status = 'processing' AND p_next_status <> 'shipped')
     OR (v_item.fulfilment_status = 'shipped' AND p_next_status <> 'delivered')
  THEN
    RAISE EXCEPTION 'Invalid status transition from % to %', v_item.fulfilment_status, p_next_status;
  END IF;

  UPDATE public.order_items
     SET fulfilment_status = p_next_status,
         updated_at = now()
   WHERE id = p_order_item_id;

  SELECT
    CASE
      WHEN bool_and(fulfilment_status = 'delivered') THEN 'delivered'
      WHEN bool_or(fulfilment_status = 'shipped') THEN 'shipped'
      WHEN bool_or(fulfilment_status = 'processing') THEN 'processing'
      ELSE 'confirmed'
    END
    INTO v_derived_status
    FROM public.order_items
   WHERE order_id = v_item.order_id
     AND fulfilment_status <> 'cancelled';

  IF v_derived_status IS NOT NULL THEN
    UPDATE public.orders
       SET order_status = v_derived_status,
           updated_at = now()
     WHERE id = v_item.order_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id uuid,
  p_next_order_status text,
  p_next_payment_status text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order record;
  v_target_payment text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin required';
  END IF;

  IF p_next_order_status NOT IN ('pending', 'payment_pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid order_status';
  END IF;

  SELECT o.id, o.order_status, o.payment_status
    INTO v_order
    FROM public.orders o
   WHERE o.id = p_order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  v_target_payment := coalesce(p_next_payment_status, v_order.payment_status);

  -- Admins cannot mark unpaid orders as paid without verified gateway settlement.
  IF v_target_payment = 'paid' AND v_order.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'Payment status cannot be manually forced to paid without verified gateway confirmation';
  END IF;

  IF v_target_payment NOT IN ('payment_pending', 'paid', 'failed', 'cancelled', 'refund_pending', 'refunded') THEN
    RAISE EXCEPTION 'Invalid payment_status';
  END IF;

  IF p_next_order_status IN ('confirmed', 'processing', 'shipped', 'delivered') AND v_target_payment <> 'paid' THEN
    RAISE EXCEPTION 'Unpaid orders cannot be moved to fulfilment status';
  END IF;

  UPDATE public.orders
     SET order_status = p_next_order_status,
         payment_status = v_target_payment,
         cancelled_at = CASE
           WHEN p_next_order_status = 'cancelled' AND cancelled_at IS NULL THEN now()
           ELSE cancelled_at
         END,
         updated_at = now()
   WHERE id = p_order_id;

  IF p_next_order_status = 'cancelled' THEN
    UPDATE public.order_items
       SET fulfilment_status = 'cancelled',
           updated_at = now()
     WHERE order_id = p_order_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_customer_order(uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_customer_order(uuid, jsonb, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.customer_cancel_order(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.weaver_update_order_item_status(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.weaver_update_order_item_status(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_update_order_status(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(uuid, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Atomic payment settlement RPCs (service_role ONLY; never callable by anon/authenticated)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_razorpay_payment_paid(
  p_order_id uuid,
  p_provider_order_id text,
  p_provider_payment_id text,
  p_amount_paise integer,
  p_verified_via text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx record;
  v_order record;
BEGIN
  IF p_verified_via NOT IN ('checkout_signature', 'webhook') THEN
    RAISE EXCEPTION 'Invalid settlement verification source';
  END IF;

  IF trim(coalesce(p_provider_order_id, '')) = ''
     OR trim(coalesce(p_provider_payment_id, '')) = ''
     OR p_amount_paise IS NULL
     OR p_amount_paise <= 0
  THEN
    RAISE EXCEPTION 'Incomplete payment settlement parameters';
  END IF;

  SELECT pt.id, pt.order_id, pt.amount_paise, pt.status, pt.provider_payment_id
    INTO v_tx
    FROM public.payment_transactions pt
   WHERE pt.provider_order_id = trim(p_provider_order_id);

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  IF p_order_id IS NOT NULL AND v_tx.order_id <> p_order_id THEN
    RAISE EXCEPTION 'Payment transaction order mismatch';
  END IF;

  -- Consistent lock order: orders -> payment_transactions -> order_items.
  SELECT o.id, o.total_paise, o.order_status, o.payment_status, o.paid_at
    INTO v_order
    FROM public.orders o
   WHERE o.id = v_tx.order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  SELECT pt.id, pt.order_id, pt.amount_paise, pt.status, pt.provider_payment_id
    INTO v_tx
    FROM public.payment_transactions pt
   WHERE pt.id = v_tx.id
   FOR UPDATE;

  IF v_tx.amount_paise <> p_amount_paise OR v_order.total_paise <> p_amount_paise THEN
    RAISE EXCEPTION 'Payment amount mismatch';
  END IF;

  -- Idempotent return if already settled with the same payment ID.
  IF v_order.payment_status = 'paid' AND v_tx.status = 'paid' THEN
    IF v_tx.provider_payment_id IS NOT DISTINCT FROM trim(p_provider_payment_id) THEN
      RETURN 'already_paid';
    END IF;
    RAISE EXCEPTION 'Order already settled with a different payment ID';
  END IF;

  -- Never convert a cancelled or refunded order into a paid/confirmed order.
  IF v_order.order_status = 'cancelled'
     OR v_order.payment_status IN ('cancelled', 'refund_pending', 'refunded')
  THEN
    UPDATE public.payment_transactions
       SET provider_payment_id = coalesce(provider_payment_id, trim(p_provider_payment_id)),
           status = CASE WHEN status = 'refunded' THEN 'refunded' ELSE 'refund_pending' END,
           verified_via = p_verified_via,
           failure_reason = 'Late payment captured for cancelled order; manual refund reconciliation required',
           updated_at = now()
     WHERE id = v_tx.id;

    UPDATE public.orders
       SET payment_status = CASE WHEN payment_status = 'refunded' THEN 'refunded' ELSE 'refund_pending' END,
           updated_at = now()
     WHERE id = v_order.id;

    RETURN 'cancelled_order_late_payment';
  END IF;

  IF v_order.payment_status NOT IN ('payment_pending', 'failed') THEN
    RAISE EXCEPTION 'Order is not in a payable state (%)', v_order.payment_status;
  END IF;

  UPDATE public.payment_transactions
     SET provider_payment_id = trim(p_provider_payment_id),
         status = 'paid',
         verified_via = p_verified_via,
         failure_reason = NULL,
         updated_at = now()
   WHERE id = v_tx.id;

  UPDATE public.orders
     SET payment_status = 'paid',
         order_status = 'confirmed',
         paid_at = coalesce(paid_at, now()),
         updated_at = now()
   WHERE id = v_order.id;

  UPDATE public.order_items
     SET fulfilment_status = 'confirmed',
         updated_at = now()
   WHERE order_id = v_order.id
     AND fulfilment_status = 'pending';

  RETURN 'settled';
END;
$$;

CREATE OR REPLACE FUNCTION public.settle_razorpay_payment_failed(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_failure_reason text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx record;
  v_order record;
BEGIN
  IF trim(coalesce(p_provider_order_id, '')) = '' THEN
    RETURN 'not_found';
  END IF;

  SELECT pt.id, pt.order_id, pt.status
    INTO v_tx
    FROM public.payment_transactions pt
   WHERE pt.provider_order_id = trim(p_provider_order_id);

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  SELECT o.id, o.order_status, o.payment_status
    INTO v_order
    FROM public.orders o
   WHERE o.id = v_tx.order_id
   FOR UPDATE;

  SELECT pt.id, pt.order_id, pt.status
    INTO v_tx
    FROM public.payment_transactions pt
   WHERE pt.id = v_tx.id
   FOR UPDATE;

  IF v_order.payment_status = 'paid' OR v_tx.status = 'paid' THEN
    RETURN 'already_paid';
  END IF;

  IF v_order.order_status = 'cancelled' THEN
    RETURN 'order_cancelled';
  END IF;

  UPDATE public.payment_transactions
     SET provider_payment_id = coalesce(nullif(trim(p_provider_payment_id), ''), provider_payment_id),
         status = 'failed',
         failure_reason = left(coalesce(nullif(trim(p_failure_reason), ''), 'Payment failed'), 200),
         verified_via = 'webhook',
         updated_at = now()
   WHERE id = v_tx.id;

  UPDATE public.orders
     SET payment_status = 'failed',
         updated_at = now()
   WHERE id = v_order.id
     AND payment_status = 'payment_pending';

  RETURN 'recorded_failure';
END;
$$;

CREATE OR REPLACE FUNCTION public.settle_razorpay_refund_processed(
  p_provider_payment_id text,
  p_refund_amount_paise integer DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx record;
  v_order record;
BEGIN
  IF trim(coalesce(p_provider_payment_id, '')) = '' THEN
    RETURN 'not_found';
  END IF;

  SELECT pt.id, pt.order_id, pt.amount_paise, pt.status
    INTO v_tx
    FROM public.payment_transactions pt
   WHERE pt.provider_payment_id = trim(p_provider_payment_id);

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  SELECT o.id, o.order_status, o.payment_status, o.cancelled_at
    INTO v_order
    FROM public.orders o
   WHERE o.id = v_tx.order_id
   FOR UPDATE;

  SELECT pt.id, pt.order_id, pt.amount_paise, pt.status
    INTO v_tx
    FROM public.payment_transactions pt
   WHERE pt.id = v_tx.id
   FOR UPDATE;

  IF v_tx.status = 'refunded' AND v_order.payment_status = 'refunded' THEN
    RETURN 'already_refunded';
  END IF;

  IF v_tx.status NOT IN ('paid', 'refund_pending') THEN
    RAISE EXCEPTION 'Cannot mark non-settled transaction as refunded (%)', v_tx.status;
  END IF;

  IF p_refund_amount_paise IS NOT NULL AND p_refund_amount_paise <> v_tx.amount_paise THEN
    RAISE EXCEPTION 'Refund amount mismatch';
  END IF;

  UPDATE public.payment_transactions
     SET status = 'refunded',
         verified_via = 'webhook',
         updated_at = now()
   WHERE id = v_tx.id;

  UPDATE public.orders
     SET payment_status = 'refunded',
         order_status = 'cancelled',
         cancelled_at = coalesce(cancelled_at, now()),
         updated_at = now()
   WHERE id = v_order.id;

  UPDATE public.order_items
     SET fulfilment_status = 'cancelled',
         updated_at = now()
   WHERE order_id = v_order.id
     AND fulfilment_status <> 'cancelled';

  RETURN 'refunded';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.settle_razorpay_payment_paid(uuid, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_razorpay_payment_paid(uuid, text, text, integer, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.settle_razorpay_payment_failed(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_razorpay_payment_failed(text, text, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.settle_razorpay_refund_processed(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_razorpay_refund_processed(text, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security & Grants
-- ---------------------------------------------------------------------------
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.cart_items FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;

REVOKE ALL ON public.orders FROM anon, authenticated;
GRANT SELECT ON public.orders TO authenticated;

REVOKE ALL ON public.order_items FROM anon, authenticated;
GRANT SELECT ON public.order_items TO authenticated;

REVOKE ALL ON public.payment_transactions FROM anon, authenticated;
GRANT SELECT ON public.payment_transactions TO authenticated;

REVOKE ALL ON public.payment_webhook_events FROM anon, authenticated;
GRANT SELECT ON public.payment_webhook_events TO authenticated;

-- cart_items policies
DROP POLICY IF EXISTS cart_items_own_all ON public.cart_items;
CREATE POLICY cart_items_own_all
  ON public.cart_items FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'customer')
  );

-- orders policies (read-only for authenticated; mutations via SECURITY DEFINER RPCs or service_role)
DROP POLICY IF EXISTS orders_select_customer_weaver_admin ON public.orders;
CREATE POLICY orders_select_customer_weaver_admin
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    auth.uid() = customer_id
    OR public.is_order_weaver(id)
    OR public.is_admin()
  );

-- order_items policies
DROP POLICY IF EXISTS order_items_select_customer_weaver_admin ON public.order_items;
CREATE POLICY order_items_select_customer_weaver_admin
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    public.is_order_customer(order_id)
    OR public.is_weaver_owner(weaver_id)
    OR public.is_admin()
  );

-- payment_transactions policies (customer own + admin only; weavers cannot inspect gateway transaction logs)
DROP POLICY IF EXISTS payment_transactions_select_customer_admin ON public.payment_transactions;
CREATE POLICY payment_transactions_select_customer_admin
  ON public.payment_transactions FOR SELECT
  TO authenticated
  USING (
    public.is_order_customer(order_id)
    OR public.is_admin()
  );

-- payment_webhook_events policies (admin audit read only)
DROP POLICY IF EXISTS payment_webhook_events_select_admin ON public.payment_webhook_events;
CREATE POLICY payment_webhook_events_select_admin
  ON public.payment_webhook_events FOR SELECT
  TO authenticated
  USING (public.is_admin());
