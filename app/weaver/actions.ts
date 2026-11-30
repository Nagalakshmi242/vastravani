"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/customer/actions";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/catalogue/queries";
import {
  isUuid,
  validateImageUpload,
  validateProductInput,
  validateProfileUpdateInput,
  validateWeaverProfileInput,
} from "@/lib/catalogue/validation";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function updateWeaverPersonalProfileAction(input: {
  full_name: string;
  phone: string;
  preferred_language: string;
}): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");
  const validated = validateProfileUpdateInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data: updated, error } = await supabase
    .from("profiles")
    .update(validated.data)
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !updated) {
    return { ok: false, error: "Could not update personal profile. Please try again." };
  }

  revalidatePath("/weaver");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function upsertWeaverProfileAction(input: {
  business_name: string;
  description: string;
  location: string;
  experience_years: string;
}): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");
  const validated = validateWeaverProfileInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data: existing, error: fetchError } = await supabase
    .from("weaver_profiles")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, error: "Could not read weaver profile." };
  }

  if (existing) {
    const { error } = await supabase
      .from("weaver_profiles")
      .update(validated.data)
      .eq("user_id", user.id);

    if (error) {
      return { ok: false, error: "Could not update weaver profile." };
    }
  } else {
    const { error } = await supabase.from("weaver_profiles").insert({
      user_id: user.id,
      ...validated.data,
    });

    if (error) {
      return { ok: false, error: "Could not create weaver profile." };
    }
  }

  revalidatePath("/weaver");
  revalidatePath(`/weavers/${user.id}`);
  revalidatePath("/");
  return { ok: true };
}

export async function createProductAction(input: {
  name: string;
  description: string;
  category_id: string;
  price_rupees: string;
  material: string;
  available_colours: string;
  customisable: boolean;
  availability_status: string;
}): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");
  const validated = validateProductInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data: weaver, error: weaverErr } = await supabase
    .from("weaver_profiles")
    .select("verification_status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (weaverErr || !weaver) {
    return {
      ok: false,
      error: "Please save your weaver profile before adding products.",
    };
  }

  if (weaver.verification_status !== "verified" && validated.data.availability_status !== "draft") {
    return {
      ok: false,
      error: "Unverified weavers can only create draft products.",
    };
  }

  const { error } = await supabase.from("products").insert({
    weaver_id: user.id,
    ...validated.data,
  });

  if (error) {
    return { ok: false, error: "Could not create product. Check fields and verification status." };
  }

  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function updateProductAction(
  productId: string,
  input: {
    name: string;
    description: string;
    category_id: string;
    price_rupees: string;
    material: string;
    available_colours: string;
    customisable: boolean;
    availability_status: string;
  },
): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");
  if (!isUuid(productId)) {
    return { ok: false, error: "Invalid product ID." };
  }

  const validated = validateProductInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data: weaver } = await supabase
    .from("weaver_profiles")
    .select("verification_status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (weaver?.verification_status !== "verified" && validated.data.availability_status !== "draft") {
    return {
      ok: false,
      error: "Unverified weavers are limited to draft products.",
    };
  }

  const { data: updatedProduct, error } = await supabase
    .from("products")
    .update(validated.data)
    .eq("id", productId)
    .eq("weaver_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Could not update product." };
  }
  if (!updatedProduct) {
    return { ok: false, error: "Product not found or not owned by your account." };
  }

  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath(`/shop/${productId}`);
  revalidatePath(`/weavers/${user.id}`);
  revalidatePath("/");
  return { ok: true };
}

export async function deleteProductAction(productId: string): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");
  if (!isUuid(productId)) {
    return { ok: false, error: "Invalid product ID." };
  }

  const supabase = await createServerSupabaseClient();
  const { data: ownedProduct, error: prodErr } = await supabase
    .from("products")
    .select("id")
    .eq("id", productId)
    .eq("weaver_id", user.id)
    .maybeSingle();

  if (prodErr || !ownedProduct) {
    return { ok: false, error: "Product not found or not owned by your account." };
  }

  const { data: images, error: imgQueryErr } = await supabase
    .from("product_images")
    .select("storage_path")
    .eq("product_id", productId);

  if (imgQueryErr) {
    return { ok: false, error: "Could not inspect product images before deletion." };
  }

  const paths = ((images as Array<{ storage_path: string }> | null) ?? [])
    .map((img) => img.storage_path)
    .filter(Boolean);

  // Remove Storage objects while product_images metadata rows still exist so Storage SELECT+DELETE RLS succeeds.
  if (paths.length > 0) {
    const { error: storageErr } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .remove(paths);

    if (storageErr) {
      return {
        ok: false,
        error: "Could not delete product images from storage. The product was not deleted.",
      };
    }
  }

  const { error: deleteErr } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("weaver_id", user.id);

  if (deleteErr) {
    return {
      ok: false,
      error:
        paths.length > 0
          ? "Product images were removed from storage, but deleting the product record failed. Please try deleting the product again."
          : "Could not delete product.",
    };
  }

  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath(`/shop/${productId}`);
  revalidatePath(`/weavers/${user.id}`);
  revalidatePath("/");
  return { ok: true };
}

function matchesImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export async function uploadProductImageAction(formData: FormData): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");

  const rawProductId = formData.get("product_id");
  const rawAltText = formData.get("alt_text");
  const rawOrder = formData.get("display_order");
  const rawFile = formData.get("file");

  const productId = typeof rawProductId === "string" ? rawProductId.trim() : "";
  if (!isUuid(productId)) {
    return { ok: false, error: "Invalid product ID." };
  }

  if (!(rawFile instanceof File)) {
    return { ok: false, error: "Please choose an image file to upload." };
  }

  const validatedFile = validateImageUpload({
    type: rawFile.type,
    size: rawFile.size,
    name: rawFile.name,
  });
  if (!validatedFile.ok) {
    return { ok: false, error: validatedFile.error };
  }

  const bytes = new Uint8Array(await rawFile.arrayBuffer());
  if (!matchesImageMagicBytes(bytes, rawFile.type)) {
    return { ok: false, error: "File contents do not match a valid JPEG, PNG, or WebP image." };
  }

  const altText = typeof rawAltText === "string" ? rawAltText.trim().slice(0, 200) : "";
  const parsedOrder =
    typeof rawOrder === "string" && /^\d{1,4}$/.test(rawOrder.trim()) ? Number(rawOrder.trim()) : 0;

  const supabase = await createServerSupabaseClient();
  const { data: ownedProduct, error: prodErr } = await supabase
    .from("products")
    .select("id")
    .eq("id", productId)
    .eq("weaver_id", user.id)
    .maybeSingle();

  if (prodErr || !ownedProduct) {
    return { ok: false, error: "Product not found or not owned by your account." };
  }

  // Unique per-upload key prevents duplicate upload collisions (upsert: false).
  const storagePath = `${user.id}/${productId}/${crypto.randomUUID()}.${validatedFile.ext}`;

  // Insert metadata row first (atomic DB step). If Storage upload fails afterward, deleting this
  // DB row uses product_images RLS without weakening Storage RLS or risking unreferenced files.
  const { data: insertedRow, error: insertErr } = await supabase
    .from("product_images")
    .insert({
      product_id: productId,
      storage_path: storagePath,
      alt_text: altText || null,
      display_order: parsedOrder,
    })
    .select("id")
    .single();

  if (insertErr || !insertedRow) {
    return { ok: false, error: "Could not save image record." };
  }

  const { error: uploadErr } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(storagePath, bytes, {
      contentType: rawFile.type,
      upsert: false,
    });

  if (uploadErr) {
    const { error: cleanupErr } = await supabase
      .from("product_images")
      .delete()
      .eq("id", insertedRow.id);

    revalidatePath("/weaver");

    if (cleanupErr) {
      return {
        ok: false,
        error:
          "Image upload failed and removing the pending image record also failed. Please delete the empty image entry and retry.",
      };
    }

    return {
      ok: false,
      error:
        "Image upload failed. The pending image record was rolled back. Ensure 0002_stage4_storage.sql is applied in Supabase.",
    };
  }

  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath(`/shop/${productId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function deleteProductImageAction(imageId: string): Promise<ActionResult> {
  const { user } = await requireRole(["weaver"], "/weaver");
  if (!isUuid(imageId)) {
    return { ok: false, error: "Invalid image ID." };
  }

  const supabase = await createServerSupabaseClient();
  const { data: imgRow, error: imgErr } = await supabase
    .from("product_images")
    .select("id, product_id, storage_path")
    .eq("id", imageId)
    .maybeSingle();

  if (imgErr || !imgRow) {
    return { ok: false, error: "Image not found." };
  }

  const { data: ownedProduct } = await supabase
    .from("products")
    .select("id")
    .eq("id", imgRow.product_id)
    .eq("weaver_id", user.id)
    .maybeSingle();

  if (!ownedProduct) {
    return { ok: false, error: "You do not have permission to delete this image." };
  }

  // Remove Storage object while product_images row still exists so Storage SELECT+DELETE RLS succeeds.
  let removedFromStorage = false;
  if (imgRow.storage_path) {
    const { error: storageErr } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .remove([imgRow.storage_path]);

    if (storageErr) {
      return {
        ok: false,
        error: "Could not delete image from storage. The image record was kept.",
      };
    }
    removedFromStorage = true;
  }

  const { error: deleteErr } = await supabase
    .from("product_images")
    .delete()
    .eq("id", imageId);

  if (deleteErr) {
    return {
      ok: false,
      error: removedFromStorage
        ? "Image file was removed from storage, but deleting the image metadata record failed. Please try again."
        : "Could not delete image.",
    };
  }

  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath(`/shop/${imgRow.product_id}`);
  revalidatePath("/");
  return { ok: true };
}

