import { ShopBrowser } from "@/components/ShopBrowser";
import { getPublicCategories, getPublicProducts } from "@/lib/catalogue/queries";

export const dynamic = "force-dynamic";

type ShopPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const params = await searchParams;
  const rawCategory = params.category;
  const initialCategory = typeof rawCategory === "string" ? rawCategory : undefined;

  const [catRes, prodRes] = await Promise.all([getPublicCategories(), getPublicProducts()]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <ShopBrowser
        key={initialCategory ?? "all"}
        configured={catRes.configured && prodRes.configured}
        categoriesError={catRes.error}
        productsError={prodRes.error}
        categories={catRes.data}
        products={prodRes.data}
        initialCategory={initialCategory}
      />
    </div>
  );
}
