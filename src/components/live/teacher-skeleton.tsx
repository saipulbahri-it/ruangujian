import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

export function TeacherModuleSkeleton({
  label = "Memuat data modul guru…",
  variant = "dashboard",
}: {
  label?: string;
  variant?: "dashboard" | "table" | "summary" | "form";
}) {
  return (
    <section
      aria-busy="true"
      className="min-w-0 space-y-6"
      data-teacher-module-skeleton
    >
      <p role="status" className="sr-only">
        {label}
      </p>
      {variant === "dashboard" && (
        <div aria-hidden="true" className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <Skeleton key={n} className="h-28 w-full" />
          ))}
        </div>
      )}
      <div
        aria-hidden="true"
        className="space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-6"
      >
        <Skeleton className="h-8 w-3/4 max-w-sm" />
        {Array.from({ length: variant === "summary" ? 2 : 5 }, (_, n) => (
          <div key={n} className={variant === "form" ? "space-y-2" : ""}>
            {variant === "form" && <Skeleton className="h-4 w-24" />}
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Retry only the failed resource, never the shared identity or entire route. */
export function TeacherResourceRetry({
  onRetry,
  loading,
  label = "Coba muat data lagi",
}: {
  onRetry: () => void;
  loading: boolean;
  label?: string;
}) {
  return (
    <Button
      variant="outline"
      className="mt-3 w-fit"
      disabled={loading}
      onClick={onRetry}
    >
      {label}
    </Button>
  );
}

export function TeacherAuthSkeleton() {
  return (
    <div
      className="min-h-dvh bg-paper text-ink"
      aria-busy="true"
      data-teacher-auth-skeleton
    >
      <p role="status" className="sr-only">
        Memeriksa sesi guru…
      </p>
      <div aria-hidden="true">
        <header className="bg-white px-4 py-5 sm:px-8">
          <div className="mx-auto max-w-7xl space-y-6">
            <Skeleton className="h-10 w-44" />
            <div className="flex flex-wrap gap-3">
              {[0, 1, 2, 3].map((n) => (
                <Skeleton key={n} className="h-10 w-28" />
              ))}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8">
          <Skeleton className="h-9 w-3/4 max-w-sm" />
          <Skeleton className="h-5 w-full max-w-xl" />
          <div className="grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-80 w-full" />
        </main>
      </div>
    </div>
  );
}
