import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="min-h-dvh bg-paper px-4 py-8 sm:px-8" aria-busy="true">
      <p role="status" className="sr-only">
        Memuat Ruang Ujian…
      </p>
      <div aria-hidden="true" className="mx-auto max-w-7xl space-y-6">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-9 w-3/4 max-w-sm" />
        <Skeleton className="h-5 w-full max-w-xl" />
        <Skeleton className="h-80 w-full" />
      </div>
    </main>
  );
}
