"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Empty, Modal, Notice } from "../ui";
import { Icon } from "../icon";
import { downloadFile, liveApi, LiveApiError } from "@/lib/live-api";
import type { LiveAttempt } from "@/lib/live-types";
import { StudentExamSkeleton } from "./student-exam-skeleton";
import { StudentSupportDialog } from "./student-support-dialog";
import { isUpdateLocked, publishExamUpdateSafety, useExamUpdateSafety, type ExamUpdateSafety } from "../pwa/exam-update-safety";
import { StudentOfflineRecovery, type RecoveredStudent } from "./student-offline-recovery";
import {
  copyStudentMedia, countStudentSnapshots, createStudentVault,
  deleteStudentSnapshot, discardAllStudentSnapshots, hasAllStudentMedia, participantSnapshot,
  studentMediaObjectUrls, studentMediaUrl, studentShellReady,
  validateStudentDraft, writeStudentSnapshot,
  type StudentDraft, type StudentSnapshot, type StudentVault,
} from "@/lib/student-offline";

type Identity = {
  id: string;
  name: string;
  code: string;
  sessionId: string;
  status: string;
  title: string;
  classroom: string;
  duration: number;
  questionCount: number;
};
type Draft = StudentDraft;
const storageKey = (id: string) => `ruang-ujian:live:${id}`;
const same = (
  a: Pick<Draft, "answers" | "flagged">,
  b: Pick<Draft, "answers" | "flagged">,
) => {
  const canonical = (answers: Record<string, string>) =>
    JSON.stringify(
      Object.entries(answers).sort(([x], [y]) => x.localeCompare(y)),
    );
  return (
    canonical(a.answers) === canonical(b.answers) &&
    JSON.stringify([...a.flagged].sort()) ===
      JSON.stringify([...b.flagged].sort())
  );
};

export function LiveStudent() {
  const router = useRouter();
  const [recovered, setRecovered] = useState<RecoveredStudent | null>(null);
  const [safety, setSafety] = useState<ExamUpdateSafety>({ activeExam: true, unsentDrafts: true });
  const reportSafety = useCallback((next: ExamUpdateSafety) => {
    setSafety((previous) => previous.activeExam === next.activeExam &&
      previous.unsentDrafts === next.unsentDrafts ? previous : next);
  }, []);
  const [logoutRequested, setLogoutRequested] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const generation = useRef(0);
  const invalidateLoads = useCallback(() => { ++generation.current; }, []);
  const [identity, setIdentity] = useState<Identity | null>(null),
    [attempt, setAttempt] = useState<LiveAttempt | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  // Unknown recovery state must retain an update blocker, including across reload.
  const { updateLocked } = useExamUpdateSafety(safety);
  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);
    setError("");
    publishExamUpdateSafety({ activeExam: true, unsentDrafts: true });
    reportSafety({ activeExam: true, unsentDrafts: true });
    try {
      if (!navigator.onLine) throw new Error("Offline: sesi server belum dapat diverifikasi.");
      const result = await liveApi<{
        participant: Identity;
        attempt: LiveAttempt | null;
      }>("/student/me");
      if (current !== generation.current) return;
      setIdentity(result.participant);
      setAttempt(result.attempt);
      setRecovered(null);
      if (!result.attempt) {
        const snapshots = await countStudentSnapshots().catch(() => 1);
        if (current === generation.current)
          reportSafety({ activeExam: false, unsentDrafts: snapshots > 0 });
      }
    } catch (e) {
      if (current !== generation.current) return;
      setError(e instanceof Error ? e.message : "Data belum dimuat.");
    } finally {
      if (current === generation.current) setLoading(false);
    }
  }, [reportSafety]);
  useEffect(() => {
    let cancelled = false;
    // Initial checking is already rendered; begin async I/O after the effect.
    void Promise.resolve().then(() => { if (!cancelled) return load(); });
    return () => { cancelled = true; invalidateLoads(); };
  }, [load, invalidateLoads]);
  useEffect(() => {
    const invalidate = () => {
      invalidateLoads();
      // An active owner hides its screen but retains unsent draft memory.
      if (!attempt) {
        setIdentity(null);
        setLoading(false);
        setError("Sesi peserta diakhiri dari tab lain. Periksa server lagi.");
      }
    };
    const storage = (event: StorageEvent) => {
      if (event.key === "ruang-ujian:student-logout") invalidate();
    };
    const channel = "BroadcastChannel" in window
      ? new BroadcastChannel("ruang-ujian:student-session") : null;
    if (channel) channel.onmessage = (event) => {
      if (event.data === "logout") invalidate();
    };
    window.addEventListener("storage", storage);
    return () => { channel?.close(); window.removeEventListener("storage", storage); };
  }, [attempt, invalidateLoads]);
  async function logout() {
    setBusy(true);
    let serverLoggedOut = false;
    try {
      await liveApi("/student/logout", {});
      serverLoggedOut = true;
      ++generation.current;
      setIdentity(null);
      setAttempt(null);
      setRecovered(null);
      try {
        if ("BroadcastChannel" in window) {
          const channel = new BroadcastChannel("ruang-ujian:student-session");
          channel.postMessage("logout");
          channel.close();
        }
        localStorage.setItem("ruang-ujian:student-logout", crypto.randomUUID());
      } catch { /* Private-storage restrictions must not retain the UI identity. */ }
      // A failed logout never claims the server cookie was revoked.
      await discardAllStudentSnapshots();
      if (attempt) localStorage.removeItem(storageKey(attempt.id));
      publishExamUpdateSafety({ activeExam: false, unsentDrafts: false });
      reportSafety({ activeExam: false, unsentDrafts: false });
      router.push("/");
      return true;
    } catch (e) {
      setError(serverLoggedOut
        ? "Sesi server sudah keluar, tetapi salinan perangkat belum berhasil dibersihkan. Gunakan pemulihan untuk mengunduh/membuang salinan atau hapus data situs pada perangkat bersama."
        : e instanceof Error ? e.message : "Belum keluar.");
      return false;
    } finally { setBusy(false); }
  }
  async function start() {
    if (isUpdateLocked()) return;
    const currentGeneration = generation.current;
    publishExamUpdateSafety({ activeExam: true, unsentDrafts: false });
    reportSafety({ activeExam: true, unsentDrafts: false });
    setBusy(true);
    setError("");
    try {
      if (await countStudentSnapshots() > 0)
        throw new Error("Pulihkan/unduh lalu buang salinan perangkat sebelumnya sebelum memulai percobaan baru.");
      const current = await liveApi<{ participant: Identity; attempt: LiveAttempt | null }>("/student/me");
      if (currentGeneration !== generation.current) return;
      if (current.participant.id !== identity?.id)
        throw new Error("Identitas berubah. Periksa server lagi sebelum memulai; salinan peserta lain tidak dimuat.");
      if (isUpdateLocked()) return;
      const started = current.attempt ?? await liveApi<LiveAttempt>("/attempts/start", {});
      if (currentGeneration === generation.current) setAttempt(started);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ujian belum dapat dimulai.");
      publishExamUpdateSafety({ activeExam: false, unsentDrafts: false });
      reportSafety({ activeExam: false, unsentDrafts: false });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className={`mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 roomy:px-7 ${attempt ? "py-2" : "py-4"}`}>
          <span className="font-brand text-xl font-extrabold text-forest">Ruang Ujian</span>
          <button className="btn btn-secondary" onClick={() => setHelpOpen(true)}>
            Bantuan
          </button>
        </div>
      </header>
      <main
        id="konten"
        className={`@container mx-auto w-full max-w-4xl px-4 roomy:px-7 ${attempt ? "py-3 roomy:py-6" : "py-7 roomy:py-10"}`}
      >
        {loading ? (
          <StudentExamSkeleton />
        ) : attempt ? (
          <AttemptScreen key={`${attempt.id}:${recovered?.vault.locator ?? "server"}`}
            initial={attempt} participantId={identity?.id ?? recovered!.snapshot.participantId}
            recovered={recovered} initiallyVerified={!!identity}
            updateLocked={updateLocked} onSafety={reportSafety}
            logoutRequested={logoutRequested} onLogout={logout}
            cancelLogout={() => setLogoutRequested(false)}
            helpOpen={helpOpen} closeHelp={() => setHelpOpen(false)}
            requestLogout={() => { setHelpOpen(false); setLogoutRequested(true); }}
            onRecover={(value) => { if (!isUpdateLocked()) setRecovered(value); }}
          />
        ) : !identity ? (
          <>
          <Empty title={error ? "Belum bisa membuka ujian" : "Ayo masuk dahulu"}>
            <p>
              {error
                ? "Coba lagi saat internet tersambung, atau panggil gurumu."
                : "Siapkan kartu yang diberikan gurumu."}
            </p>
            <Link href="/" className="btn btn-primary mt-5">
              Masuk ujian
            </Link>
            <button className="btn btn-secondary ml-3 mt-5" onClick={load}>
              Coba lagi
            </button>
          </Empty>
          {helpOpen && <StudentSupportDialog onClose={() => setHelpOpen(false)}>
          <StudentOfflineRecovery onRetry={() => void load()} onRecover={(value) => {
            if (isUpdateLocked()) return;
            setHelpOpen(false);
            setRecovered(value);
            setAttempt({
              ...value.snapshot.attempt,
              // A reload cannot trust wall-clock time. This estimate never grants
              // extra server time; reconnect reanchors to the authoritative clock.
              serverNow: value.snapshot.serverAnchor + Math.max(0, Date.now() - value.snapshot.savedAt),
            });
          }} />
          </StudentSupportDialog>}
          </>
        ) : (
          <section className="panel p-6 sm:p-9">
            <p className="text-sm font-semibold text-leaf">Periksa namamu</p>
            <h1 className="mt-3 break-words text-2xl font-bold">{identity.name}</h1>
            <p className="mt-2 text-sm text-muted">Nomor {identity.code} · Kelas {identity.classroom}</p>
            <p className="mt-5 font-semibold">{identity.title}</p>
            <p className="mt-2 text-sm text-muted">{identity.questionCount} soal · {identity.duration} menit</p>
            <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted">
              <li>
                Jika namanya salah, panggil gurumu.
              </li>
              <li>
                Baca soal, lalu pilih atau tulis jawabanmu.
              </li>
              <li>
                Jawabanmu disimpan otomatis.
              </li>
            </ul>
            {error && <Notice>Belum bisa mulai. Coba lagi atau panggil gurumu.</Notice>}
            <button
              className="btn btn-primary mt-7 min-h-12 w-full sm:w-auto"
              disabled={busy || updateLocked || identity.status !== "open"}
              onClick={start}
            >
              {busy
                ? "Memulai…"
                : identity.status === "open"
                  ? "Mulai ujian"
                   : "Ujian belum dibuka"}
            </button>
          </section>
        )}
      </main>
      {helpOpen && identity && !attempt && (
        <StudentSupportDialog onClose={() => setHelpOpen(false)} onChangeParticipant={() => {
          if (window.confirm("Keluar dan buang salinan perangkat? Simpan draft yang masih diperlukan dahulu.")) void logout();
        }}>
          <StudentOfflineRecovery expected={{ participantId: identity.id, attemptId: "" }}
            onRetry={() => void load()} onRecover={() => {}} />
          {error && <p className="text-sm">{error}</p>}
        </StudentSupportDialog>
      )}
      {error && attempt && <p role="alert" className="mx-auto max-w-4xl px-4 pb-5 text-danger">Ada kendala. Panggil guru sebelum menutup halaman ini.</p>}
    </div>
  );
}

function ImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [large, setLarge] = useState(false);
  return (
    <Modal title="Gambar soal" onClose={onClose}>
      <button type="button" className="btn btn-secondary mb-3 w-full" aria-pressed={large} onClick={() => setLarge(!large)}>
        {large ? "Pas dengan layar" : "Perbesar 2 kali"}
      </button>
      <div className="max-h-[60dvh] overflow-auto overscroll-contain rounded-lg border border-line" tabIndex={0} role="group" aria-label="Area gambar yang dapat digeser">
        <Image src={src} unoptimized alt={alt} width={1440} height={960} className={`h-auto ${large ? "w-[200%] max-w-none" : "w-full"}`} />
      </div>
      {large && <p className="mt-2 text-sm text-muted">Geser gambar untuk melihat bagian lain.</p>}
    </Modal>
  );
}

function AttemptScreen({
  initial, participantId, recovered, initiallyVerified, logoutRequested,
  onLogout, cancelLogout, onRecover, updateLocked, onSafety,
  helpOpen, closeHelp, requestLogout,
}: {
  initial: LiveAttempt;
  participantId: string;
  recovered: RecoveredStudent | null;
  initiallyVerified: boolean;
  updateLocked: boolean;
  onSafety: (value: ExamUpdateSafety) => void;
  logoutRequested: boolean;
  onLogout: () => Promise<boolean>;
  cancelLogout: () => void;
  onRecover: (value: RecoveredStudent) => void;
  helpOpen: boolean;
  closeHelp: () => void;
  requestLogout: () => void;
}) {
  const [recovery] = useState(() => {
    let restored: Draft = recovered?.snapshot.draft ?? {
      answers: initial.answers,
      flagged: initial.flagged,
      revision: initial.revision,
      submissionKey: crypto.randomUUID(),
    };
    let error = "";
    try {
      // A legacy draft may only be selected after /student/me matched identity.
      const raw = initiallyVerified && !recovered ? localStorage.getItem(storageKey(initial.id)) : null;
      if (raw) {
        restored = validateStudentDraft(JSON.parse(raw), initial);
      }
    } catch {
      error =
        "Salinan lokal tidak dapat dibaca. Jawaban server tetap dimuat. Jangan tutup halaman jika penyimpanan tidak tersedia.";
    }
    const conflict =
      !initial.receipt &&
      !same(restored, initial) &&
      restored.revision !== initial.revision
        ? initial
        : null;
    if (!conflict) restored = { ...restored, revision: initial.revision };
    return { draft: restored, conflict, error };
  });
  const [server, setServer] = useState(initial),
    [draft, setDraft] = useState<Draft>(recovery.draft);
  useEffect(() => {
    onSafety({ activeExam: !server.receipt, unsentDrafts: !same(draft, server) });
  }, [draft, server, onSafety]);
  const vault = useRef<StudentVault | null>(recovered?.vault ?? null);
  const [hasVault, setHasVault] = useState(!!recovered);
  const media = useRef<StudentSnapshot["media"]>(recovered?.snapshot.media ?? {});
  const writes = useRef<Promise<void>>(Promise.resolve());
  const pendingSave = useRef<{
    vault: StudentVault; snapshot: StudentSnapshot; draft: Draft;
  } | null>(null);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [codeSaved, setCodeSaved] = useState(!!recovered);
  const [preparing, setPreparing] = useState(false);
  const [stored, setStored] = useState(!!recovered && hasAllStudentMedia(recovered.snapshot));
  const [shellReady, setShellReady] = useState(false);
  const [durable, setDurable] = useState(false);
  const [verified, setVerified] = useState(initiallyVerified);
  const verifiedRef = useRef(initiallyVerified);
  const accessEpoch = useRef(0);
  const accessBlocked = useRef(false);
  const [identityBlocked, setIdentityBlocked] = useState(false);
  const [mediaSnapshot, setMediaSnapshot] = useState(recovered?.snapshot ?? null);
  const [offlineSources, setOfflineSources] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!mediaSnapshot) return;
    let cancelled = false;
    let sources: Record<string, string> = {};
    // Allocate URLs as an external resource, not during render. This also avoids
    // revoked URLs/leaks during StrictMode's setup/cleanup replay.
    void Promise.resolve().then(() => {
      if (cancelled) return;
      sources = studentMediaObjectUrls(mediaSnapshot);
      setOfflineSources(sources);
    });
    return () => {
      cancelled = true;
      Object.values(sources).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [mediaSnapshot]);
  useEffect(() => {
    const invalidate = () => {
      ++accessEpoch.current;
      accessBlocked.current = true;
      verifiedRef.current = false;
      setVerified(false);
      setIdentityBlocked(true);
    };
    const storage = (event: StorageEvent) => {
      if (event.key === "ruang-ujian:student-logout") invalidate();
    };
    const channel = "BroadcastChannel" in window
      ? new BroadcastChannel("ruang-ujian:student-session") : null;
    if (channel) channel.onmessage = (event) => {
      if (event.data === "logout") invalidate();
    };
    window.addEventListener("storage", storage);
    return () => {
      channel?.close();
      window.removeEventListener("storage", storage);
    };
  }, []);
  const hydrated = true;
  const [failure, setFailure] = useState(""),
    [localFailure, setLocalFailure] = useState(recovery.error),
    [status, setStatus] = useState(
      !initiallyVerified
        ? "Salinan perangkat · sesi server belum diverifikasi"
        : same(recovery.draft, initial)
        ? "Tersinkronisasi dengan server"
        : "Jawaban lokal menunggu pengiriman",
    ),
    [busy, setBusy] = useState(false),
    [conflict, setConflict] = useState<LiveAttempt | null>(recovery.conflict);
  const [index, setIndex] = useState(() => {
      const next = initial.questions.findIndex((q) => !recovery.draft.answers[q.id]?.trim());
      return next < 0 ? Math.max(0, initial.questions.length - 1) : next;
    }),
    [numbers, setNumbers] = useState(false),
    [zoomed, setZoomed] = useState<{ src: string; alt: string } | null>(null),
    [confirm, setConfirm] = useState(false),
    [remaining, setRemaining] = useState(
      Math.max(0, Math.floor((initial.endsAt - initial.serverNow) / 1000)),
     );
  const previousIndex = useRef(index);
  useEffect(() => {
    if (previousIndex.current === index) return;
    previousIndex.current = index;
    const title = document.getElementById("live-question-title");
    title?.focus({ preventScroll: true });
    title?.closest("section")?.scrollIntoView({ block: "start" });
  }, [index]);
  function moveToQuestion(next: number) {
    setIndex(next);
    setNumbers(false);
  }
  const latest = useRef(draft),
    serverRef = useRef(initial),
    lock = useRef(false),
    mounted = useRef(true);
  const clock = useRef({ server: initial.serverNow, perf: 0 });
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const ready = await studentShellReady();
      const persistent = await navigator.storage?.persisted?.().catch(() => false);
      if (!cancelled) { setShellReady(ready); setDurable(!!persistent); }
    };
    void check();
    const timer = setInterval(() => void check(), 15_000);
    navigator.serviceWorker?.addEventListener("controllerchange", check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      navigator.serviceWorker?.removeEventListener("controllerchange", check);
    };
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    clock.current = { server: initial.serverNow, perf: performance.now() };
  }, [initial.serverNow]);
  useEffect(() => {
    if (!hydrated) return;
    const tick = () =>
      setRemaining(
        Math.max(
          0,
          Math.ceil(
            (serverRef.current.endsAt -
              clock.current.server -
              (performance.now() - clock.current.perf)) /
              1000,
          ),
        ),
    );
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [hydrated]);
  const persist = useCallback(
    (next: Draft) => {
      latest.current = next;
      setDraft(next);
      setStored(false);
      if (vault.current) {
        const currentVault = vault.current;
        const snapshot = participantSnapshot(participantId, {
          ...serverRef.current,
          serverNow: clock.current.server + Math.max(0, performance.now() - clock.current.perf),
        }, next, media.current);
        pendingSave.current = { vault: currentVault, snapshot, draft: next };
        writes.current = writes.current.catch(() => {}).then(async () => {
          // Coalesce keystrokes while a large encrypted-media write is in flight.
          const save = pendingSave.current;
          if (!save) return;
          pendingSave.current = null;
          await writeStudentSnapshot(save.vault, save.snapshot);
          if (!mounted.current) return;
          // Only remove the old copy after a matched identity and verified write.
          if (verifiedRef.current) localStorage.removeItem(storageKey(initial.id));
          if (latest.current === save.draft) setStored(hasAllStudentMedia(save.snapshot));
          setLocalFailure("");
        }).catch(() => {
          if (mounted.current) {
            setStored(false);
            setLocalFailure("Salinan terenkripsi belum tersimpan. Jangan tutup halaman; kirim atau unduh draft. Salinan lama tidak dihapus.");
          }
        });
        return;
      }
      try {
        localStorage.setItem(storageKey(initial.id), JSON.stringify(next));
        setLocalFailure("");
      } catch {
        setLocalFailure(
          "Jawaban belum tersimpan di perangkat. Jangan tutup halaman; coba kirim ke server atau unduh salinan jawaban.",
        );
      }
    },
    [initial.id, participantId],
  );
  function edit(answers: Record<string, string>, flagged: string[]) {
    if (isUpdateLocked() || remaining === 0 || server.receipt || confirm || conflict) return;
    publishExamUpdateSafety({ activeExam: true, unsentDrafts: true });
    persist({ ...latest.current, answers, flagged });
    setStatus("Jawaban diperbarui · penyimpanan/pengiriman menunggu");
  }
  const accept = useCallback((result: LiveAttempt) => {
    serverRef.current = result;
    setServer(result);
    clock.current = { server: result.serverNow, perf: performance.now() };
  }, []);
  const verify = useCallback(async () => {
    const epoch = accessEpoch.current;
    try {
      if (accessBlocked.current) throw new Error("Identitas/akses berubah. Muat ulang untuk memeriksa server; simpan draft dahulu.");
      if (!navigator.onLine) throw new Error("Offline: belum terkumpul. Simpan atau unduh draft; sesi server belum diverifikasi.");
      const result = await liveApi<{ participant: Identity; attempt: LiveAttempt | null }>("/student/me");
      if (!mounted.current || epoch !== accessEpoch.current || accessBlocked.current)
        throw new Error("Pemeriksaan sesi lama diabaikan. Periksa server lagi.");
      if (result.participant.id !== participantId || result.attempt?.id !== initial.id) {
        ++accessEpoch.current;
        accessBlocked.current = true;
        setIdentityBlocked(true);
        verifiedRef.current = false;
        setVerified(false);
        throw new Error("Akun atau percobaan berubah. Data lama disembunyikan; unduh draft atau buang secara eksplisit sebelum keluar.");
      }
      verifiedRef.current = true;
      setVerified(true);
      accept(result.attempt);
      return result.attempt;
    } catch (error) {
      verifiedRef.current = false;
      if (mounted.current) setVerified(false);
      if (error instanceof LiveApiError && (error.status === 401 || error.status === 403)) {
        ++accessEpoch.current;
        accessBlocked.current = true;
        setIdentityBlocked(true);
      }
      throw error;
    }
  }, [participantId, initial.id, accept]);
  const sync = useCallback(async () => {
    if (
      lock.current ||
      conflict ||
      serverRef.current.receipt ||
      same(latest.current, serverRef.current) ||
      serverRef.current.endsAt <=
        clock.current.server + performance.now() - clock.current.perf
    )
      return;
    lock.current = true;
    setBusy(true);
    setFailure("");
    setStatus("Mengirim jawaban…");
    const snapshot = latest.current;
    try {
      const current = await verify();
      if (current.receipt) { setStatus("Terkumpul di server"); return; }
      if (current.sessionStatus !== "open" || current.endsAt <= current.serverNow)
        throw new Error("Tenggat/sesi sudah berakhir. Draft belum diterima; unduh salinan untuk guru.");
      if (snapshot.revision !== current.revision && !same(snapshot, current)) {
        setConflict(current);
        throw new Error("Revisi server berubah. Pilih salinan sebelum mengirim.");
      }
      if (same(snapshot, current)) {
        persist({ ...latest.current, revision: current.revision });
        setStatus("Tersinkronisasi dengan server");
        return;
      }
      const result = await liveApi<LiveAttempt>(
        `/attempts/${initial.id}/answers`,
        {
          revision: snapshot.revision,
          answers: snapshot.answers,
          flagged: snapshot.flagged,
        },
      );
      if (!mounted.current) return;
      accept(result);
      const updated = { ...latest.current, revision: result.revision };
      persist(updated);
      setStatus(
        same(updated, result)
          ? "Tersinkronisasi dengan server"
          : "Jawaban lokal menunggu pengiriman",
      );
    } catch (e) {
      if (!mounted.current) return;
      if (
        e instanceof LiveApiError &&
        (e.detail as { attempt?: LiveAttempt })?.attempt
      ) {
        const current = (e.detail as { attempt: LiveAttempt }).attempt;
        accept(current);
        if (current.receipt) {
          setStatus("Terkumpul di server");
        } else setConflict(current);
      }
      setFailure(
        e instanceof Error
          ? e.message
          : "Jawaban belum terkirim. Periksa koneksi dan coba lagi.",
      );
      setStatus("Belum diterima server · salinan lokal dipertahankan");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [conflict, initial.id, persist, accept, verify]);
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => void sync(), 800);
    return () => clearTimeout(timer);
  }, [draft, hydrated, sync]);
  useEffect(() => {
    const timer = setInterval(() => void sync(), 5000);
    const online = () => {
      void verify().then((current) => {
        if (!current.receipt && current.revision !== latest.current.revision &&
          !same(current, latest.current)) setConflict(current);
        else void sync();
      }).catch((e) => setFailure(e instanceof Error ? e.message : "Sesi belum diverifikasi."));
    };
    const offline = () => {
      ++accessEpoch.current;
      verifiedRef.current = false;
      setVerified(false);
      setStatus("Offline · belum terkumpul; draft tetap dapat disimpan/diunduh");
    };
    const focus = () => { if (navigator.onLine) online(); };
    // Phones do not reliably fire "focus" after a screen lock or app switch.
    // Skip while a send is in flight: sync() verifies the session itself.
    const visible = () => {
      if (document.visibilityState === "visible" && !lock.current) focus();
    };
    const identityTimer = setInterval(focus, 30_000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", focus);
    return () => {
      clearInterval(timer);
      clearInterval(identityTimer);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [sync, verify]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (
        !same(latest.current, serverRef.current)
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  async function collect() {
    if (isUpdateLocked() || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailure("");
    try {
      const current = await verify();
      const d = latest.current;
      const expired =
        current.endsAt <= current.serverNow || current.sessionStatus !== "open";
      if (!expired && !current.receipt && d.revision !== current.revision && !same(d, current)) {
        setConflict(current);
        throw new Error("Revisi server berubah. Periksa perbedaan sebelum mengumpulkan.");
      }
      const result = await liveApi<LiveAttempt>(
        `/attempts/${initial.id}/${expired ? "finalize-expired" : "submit"}`,
        expired
          ? {}
          : {
              revision: d.revision,
              answers: d.answers,
              flagged: d.flagged,
              idempotencyKey: d.submissionKey,
            },
      );
      if (!mounted.current) return;
      accept(result);
      setConfirm(false);
      setStatus("Terkumpul di server");
    } catch (e) {
      if (!mounted.current) return;
      if (
        e instanceof LiveApiError &&
        (e.detail as { attempt?: LiveAttempt })?.attempt
      ) {
        const current = (e.detail as { attempt: LiveAttempt }).attempt;
        accept(current);
        if (!current.receipt) setConflict(current);
      }
      setFailure(
        e instanceof Error
          ? e.message
          : "Pengumpulan belum terkonfirmasi. Coba lagi dengan tombol yang sama.",
      );
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function exportDraft() {
    downloadFile(
      `salinan-jawaban-${initial.code}.json`,
      JSON.stringify(
        {
          attemptId: initial.id,
          title: initial.title,
          exportedAt: new Date().toISOString(),
          answers: latest.current.answers,
          flagged: latest.current.flagged,
        },
        null,
        2,
      ),
      "application/json",
    );
  }
  async function prepareOffline() {
    if (isUpdateLocked()) return;
    setPreparing(true);
    setLocalFailure("");
    setStored(false);
    try {
      await verify();
      if (!vault.current && await countStudentSnapshots() > 0)
        throw new Error("Ada salinan terenkripsi di perangkat. Pulihkan dengan kode atau unduh/buang secara eksplisit sebelum membuat salinan baru.");
      const copied = await copyStudentMedia(serverRef.current);
      const current = await verify();
      if (current.receipt || current.sessionStatus !== "open" || current.endsAt <= current.serverNow)
        throw new Error("Percobaan sudah berakhir; persiapan offline tidak tersedia.");
      if (!vault.current) {
        const created = await createStudentVault();
        vault.current = created.vault;
        setHasVault(true);
        setRecoveryCode(created.code);
        setCodeSaved(false);
      }
      media.current = copied;
      setMediaSnapshot(participantSnapshot(participantId, current, latest.current, copied));
      // Queue behind any earlier edit, then persist the latest draft, not the
      // draft captured before media downloads completed.
      persist(latest.current);
      await writes.current;
      const persistent = await navigator.storage?.persist?.().catch(() => false);
      setDurable(!!persistent);
      setShellReady(await studentShellReady());
      if (!persistent) setLocalFailure("Browser belum mengizinkan penyimpanan persisten. Salinan mungkin dihapus browser; jangan mengandalkan refresh offline. Unduh draft sebagai cadangan.");
    } catch (e) {
      setStored(false);
      setLocalFailure(e instanceof Error ? e.message : "Persiapan offline gagal.");
    } finally { setPreparing(false); }
  }
  const leaveDialog = logoutRequested && (
    <Modal title="Lindungi draft sebelum keluar" onClose={cancelLogout}>
      <p className="muted">Keluar menghapus semua salinan ujian terenkripsi di perangkat. Jika ada salinan lain, pulihkan dengan kodenya dan unduh sebelum keluar. Server harus mengonfirmasi logout; saat offline, tetap di halaman ini.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button className="btn btn-primary" disabled={busy || identityBlocked} onClick={async () => {
          await sync();
          if (same(latest.current, serverRef.current) &&
            window.confirm("Jawaban saat ini diterima server. Buang juga salinan terenkripsi lain di perangkat dan keluar?")) await onLogout();
        }}>Kirim draft lalu keluar</button>
        <button className="btn btn-secondary" disabled={busy} onClick={async () => {
          exportDraft();
          if (window.confirm("Salinan draft saat ini diunduh (bukan bukti terkumpul). Buang semua salinan terenkripsi perangkat dan keluar?")) await onLogout();
        }}>Unduh draft lalu keluar</button>
        <button className="btn btn-secondary" disabled={busy} onClick={async () => {
          if (window.confirm("Buang seluruh draft perangkat yang belum terkirim dan keluar? Tidak dapat dibatalkan.")) await onLogout();
        }}>Buang draft dan keluar…</button>
      </div>
    </Modal>
  );
  async function clearOwnSnapshot() {
    await writes.current;
    if (vault.current) await deleteStudentSnapshot(vault.current);
    localStorage.removeItem(storageKey(initial.id));
    location.reload();
  }
  if (identityBlocked) return (
    <section className="panel space-y-4 p-6">
      <h1 className="text-xl font-bold">Minta bantuan gurumu</h1>
      <p>Akun ujianmu berubah. Jangan tutup halaman ini. Panggil guru untuk melanjutkan.</p>
      {helpOpen && <StudentSupportDialog onClose={closeHelp} onChangeParticipant={requestLogout}>
      {failure && <p role="alert">{failure}</p>}
      <button className="btn btn-primary" onClick={exportDraft}>Unduh draft belum terkumpul</button>
      <button className="btn btn-secondary" onClick={async () => {
        exportDraft();
        if (window.confirm("Setelah mengunduh, hapus salinan percobaan lama dari perangkat ini?")) {
          try { await clearOwnSnapshot(); } catch { setFailure("Salinan belum berhasil dihapus. Coba lagi."); }
        }
      }}>Unduh lalu hapus salinan lama</button>
      <button className="btn btn-secondary" onClick={async () => {
        if (window.confirm("Buang draft percobaan lama yang belum terkirim? Tidak dapat dibatalkan.")) {
          try { await clearOwnSnapshot(); } catch { setFailure("Salinan belum berhasil dihapus. Coba lagi."); }
        }
      }}>Buang salinan lama…</button>
      <p className="text-sm text-muted">Untuk mengirim, masuk kembali sebagai peserta asal saat online. Jangan memuat salinan ke akun yang berbeda.</p>
      <button className="btn btn-secondary ml-3" onClick={() => location.reload()}>Periksa identitas server lagi</button>
      </StudentSupportDialog>}
      {leaveDialog}
    </section>
  );
  const count = initial.questions.filter((q) =>
    draft.answers[q.id]?.trim(),
  ).length;
  const q = initial.questions[index];
  const expired = remaining === 0 || server.sessionStatus !== "open";
  if (!hydrated) return <p role="status">Memulihkan jawaban…</p>;
  if (server.receipt)
    return (
      <>
      <section className="panel p-6 sm:p-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-lime text-forest">
          <Icon name="check" className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-2xl font-bold">Jawabanmu sudah dikirim</h1>
        <p className="mt-3 leading-relaxed">Kamu sudah selesai. Terima kasih sudah mengerjakan!</p>
        <p className="muted mt-3">
          {server.name} · {server.code} · Kelas {server.classroom}
        </p>
        <p className="mt-4 font-semibold">{server.title}</p>
        <details className="mt-6 rounded-lg border border-line p-4">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Lihat bukti dan hasil</summary>
        <dl className="mt-4 space-y-4 rounded-lg bg-paper p-5">
          <div>
            <dt className="muted">Nomor bukti pengumpulan</dt>
            <dd className="mt-1 break-all font-semibold">
              {server.receipt.id}
            </dd>
          </div>
          <div>
            <dt className="muted">Diterima server</dt>
            <dd className="mt-1">
              {new Date(server.receipt.acceptedAt).toLocaleString("id-ID", {
                timeZone: "Asia/Jakarta",
              })}{" "}
              WIB
            </dd>
          </div>
          <div>
            <dt className="muted">Jawaban yang diterima</dt>
            <dd className="mt-1">
              {server.receipt.answered} dari {server.questions.length} soal
            </dd>
          </div>
        </dl>
        <p className="muted mt-5">
          {server.result
            ? `Nilai terbit: ${server.result.value} (${server.result.score}/${server.result.maxScore} poin).`
            : "Nilai akan tersedia setelah guru menyelesaikan koreksi dan menerbitkan hasil."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            className="btn btn-primary"
            onClick={() =>
              downloadFile(
                `bukti-${server.code}.json`,
                JSON.stringify(
                  {
                    name: server.name,
                    title: server.title,
                    receipt: server.receipt,
                  },
                  null,
                  2,
                ),
                "application/json",
              )
            }
          >
            Unduh bukti
          </button>
          <button className="btn btn-secondary" onClick={exportDraft}>
            Unduh salinan lokal
          </button>
          <button
            className="btn btn-secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                accept(await liveApi(`/attempts/${initial.id}`));
              } catch (e) {
                setFailure(e instanceof Error ? e.message : "Belum dimuat.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Periksa nilai
          </button>
        </div>
        {failure && <Notice>Nilai belum bisa dibuka. Coba lagi atau tanyakan kepada gurumu.</Notice>}
        </details>
      </section>
      {helpOpen && <StudentSupportDialog onClose={closeHelp} onChangeParticipant={requestLogout}>
        <p className="text-sm">Jawaban sudah diterima. Bukti dan hasil dapat dibuka pada halaman selesai.</p>
      </StudentSupportDialog>}
      {leaveDialog}
      </>
    );
  return (
    <>
      {!verified && <Notice>Belum tersambung ke internet. Kamu tetap bisa menjawab. Jangan tutup halaman ini, ya.</Notice>}
      {helpOpen && <StudentSupportDialog onClose={closeHelp} onChangeParticipant={requestLogout}>
      <section className="space-y-3">
        <p className="text-sm">{status}</p>
        <p role="status" aria-label="Kesiapan offline" className="text-sm font-semibold">
          {stored && shellReady && durable && codeSaved
            ? "Siap dilanjutkan offline"
            : "Pemulihan refresh offline belum siap"}
        </p>
        <p className="text-xs text-muted">Kesiapan memerlukan shell worker, snapshot terenkripsi, seluruh media, izin penyimpanan persisten, dan kode yang sudah Anda simpan. Jangan bagikan kode pada perangkat bersama.</p>
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-secondary min-w-0 max-w-full" disabled={updateLocked || preparing || busy || !verified}
            onClick={() => void prepareOffline()}>{preparing ? "Menyiapkan salinan…" : "Siapkan salinan offline"}</button>
          <button className="btn btn-secondary" onClick={exportDraft}>Unduh draft belum terkumpul</button>
          <button className="btn btn-secondary" disabled={!hasVault || preparing || updateLocked}
            onClick={() => persist(latest.current)}>Simpan draft terenkripsi</button>
        </div>
        {recoveryCode && <div className="space-y-3">
          <p className="text-sm">Simpan kode di tempat pribadi di luar browser ini. Kode tidak disimpan terbuka oleh aplikasi dan tidak dapat dikembalikan jika hilang.</p>
          <code className="block break-all rounded bg-paper p-3 text-sm select-all">{recoveryCode}</code>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={codeSaved} onChange={(e) => setCodeSaved(e.target.checked)} />Saya sudah menyimpan kode pemulihan</label>
        </div>}
        {failure && <p role="alert" className="text-sm text-danger">{failure}</p>}
        {localFailure && <p role="alert" className="text-sm text-danger">{localFailure}</p>}
        {!hasVault && <StudentOfflineRecovery
          expected={{ participantId, attemptId: initial.id }}
          onRetry={() => { void verify().catch((e) => setFailure(e instanceof Error ? e.message : "Belum diverifikasi.")); }}
          onRecover={(value) => {
            if (isUpdateLocked()) return;
            if (!same(latest.current, serverRef.current)) {
              if (!window.confirm("Draft halaman saat ini belum terkirim. Unduh draft ini sebelum membuka salinan terenkripsi?")) return;
              exportDraft();
            }
            closeHelp();
            onRecover(value);
          }} />}
      </section>
      </StudentSupportDialog>}
      <div className="mb-2">
        <p className="break-words text-xs text-muted roomy:text-sm">
          {initial.name} · {initial.code} · {initial.classroom}
        </p>
        <h1 className="mt-1 text-base font-bold leading-snug roomy:text-2xl">
          {initial.title}
        </h1>
      </div>
      <div className="sticky top-[var(--safe-top)] z-20 @max-[17rem]:static -mx-4 mb-3 border-b border-line bg-paper px-4 py-2 roomy:-mx-7 roomy:px-7">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="text-xs text-muted">
              {remaining <= 300 ? "Waktu hampir habis" : "Sisa waktu ujian"}
            </p>
            <p
              className={`text-xl font-bold leading-tight tabular-nums ${remaining <= 300 ? "text-danger" : ""}`}
            >
              {String(Math.floor(remaining / 60)).padStart(2, "0")}:
              {String(remaining % 60).padStart(2, "0")}
            </p>
          </div>
          <p className="text-center text-xs text-muted">
            {count} dari {initial.questions.length} soal dijawab
          </p>
          <button
            className="btn btn-secondary shrink-0 px-3"
            aria-haspopup="dialog"
            onClick={() => setNumbers(true)}
          >
            Nomor soal
          </button>
        </div>
        <progress
          className="mt-2 block h-1.5 w-full"
          max={initial.questions.length}
          value={count}
          aria-label="Progres jawaban"
        />
      </div>
      {numbers && (
        <Modal title="Pilih nomor soal" onClose={() => setNumbers(false)}>
          <nav id="live-numbers" aria-label="Nomor soal">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">
              {initial.questions.map((item, i) => (
                <button
                  key={item.id}
                  className={`btn min-h-12 min-w-11 gap-1 border px-1 ${i === index ? "border-forest bg-forest text-white" : draft.answers[item.id]?.trim() ? "border-forest bg-accent text-forest" : "border-control bg-white text-forest hover:bg-paper"}`}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Soal ${i + 1}, ${draft.answers[item.id]?.trim() ? "dijawab" : "kosong"}${draft.flagged.includes(item.id) ? ", ragu-ragu" : ""}`}
                  onClick={() => moveToQuestion(i)}
                >
                  {i + 1}
                  {draft.flagged.includes(item.id) ? (
                    <Icon name="flag" className="h-3 w-3" />
                  ) : draft.answers[item.id]?.trim() ? (
                    <Icon name="check" className="h-3 w-3" />
                  ) : null}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">
              Centang: dijawab. Bendera: belum yakin.
            </p>
          </nav>
        </Modal>
      )}
      {expired && (
        <Notice>
          Waktu ujian sudah habis. Panggil gurumu untuk membantu menyelesaikan
          pengiriman jawaban.
        </Notice>
      )}
      {failure && verified && <Notice>Ada kendala mengirim jawaban. Jangan tutup halaman dan panggil gurumu.</Notice>}
      {localFailure && <Notice>Ada kendala menyimpan jawaban. Jangan tutup halaman dan panggil gurumu.</Notice>}
      {conflict && !expired && (
        <section className="panel mb-5 border-danger p-5">
          <h2 className="font-semibold">Ada jawaban lain</h2>
          <p className="muted mt-2">
            Ujianmu terbuka di tempat lain. Panggil guru sebelum melanjutkan.
          </p>
          <details className="mt-4">
          <summary className="min-h-11 cursor-pointer content-center">Untuk guru atau pendamping</summary>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              className="btn btn-primary"
              disabled={updateLocked}
              onClick={() => {
                if (isUpdateLocked()) return;
                persist({
                  ...draft,
                  answers: conflict.answers,
                  flagged: conflict.flagged,
                  revision: conflict.revision,
                });
                setConflict(null);
                setFailure("");
                setStatus("Menggunakan jawaban server");
              }}
            >
              Gunakan jawaban server
            </button>
            <button
              className="btn btn-secondary"
              disabled={updateLocked}
              onClick={() => {
                if (isUpdateLocked()) return;
                persist({ ...draft, revision: conflict.revision });
                setConflict(null);
                setFailure("");
              }}
            >
              Pertahankan jawaban perangkat
            </button>
            <button className="btn btn-secondary" onClick={exportDraft}>
              Unduh salinan lokal
            </button>
          </div>
          </details>
        </section>
      )}
      <section
        className="panel scroll-mt-[calc(var(--safe-top)+6rem)] p-4 roomy:p-8"
        aria-labelledby="live-question-title"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 roomy:mb-5">
          <p className="text-sm font-semibold text-leaf">
            Soal {q.number} dari {initial.questions.length}
          </p>
          <span className="tag">{q.type}</span>
        </div>
        <h2
          id="live-question-title"
          tabIndex={-1}
          className="whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed"
        >
          {q.prompt}
        </h2>
        {q.media.map((m) => (
          <figure key={m.id} className="my-4">
            <Image
              src={offlineSources[studentMediaUrl(m.id)] ?? studentMediaUrl(m.id)}
              unoptimized
              alt={m.alt}
              width={720}
              height={480}
              className="h-auto max-h-96 w-auto max-w-full rounded-lg"
            />
            <button
              type="button"
              className="btn btn-secondary mt-2"
              aria-haspopup="dialog"
              onClick={() =>
                setZoomed({
                  src: offlineSources[studentMediaUrl(m.id)] ?? studentMediaUrl(m.id),
                  alt: m.alt,
                })
              }
            >
              <Icon name="search" />
              Perbesar gambar
            </button>
          </figure>
        ))}
        {q.type === "Pilihan ganda" ? (
          <fieldset
            disabled={updateLocked || confirm || expired || !!conflict}
            className="mt-4 space-y-3 roomy:mt-6"
          >
            <legend className="sr-only">Pilih jawaban soal {q.number}</legend>
            {q.options.map((o, i) => (
              <label
                key={`${q.id}-${i}`}
                className={`flex min-h-14 touch-manipulation scroll-my-32 cursor-pointer items-start gap-3 rounded-lg border p-4 ${draft.answers[q.id] === String(i) ? "border-forest bg-accent font-semibold ring-2 ring-inset ring-forest" : "border-control hover:bg-paper"}`}
              >
                <input
                  type="radio"
                  name={q.id}
                  checked={draft.answers[q.id] === String(i)}
                  value={i}
                  className="mt-1 h-5 w-5 shrink-0 accent-forest"
                  onChange={() =>
                    edit({ ...draft.answers, [q.id]: String(i) }, draft.flagged)
                  }
                />
                <span className="break-words leading-relaxed">
                  {String.fromCharCode(65 + i)}. {o}
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="mt-6">
            <label htmlFor="live-written-answer" className="label">
              Jawabanmu
            </label>
            <textarea
              id="live-written-answer"
              maxLength={5000}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="sentences"
              spellCheck={false}
              disabled={updateLocked || confirm || expired || !!conflict}
              className={`field scroll-my-32 ${q.type === "Uraian" ? "min-h-40" : "min-h-24"}`}
              value={draft.answers[q.id] ?? ""}
              onChange={(e) =>
                edit(
                  { ...draft.answers, [q.id]: e.target.value },
                  draft.flagged,
                )
              }
              placeholder="Tulis jawaban di sini…"
            />
          </div>
        )}
        <label className="mt-4 flex min-h-12 touch-manipulation scroll-my-32 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-control px-4 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-forest"
            disabled={updateLocked || confirm || expired || !!conflict}
            checked={draft.flagged.includes(q.id)}
            onChange={() =>
              edit(
                draft.answers,
                draft.flagged.includes(q.id)
                  ? draft.flagged.filter((id) => id !== q.id)
                  : [...draft.flagged, q.id],
              )
            }
          />
          Aku belum yakin
        </label>
      </section>
      <nav
        aria-label="Navigasi pengerjaan"
        className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-line bg-paper px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] roomy:-mx-7 roomy:px-7 @max-[17rem]:static [@media(max-height:480px)]:static"
      >
        <p role="status" aria-label="Penyimpanan jawaban" className="mb-2 text-center text-xs text-muted">
          {busy
            ? "Sedang menyimpan jawaban…"
            : !verified || failure
              ? "Jawaban belum terkirim. Jangan tutup halaman ini."
              : localFailure
                ? "Panggil guru untuk membantu menyimpan jawaban."
                : same(draft, server)
                  ? "Jawaban tersimpan"
                  : "Menyimpan jawaban…"}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-secondary min-h-12 flex-[1_1_88px] px-2"
            disabled={index === 0}
            onClick={() => moveToQuestion(index - 1)}
          >
            Kembali
          </button>
          {index < initial.questions.length - 1 ? (
            <>
              {/* Once time is up, sending replaces the optional review button. */}
              {expired ? (
                <button
                  className="btn btn-primary min-h-12 flex-[1_1_88px] px-2 text-center leading-tight"
                  disabled={busy}
                  onClick={() => setConfirm(true)}
                >
                  Kirim jawaban
                </button>
              ) : (
                <button
                  className="btn btn-secondary min-h-12 flex-[1_1_88px] px-2 text-center leading-tight"
                  disabled={busy}
                  onClick={() => setConfirm(true)}
                >
                  Periksa jawaban
                </button>
              )}
              <button
                className="btn btn-primary min-h-12 flex-[1_1_88px] px-2"
                onClick={() => moveToQuestion(index + 1)}
              >
                Lanjut
              </button>
            </>
          ) : (
            <button
              className="btn btn-primary min-h-12 flex-[2_1_88px]"
              disabled={busy || (!!conflict && !expired)}
              onClick={() => setConfirm(true)}
            >
              Kirim jawaban
            </button>
          )}
        </div>
      </nav>
      {zoomed && <ImageViewer {...zoomed} onClose={() => setZoomed(null)} />}
      {confirm && (
        <Modal
          title={
            expired ? "Waktu ujian sudah habis" : "Sudah selesai menjawab?"
          }
          onClose={() => !busy && setConfirm(false)}
        >
          <p className="muted">
            {expired
              ? "Panggil gurumu untuk membantu mengirim jawaban yang sudah tersimpan."
              : "Periksa jumlah jawabanmu dahulu. Setelah dikirim, jawaban tidak bisa diubah."}
          </p>
          <p className="mt-3 font-semibold">
            {count === initial.questions.length
              ? "Semua soal sudah kamu jawab."
              : `Masih ada ${initial.questions.length - count} soal yang belum dijawab.`}
          </p>
          <dl className="my-5 grid grid-cols-3 gap-2 rounded-lg bg-paper p-4 text-center">
            <div>
              <dt className="text-xs text-muted">Dijawab</dt>
              <dd className="mt-2 font-bold">{count}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Kosong</dt>
              <dd className="mt-2 font-bold">
                {initial.questions.length - count}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Belum yakin</dt>
              <dd className="mt-2 font-bold">{draft.flagged.length}</dd>
            </div>
          </dl>
          {failure && <Notice>Belum berhasil dikirim. Periksa internet atau panggil gurumu.</Notice>}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              Periksa lagi
            </button>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={collect}
            >
              {busy ? "Sedang mengirim…" : "Kirim sekarang"}
            </button>
          </div>
          {failure && <p className="mt-4 text-sm">Belum berhasil dikirim. Jangan tutup halaman dan panggil gurumu.</p>}
        </Modal>
      )}
      {leaveDialog}
    </>
  );
}
