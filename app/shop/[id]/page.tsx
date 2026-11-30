import { notFound } from "next/navigation";

import { ErrorState } from "@/components/ErrorState";
import { ProductDetailsView } from "@/components/ProductDetailsView";
import { getPublicProductById } from "@/lib/catalogue/queries";

export const dynamic = "force-dynamic";

type ProductDetailsPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ProductDetailsPage({ params }: ProductDetailsPageProps) {
  const { id } = await params;
  const result = await getPublicProductById(id);

  if (!result.configured) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          titleKey="common.notConnected"
          bodyKey="catalogue.notConfigured"
          title="Supabase is not configured"
          body="Connect .env.local and apply migrations to view live product details."
        />
      </div>
    );
  }

  if (result.error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState body={result.error} />
      </div>
    );
  }

  if (!result.data) {
    notFound();
  }

  return <ProductDetailsView product={result.data} />;
}
