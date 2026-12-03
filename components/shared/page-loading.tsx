import { Skeleton } from "@/components/ui/skeleton";

export function PageLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f1ea] p-6">
      <div className="w-full max-w-md space-y-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    </div>
  );
}
