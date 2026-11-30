import type { LanguageCode } from "./i18n/languages";

/** Product categories are database-managed; this type is not a fixed list. */
export type Category = {
  id: string;
  slug: string;
  name: string;
  /** Multilingual names keyed by language code. Fallback to `name`. */
  nameI18n?: Partial<Record<LanguageCode, string>>;
  parentId?: string | null;
  isActive?: boolean;
  /** True for clearly-labelled sample data only. */
  isSample?: boolean;
};

export type Product = {
  id: string;
  weaverId: string;
  categoryId: string;
  categorySlug: string;
  title: string;
  slug: string;
  description?: string;
  material?: string;
  colour?: string;
  /** Price in integer paise. No floats. */
  pricePaise: number;
  currency: "INR";
  isCustomizable?: boolean;
  /** True for clearly-labelled sample data only. */
  isSample?: boolean;
};

export type Weaver = {
  id: string;
  displayName: string;
  slug: string;
  region?: string;
  state?: string;
  languages: LanguageCode[];
  /** Never set true unless real verification has occurred. */
  verified?: boolean;
  /** True for clearly-labelled sample data only. */
  isSample?: boolean;
};

export type SampleProduct = Product & { weaverName: string };
export type SampleWeaver = Weaver & { productCount?: number };
