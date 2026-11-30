import type { PublicProductItem } from "@/lib/catalogue/queries";
import { formatINR } from "@/lib/format";
import type { LanguageCode } from "@/lib/i18n/languages";
import type { Category } from "@/lib/supabase/types";

export type VoiceAssistantProductMatch = {
  id: string;
  name: string;
  pricePaise: number;
  priceFormatted: string;
  categoryName: string | null;
  weaverBusinessName: string | null;
  weaverLocation: string | null;
  material: string | null;
  availableColours: string[];
  customisable: boolean;
};

export type VoiceAssistantReply = {
  configured: boolean;
  answer: string;
  matches: VoiceAssistantProductMatch[];
  activeCategories: Array<{ id: string; name: string; slug: string }>;
};

// Multilingual handloom keyword expansions so queries in Telugu, Tamil, Hindi, Kannada, or English
// match real English/transliterated catalogue fields without inventing products.
const SYNONYM_GROUPS: Array<[string[], string[]]> = [
  [["saree", "sarees", "sari", "చీర", "చీరలు", "పుడవ", "புடவை", "சேலை", "साड़ी", "साड़ियाँ", "ಸೀರೆ"], ["saree", "sari", "ikat", "pochampally", "kanchipuram", "banarasi"]],
  [["silk", "pattu", "పట్టు", "பட்டு", "रेशम", "सिल्क", "रेशमी", "ರೇಷ್ಮೆ"], ["silk", "pattu", "mulberry", "tussar"]],
  [["cotton", "కాటన్", "నూలు", "பருத்தி", "காட்டன்", "सूती", "कॉटन", "ಹತ್ತಿ"], ["cotton", "khadi", "handspun"]],
  [["dhoti", "veshti", "pancha", "పంచె", "ధోతి", "வேட்டி", "धोती", "ಪಂಚೆ"], ["dhoti", "veshti", "pancha"]],
  [["dupatta", "stole", "shawl", "దుపట్టా", "శాలువా", "துப்பட்டா", "சால்வை", "दुपट्टा", "शॉल"], ["dupatta", "stole", "shawl"]],
  [["custom", "customise", "customizable", "customisable", "కస్టమ్", "అనుకూలీకరణ", "தனிப்பயன்", "कस्टम", "ಕಸ್ಟಮ್"], ["custom", "customisable"]],
  [["red", "ఎరుపు", "சிவப்பு", "लाल", "ಕೆಂಪು"], ["red", "crimson", "maroon", "burgundy"]],
  [["blue", "నీలం", "நீலம்", "नीला", "ನೀಲಿ"], ["blue", "indigo", "navy"]],
  [["green", "ఆకుపచ్చ", "பச்சை", "हरा", "ಹಸಿರು"], ["green", "emerald", "olive"]],
  [["gold", "golden", "బంగారం", "தங்கம்", "सुनहरा", "गोल्ड", "ಚಿನ್ನ"], ["gold", "zari"]],
  [["white", "ivory", "తెలుపు", "வெள்ளை", "सफ़ेद", "सफेद", "ಬಿಳಿ"], ["white", "ivory", "cream"]],
];

export function extractMaxPricePaise(query: string): number | null {
  const lower = query.toLowerCase();
  const hasUpperHint =
    /(under|below|less than|within|upto|up to|max|budget|లోపు|తక్కువ|கீழ்|குறைவு|कम|अंदर|तक|ಒಳಗೆ)/i.test(
      lower,
    );
  if (!hasUpperHint) return null;

  const numMatch = lower.replace(/,/g, "").match(/(\d{2,7})/);
  if (!numMatch?.[1]) return null;
  const rupees = Number(numMatch[1]);
  if (!Number.isFinite(rupees) || rupees <= 0) return null;
  return rupees * 100;
}

export function wantsCustomisable(query: string): boolean {
  return /(custom|customis|customiz|కస్టమ్|தனிப்பயன்|कस्टम|ಕಸ್ಟಮ್)/i.test(query);
}

const STOPWORDS = new Set([
  "under",
  "below",
  "less",
  "than",
  "within",
  "upto",
  "up",
  "to",
  "max",
  "budget",
  "show",
  "me",
  "find",
  "any",
  "is",
  "are",
  "there",
  "for",
  "in",
  "with",
  "and",
  "or",
  "the",
  "do",
  "you",
  "have",
  "want",
  "looking",
  "please",
  "available",
  "price",
  "rupees",
  "inr",
  "లోపు",
  "తక్కువ",
  "ఉన్నాయా",
  "చూపించు",
  "ధర",
  "கீழ்",
  "குறைவு",
  "உள்ளதா",
  "விலை",
  "कम",
  "अंदर",
  "तक",
  "के",
  "लिए",
  "में",
  "क्या",
  "है",
  "दिखाओ",
  "कीमत",
  "रुपये",
]);

export function expandSearchTokens(query: string): string[] {
  const rawTokens = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !STOPWORDS.has(t));

  const expanded = new Set<string>(rawTokens);
  const lowerQuery = query.toLowerCase();

  for (const [triggers, targets] of SYNONYM_GROUPS) {
    if (triggers.some((trig) => lowerQuery.includes(trig))) {
      for (const target of targets) {
        expanded.add(target);
      }
    }
  }

  return Array.from(expanded);
}

export function searchPublicCatalogue(options: {
  query: string;
  locale: LanguageCode;
  products: PublicProductItem[];
  categories: Category[];
}): VoiceAssistantReply {
  const query = options.query.trim();
  const activeCategories = options.categories
    .filter((c) => c.is_active)
    .map((c) => ({ id: c.id, name: c.name, slug: c.slug }));

  if (!query) {
    return {
      configured: true,
      answer: formatNoQueryMessage(options.locale, activeCategories.length),
      matches: [],
      activeCategories,
    };
  }

  const maxPricePaise = extractMaxPricePaise(query);
  const customOnly = wantsCustomisable(query);
  const tokens = expandSearchTokens(query);
  const nonConstraintTokens = tokens.filter((t) => t !== "custom" && t !== "customisable");

  // Filter strictly to live active products from verified weavers (already enforced by getPublicProducts).
  let candidates = options.products.filter((p) => p.availability_status === "active" && p.weaverVerified);
  if (maxPricePaise !== null) {
    candidates = candidates.filter((p) => p.price <= maxPricePaise);
  }
  if (customOnly) {
    candidates = candidates.filter((p) => p.customisable);
  }

  const scored = candidates
    .map((p) => {
      const haystack = [
        p.name,
        p.description ?? "",
        p.material ?? "",
        p.available_colours.join(" "),
        p.categoryName ?? "",
        p.categorySlug ?? "",
        p.weaverBusinessName ?? "",
        p.weaverLocation ?? "",
      ]
        .join(" ")
        .toLowerCase();

      let keywordScore = 0;
      for (const token of nonConstraintTokens) {
        if (haystack.includes(token)) {
          keywordScore += p.name.toLowerCase().includes(token) ? 3 : 1;
        }
      }

      return { product: p, keywordScore };
    })
    .filter((entry) => {
      if (nonConstraintTokens.length > 0) {
        return entry.keywordScore > 0;
      }
      return maxPricePaise !== null || customOnly;
    })
    .sort((a, b) => b.keywordScore - a.keywordScore || a.product.price - b.product.price)
    .slice(0, 5);

  const matches: VoiceAssistantProductMatch[] = scored.map(({ product }) => ({
    id: product.id,
    name: product.name,
    pricePaise: product.price,
    priceFormatted: formatINR(product.price),
    categoryName: product.categoryName,
    weaverBusinessName: product.weaverBusinessName,
    weaverLocation: product.weaverLocation,
    material: product.material,
    availableColours: product.available_colours,
    customisable: product.customisable,
  }));

  const answer = formatCatalogueAnswer(options.locale, matches, activeCategories);
  return {
    configured: true,
    answer,
    matches,
    activeCategories,
  };
}

function formatNoQueryMessage(locale: LanguageCode, categoryCount: number): string {
  switch (locale) {
    case "te":
      return `దయచేసి చేతివస్త్రం పేరు, పదార్థం, రంగు లేదా ధర అడగండి. ప్రస్తుతం ${categoryCount} సక్రియ వర్గాలు అందుబాటులో ఉన్నాయి.`;
    case "ta":
      return `தயவுசெய்து கைவலை பெயர், பொருள், நிறம் அல்லது விலையைக் கேளுங்கள். தற்போது ${categoryCount} செயலில் உள்ள வகைகள் உள்ளன.`;
    case "hi":
      return `कृपया हथकरघा उत्पाद, सामग्री, रंग या कीमत के बारे में पूछें। अभी ${categoryCount} सक्रिय श्रेणियाँ उपलब्ध हैं।`;
    case "kn":
      return `ದಯವಿಟ್ಟು ಕೈಬೆಸಾಯ ಉತ್ಪನ್ನ, ವಸ್ತು, ಬಣ್ಣ ಅಥವಾ ಬೆಲೆಯ ಬಗ್ಗೆ ಕೇಳಿ. ಪ್ರಸ್ತುತ ${categoryCount} ಸಕ್ರಿಯ ವರ್ಗಗಳು ಲಭ್ಯವಿವೆ.`;
    default:
      return `Please ask about a handloom product, material, colour, or price range. There are ${categoryCount} active categories in the live catalogue.`;
  }
}

function formatCatalogueAnswer(
  locale: LanguageCode,
  matches: VoiceAssistantProductMatch[],
  categories: Array<{ name: string }>,
): string {
  if (matches.length === 0) {
    const catList = categories.slice(0, 5).map((c) => c.name).join(", ");
    switch (locale) {
      case "te":
        return catList
          ? `ప్రస్తుత లైవ్ కేటలాగ్‌లో మీ అభ్యర్థనకు సరిపోయే సక్రియ ఉత్పత్తులు కనుగొనబడలేదు. అందుబాటులో ఉన్న వర్గాలు: ${catList}.`
          : "ప్రస్తుత లైవ్ కేటలాగ్‌లో మీ అభ్యర్థనకు సరిపోయే సక్రియ ఉత్పత్తులు కనుగొనబడలేదు.";
      case "ta":
        return catList
          ? `தற்போதைய நேரடி பட்டியலில் உங்கள் தேடலுக்கு பொருந்தும் செயலில் உள்ள பொருட்கள் எதுவும் இல்லை. கிடைக்கும் வகைகள்: ${catList}.`
          : "தற்போதைய நேரடி பட்டியலில் உங்கள் தேடலுக்கு பொருந்தும் செயலில் உள்ள பொருட்கள் எதுவும் இல்லை.";
      case "hi":
        return catList
          ? `लाइव कैटलॉग में आपके प्रश्न से मेल खाने वाले कोई सक्रिय उत्पाद नहीं मिले। उपलब्ध श्रेणियाँ: ${catList}।`
          : "लाइव कैटलॉग में आपके प्रश्न से मेल खाने वाले कोई सक्रिय उत्पाद नहीं मिले।";
      case "kn":
        return catList
          ? `ಲೈವ್ ಕ್ಯಾಟಲಾಗ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಹೊಂದುವ ಸಕ್ರಿಯ ಉತ್ಪನ್ನಗಳು ಸಿಗಲಿಲ್ಲ. ಲಭ್ಯವಿರುವ ವರ್ಗಗಳು: ${catList}.`
          : "ಲೈವ್ ಕ್ಯಾಟಲಾಗ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಹೊಂದುವ ಸಕ್ರಿಯ ಉತ್ಪನ್ನಗಳು ಸಿಗಲಿಲ್ಲ.";
      default:
        return catList
          ? `No matching active products were found in the live catalogue. Active categories include: ${catList}.`
          : "No matching active products were found in the live catalogue.";
    }
  }

  const summaryItems = matches
    .map((m) => `${m.name} (${m.priceFormatted}${m.weaverBusinessName ? `, ${m.weaverBusinessName}` : ""})`)
    .join("; ");

  switch (locale) {
    case "te":
      return `లైవ్ కేటలాగ్‌లో ${matches.length} సక్రియ ఉత్పత్తులు దొరికాయి: ${summaryItems}.`;
    case "ta":
      return `நேரடி பட்டியலில் ${matches.length} செயலில் உள்ள பொருட்கள் கிடைத்தன: ${summaryItems}.`;
    case "hi":
      return `लाइव कैटलॉग में ${matches.length} सक्रिय उत्पाद मिले: ${summaryItems}।`;
    case "kn":
      return `ಲೈವ್ ಕ್ಯಾಟಲಾಗ್‌ನಲ್ಲಿ ${matches.length} ಸಕ್ರಿಯ ಉತ್ಪನ್ನಗಳು ಸಿಕ್ಕಿವೆ: ${summaryItems}.`;
    default:
      return `Found ${matches.length} active product${matches.length === 1 ? "" : "s"} in the live catalogue: ${summaryItems}.`;
  }
}
