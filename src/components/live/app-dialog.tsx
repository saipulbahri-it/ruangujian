"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function AppDialog({
  title,
  onClose,
  children,
  className,
  bodyClassName,
  scrollBody = true,
  returnFocus,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Only the body scrolls by default so the title and close button stay put. */
  scrollBody?: boolean;
  returnFocus?: () => HTMLElement | null;
}) {
  const selectEscape = useRef<Event | null>(null);
  useEffect(() => {
    // Observe before document-level dismiss listeners remove the Select popup.
    const capture = (event: KeyboardEvent) => {
      if (event.key === "Escape") selectEscape.current =
        document.querySelector('[data-slot="select-trigger"][aria-expanded="true"]') ? event : null;
    };
    window.addEventListener("keydown", capture, true);
    return () => window.removeEventListener("keydown", capture, true);
  }, []);
  const [previousFocus] = useState<HTMLElement | null>(() =>
    typeof document === "undefined"
      ? null
      : (document.activeElement as HTMLElement | null),
  );
  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        // Base UI Select is a separate floating root. Escape should dismiss the
        // open options, not also discard the form in the enclosing dialog.
        if (!open && details.reason === "escape-key" &&
          selectEscape.current === details.event) {
          details.cancel();
          return;
        }
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        finalFocus={() => returnFocus?.() ?? previousFocus}
        className={cn(
          scrollBody &&
            "flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl",
          className,
        )}
      >
        <DialogHeader
          className={cn(
            "pr-12",
            scrollBody && "shrink-0 px-6 pt-6 pr-16 pb-4",
          )}
        >
          <DialogTitle className="text-xl font-semibold leading-snug">
            {title}
          </DialogTitle>
        </DialogHeader>
        {scrollBody ? (
          <div
            data-slot="dialog-body"
            className={cn(
              "min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6",
              bodyClassName,
            )}
          >
            {children}
          </div>
        ) : (
          <div className="min-w-0">{children}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
