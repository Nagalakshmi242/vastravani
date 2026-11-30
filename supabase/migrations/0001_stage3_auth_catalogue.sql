-- VoiceWeave Stage 3 revised: authentication profiles + dynamic handloom catalogue foundation.
--
-- NON-DESTRUCTIVE + RERUN-SAFE WHERE PRACTICAL. This migration:
--   * does NOT drop any table, column, data, schema object, user, product, category, image, or address.
--   * does NOT `DROP TABLE`, `DROP COLUMN`, `DROP SCHEMA`, `DROP FUNCTION`, `TRUNCATE`, `DELETE`, or overwrite existing data.
--   * only `DROP TRIGGER IF EXISTS` and `DROP POLICY IF EXISTS` before recreating named triggers/policies; no user data is deleted.
--   * uses `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE EXTENSION IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `ON CONFLICT DO NOTHING`.
--   * performs a schema compatibility check BEFORE creating tables/indexes/policies. `CREATE TABLE IF NOT EXISTS` alone does NOT repair an incompatible existing table.
--   * does NOT `ALTER TABLE` existing incompatible schemas. Incompatible schemas raise an exception for manual review.
--   * inspect any existing equivalent tables first; adapt manually if your project differs. No duplicate tables are created.
--   * assumes Supabase Auth `auth.users` exists (standard Supabase).
--   * does NOT execute automatically. Review and run manually in Supabase SQL Editor after confirmation. Wait for user confirmation before applying to a live database.
--
-- Six core tables preserved: profiles, weaver_profiles, categories, products, product_images, addresses.
-- Five languages preserved: te, ta, kn, en, hi. Dynamic categories preserved: no fixed product-category list.
-- Money preserved: products.price integer paise. Product relationships preserved. Stage 2 frontend not modified.

-- Needed for gen_random_uuid(); safe if already present.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Schema compatibility check.
-- `CREATE TABLE IF NOT EXISTS` does NOT migrate an existing incompatible table.
-- This block raises an exception instead of silently assuming compatibility.
-- It does not alter tables or delete data. Existing tables must be reviewed/adapted manually.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    RAISE EXCEPTION 'Stage3 schema check failed: auth.users does not exist. Use Supabase Auth.';
  END IF;

  -- profiles ---------------------------------------------------------------
  IF to_regclass('public.profiles') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='full_name' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='phone' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='preferred_language' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='role' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='created_at' AND data_type='timestamp with time zone')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='updated_at' AND data_type='timestamp with time zone')
    THEN
      RAISE EXCEPTION 'Stage3 schema check failed: public.profiles is incompatible. Required: id uuid, full_name text, phone text, preferred_language text, role text, created_at timestamptz, updated_at timestamptz. No changes were made.';
    END IF;
  END IF;

  -- weaver_profiles --------------------------------------------------------
  IF to_regclass('public.weaver_profiles') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='user_id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='business_name' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='description' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='location' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='experience_years' AND data_type='integer')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='verification_status' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='created_at' AND data_type='timestamp with time zone')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='weaver_profiles' AND column_name='updated_at' AND data_type='timestamp with time zone')
    THEN
      RAISE EXCEPTION 'Stage3 schema check failed: public.weaver_profiles is incompatible. Required columns include id uuid, user_id uuid, business_name text, description text, location text, experience_years integer, verification_status text, created_at timestamptz, updated_at timestamptz. No changes were made.';
    END IF;
  END IF;

  -- categories -------------------------------------------------------------
  IF to_regclass('public.categories') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='categories' AND column_name='id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='categories' AND column_name='name' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='categories' AND column_name='slug' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='categories' AND column_name='description' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='categories' AND column_name='is_active' AND data_type='boolean')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='categories' AND column_name='created_at' AND data_type='timestamp with time zone')
    THEN
      RAISE EXCEPTION 'Stage3 schema check failed: public.categories is incompatible. Required: id uuid, name text, slug text, description text, is_active boolean, created_at timestamptz. No changes were made.';
    END IF;
  END IF;

  -- products ---------------------------------------------------------------
  IF to_regclass('public.products') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='weaver_id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='category_id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='name' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='description' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='price' AND data_type='integer')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='material' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='available_colours' AND data_type='ARRAY')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='customisable' AND data_type='boolean')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='availability_status' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='created_at' AND data_type='timestamp with time zone')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='updated_at' AND data_type='timestamp with time zone')
    THEN
      RAISE EXCEPTION 'Stage3 schema check failed: public.products is incompatible. Required includes id uuid, weaver_id uuid, category_id uuid, name text, description text, price integer paise, material text, available_colours text[], customisable boolean, availability_status text, created_at timestamptz, updated_at timestamptz. No changes were made.';
    END IF;
  END IF;

  -- product_images ---------------------------------------------------------
  IF to_regclass('public.product_images') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='product_images' AND column_name='id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='product_images' AND column_name='product_id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='product_images' AND column_name='storage_path' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='product_images' AND column_name='alt_text' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='product_images' AND column_name='display_order' AND data_type='integer')
    THEN
      RAISE EXCEPTION 'Stage3 schema check failed: public.product_images is incompatible. Required: id uuid, product_id uuid, storage_path text, alt_text text, display_order integer. No changes were made.';
    END IF;
  END IF;

  -- addresses --------------------------------------------------------------
  IF to_regclass('public.addresses') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='user_id' AND data_type='uuid')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='address_line' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='city' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='state' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='postal_code' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='country' AND data_type='text')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='addresses' AND column_name='created_at' AND data_type='timestamp with time zone')
    THEN
      RAISE EXCEPTION 'Stage3 schema check failed: public.addresses is incompatible. Required: id uuid, user_id uuid, address_line text, city text, state text, postal_code text, country text, created_at timestamptz. No changes were made.';
    END IF;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- updated_at helper. SECURITY INVOKER; no privileged reads/writes.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM authenticated;

-- ---------------------------------------------------------------------------
-- profiles (linked to auth.users; no passwords stored here)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text,
  phone text,
  preferred_language text NOT NULL DEFAULT 'en'
    CHECK (preferred_language IN ('te', 'ta', 'kn', 'en', 'hi')),
  role text NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'weaver', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS profiles_role_idx ON public.profiles (role);
CREATE INDEX IF NOT EXISTS profiles_preferred_language_idx ON public.profiles (preferred_language);

-- ---------------------------------------------------------------------------
-- weaver_profiles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weaver_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE,
  business_name text,
  description text,
  location text,
  experience_years integer CHECK (experience_years >= 0),
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS weaver_profiles_user_id_idx ON public.weaver_profiles (user_id);
CREATE INDEX IF NOT EXISTS weaver_profiles_verification_status_idx ON public.weaver_profiles (verification_status);

-- ---------------------------------------------------------------------------
-- categories (dynamic; not restricted to sarees/dhotis or any fixed list)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS categories_is_active_idx ON public.categories (is_active);
CREATE INDEX IF NOT EXISTS categories_slug_idx ON public.categories (slug);

-- ---------------------------------------------------------------------------
-- products (price in integer paise; dynamic; no fixed category list)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  weaver_id uuid NOT NULL REFERENCES public.weaver_profiles (user_id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories (id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  price integer NOT NULL CHECK (price >= 0), -- paise
  material text,
  available_colours text[] NOT NULL DEFAULT '{}'::text[],
  customisable boolean NOT NULL DEFAULT false,
  availability_status text NOT NULL DEFAULT 'draft'
    CHECK (availability_status IN ('draft', 'active', 'sold_out', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS products_weaver_id_idx ON public.products (weaver_id);
CREATE INDEX IF NOT EXISTS products_category_id_idx ON public.products (category_id);
CREATE INDEX IF NOT EXISTS products_availability_status_idx ON public.products (availability_status);
CREATE INDEX IF NOT EXISTS products_name_idx ON public.products (name);
CREATE INDEX IF NOT EXISTS products_created_at_idx ON public.products (created_at);

-- ---------------------------------------------------------------------------
-- product_images
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  alt_text text,
  display_order integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS product_images_product_id_idx ON public.product_images (product_id);
CREATE INDEX IF NOT EXISTS product_images_product_id_display_order_idx ON public.product_images (product_id, display_order);

-- ---------------------------------------------------------------------------
-- addresses (private per user)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  address_line text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  postal_code text NOT NULL,
  country text NOT NULL DEFAULT 'India',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS addresses_user_id_idx ON public.addresses (user_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers (rerun-safe; no user data touched)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS weaver_profiles_set_updated_at ON public.weaver_profiles;
CREATE TRIGGER weaver_profiles_set_updated_at
BEFORE UPDATE ON public.weaver_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS products_set_updated_at ON public.products;
CREATE TRIGGER products_set_updated_at
BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role / ownership helpers.
-- SECURITY DEFINER only where needed; hardened search_path; EXECUTE revoked/granted explicitly.
-- These functions check auth.uid() server-side; they do not trust browser role flags.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_verified_weaver(product_weaver_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.weaver_profiles wp
    JOIN public.profiles p ON p.id = wp.user_id
    WHERE wp.user_id = product_weaver_id
      AND wp.verification_status = 'verified'
      AND p.role = 'weaver'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_weaver_owner(product_weaver_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.weaver_profiles wp
    JOIN public.profiles p ON p.id = wp.user_id
    WHERE wp.user_id = auth.uid()
      AND wp.user_id = product_weaver_id
      AND p.role = 'weaver'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_product_owner(target_product_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.products p
    WHERE p.id = target_product_id
      AND public.is_weaver_owner(p.weaver_id)
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_verified_weaver(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_verified_weaver(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_verified_weaver(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_verified_weaver(uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.is_verified_weaver(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_weaver_owner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_weaver_owner(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_weaver_owner(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_weaver_owner(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_product_owner(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_product_owner(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_product_owner(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.is_product_owner(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Only verified weavers may publish. Unverified weavers are limited to draft.
-- Enforced by trigger, not only RLS/frontend. Admins cannot override verification.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_active_products_require_verified_weaver()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.availability_status <> 'draft' AND NOT public.is_verified_weaver(NEW.weaver_id) THEN
    RAISE EXCEPTION 'Only verified weavers can set products to non-draft/active status. Unverified weavers are limited to draft products.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_active_products_require_verified_weaver() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enforce_active_products_require_verified_weaver() FROM anon;
REVOKE EXECUTE ON FUNCTION public.enforce_active_products_require_verified_weaver() FROM authenticated;

DROP TRIGGER IF EXISTS products_enforce_active_verified_weaver ON public.products;
CREATE TRIGGER products_enforce_active_verified_weaver
BEFORE INSERT OR UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.enforce_active_products_require_verified_weaver();

-- When a weaver is no longer verified, downgrade non-draft products to draft. No data deleted.
CREATE OR REPLACE FUNCTION public.downgrade_active_products_on_weaver_unverified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.verification_status <> 'verified' THEN
    UPDATE public.products
       SET availability_status = 'draft',
           updated_at = now()
     WHERE weaver_id = NEW.user_id
       AND availability_status <> 'draft';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.downgrade_active_products_on_weaver_unverified() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.downgrade_active_products_on_weaver_unverified() FROM anon;
REVOKE EXECUTE ON FUNCTION public.downgrade_active_products_on_weaver_unverified() FROM authenticated;

DROP TRIGGER IF EXISTS weaver_profiles_downgrade_active_products ON public.weaver_profiles;
CREATE TRIGGER weaver_profiles_downgrade_active_products
AFTER UPDATE OF verification_status ON public.weaver_profiles
FOR EACH ROW EXECUTE FUNCTION public.downgrade_active_products_on_weaver_unverified();

-- Require profiles.role = 'weaver' whenever verification_status is set to 'verified' (even via service-role).
CREATE OR REPLACE FUNCTION public.enforce_weaver_profile_requires_weaver_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.verification_status = 'verified'
     AND NOT EXISTS (
       SELECT 1
       FROM public.profiles p
       WHERE p.id = NEW.user_id
         AND p.role = 'weaver'
     )
  THEN
    RAISE EXCEPTION 'Cannot mark a non-weaver account as verified';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_weaver_profile_requires_weaver_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enforce_weaver_profile_requires_weaver_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.enforce_weaver_profile_requires_weaver_role() FROM authenticated;

DROP TRIGGER IF EXISTS weaver_profiles_require_weaver_role ON public.weaver_profiles;
CREATE TRIGGER weaver_profiles_require_weaver_role
BEFORE INSERT OR UPDATE OF verification_status ON public.weaver_profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_weaver_profile_requires_weaver_role();

-- When a weaver's role changes away from 'weaver', revoke verified status and downgrade non-draft products.
-- Restoring role = 'weaver' later will require fresh administrator verification.
CREATE OR REPLACE FUNCTION public.reset_weaver_verification_on_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.role = 'weaver' AND NEW.role IS DISTINCT FROM 'weaver' THEN
    UPDATE public.weaver_profiles
       SET verification_status = 'pending',
           updated_at = now()
     WHERE user_id = NEW.id
       AND verification_status = 'verified';

    UPDATE public.products
       SET availability_status = 'draft',
           updated_at = now()
     WHERE weaver_id = NEW.id
       AND availability_status <> 'draft';
  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reset_weaver_verification_on_role_change() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reset_weaver_verification_on_role_change() FROM anon;
REVOKE EXECUTE ON FUNCTION public.reset_weaver_verification_on_role_change() FROM authenticated;

DROP TRIGGER IF EXISTS profiles_reset_weaver_verification_on_role_change ON public.profiles;
CREATE TRIGGER profiles_reset_weaver_verification_on_role_change
AFTER UPDATE OF role ON public.profiles
FOR EACH ROW
WHEN (OLD.role = 'weaver' AND NEW.role IS DISTINCT FROM 'weaver')
EXECUTE FUNCTION public.reset_weaver_verification_on_role_change();

-- ---------------------------------------------------------------------------
-- Secure profile creation after Supabase Auth registration.
-- - links profile to auth.users
-- - assigns role safely: public registration NEVER creates admin
-- - optional requested_account_type customer|weaver is NOT `role`; any `role`/`admin` metadata is ignored
-- - preferred_language validated against five languages
-- - weaver starts pending verification; verification_status from metadata is ignored
-- - duplicate profile creation prevented; no passwords stored; Supabase Auth handles passwords
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requested_account_type text;
  safe_role text;
  safe_language text;
BEGIN
  requested_account_type := lower(coalesce(new.raw_user_meta_data ->> 'requested_account_type', 'customer'));
  -- Only customer/weaver. Anything else (including 'admin' or `role=admin`) => customer. Never admin.
  IF requested_account_type = 'weaver' THEN
    safe_role := 'weaver';
  ELSE
    safe_role := 'customer';
  END IF;

  safe_language := lower(coalesce(new.raw_user_meta_data ->> 'preferred_language', 'en'));
  IF safe_language NOT IN ('te', 'ta', 'kn', 'en', 'hi') THEN
    safe_language := 'en';
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, preferred_language, role, created_at, updated_at)
  VALUES (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'phone', '')), ''),
    safe_language,
    safe_role,
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  IF safe_role = 'weaver' THEN
    INSERT INTO public.weaver_profiles (
      user_id, business_name, description, location, verification_status, created_at, updated_at
    )
    VALUES (
      new.id,
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'business_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'business_description', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'location', '')), ''),
      'pending',
      now(),
      now()
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN new;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Trusted admin operations. SECURITY DEFINER + explicit is_admin check.
-- Ordinary users cannot change role/verification. `role` and `verification_status`
-- are NOT granted for UPDATE to authenticated; no unrestricted admin privileges.
-- Service-role server-side is also valid; service-role key must never reach frontend.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_user_role(target_user_id uuid, new_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_target_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin required';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'target_user_id required';
  END IF;

  IF new_role IS NULL OR new_role NOT IN ('customer', 'weaver', 'admin') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;

  SELECT p.role
    INTO current_target_role
    FROM public.profiles p
   WHERE p.id = target_user_id
   FOR UPDATE;

  IF current_target_role IS NULL THEN
    RAISE EXCEPTION 'Target user profile not found';
  END IF;

  -- Last-admin protection and weaver-role reset are enforced by AFTER triggers on public.profiles.
  UPDATE public.profiles
     SET role = new_role,
         updated_at = now()
   WHERE id = target_user_id;
END;
$$;

-- Last-admin guard via AFTER triggers on public.profiles (covers admin_set_user_role, direct UPDATE/DELETE,
-- multi-row statements, and auth.users ON DELETE CASCADE).
-- Uses transaction-level advisory lock without LOCK TABLE to prevent lock-upgrade deadlocks, and checks the
-- post-statement state after CommandCounterIncrement() so multi-row statements cannot remove every admin.
CREATE OR REPLACE FUNCTION public.protect_last_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'admin' THEN
      IF current_setting('transaction_isolation', true) = 'repeatable read' THEN
        RAISE EXCEPTION 'Cannot delete admin under repeatable read isolation; use read committed or serializable';
      END IF;

      PERFORM pg_advisory_xact_lock(hashtext('voiceweaver'), hashtext('protect_last_admin'));

      IF NOT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.role = 'admin'
      ) THEN
        RAISE EXCEPTION 'Cannot delete the last remaining admin';
      END IF;
    END IF;

    RETURN NULL;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'admin' AND NEW.role IS DISTINCT FROM 'admin' THEN
      IF current_setting('transaction_isolation', true) = 'repeatable read' THEN
        RAISE EXCEPTION 'Cannot demote admin under repeatable read isolation; use read committed or serializable';
      END IF;

      PERFORM pg_advisory_xact_lock(hashtext('voiceweaver'), hashtext('protect_last_admin'));

      IF NOT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.role = 'admin'
      ) THEN
        RAISE EXCEPTION 'Cannot demote the last remaining admin';
      END IF;
    END IF;

    RETURN NULL;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_last_admin() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.protect_last_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION public.protect_last_admin() FROM authenticated;

DROP TRIGGER IF EXISTS profiles_protect_last_admin_update ON public.profiles;
CREATE TRIGGER profiles_protect_last_admin_update
AFTER UPDATE OF role ON public.profiles
FOR EACH ROW
WHEN (OLD.role = 'admin' AND NEW.role IS DISTINCT FROM 'admin')
EXECUTE FUNCTION public.protect_last_admin();

DROP TRIGGER IF EXISTS profiles_protect_last_admin_delete ON public.profiles;
CREATE TRIGGER profiles_protect_last_admin_delete
AFTER DELETE ON public.profiles
FOR EACH ROW
WHEN (OLD.role = 'admin')
EXECUTE FUNCTION public.protect_last_admin();

CREATE OR REPLACE FUNCTION public.admin_set_weaver_verification_status(target_user_id uuid, new_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  target_role text;
  current_status text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin required';
  END IF;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'target_user_id required';
  END IF;

  IF new_status IS NULL OR new_status NOT IN ('pending', 'verified', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Invalid verification_status';
  END IF;

  -- Lock profiles row first (matches profiles -> weaver_profiles lock order).
  SELECT p.role
    INTO target_role
    FROM public.profiles p
   WHERE p.id = target_user_id
   FOR UPDATE;

  IF target_role IS NULL THEN
    RAISE EXCEPTION 'Target user profile not found';
  END IF;

  IF new_status = 'verified' AND target_role <> 'weaver' THEN
    RAISE EXCEPTION 'Cannot mark a non-weaver account as verified';
  END IF;

  SELECT wp.verification_status
    INTO current_status
    FROM public.weaver_profiles wp
   WHERE wp.user_id = target_user_id
   FOR UPDATE;

  IF current_status IS NULL THEN
    RAISE EXCEPTION 'Target weaver profile not found';
  END IF;

  UPDATE public.weaver_profiles
     SET verification_status = new_status,
         updated_at = now()
   WHERE user_id = target_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_set_weaver_verification_status(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_set_weaver_verification_status(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_weaver_verification_status(uuid, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_weaver_verification_status(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weaver_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;

-- Reset explicit table grants. RLS still applies. No `USING (true)` / `WITH CHECK (true)` for private info.
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (id, full_name, phone, preferred_language) ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone, preferred_language) ON public.profiles TO authenticated;
REVOKE DELETE ON public.profiles FROM authenticated;
-- No `profiles_admin_delete` policy. `role` intentionally not granted for INSERT/UPDATE to authenticated.
-- Use admin_set_user_role or service-role server-side; profiles_protect_last_admin_delete protects last admin.

REVOKE ALL ON public.weaver_profiles FROM anon;
REVOKE ALL ON public.weaver_profiles FROM authenticated;
GRANT SELECT ON public.weaver_profiles TO anon;
GRANT SELECT ON public.weaver_profiles TO authenticated;
GRANT INSERT (user_id, business_name, description, location, experience_years) ON public.weaver_profiles TO authenticated;
GRANT UPDATE (business_name, description, location, experience_years) ON public.weaver_profiles TO authenticated;
-- `user_id` and `verification_status` intentionally not granted for UPDATE; no self-verification/spoofing.
-- verification changes use admin_set_weaver_verification_status or trusted service-role server-side.

REVOKE ALL ON public.categories FROM anon;
REVOKE ALL ON public.categories FROM authenticated;
GRANT SELECT ON public.categories TO anon;
GRANT SELECT ON public.categories TO authenticated;
GRANT INSERT ON public.categories TO authenticated;
GRANT UPDATE ON public.categories TO authenticated;
GRANT DELETE ON public.categories TO authenticated;
-- RLS restricts INSERT/UPDATE/DELETE to admins; non-admin cannot mutate.

REVOKE ALL ON public.products FROM anon;
REVOKE ALL ON public.products FROM authenticated;
GRANT SELECT ON public.products TO anon;
GRANT SELECT ON public.products TO authenticated;
GRANT INSERT (weaver_id, category_id, name, description, price, material, available_colours, customisable, availability_status) ON public.products TO authenticated;
GRANT UPDATE (category_id, name, description, price, material, available_colours, customisable, availability_status) ON public.products TO authenticated;
GRANT DELETE ON public.products TO authenticated;
-- `weaver_id` intentionally not granted for UPDATE; no ownership reassignment. Active/draft rules enforced by trigger + RLS.

REVOKE ALL ON public.product_images FROM anon;
REVOKE ALL ON public.product_images FROM authenticated;
GRANT SELECT ON public.product_images TO anon;
GRANT SELECT ON public.product_images TO authenticated;
GRANT INSERT (product_id, storage_path, alt_text, display_order) ON public.product_images TO authenticated;
GRANT UPDATE (storage_path, alt_text, display_order) ON public.product_images TO authenticated;
GRANT DELETE ON public.product_images TO authenticated;
-- `product_id` intentionally not granted for UPDATE; no moving images between products. Parent product visibility/ownership checked in RLS.
-- NOTE: Supabase Storage bucket policies are separate; product_images.storage_path alone does not secure storage objects.

REVOKE ALL ON public.addresses FROM anon;
REVOKE ALL ON public.addresses FROM authenticated;
GRANT SELECT ON public.addresses TO authenticated;
GRANT INSERT (user_id, address_line, city, state, postal_code, country) ON public.addresses TO authenticated;
GRANT UPDATE (address_line, city, state, postal_code, country) ON public.addresses TO authenticated;
GRANT DELETE ON public.addresses TO authenticated;
-- `user_id` intentionally not granted for UPDATE; no address ownership spoofing. No public anonymous access.

-- profiles ------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id); -- no role change; `role` not granted for UPDATE

DROP POLICY IF EXISTS profiles_insert_own_safe ON public.profiles;
CREATE POLICY profiles_insert_own_safe
  ON public.profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND role IN ('customer', 'weaver') -- cannot self-insert admin; `role` not granted anyway
    AND preferred_language IN ('te', 'ta', 'kn', 'en', 'hi')
  );

DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_admin_update
  ON public.profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin()); -- admin role changes still require admin_set_user_role or trusted service-role + `role` grant outside ordinary RLS

-- `profiles_admin_delete` intentionally not created; authenticated admins are not granted DELETE on public.profiles.
DROP POLICY IF EXISTS profiles_admin_delete ON public.profiles;

-- weaver_profiles -----------------------------------------------------------
DROP POLICY IF EXISTS weaver_profiles_select_verified_anon ON public.weaver_profiles;
CREATE POLICY weaver_profiles_select_verified_anon
  ON public.weaver_profiles FOR SELECT
  TO anon
  USING (public.is_verified_weaver(user_id));

DROP POLICY IF EXISTS weaver_profiles_select_verified_or_own_or_admin ON public.weaver_profiles;
CREATE POLICY weaver_profiles_select_verified_or_own_or_admin
  ON public.weaver_profiles FOR SELECT
  TO authenticated
  USING (
    public.is_verified_weaver(user_id) -- requires verification_status='verified' AND profiles.role='weaver'
    OR auth.uid() = user_id
    OR public.is_admin()
  ); -- public verified + owner + admin; unverified not treated as verified

DROP POLICY IF EXISTS weaver_profiles_insert_own_pending ON public.weaver_profiles;
CREATE POLICY weaver_profiles_insert_own_pending
  ON public.weaver_profiles FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND verification_status = 'pending'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'weaver')
  );

DROP POLICY IF EXISTS weaver_profiles_update_own ON public.weaver_profiles;
CREATE POLICY weaver_profiles_update_own
  ON public.weaver_profiles FOR UPDATE
  USING (public.is_weaver_owner(user_id))
  WITH CHECK (public.is_weaver_owner(user_id)); -- no self-verification; verification_status not granted

DROP POLICY IF EXISTS weaver_profiles_admin_update ON public.weaver_profiles;
CREATE POLICY weaver_profiles_admin_update
  ON public.weaver_profiles FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin()); -- verification changes use admin_set_weaver_verification_status / service-role

-- categories ----------------------------------------------------------------
DROP POLICY IF EXISTS categories_select_active_anon ON public.categories;
CREATE POLICY categories_select_active_anon
  ON public.categories FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS categories_select_active_or_admin ON public.categories;
CREATE POLICY categories_select_active_or_admin
  ON public.categories FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS categories_admin_insert ON public.categories;
CREATE POLICY categories_admin_insert
  ON public.categories FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS categories_admin_update ON public.categories;
CREATE POLICY categories_admin_update
  ON public.categories FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS categories_admin_delete ON public.categories;
CREATE POLICY categories_admin_delete
  ON public.categories FOR DELETE
  USING (public.is_admin());

-- products ------------------------------------------------------------------
DROP POLICY IF EXISTS products_select_active_anon ON public.products;
CREATE POLICY products_select_active_anon
  ON public.products FOR SELECT
  TO anon
  USING (
    availability_status = 'active'
    AND public.is_verified_weaver(weaver_id)
  );

DROP POLICY IF EXISTS products_select_active_or_own_or_admin ON public.products;
CREATE POLICY products_select_active_or_own_or_admin
  ON public.products FOR SELECT
  TO authenticated
  USING (
    (
      availability_status = 'active'
      AND public.is_verified_weaver(weaver_id) -- only verified weavers' active listings are public
    )
    OR public.is_weaver_owner(weaver_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS products_weaver_insert_own ON public.products;
CREATE POLICY products_weaver_insert_own
  ON public.products FOR INSERT
  WITH CHECK (
    public.is_weaver_owner(weaver_id)
    AND (
      public.is_verified_weaver(weaver_id) -- only verified weavers can non-draft/active
      OR availability_status = 'draft'    -- unverified weavers limited to draft
    )
  );

DROP POLICY IF EXISTS products_weaver_update_own ON public.products;
CREATE POLICY products_weaver_update_own
  ON public.products FOR UPDATE
  USING (public.is_weaver_owner(weaver_id))
  WITH CHECK (
    public.is_weaver_owner(weaver_id)
    AND (
      public.is_verified_weaver(weaver_id)
      OR availability_status = 'draft'
    )
  ); -- no ownership reassignment; `weaver_id` not granted for UPDATE

DROP POLICY IF EXISTS products_weaver_delete_own ON public.products;
CREATE POLICY products_weaver_delete_own
  ON public.products FOR DELETE
  USING (public.is_weaver_owner(weaver_id));

DROP POLICY IF EXISTS products_admin_insert ON public.products;
CREATE POLICY products_admin_insert
  ON public.products FOR INSERT
  WITH CHECK (public.is_admin()); -- trigger still requires verified weaver for non-draft

DROP POLICY IF EXISTS products_admin_update ON public.products;
CREATE POLICY products_admin_update
  ON public.products FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin()); -- trigger still requires verified weaver for non-draft; `weaver_id` not granted

DROP POLICY IF EXISTS products_admin_delete ON public.products;
CREATE POLICY products_admin_delete
  ON public.products FOR DELETE
  USING (public.is_admin());

-- product_images ------------------------------------------------------------
DROP POLICY IF EXISTS product_images_select_if_product_visible_anon ON public.product_images;
CREATE POLICY product_images_select_if_product_visible_anon
  ON public.product_images FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id
        AND p.availability_status = 'active'
        AND public.is_verified_weaver(p.weaver_id)
    )
  );

DROP POLICY IF EXISTS product_images_select_if_product_visible ON public.product_images;
CREATE POLICY product_images_select_if_product_visible
  ON public.product_images FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id
        AND (
          (
            p.availability_status = 'active'
            AND public.is_verified_weaver(p.weaver_id)
          )
          OR public.is_weaver_owner(p.weaver_id)
          OR public.is_admin()
        )
    )
  ); -- cannot read images for invisible/unowned products; parent product visibility checked

DROP POLICY IF EXISTS product_images_weaver_insert_own ON public.product_images;
CREATE POLICY product_images_weaver_insert_own
  ON public.product_images FOR INSERT
  WITH CHECK (public.is_product_owner(product_id) OR public.is_admin()); -- cannot add images to unowned/unknown products

DROP POLICY IF EXISTS product_images_weaver_update_own ON public.product_images;
CREATE POLICY product_images_weaver_update_own
  ON public.product_images FOR UPDATE
  USING (public.is_product_owner(product_id) OR public.is_admin())
  WITH CHECK (public.is_product_owner(product_id) OR public.is_admin()); -- `product_id` not granted for UPDATE; no moving between products

DROP POLICY IF EXISTS product_images_weaver_delete_own ON public.product_images;
CREATE POLICY product_images_weaver_delete_own
  ON public.product_images FOR DELETE
  USING (public.is_product_owner(product_id) OR public.is_admin());

-- addresses (private; no public read) ---------------------------------------
DROP POLICY IF EXISTS addresses_select_own ON public.addresses;
CREATE POLICY addresses_select_own
  ON public.addresses FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS addresses_insert_own ON public.addresses;
CREATE POLICY addresses_insert_own
  ON public.addresses FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS addresses_update_own ON public.addresses;
CREATE POLICY addresses_update_own
  ON public.addresses FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id); -- `user_id` not granted for UPDATE

DROP POLICY IF EXISTS addresses_delete_own ON public.addresses;
CREATE POLICY addresses_delete_own
  ON public.addresses FOR DELETE
  USING (auth.uid() = user_id OR public.is_admin());

-- ---------------------------------------------------------------------------
-- Done. No tables dropped; no user data deleted; no `DROP TABLE`/`DROP COLUMN`/`TRUNCATE`/`DELETE`;
-- no `ALTER TABLE` on incompatible existing schemas; migration not executed automatically; no .env.local changes.
-- ------------------------------------------------------------------
