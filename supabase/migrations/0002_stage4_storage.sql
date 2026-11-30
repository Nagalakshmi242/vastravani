-- VoiceWeave Stage 4: Secure Supabase Storage bucket & RLS for product images.
-- Keeps frozen Stage 3 migration (`0001_stage3_auth_catalogue.sql`) completely intact.
-- Do NOT execute automatically; apply manually after Stage 3 is verified and applied.

-- ---------------------------------------------------------------------------
-- Preflight check: verify Stage 3 + Supabase Storage prerequisites and ensure an
-- existing `product-images` bucket does not silently retain insecure settings.
-- Does not alter or delete existing bucket objects or metadata.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  existing_name text;
  existing_public boolean;
  existing_limit bigint;
  existing_mimes text[];
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE EXCEPTION 'Stage4 preflight failed: Supabase Storage tables (storage.buckets/storage.objects) do not exist.';
  END IF;

  IF to_regclass('public.products') IS NULL OR to_regclass('public.product_images') IS NULL THEN
    RAISE EXCEPTION 'Stage4 preflight failed: Stage 3 tables (public.products/public.product_images) do not exist. Apply 0001_stage3_auth_catalogue.sql first.';
  END IF;

  SELECT b.name, b.public, b.file_size_limit, b.allowed_mime_types
    INTO existing_name, existing_public, existing_limit, existing_mimes
    FROM storage.buckets b
   WHERE b.id = 'product-images';

  IF FOUND THEN
    IF existing_name IS DISTINCT FROM 'product-images'
       OR existing_public IS DISTINCT FROM false
       OR existing_limit IS DISTINCT FROM 5242880
       OR existing_mimes IS NULL
       OR NOT (
         existing_mimes <@ ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
         AND ARRAY['image/jpeg', 'image/png', 'image/webp']::text[] <@ existing_mimes
       )
    THEN
      RAISE EXCEPTION 'Stage4 preflight failed: existing bucket "product-images" has incompatible settings (name=%, public=%, file_size_limit=%, allowed_mime_types=%). Audit existing objects and update manually to name=''product-images'', public=false, file_size_limit=5242880, allowed_mime_types={image/jpeg,image/png,image/webp} before re-running.',
        existing_name, existing_public, existing_limit, existing_mimes;
    END IF;
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Read access: split TO anon vs TO authenticated so anon never invokes is_weaver_owner() or is_admin().
DROP POLICY IF EXISTS product_images_storage_select ON storage.objects;
DROP POLICY IF EXISTS product_images_storage_select_anon ON storage.objects;
CREATE POLICY product_images_storage_select_anon
  ON storage.objects FOR SELECT
  TO anon
  USING (
    bucket_id = 'product-images'
    AND EXISTS (
      SELECT 1
      FROM public.product_images pi
      JOIN public.products p ON p.id = pi.product_id
      WHERE pi.storage_path = name
        AND p.availability_status = 'active'
        AND public.is_verified_weaver(p.weaver_id)
    )
  );

DROP POLICY IF EXISTS product_images_storage_select_authenticated ON storage.objects;
CREATE POLICY product_images_storage_select_authenticated
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND EXISTS (
      SELECT 1
      FROM public.product_images pi
      JOIN public.products p ON p.id = pi.product_id
      WHERE pi.storage_path = name
        AND (
          (p.availability_status = 'active' AND public.is_verified_weaver(p.weaver_id))
          OR public.is_weaver_owner(p.weaver_id)
          OR public.is_admin()
        )
    )
  );

-- Upload/update/delete access:
-- Weavers may mutate only under <auth.uid()>/<owned_product_id>/<file>.
-- CASE WHEN guards the ::uuid cast so malformed paths cannot throw UUID cast errors even if predicates are reordered.
DROP POLICY IF EXISTS product_images_storage_insert ON storage.objects;
CREATE POLICY product_images_storage_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (
      public.is_admin()
      OR (
        CASE
          WHEN array_length(storage.foldername(name), 1) = 2
           AND (storage.foldername(name))[1] = auth.uid()::text
           AND public.is_weaver_owner(auth.uid())
           AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN public.is_product_owner(((storage.foldername(name))[2])::uuid)
          ELSE false
        END
      )
    )
  );

DROP POLICY IF EXISTS product_images_storage_update ON storage.objects;
CREATE POLICY product_images_storage_update
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (
      public.is_admin()
      OR (
        CASE
          WHEN array_length(storage.foldername(name), 1) = 2
           AND (storage.foldername(name))[1] = auth.uid()::text
           AND public.is_weaver_owner(auth.uid())
           AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN public.is_product_owner(((storage.foldername(name))[2])::uuid)
          ELSE false
        END
      )
    )
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND (
      public.is_admin()
      OR (
        CASE
          WHEN array_length(storage.foldername(name), 1) = 2
           AND (storage.foldername(name))[1] = auth.uid()::text
           AND public.is_weaver_owner(auth.uid())
           AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN public.is_product_owner(((storage.foldername(name))[2])::uuid)
          ELSE false
        END
      )
    )
  );

DROP POLICY IF EXISTS product_images_storage_delete ON storage.objects;
CREATE POLICY product_images_storage_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (
      public.is_admin()
      OR (
        CASE
          WHEN array_length(storage.foldername(name), 1) = 2
           AND (storage.foldername(name))[1] = auth.uid()::text
           AND public.is_weaver_owner(auth.uid())
           AND (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN public.is_product_owner(((storage.foldername(name))[2])::uuid)
          ELSE false
        END
      )
    )
  );
