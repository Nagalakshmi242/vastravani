import test from "node:test";
import assert from "node:assert/strict";

import {
  extractDistinctMaterials,
  extractDistinctWeavers,
  filterAndSortPublicProducts,
  filterPublicWeavers,
  paginateItems,
} from "@/lib/catalogue/discovery";
import type { PublicProductItem, PublicWeaverSummary } from "@/lib/catalogue/queries";

const PRODUCTS: PublicProductItem[] = [
  {
    id: "p1",
    weaver_id: "w1",
    category_id: "c1",
    name: "Kanchipuram Bridal Silk Saree",
    description: "Pure mulberry silk with zari border",
    price: 850000,
    material: "Mulberry Silk",
    available_colours: ["Crimson", "Gold"],
    customisable: true,
    availability_status: "active",
    created_at: "2026-11-29T10:00:00Z",
    updated_at: "2026-11-29T10:00:00Z",
    categoryName: "Silk Sarees",
    categorySlug: "silk-sarees",
    weaverBusinessName: "Kanchi Looms",
    weaverLocation: "Kanchipuram",
    weaverVerified: true,
    images: [],
  },
  {
    id: "p2",
    weaver_id: "w2",
    category_id: "c2",
    name: "Mangalagiri Cotton Dupatta",
    description: "Lightweight handspun cotton",
    price: 120000,
    material: "Cotton",
    available_colours: ["Ivory", "Burgundy"],
    customisable: false,
    availability_status: "active",
    created_at: "2026-11-30T10:00:00Z",
    updated_at: "2026-11-30T10:00:00Z",
    categoryName: "Cotton Dupattas",
    categorySlug: "cotton-dupattas",
    weaverBusinessName: "Guntur Weaves",
    weaverLocation: "Mangalagiri",
    weaverVerified: true,
    images: [],
  },
  {
    id: "p3",
    weaver_id: "w3",
    category_id: "c1",
    name: "Hidden Draft Saree",
    description: "Must never appear publicly",
    price: 50000,
    material: "Silk",
    available_colours: ["Red"],
    customisable: true,
    availability_status: "draft",
    created_at: "2026-11-30T12:00:00Z",
    updated_at: "2026-11-30T12:00:00Z",
    categoryName: "Silk Sarees",
    categorySlug: "silk-sarees",
    weaverBusinessName: "Draft Looms",
    weaverLocation: "Varanasi",
    weaverVerified: true,
    images: [],
  },
  {
    id: "p4",
    weaver_id: "w4",
    category_id: "c1",
    name: "Unverified Weaver Saree",
    description: "Must never appear publicly",
    price: 50000,
    material: "Silk",
    available_colours: ["Red"],
    customisable: false,
    availability_status: "active",
    created_at: "2026-11-30T12:00:00Z",
    updated_at: "2026-11-30T12:00:00Z",
    categoryName: "Silk Sarees",
    categorySlug: "silk-sarees",
    weaverBusinessName: "Pending Looms",
    weaverLocation: "Salem",
    weaverVerified: false,
    images: [],
  },
];

const WEAVERS: PublicWeaverSummary[] = [
  {
    id: "wp1",
    user_id: "w1",
    business_name: "Kanchi Looms",
    description: "Traditional silk weavers",
    location: "Kanchipuram",
    experience_years: 20,
    verification_status: "verified",
    activeProductCount: 1,
  },
  {
    id: "wp2",
    user_id: "w4",
    business_name: "Pending Looms",
    description: "Unverified",
    location: "Salem",
    experience_years: 5,
    verification_status: "pending",
    activeProductCount: 0,
  },
];

test("Stage 8 filtering hides draft and unverified products and supports multi-criteria filtering", () => {
  const base = filterAndSortPublicProducts(PRODUCTS, {
    query: "",
    categorySlug: "all",
    material: "all",
    weaverId: "all",
    minPriceRupees: "",
    maxPriceRupees: "",
    customisableOnly: false,
    sort: "newest",
  });
  assert.deepEqual(base.map((p) => p.id), ["p2", "p1"]);

  const byPrice = filterAndSortPublicProducts(PRODUCTS, {
    query: "",
    categorySlug: "all",
    material: "all",
    weaverId: "all",
    minPriceRupees: "1000",
    maxPriceRupees: "2000",
    customisableOnly: false,
    sort: "priceLow",
  });
  assert.deepEqual(byPrice.map((p) => p.id), ["p2"]);

  const byMaterialAndCustom = filterAndSortPublicProducts(PRODUCTS, {
    query: "kanchi",
    categorySlug: "silk-sarees",
    material: "Mulberry Silk",
    weaverId: "w1",
    minPriceRupees: "",
    maxPriceRupees: "",
    customisableOnly: true,
    sort: "relevance",
  });
  assert.deepEqual(byMaterialAndCustom.map((p) => p.id), ["p1"]);

  const noMatch = filterAndSortPublicProducts(PRODUCTS, {
    query: "nonexistent-handloom-item",
    categorySlug: "all",
    material: "all",
    weaverId: "all",
    minPriceRupees: "",
    maxPriceRupees: "",
    customisableOnly: false,
    sort: "relevance",
  });
  assert.equal(noMatch.length, 0);
});

test("Stage 8 metadata extraction, pagination, and verified weaver directory filter", () => {
  assert.deepEqual(extractDistinctMaterials(PRODUCTS.slice(0, 2)), ["Cotton", "Mulberry Silk"]);
  assert.deepEqual(
    extractDistinctWeavers(PRODUCTS).map((w) => w.id),
    ["w2", "w1"],
  );

  const page1 = paginateItems(["a", "b", "c", "d", "e"], 1, 2);
  assert.deepEqual(page1.items, ["a", "b"]);
  assert.equal(page1.totalPages, 3);

  const page3 = paginateItems(["a", "b", "c", "d", "e"], 99, 2);
  assert.equal(page3.page, 3);
  assert.deepEqual(page3.items, ["e"]);

  const verifiedOnly = filterPublicWeavers(WEAVERS, "");
  assert.deepEqual(verifiedOnly.map((w) => w.user_id), ["w1"]);
  assert.equal(filterPublicWeavers(WEAVERS, "kanchipuram").length, 1);
  assert.equal(filterPublicWeavers(WEAVERS, "salem").length, 0);
});
