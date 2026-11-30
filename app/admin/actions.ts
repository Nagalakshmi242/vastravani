"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/customer/actions";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/catalogue/queries";
import {
  isProductAvailabilityStatus,
  isUserRole,
  isUuid,
  isVerificationStatus,
  validateCategoryInput,
} from "@/lib/catalogue/validation";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function mapSafeDbError(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  const lower = message.toLowerCase();
  if (lower.includes("last remaining admin")) {
    return "Cannot demote or remove the last remaining admin.";
  }
  if (lower.includes("non-weaver")) {
    return "Cannot mark a non-weaver account as verified.";
  }
  if (lower.includes("only verified weavers")) {
    return "Only verified weavers can have non-draft/active products.";
  }
  if (lower.includes("target user profile not found") || lower.includes("target weaver profile not found")) {
    return "Target user or weaver profile was not found.";
  }
  if (lower.includes("duplicate key") || lower.includes("unique")) {
    return "A record with that slug already exists.";
  }
  return fallback;
}

export async function createCategoryAction(input: {
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
}): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  const validated = validateCategoryInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("categories").insert(validated.data);

  if (error) {
    return { ok: false, error: mapSafeDbError(error.message, "Could not create category.") };
  }

  revalidatePath("/admin");
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function updateCategoryAction(
  categoryId: string,
  input: {
    name: string;
    slug: string;
    description: string;
    is_active: boolean;
  },
): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(categoryId)) return { ok: false, error: "Invalid category ID." };

  const validated = validateCategoryInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data: updated, error } = await supabase
    .from("categories")
    .update(validated.data)
    .eq("id", categoryId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: mapSafeDbError(error.message, "Could not update category.") };
  }
  if (!updated) {
    return { ok: false, error: "Category not found." };
  }

  revalidatePath("/admin");
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteCategoryAction(categoryId: string): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(categoryId)) return { ok: false, error: "Invalid category ID." };

  const supabase = await createServerSupabaseClient();
  const { data: deleted, error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Could not delete category." };
  }
  if (!deleted) {
    return { ok: false, error: "Category not found." };
  }

  revalidatePath("/admin");
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function setWeaverVerificationAction(
  targetUserId: string,
  newStatus: string,
): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(targetUserId)) return { ok: false, error: "Invalid weaver user ID." };
  if (!isVerificationStatus(newStatus)) {
    return { ok: false, error: "Invalid verification status." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("admin_set_weaver_verification_status", {
    target_user_id: targetUserId,
    new_status: newStatus,
  });

  if (error) {
    return {
      ok: false,
      error: mapSafeDbError(error.message, "Could not update weaver verification status."),
    };
  }

  revalidatePath("/admin");
  revalidatePath("/weaver");
  revalidatePath(`/weavers/${targetUserId}`);
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function setUserRoleAction(
  targetUserId: string,
  newRole: string,
): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(targetUserId)) return { ok: false, error: "Invalid user ID." };
  if (!isUserRole(newRole)) return { ok: false, error: "Invalid role." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("admin_set_user_role", {
    target_user_id: targetUserId,
    new_role: newRole,
  });

  if (error) {
    return {
      ok: false,
      error: mapSafeDbError(error.message, "Could not update user role."),
    };
  }

  revalidatePath("/admin");
  revalidatePath("/weaver");
  revalidatePath("/customer");
  revalidatePath(`/weavers/${targetUserId}`);
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function moderateProductStatusAction(
  productId: string,
  newStatus: string,
): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(productId)) return { ok: false, error: "Invalid product ID." };
  if (!isProductAvailabilityStatus(newStatus)) {
    return { ok: false, error: "Invalid product status." };
  }

  const supabase = await createServerSupabaseClient();
  const { data: updated, error } = await supabase
    .from("products")
    .update({ availability_status: newStatus })
    .eq("id", productId)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: mapSafeDbError(error.message, "Could not update product status."),
    };
  }
  if (!updated) {
    return { ok: false, error: "Product not found." };
  }

  revalidatePath("/admin");
  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath(`/shop/${productId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function adminDeleteProductAction(productId: string): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(productId)) return { ok: false, error: "Invalid product ID." };

  const supabase = await createServerSupabaseClient();
  const { data: existingProduct, error: prodErr } = await supabase
    .from("products")
    .select("id")
    .eq("id", productId)
    .maybeSingle();

  if (prodErr || !existingProduct) {
    return { ok: false, error: "Product not found." };
  }

  const { data: images, error: imgQueryErr } = await supabase
    .from("product_images")
    .select("storage_path")
    .eq("product_id", productId);

  if (imgQueryErr) {
    return { ok: false, error: "Could not inspect product images before deletion." };
  }

  const paths = ((images as Array<{ storage_path: string }> | null) ?? [])
    .map((i) => i.storage_path)
    .filter(Boolean);

  // Remove Storage objects while product_images rows still exist so Storage SELECT+DELETE RLS succeeds.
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

  const { error: deleteErr } = await supabase.from("products").delete().eq("id", productId);
  if (deleteErr) {
    return {
      ok: false,
      error:
        paths.length > 0
          ? "Product images were removed from storage, but deleting the product record failed. Please try deleting the product again."
          : "Could not delete product.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/weaver");
  revalidatePath("/shop");
  revalidatePath(`/shop/${productId}`);
  revalidatePath("/");
  return { ok: true };
}

