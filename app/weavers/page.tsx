import { WeaversDirectory } from "@/components/WeaversDirectory";
import { getPublicWeavers } from "@/lib/catalogue/queries";

export const dynamic = "force-dynamic";

export default async function WeaversPage() {
  const result = await getPublicWeavers();

  return (
    <WeaversDirectory
      configured={result.configured}
      error={result.error}
      weavers={result.data}
    />
  );
}
