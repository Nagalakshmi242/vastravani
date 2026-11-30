import test from "node:test";
import assert from "node:assert/strict";

import {
  isAccountType,
  isPreferredLanguage,
  isValidBusinessName,
  isValidEmail,
  isValidFullName,
  isValidPassword,
  safeNextPath,
} from "@/lib/auth/validation";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  slugifyCategory,
  validateAddressInput,
  validateCategoryInput,
  validateImageUpload,
  validateProductInput,
  validateProfileUpdateInput,
  validateWeaverProfileInput,
} from "@/lib/catalogue/validation";
import { formatINR, paiseToRupeesInput, rupeesToPaise } from "@/lib/format";
import { getSupabasePublishableKey, getSupabaseUrl, isSupabaseConfigured } from "@/lib/supabase/env";
import { isAdminPath, isProtectedPath } from "@/lib/supabase/middleware";

test("env helpers validate URL and fallback on empty publishable key", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://your-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "some-key";
    assert.equal(isSupabaseConfigured(), false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-url";
    assert.equal(isSupabaseConfigured(), false);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://stagingdemo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-fallback-key";
    assert.equal(isSupabaseConfigured(), true);
    assert.equal(getSupabaseUrl(), "https://stagingdemo.supabase.co");
    assert.equal(getSupabasePublishableKey(), "anon-fallback-key");
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevPub === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
    if (prevAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
  }
});

test("auth validation rejects invalid inputs and open redirects", () => {
  assert.equal(isValidEmail("weaver@example.com"), true);
  assert.equal(isValidEmail("bad-email"), false);
  assert.equal(isValidPassword("1234567"), false);
  assert.equal(isValidPassword("12345678"), true);
  assert.equal(isValidFullName("A"), false);
  assert.equal(isValidFullName("Lakshmi Devi"), true);
  assert.equal(isValidBusinessName("K"), false);
  assert.equal(isValidBusinessName("Pochampally Looms"), true);
  assert.equal(isAccountType("admin"), false);
  assert.equal(isAccountType("weaver"), true);
  assert.equal(isAccountType("customer"), true);
  assert.equal(isPreferredLanguage("te"), true);
  assert.equal(isPreferredLanguage("fr"), false);

  assert.equal(safeNextPath("/weaver", "/"), "/weaver");
  assert.equal(safeNextPath("//evil.example", "/"), "/");
  assert.equal(safeNextPath("https://evil.example", "/"), "/");
});

test("middleware protected path matching covers customer, weaver, and admin", () => {
  assert.equal(isProtectedPath("/customer"), true);
  assert.equal(isProtectedPath("/weaver/edit"), true);
  assert.equal(isProtectedPath("/admin"), true);
  assert.equal(isProtectedPath("/shop"), false);
  assert.equal(isAdminPath("/admin"), true);
  assert.equal(isAdminPath("/admin/users"), true);
  assert.equal(isAdminPath("/weaver"), false);
});

test("currency conversion preserves integer paise", () => {
  assert.equal(rupeesToPaise("2499"), 249900);
  assert.equal(rupeesToPaise("2499.50"), 249950);
  assert.equal(rupeesToPaise("-10"), null);
  assert.equal(rupeesToPaise("10.123"), null);
  assert.equal(paiseToRupeesInput(249900), "2499");
  assert.equal(paiseToRupeesInput(249950), "2499.50");
  assert.match(formatINR(249900), /2,499/);
});

test("profile, address, weaver, category, and product validators enforce constraints", () => {
  const profOk = validateProfileUpdateInput({
    full_name: "Sita Devi",
    phone: "+91 98765 43210",
    preferred_language: "te",
  });
  assert.equal(profOk.ok, true);

  const profBad = validateProfileUpdateInput({
    full_name: "S",
    phone: "abc",
    preferred_language: "xx",
  });
  assert.equal(profBad.ok, false);

  const addrOk = validateAddressInput({
    address_line: "12 Weaver Street",
    city: "Pochampally",
    state: "Telangana",
    postal_code: "508284",
    country: "India",
  });
  assert.equal(addrOk.ok, true);

  const weaverOk = validateWeaverProfileInput({
    business_name: "Ikat Heritage",
    description: "Handwoven ikat sarees",
    location: "Yadadri",
    experience_years: "15",
  });
  assert.equal(weaverOk.ok, true);

  assert.equal(slugifyCategory("Silk Sarees & Stoles!"), "silk-sarees-stoles");
  const catOk = validateCategoryInput({
    name: "Ikat Sarees",
    slug: "",
    description: "Traditional tie-dye weave",
    is_active: true,
  });
  assert.equal(catOk.ok, true);
  if (catOk.ok) {
    assert.equal(catOk.data.slug, "ikat-sarees");
  }

  const prodOk = validateProductInput({
    name: "Pochampally Silk Saree",
    description: "Pure mulberry silk",
    category_id: "",
    price_rupees: "4500.00",
    material: "Mulberry Silk",
    available_colours: "Burgundy, Gold, Burgundy",
    customisable: true,
    availability_status: "draft",
  });
  assert.equal(prodOk.ok, true);
  if (prodOk.ok) {
    assert.equal(prodOk.data.price, 450000);
    assert.deepEqual(prodOk.data.available_colours, ["Burgundy", "Gold"]);
  }
});

test("image upload validation enforces JPEG/PNG/WebP and 5 MB limit", () => {
  assert.deepEqual(ALLOWED_IMAGE_MIME_TYPES, ["image/jpeg", "image/png", "image/webp"]);
  assert.equal(MAX_IMAGE_BYTES, 5 * 1024 * 1024);

  assert.equal(validateImageUpload({ type: "image/jpeg", size: 1024, name: "a.jpg" }).ok, true);
  assert.equal(validateImageUpload({ type: "image/png", size: 1024, name: "a.png" }).ok, true);
  assert.equal(validateImageUpload({ type: "image/webp", size: 1024, name: "a.webp" }).ok, true);
  assert.equal(validateImageUpload({ type: "image/svg+xml", size: 1024, name: "a.svg" }).ok, false);
  assert.equal(validateImageUpload({ type: "image/jpeg", size: 0, name: "empty.jpg" }).ok, false);
  assert.equal(
    validateImageUpload({ type: "image/jpeg", size: MAX_IMAGE_BYTES + 1, name: "big.jpg" }).ok,
    false,
  );
});
