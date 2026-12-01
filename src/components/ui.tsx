"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
      <div className="min-w-0 max-w-full">
        <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-control bg-white px-5 py-12 text-center">
      <Icon name="sheet" className="mx-auto mb-4 h-8 w-8 text-leaf" />
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>
    </div>
  );
}
export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="my-4 rounded-lg border border-danger bg-white p-4 text-sm text-danger"
    >
      {children}
    </p>
  );
}
export function DataGate({
  loading,
  error,
  reset,
}: {
  loading: boolean;
  error: string;
  reset: () => string | null;
}) {
  const [resetError, setResetError] = useState("");
  return loading ? (
    <p role="status" className="panel p-8">
      Memuat ruang kerja…
    </p>
  ) : (
    <div className="panel p-6">
      <Notice>{resetError || error}</Notice>
      <button
        className="btn btn-secondary"
        onClick={() => setResetError(reset() ?? "")}
      >
        Pulihkan data contoh
      </button>
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href], [tabindex]",
          ),
        ).filter(
          (element) => element.tabIndex >= 0 && element.getClientRects().length > 0,
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl bg-white p-5 text-ink shadow-xl sm:p-7"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <h2 id="dialog-title" className="pt-2 text-xl font-bold">
          {title}
        </h2>
        <button
          onClick={onClose}
          className="btn btn-secondary px-3"
          aria-label="Tutup dialog"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
