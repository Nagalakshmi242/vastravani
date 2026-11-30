import {
  isPreferredLanguage,
  isValidBusinessName,
  isValidFullName,
  isValidLocation,
} from "@/lib/auth/validation";
import { rupeesToPaise } from "@/lib/format";
import type { PreferredLanguage, UserRole, WeaverVerificationStatus } from "@/lib/supabase/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const POSTAL_RE = /^[a-zA-Z0-9\s-]{3,16}$/;
const PHONE_RE = /^[+\d\s()-]{6,20}$/;

export const PRODUCT_STATUSES = ["draft", "active", "sold_out", "archived"] as const;
export type ProductAvailabilityStatus = (typeof PRODUCT_STATUSES)[number];

export const VERIFICATION_STATUSES: WeaverVerificationStatus[] = [
  "pending",
  "verified",
  "rejected",
  "suspended",
];

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function slugifyCategory(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isProductAvailabilityStatus(value: string): value is ProductAvailabilityStatus {
  return (PRODUCT_STATUSES as readonly string[]).includes(value);
}

export function isVerificationStatus(value: string): value is WeaverVerificationStatus {
  return (VERIFICATION_STATUSES as readonly string[]).includes(value);
}

export function isUserRole(value: string): value is UserRole {
  return value === "customer" || value === "weaver" || value === "admin";
}

export function validateProfileUpdateInput(input: {
  full_name: string;
  phone: string;
  preferred_language: string;
}):
  | {
      ok: true;
      data: { full_name: string; phone: string | null; preferred_language: PreferredLanguage };
    }
  | { ok: false; error: string } {
  const fullName = input.full_name.trim();
  const phone = input.phone.trim();
  const lang = input.preferred_language.trim().toLowerCase();

  if (!isValidFullName(fullName)) {
    return { ok: false, error: "Full name must be between 2 and 100 characters." };
  }
  if (phone && !PHONE_RE.test(phone)) {
    return { ok: false, error: "Please enter a valid phone number." };
  }
  if (!isPreferredLanguage(lang)) {
    return { ok: false, error: "Please select a supported language." };
  }
  return {
    ok: true,
    data: { full_name: fullName, phone: phone || null, preferred_language: lang },
  };
}

export function validateAddressInput(input: {
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}):
  | {
      ok: true;
      data: {
        address_line: string;
        city: string;
        state: string;
        postal_code: string;
        country: string;
      };
    }
  | { ok: false; error: string } {
  const address_line = input.address_line.trim();
  const city = input.city.trim();
  const state = input.state.trim();
  const postal_code = input.postal_code.trim();
  const country = input.country.trim() || "India";

  if (address_line.length < 4 || address_line.length > 240) {
    return { ok: false, error: "Address line must be between 4 and 240 characters." };
  }
  if (city.length < 2 || city.length > 80) {
    return { ok: false, error: "City must be between 2 and 80 characters." };
  }
  if (state.length < 2 || state.length > 80) {
    return { ok: false, error: "State must be between 2 and 80 characters." };
  }
  if (!POSTAL_RE.test(postal_code)) {
    return { ok: false, error: "Postal code must be 3–16 alphanumeric characters." };
  }
  if (country.length < 2 || country.length > 80) {
    return { ok: false, error: "Country must be between 2 and 80 characters." };
  }

  return { ok: true, data: { address_line, city, state, postal_code, country } };
}

export function validateWeaverProfileInput(input: {
  business_name: string;
  description: string;
  location: string;
  experience_years: string;
}):
  | {
      ok: true;
      data: {
        business_name: string;
        description: string | null;
        location: string | null;
        experience_years: number | null;
      };
    }
  | { ok: false; error: string } {
  const business_name = input.business_name.trim();
  const description = input.description.trim();
  const location = input.location.trim();
  const expRaw = input.experience_years.trim();

  if (!isValidBusinessName(business_name)) {
    return { ok: false, error: "Business name must be between 2 and 120 characters." };
  }
  if (description.length > 1200) {
    return { ok: false, error: "Description must be 1200 characters or fewer." };
  }
  if (!isValidLocation(location)) {
    return { ok: false, error: "Location must be 200 characters or fewer." };
  }

  let experience_years: number | null = null;
  if (expRaw !== "") {
    if (!/^\d{1,3}$/.test(expRaw)) {
      return { ok: false, error: "Experience years must be a non-negative whole number." };
    }
    experience_years = Number(expRaw);
    if (experience_years < 0 || experience_years > 100) {
      return { ok: false, error: "Experience years must be between 0 and 100." };
    }
  }

  return {
    ok: true,
    data: {
      business_name,
      description: description || null,
      location: location || null,
      experience_years,
    },
  };
}

export function validateCategoryInput(input: {
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
}):
  | {
      ok: true;
      data: { name: string; slug: string; description: string | null; is_active: boolean };
    }
  | { ok: false; error: string } {
  const name = input.name.trim();
  const slug = (input.slug.trim() ? slugifyCategory(input.slug) : slugifyCategory(name));
  const description = input.description.trim();

  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Category name must be between 2 and 80 characters." };
  }
  if (!slug || slug.length > 80 || !SLUG_RE.test(slug)) {
    return { ok: false, error: "Category slug must use lowercase letters, numbers, and hyphens." };
  }
  if (description.length > 500) {
    return { ok: false, error: "Category description must be 500 characters or fewer." };
  }

  return {
    ok: true,
    data: { name, slug, description: description || null, is_active: Boolean(input.is_active) },
  };
}

export function parseColoursList(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((c) => c.trim())
        .filter((c) => c.length > 0 && c.length <= 40),
    ),
  ).slice(0, 20);
}

export function validateProductInput(input: {
  name: string;
  description: string;
  category_id: string;
  price_rupees: string;
  material: string;
  available_colours: string;
  customisable: boolean;
  availability_status: string;
}):
  | {
      ok: true;
      data: {
        name: string;
        description: string | null;
        category_id: string | null;
        price: number;
        material: string | null;
        available_colours: string[];
        customisable: boolean;
        availability_status: ProductAvailabilityStatus;
      };
    }
  | { ok: false; error: string } {
  const name = input.name.trim();
  const description = input.description.trim();
  const categoryId = input.category_id.trim();
  const material = input.material.trim();
  const status = input.availability_status.trim();

  if (name.length < 2 || name.length > 140) {
    return { ok: false, error: "Product name must be between 2 and 140 characters." };
  }
  if (description.length > 2000) {
    return { ok: false, error: "Description must be 2000 characters or fewer." };
  }
  if (categoryId && !isUuid(categoryId)) {
    return { ok: false, error: "Invalid category selection." };
  }

  const price = rupeesToPaise(input.price_rupees);
  if (price === null) {
    return { ok: false, error: "Price must be a valid non-negative INR amount (up to 2 decimals)." };
  }
  if (material.length > 100) {
    return { ok: false, error: "Material must be 100 characters or fewer." };
  }
  if (!isProductAvailabilityStatus(status)) {
    return { ok: false, error: "Invalid availability status." };
  }

  return {
    ok: true,
    data: {
      name,
      description: description || null,
      category_id: categoryId || null,
      price,
      material: material || null,
      available_colours: parseColoursList(input.available_colours),
      customisable: Boolean(input.customisable),
      availability_status: status,
    },
  };
}

export function validateImageUpload(file: { type: string; size: number; name: string }):
  | { ok: true; ext: string }
  | { ok: false; error: string } {
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, error: "Only JPEG, PNG, and WebP images are allowed." };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: "Image must be smaller than 5 MB." };
  }
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  return { ok: true, ext };
}

