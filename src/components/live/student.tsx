"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Logo } from "../shell";
import { Empty, Modal, Notice } from "../ui";
import { Icon } from "../icon";
import { downloadFile, liveApi, LiveApiError } from "@/lib/live-api";
import type { LiveAttempt } from "@/lib/live-types";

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
type Draft = {
  answers: Record<string, string>;
  flagged: string[];
  revision: number;
  submissionKey: string;
};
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
  const [identity, setIdentity] = useState<Identity | null>(null),
    [attempt, setAttempt] = useState<LiveAttempt | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const result = await liveApi<{
        participant: Identity;
        attempt: LiveAttempt | null;
      }>("/student/me");
      setIdentity(result.participant);
      setAttempt(result.attempt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Data belum dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    liveApi<{ participant: Identity; attempt: LiveAttempt | null }>(
      "/student/me",
    )
      .then((result) => {
        if (cancelled) return;
        setIdentity(result.participant);
        setAttempt(result.attempt);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Data belum dimuat.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  async function start() {
    setBusy(true);
    setError("");
    try {
      setAttempt(await liveApi<LiveAttempt>("/attempts/start", {}));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ujian belum dapat dimulai.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-7">
          <Logo />
          {identity && (
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await liveApi("/student/logout", {});
                  router.push("/");
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Belum keluar.");
                  setBusy(false);
                }
              }}
            >
              Keluar akun
            </button>
          )}
        </div>
      </header>
      <main
        id="konten"
        className="mx-auto max-w-4xl px-4 py-7 sm:px-7 sm:py-10"
      >
        {loading ? (
          <p role="status">Memeriksa identitas dan jawaban server…</p>
        ) : !identity ? (
          <Empty title="Masuk terlebih dahulu">
            <p>
              {error || "Gunakan kode sesi, nomor peserta, dan PIN dari guru."}
            </p>
            <Link href="/" className="btn btn-primary mt-5">
              Masuk ujian
            </Link>
            <button className="btn btn-secondary ml-3 mt-5" onClick={load}>
              Coba lagi
            </button>
          </Empty>
        ) : attempt ? (
          <AttemptScreen key={attempt.id} initial={attempt} />
        ) : (
          <section className="panel p-6 sm:p-9">
            <p className="text-sm font-semibold text-leaf">
              Konfirmasi peserta
            </p>
            <h1 className="mt-3 text-2xl font-bold">{identity.title}</h1>
            <dl className="my-6 grid grid-cols-1 gap-4 border-y border-line py-5 sm:grid-cols-2">
              <div>
                <dt className="muted">Nama peserta</dt>
                <dd className="mt-1 font-semibold">{identity.name}</dd>
              </div>
              <div>
                <dt className="muted">Nomor / kelas</dt>
                <dd className="mt-1 font-semibold">
                  {identity.code} / {identity.classroom}
                </dd>
              </div>
              <div>
                <dt className="muted">Jumlah soal</dt>
                <dd className="mt-1 font-semibold">
                  {identity.questionCount} soal
                </dd>
              </div>
              <div>
                <dt className="muted">Durasi</dt>
                <dd className="mt-1 font-semibold">
                  {identity.duration} menit
                </dd>
              </div>
            </dl>
            <h2 className="font-semibold">Petunjuk pengerjaan</h2>
            <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted">
              <li>
                Periksa nama dan kelasmu. Jika tidak sesuai, keluar dan hubungi
                guru.
              </li>
              <li>
                Baca soal dengan teliti. Kamu boleh mengerjakan soal yang lebih
                mudah terlebih dahulu.
              </li>
              <li>
                Jawaban disimpan di perangkat dan dikirim ke server secara
                berkala. Periksa status penyimpanan.
              </li>
              <li>
                Waktu dimulai saat menekan Mulai ujian. Memuat ulang halaman
                tidak mengulang waktu.
              </li>
              <li>
                Jika internet putus, jawaban di perangkat dipertahankan. Jawaban
                harus diterima server sebelum waktu atau sesi berakhir.
              </li>
              <li>
                Periksa semua jawaban sebelum mengumpulkan. Tunggu bukti
                penerimaan dari server.
              </li>
            </ul>
            {error && <Notice>{error}</Notice>}
            <button
              className="btn btn-primary mt-7"
              disabled={busy || identity.status !== "open"}
              onClick={start}
            >
              {busy
                ? "Memulai…"
                : identity.status === "open"
                  ? "Mulai ujian"
                  : "Sesi belum tersedia"}
            </button>
          </section>
        )}
      </main>
    </div>
  );
}

function AttemptScreen({ initial }: { initial: LiveAttempt }) {
  const [recovery] = useState(() => {
    let restored: Draft = {
      answers: initial.answers,
      flagged: initial.flagged,
      revision: initial.revision,
      submissionKey: crypto.randomUUID(),
    };
    let error = "";
    try {
      const raw = localStorage.getItem(storageKey(initial.id));
      if (raw) {
        const value = JSON.parse(raw);
        const ids = new Set(initial.questions.map((q) => q.id));
        if (
          !value ||
          !value.answers ||
          typeof value.answers !== "object" ||
          !Array.isArray(value.flagged) ||
          !Number.isInteger(value.revision) ||
          typeof value.submissionKey !== "string" ||
          Object.entries(value.answers).some(
            ([id, v]) =>
              !ids.has(id) || typeof v !== "string" || v.length > 5000,
          ) ||
          value.flagged.some((id: string) => !ids.has(id))
        )
          throw new Error("Invalid draft");
        restored = value;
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
    if (!conflict) restored.revision = initial.revision;
    return { draft: restored, conflict, error };
  });
  const [server, setServer] = useState(initial),
    [draft, setDraft] = useState<Draft>(recovery.draft);
  const hydrated = true;
  const [failure, setFailure] = useState(""),
    [localFailure, setLocalFailure] = useState(recovery.error),
    [status, setStatus] = useState(
      same(recovery.draft, initial)
        ? "Tersinkronisasi dengan server"
        : "Jawaban lokal menunggu pengiriman",
    ),
    [busy, setBusy] = useState(false),
    [conflict, setConflict] = useState<LiveAttempt | null>(recovery.conflict);
  const [index, setIndex] = useState(0),
    [numbers, setNumbers] = useState(false),
    [confirm, setConfirm] = useState(false),
    [remaining, setRemaining] = useState(
      Math.max(0, Math.floor((initial.endsAt - initial.serverNow) / 1000)),
    );
  const latest = useRef(draft),
    serverRef = useRef(initial),
    lock = useRef(false),
    mounted = useRef(true);
  const clock = useRef({ server: initial.serverNow, perf: 0 });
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
      try {
        localStorage.setItem(storageKey(initial.id), JSON.stringify(next));
        setLocalFailure("");
      } catch {
        setLocalFailure(
          "Jawaban belum tersimpan di perangkat. Jangan tutup halaman; coba kirim ke server atau unduh salinan jawaban.",
        );
      }
    },
    [initial.id],
  );
  function edit(answers: Record<string, string>, flagged: string[]) {
    if (remaining === 0 || server.receipt || confirm || conflict) return;
    persist({ ...latest.current, answers, flagged });
    setStatus("Tersimpan di perangkat · menunggu server");
  }
  const accept = useCallback((result: LiveAttempt) => {
    serverRef.current = result;
    setServer(result);
    clock.current = { server: result.serverNow, perf: performance.now() };
  }, []);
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
  }, [conflict, initial.id, persist, accept]);
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => void sync(), 800);
    return () => clearTimeout(timer);
  }, [draft, hydrated, sync]);
  useEffect(() => {
    const timer = setInterval(() => void sync(), 5000);
    const online = () => void sync();
    window.addEventListener("online", online);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", online);
    };
  }, [sync]);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (
        !serverRef.current.receipt &&
        !same(latest.current, serverRef.current)
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  async function collect() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailure("");
    try {
      const d = latest.current;
      const expired =
        remaining === 0 || serverRef.current.sessionStatus !== "open";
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
      accept(result);
      setConfirm(false);
      setStatus("Terkumpul di server");
    } catch (e) {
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
      setBusy(false);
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
  const count = initial.questions.filter((q) =>
    draft.answers[q.id]?.trim(),
  ).length;
  const q = initial.questions[index];
  const expired = remaining === 0 || server.sessionStatus !== "open";
  if (!hydrated) return <p role="status">Memulihkan jawaban…</p>;
  if (server.receipt)
    return (
      <section className="panel p-6 sm:p-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-lime text-forest">
          <Icon name="check" className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-2xl font-bold">Jawaban diterima server</h1>
        <p className="muted mt-3">
          {server.name} · {server.code} · Kelas {server.classroom}
        </p>
        <p className="mt-4 font-semibold">{server.title}</p>
        <dl className="mt-6 space-y-4 rounded-lg bg-paper p-5">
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
        {failure && <Notice>{failure}</Notice>}
      </section>
    );
  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            {initial.name} · {initial.code} · {initial.classroom}
          </p>
          <h1 className="mt-2 text-xl font-bold sm:text-2xl">
            {initial.title}
          </h1>
        </div>
        <div className="rounded-lg border border-control bg-white px-4 py-3">
          <p className="text-xs text-muted">Sisa waktu ujian</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {String(Math.floor(remaining / 60)).padStart(2, "0")}:
            {String(remaining % 60).padStart(2, "0")}
          </p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          {count} dari {initial.questions.length} soal dijawab
        </p>
        <button
          className="btn btn-secondary"
          aria-expanded={numbers}
          aria-controls="live-numbers"
          onClick={() => setNumbers(!numbers)}
        >
          Nomor soal
        </button>
      </div>
      <progress
        className="mb-6 h-2 w-full"
        max={initial.questions.length}
        value={count}
        aria-label="Progres jawaban"
      />
      {numbers && (
        <nav
          id="live-numbers"
          aria-label="Nomor soal"
          className="panel mb-5 p-4"
        >
          <div className="flex flex-wrap gap-2">
            {initial.questions.map((item, i) => (
              <button
                key={item.id}
                className={`btn min-w-11 border px-3 ${i === index ? "border-forest bg-forest text-white" : "border-control bg-white text-forest hover:bg-paper"}`}
                aria-current={i === index ? "step" : undefined}
                aria-label={`Soal ${i + 1}, ${draft.answers[item.id]?.trim() ? "dijawab" : "kosong"}${draft.flagged.includes(item.id) ? ", ragu-ragu" : ""}`}
                onClick={() => setIndex(i)}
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
            Centang: dijawab. Bendera: ragu-ragu.
          </p>
        </nav>
      )}
      {expired && (
        <Notice>
          Waktu habis atau sesi sudah ditutup. Jawaban baru tidak dapat dikirim.
          Selesaikan pengumpulan hanya untuk jawaban yang sudah diterima server;
          salinan lokal tetap dapat diunduh untuk diperiksa guru.
        </Notice>
      )}
      {failure && <Notice>{failure}</Notice>}
      {localFailure && <Notice>{localFailure}</Notice>}
      {conflict && !expired && (
        <section className="panel mb-5 border-danger p-5">
          <h2 className="font-semibold">Periksa perbedaan jawaban</h2>
          <p className="muted mt-2">
            Jawaban server berubah dari tab atau perangkat lain. Pilih satu
            salinan; jawaban server tidak akan ditimpa otomatis.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="btn btn-primary"
              onClick={() => {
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
              onClick={() => {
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
        </section>
      )}
      <section
        className="panel p-5 sm:p-8"
        aria-labelledby="live-question-title"
      >
        <div className="mb-5 flex flex-wrap justify-between gap-2">
          <p className="text-sm font-semibold text-leaf">
            Soal {q.number} dari {initial.questions.length}
          </p>
          <span className="tag">{q.type}</span>
        </div>
        <h2
          id="live-question-title"
          className="whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed"
        >
          {q.prompt}
        </h2>
        {q.media.map((m) => (
          <figure key={m.id} className="my-5">
            <Image
              src={`/api/media/${m.id}`}
              alt={m.alt}
              width={720}
              height={480}
              className="h-auto max-h-96 w-auto max-w-full rounded-lg"
            />
          </figure>
        ))}
        {q.type === "Pilihan ganda" ? (
          <fieldset
            disabled={confirm || expired || !!conflict}
            className="mt-6 space-y-3"
          >
            <legend className="sr-only">Pilih jawaban soal {q.number}</legend>
            {q.options.map((o, i) => (
              <label
                key={`${q.id}-${i}`}
                className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border p-4 ${draft.answers[q.id] === String(i) ? "border-forest bg-paper" : "border-control hover:bg-paper"}`}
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
              disabled={confirm || expired || !!conflict}
              className={`field ${q.type === "Uraian" ? "min-h-40" : "min-h-24"}`}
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
        <label className="mt-5 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-forest"
            disabled={confirm || expired || !!conflict}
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
          Tandai ragu-ragu
        </label>
      </section>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs text-muted">
          {status}
        </p>
        <button
          className="btn text-forest hover:bg-white"
          disabled={busy || expired || !!conflict}
          onClick={() => void sync()}
        >
          Kirim ulang jawaban
        </button>
      </div>
      <nav
        aria-label="Navigasi pengerjaan"
        className="sticky bottom-0 z-10 mt-4 flex flex-wrap justify-between gap-3 border-t border-line bg-paper py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <button
          className="btn btn-secondary"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          Kembali
        </button>
        <div className="flex flex-wrap gap-2">
          {index < initial.questions.length - 1 && (
            <button
              className="btn btn-secondary"
              onClick={() => setIndex(index + 1)}
            >
              Lanjut
            </button>
          )}
          <button
            className="btn btn-primary"
            disabled={busy || (!!conflict && !expired)}
            onClick={() => setConfirm(true)}
          >
            {index === initial.questions.length - 1 || expired
              ? "Tinjau dan kumpulkan"
              : "Tinjau jawaban"}
          </button>
        </div>
      </nav>
      {confirm && (
        <Modal
          title={
            expired ? "Finalisasi jawaban server?" : "Kumpulkan jawaban ujian?"
          }
          onClose={() => !busy && setConfirm(false)}
        >
          <p className="muted">
            {expired
              ? "Hanya jawaban yang sebelumnya diterima server akan difinalisasi. Salinan lokal yang belum terkirim tetap dapat diunduh."
              : "Setelah diterima server, jawaban tidak dapat diubah. Tunggu bukti pengumpulan sebelum menutup halaman."}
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
              <dt className="text-xs text-muted">Ragu-ragu</dt>
              <dd className="mt-2 font-bold">{draft.flagged.length}</dd>
            </div>
          </dl>
          {failure && <Notice>{failure}</Notice>}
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
              {busy
                ? "Menunggu bukti server…"
                : expired
                  ? "Finalisasi jawaban server"
                  : "Kumpulkan sekarang"}
            </button>
          </div>
          <button
            className="btn btn-secondary mt-4 w-full"
            onClick={exportDraft}
          >
            Unduh salinan lokal
          </button>
        </Modal>
      )}
    </>
  );
}
