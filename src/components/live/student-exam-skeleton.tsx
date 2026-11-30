import { Skeleton } from "@/components/ui/skeleton";

export function StudentExamSkeleton() {
  return (
    <section aria-busy="true" className="space-y-6">
      <p role="status" className="text-sm text-muted">Sedang membuka soalmu…</p>
      <div aria-hidden="true" className="space-y-6">
        <Skeleton className="h-8 w-2/3 motion-reduce:animate-none" />
        <Skeleton className="h-16 w-full motion-reduce:animate-none" />
        <div className="panel min-h-96 space-y-5 p-5 sm:p-8">
          <Skeleton className="h-5 w-1/3 motion-reduce:animate-none" />
          <Skeleton className="h-20 w-full motion-reduce:animate-none" />
          {[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-14 w-full motion-reduce:animate-none" />)}
        </div>
      </div>
    </section>
  );
}
