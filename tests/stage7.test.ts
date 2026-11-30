import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import type { PublicProductItem } from "@/lib/catalogue/queries";
import { getLanguage, isLanguageCode, LANGUAGES } from "@/lib/i18n/languages";
import type { Category } from "@/lib/supabase/types";
import {
  expandSearchTokens,
  extractMaxPricePaise,
  searchPublicCatalogue,
  wantsCustomisable,
} from "@/lib/voice/assistant";
import { findVoiceForLocale, mapSpeechErrorCode } from "@/lib/voice/speech";

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: "cat-1",
    name: "Silk Sarees",
    slug: "silk-sarees",
    description: "Handwoven mulberry silk sarees",
    is_active: true,
    created_at: "2026-11-30T00:00:00Z",
  },
  {
    id: "cat-2",
    name: "Cotton Dhotis",
    slug: "cotton-dhotis",
    description: "Handspun cotton dhotis",
    is_active: true,
    created_at: "2026-11-30T00:00:00Z",
  },
];

const SAMPLE_PRODUCTS: PublicProductItem[] = [
  {
    id: "prod-1",
    weaver_id: "weaver-1",
    category_id: "cat-1",
    name: "Pochampally Ikat Silk Saree",
    description: "Pure mulberry silk with traditional geometric ikat weave",
    price: 420000, // INR 4,200
    material: "Mulberry Silk",
    available_colours: ["Burgundy", "Gold"],
    customisable: true,
    availability_status: "active",
    created_at: "2026-11-30T00:00:00Z",
    updated_at: "2026-11-30T00:00:00Z",
    categoryName: "Silk Sarees",
    categorySlug: "silk-sarees",
    weaverBusinessName: "Yadadri Handlooms",
    weaverLocation: "Pochampally",
    weaverVerified: true,
    images: [],
  },
  {
    id: "prod-2",
    weaver_id: "weaver-1",
    category_id: "cat-2",
    name: "Mangalagiri Cotton Dhoti",
    description: "Soft unbleached handloom cotton",
    price: 150000, // INR 1,500
    material: "Cotton",
    available_colours: ["Ivory", "Gold"],
    customisable: false,
    availability_status: "active",
    created_at: "2026-11-30T00:00:00Z",
    updated_at: "2026-11-30T00:00:00Z",
    categoryName: "Cotton Dhotis",
    categorySlug: "cotton-dhotis",
    weaverBusinessName: "Yadadri Handlooms",
    weaverLocation: "Mangalagiri",
    weaverVerified: true,
    images: [],
  },
  {
    id: "prod-draft",
    weaver_id: "weaver-2",
    category_id: "cat-1",
    name: "Hidden Draft Silk Saree",
    description: "Should never appear",
    price: 100000,
    material: "Silk",
    available_colours: ["Red"],
    customisable: true,
    availability_status: "draft",
    created_at: "2026-11-30T00:00:00Z",
    updated_at: "2026-11-30T00:00:00Z",
    categoryName: "Silk Sarees",
    categorySlug: "silk-sarees",
    weaverBusinessName: "Unverified Looms",
    weaverLocation: "Varanasi",
    weaverVerified: false,
    images: [],
  },
];

test("four target languages en, te, ta, hi are selectable with native names", () => {
  const codes = LANGUAGES.map((l) => l.code);
  for (const required of ["en", "te", "ta", "hi"] as const) {
    assert.equal(codes.includes(required), true);
    assert.equal(isLanguageCode(required), true);
  }
  assert.equal(getLanguage("en").nativeName, "English");
  assert.equal(getLanguage("te").nativeName, "తెలుగు");
  assert.equal(getLanguage("ta").nativeName, "தமிழ்");
  assert.equal(getLanguage("hi").nativeName, "हिन्दी");
});

test("all locale message files have identical keys and non-empty values", () => {
  const msgDir = path.join(process.cwd(), "lib", "i18n", "messages");
  const en = JSON.parse(fs.readFileSync(path.join(msgDir, "en.json"), "utf8")) as Record<string, string>;
  const enKeys = Object.keys(en);
  assert.ok(enKeys.length > 260);

  for (const locale of ["te", "ta", "hi", "kn"]) {
    const table = JSON.parse(fs.readFileSync(path.join(msgDir, `${locale}.json`), "utf8")) as Record<string, string>;
    const missing = enKeys.filter((k) => !(k in table));
    const empty = enKeys.filter((k) => !table[k] || !table[k].trim());
    assert.deepEqual(missing, [], `Missing keys in ${locale}.json`);
    assert.deepEqual(empty, [], `Empty keys in ${locale}.json`);
  }
});

test("voice assistant query parsing handles multilingual synonyms and price constraints", () => {
  assert.equal(extractMaxPricePaise("Silk sarees under 5000"), 500000);
  assert.equal(extractMaxPricePaise("5000 లోపు పట్టు చీరలు"), 500000);
  assert.equal(extractMaxPricePaise("Silk sarees"), null);
  assert.equal(wantsCustomisable("Custom cotton handloom"), true);
  assert.equal(wantsCustomisable("కస్టమ్ చీరలు"), true);
  assert.equal(expandSearchTokens("పట్టు చీర").includes("silk"), true);
  assert.equal(expandSearchTokens("பட்டு புடவை").includes("saree"), true);
  assert.equal(expandSearchTokens("रेशमी साड़ी").includes("silk"), true);
});

test("voice assistant returns only real active verified matches and never invents products", () => {
  const resEn = searchPublicCatalogue({
    query: "silk sarees under 5000",
    locale: "en",
    products: SAMPLE_PRODUCTS,
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(resEn.matches.length, 1);
  assert.equal(resEn.matches[0]?.id, "prod-1");

  const resTe = searchPublicCatalogue({
    query: "5000 లోపు పట్టు చీరలు",
    locale: "te",
    products: SAMPLE_PRODUCTS,
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(resTe.matches.length, 1);
  assert.equal(resTe.matches[0]?.id, "prod-1");
  assert.match(resTe.answer, /Pochampally Ikat Silk Saree/);

  const resNone = searchPublicCatalogue({
    query: "linen jacket under 500",
    locale: "hi",
    products: SAMPLE_PRODUCTS,
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(resNone.matches.length, 0);
  assert.match(resNone.answer, /कोई सक्रिय उत्पाद नहीं मिले/);
});

test("speech error mapping and TTS voice matching handle fallbacks cleanly", () => {
  assert.equal(mapSpeechErrorCode("not-allowed"), "permissionDenied");
  assert.equal(mapSpeechErrorCode("service-not-allowed"), "permissionDenied");
  assert.equal(mapSpeechErrorCode("network"), "networkError");
  assert.equal(mapSpeechErrorCode("no-speech"), "noSpeech");
  assert.equal(mapSpeechErrorCode("unknown"), "genericError");

  const voices = [
    { lang: "en-US", name: "English US" },
    { lang: "hi-IN", name: "Hindi India" },
  ] as unknown as SpeechSynthesisVoice[];

  const hiMatch = findVoiceForLocale(voices, "hi");
  assert.equal(hiMatch.exactLanguageMatch, true);
  assert.equal(hiMatch.voice?.lang, "hi-IN");

  const teMatch = findVoiceForLocale(voices, "te");
  assert.equal(teMatch.exactLanguageMatch, false);
  assert.equal(teMatch.voice, null);
});
