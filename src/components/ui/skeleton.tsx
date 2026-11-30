import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Official shadcn base-maia primitive; mapped to this project's muted token.
function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-xl bg-ui-muted motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
