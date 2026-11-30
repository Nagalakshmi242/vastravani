"use server";

import { revalidatePath } from "next/cache";

import {
  isUuid,
  validateAddressInput,
  validateProfileUpdateInput,
} from "@/lib/catalogue/validation";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export async function updateCustomerProfileAction(input: {
  full_name: string;
  phone: string;
  preferred_language: string;
}): Promise<ActionResult> {
  const { user } = await requireRole(["customer"], "/customer");
  const validated = validateProfileUpdateInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("profiles")
    .update(validated.data)
    .eq("id", user.id);

  if (error) {
    return { ok: false, error: "Could not update profile. Please try again." };
  }

  revalidatePath("/customer");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createAddressAction(input: {
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}): Promise<ActionResult> {
  const { user } = await requireRole(["customer"], "/customer");
  const validated = validateAddressInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("addresses").insert({
    user_id: user.id,
    ...validated.data,
  });

  if (error) {
    return { ok: false, error: "Could not save address. Please try again." };
  }

  revalidatePath("/customer");
  return { ok: true };
}

export async function updateAddressAction(
  addressId: string,
  input: {
    address_line: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  },
): Promise<ActionResult> {
  const { user } = await requireRole(["customer"], "/customer");
  if (!isUuid(addressId)) {
    return { ok: false, error: "Invalid address ID." };
  }
  const validated = validateAddressInput(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data: updated, error } = await supabase
    .from("addresses")
    .update(validated.data)
    .eq("id", addressId)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Could not update address. Please try again." };
  }
  if (!updated) {
    return { ok: false, error: "Address not found or not owned by your account." };
  }

  revalidatePath("/customer");
  return { ok: true };
}

export async function deleteAddressAction(addressId: string): Promise<ActionResult> {
  const { user } = await requireRole(["customer"], "/customer");
  if (!isUuid(addressId)) {
    return { ok: false, error: "Invalid address ID." };
  }

  const supabase = await createServerSupabaseClient();
  const { data: deleted, error } = await supabase
    .from("addresses")
    .delete()
    .eq("id", addressId)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Could not delete address. Please try again." };
  }
  if (!deleted) {
    return { ok: false, error: "Address not found or not owned by your account." };
  }

  revalidatePath("/customer");
  return { ok: true };
}

