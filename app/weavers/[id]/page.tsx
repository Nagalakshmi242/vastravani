import { notFound } from "next/navigation";

import { ErrorState } from "@/components/ErrorState";
import { WeaverPublicView } from "@/components/WeaverPublicView";
import { getPublicWeaverByUserId } from "@/lib/catalogue/queries";

export const dynamic = "force-dynamic";

type WeaverProfilePageProps = {
  params: Promise<{ id: string }>;
};

export default async function WeaverProfilePage({ params }: WeaverProfilePageProps) {
  const { id } = await params;
  const result = await getPublicWeaverByUserId(id);

  if (!result.configured) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          titleKey="common.notConnected"
          bodyKey="catalogue.notConfigured"
          title="Supabase is not configured"
          body="Connect .env.local and apply migrations to view live weaver profiles."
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

  if (!result.data.weaver || result.data.weaver.verification_status !== "verified") {
    notFound();
  }

  return <WeaverPublicView weaver={result.data.weaver} products={result.data.products} />;
}
