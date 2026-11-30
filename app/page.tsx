import { HomeShowcase } from "@/components/HomeShowcase";
import { getPublicCategories, getPublicProducts, getPublicWeavers } from "@/lib/catalogue/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [catRes, prodRes, weaverRes] = await Promise.all([
    getPublicCategories(),
    getPublicProducts({ limit: 6 }),
    getPublicWeavers(3),
  ]);

  const configured = catRes.configured && prodRes.configured && weaverRes.configured;

  return (
    <HomeShowcase
      configured={configured}
      categoriesError={catRes.error}
      productsError={prodRes.error}
      weaversError={weaverRes.error}
      categories={catRes.data}
      products={prodRes.data}
      weavers={weaverRes.data}
    />
  );
}
