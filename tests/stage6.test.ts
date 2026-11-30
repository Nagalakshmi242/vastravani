import test from "node:test";
import assert from "node:assert/strict";

import {
  isProductAvailabilityStatus,
  isUserRole,
  isUuid,
  isVerificationStatus,
} from "@/lib/catalogue/validation";
import { isAdminProfile, isWeaverProfile } from "@/lib/supabase/auth";
import type { Profile } from "@/lib/supabase/types";

function makeProfile(role: Profile["role"]): Profile {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    full_name: "Test User",
    phone: null,
    preferred_language: "en",
    role,
    created_at: "2026-11-30T00:00:00Z",
    updated_at: "2026-11-30T00:00:00Z",
  };
}

test("admin and weaver profile checks never grant admin to customer or weaver", () => {
  assert.equal(isAdminProfile(null), false);
  assert.equal(isAdminProfile(makeProfile("customer")), false);
  assert.equal(isAdminProfile(makeProfile("weaver")), false);
  assert.equal(isAdminProfile(makeProfile("admin")), true);

  assert.equal(isWeaverProfile(null), false);
  assert.equal(isWeaverProfile(makeProfile("customer")), false);
  assert.equal(isWeaverProfile(makeProfile("admin")), false);
  assert.equal(isWeaverProfile(makeProfile("weaver")), true);
});

test("admin action input validators reject unknown roles, statuses, and non-UUID IDs", () => {
  assert.equal(isUserRole("admin"), true);
  assert.equal(isUserRole("weaver"), true);
  assert.equal(isUserRole("customer"), true);
  assert.equal(isUserRole("superadmin"), false);

  assert.equal(isVerificationStatus("pending"), true);
  assert.equal(isVerificationStatus("verified"), true);
  assert.equal(isVerificationStatus("rejected"), true);
  assert.equal(isVerificationStatus("suspended"), true);
  assert.equal(isVerificationStatus("approved"), false);

  assert.equal(isProductAvailabilityStatus("draft"), true);
  assert.equal(isProductAvailabilityStatus("active"), true);
  assert.equal(isProductAvailabilityStatus("sold_out"), true);
  assert.equal(isProductAvailabilityStatus("archived"), true);
  assert.equal(isProductAvailabilityStatus("published"), false);

  assert.equal(isUuid("00000000-0000-4000-8000-000000000001"), true);
  assert.equal(isUuid("not-a-uuid"), false);
});
