"use client";
import { useState } from "react";
import { downloadFile } from "@/lib/live-api";
import {
  discardAllStudentSnapshots, studentSnapshotMatches, unlockStudentSnapshot,
  type StudentSnapshot, type StudentVault,
} from "@/lib/student-offline";

export type RecoveredStudent = { snapshot: StudentSnapshot; vault: StudentVault };

export function StudentOfflineRecovery({
  expected, onRecover, onRetry,
}: {
  expected?: { participantId: string; attemptId: string };
  onRecover: (value: RecoveredStudent) => void;
  onRetry: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState<RecoveredStudent | null>(null);
  return (
    <section className="panel my-5 space-y-4 p-5">
      <h2 className="font-semibold">Pemulihan salinan perangkat</h2>
      <p className="text-sm text-muted">
        {expected
          ? "Identitas server sudah diperiksa. Masukkan kode untuk memulihkan draft milik percobaan ini."
          : "Sesi server belum diverifikasi. Kode hanya membuka salinan terenkripsi di perangkat ini, bukan login atau izin mengirim ke server. Tanpa kode, tunggu koneksi online."}
      </p>
      <form className="space-y-3" onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          const recovered = await unlockStudentSnapshot(code);
          if (expected && !studentSnapshotMatches(
            recovered.snapshot, expected.participantId, expected.attemptId,
          )) {
            setOther(recovered);
            setError("Salinan bukan milik identitas/percobaan server saat ini. Tidak dimuat ke ujian. Unduh untuk diselamatkan atau buang secara eksplisit.");
          } else onRecover(recovered);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Pemulihan gagal.");
        } finally {
          setBusy(false);
        }
      }}>
        <label className="label" htmlFor="student-recovery-code">Kode pemulihan lokal</label>
        <input id="student-recovery-code" className="field" type="password"
          autoComplete="off" spellCheck={false} value={code}
          onChange={(event) => setCode(event.target.value)} />
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary" disabled={busy || !code.trim()}>
            {busy ? "Membuka…" : "Buka salinan"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>Periksa server lagi</button>
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {other && <button className="btn btn-secondary" onClick={() => {
        downloadFile("salinan-jawaban-belum-terkumpul.json", JSON.stringify({
          attemptId: other.snapshot.attempt.id, draft: other.snapshot.draft,
          warning: "Salinan lokal, bukan bukti pengumpulan.",
        }, null, 2), "application/json");
      }}>Unduh draft tersimpan</button>}
      <button className="btn btn-secondary" disabled={busy} onClick={async () => {
        if (!window.confirm("Buang SEMUA salinan ujian terenkripsi di perangkat ini, termasuk draft belum terkirim? Unduh dahulu dengan kode jika ingin menyelamatkannya. Tindakan ini tidak dapat dibatalkan.")) return;
        setBusy(true);
        try {
          await discardAllStudentSnapshots();
          setOther(null);
          setCode("");
          setError("Salinan terenkripsi dibuang atas pilihan Anda.");
        } catch {
          setError("Penyimpanan belum dapat dibersihkan. Coba lagi.");
        } finally { setBusy(false); }
      }}>Buang salinan perangkat…</button>
    </section>
  );
}
