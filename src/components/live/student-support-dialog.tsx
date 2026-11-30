"use client";

import type { ReactNode } from "react";
import { Modal } from "../ui";

export function StudentSupportDialog({
  onClose,
  onChangeParticipant,
  children,
}: {
  onClose: () => void;
  onChangeParticipant?: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal title="Bantuan" onClose={onClose}>
      <p className="text-base leading-relaxed">
        Ada kesulitan? Panggil gurumu, ya.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Jika internet terputus, jangan tutup halaman ini. Kamu tetap bisa
        menjawab sambil menunggu bantuan.
      </p>
      <details className="mt-5 rounded-lg border border-line p-3">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">
          Untuk guru atau pendamping
        </summary>
        <div className="mt-4 min-w-0 space-y-4">
          {children}
          {onChangeParticipant && (
            <button className="btn btn-secondary" onClick={onChangeParticipant}>
              Ganti peserta
            </button>
          )}
        </div>
      </details>
      <button className="btn btn-primary mt-6 w-full" onClick={onClose}>
        Kembali ke ujian
      </button>
    </Modal>
  );
}
