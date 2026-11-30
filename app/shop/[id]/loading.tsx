import { LoadingState } from "@/components/LoadingState";

export default function ProductDetailsLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <LoadingState />
    </div>
  );
}
