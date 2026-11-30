"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { Logo } from "../shell";
import { Empty, Modal, Notice, PageHeading } from "../ui";
import { Icon } from "../icon";
import { downloadFile, liveApi, LiveApiError } from "@/lib/live-api";
import type {
  LiveExam,
  LiveSession,
  TeacherAttempt,
  ManualScore,
  LiveQuestion,
} from "@/lib/live-types";

type Participant = {
  id: string;
  code: string;
  name: string;
  attemptId: string | null;
  started_at: number | null;
  ends_at: number | null;
  submitted_at: number | null;
  revision: number;
  answered: number;
};
type Credentials = {
  id: string;
  code: string;
  credentials: { id: string; code: string; name: string; pin: string }[];
};
export function TeacherRoom() {
  const [ready, setReady] = useState(false),
    [authorized, setAuthorized] = useState(false),
    [error, setError] = useState("");
  const [exams, setExams] = useState<LiveExam[]>([]),
    [sessions, setSessions] = useState<LiveSession[]>([]),
    [selected, setSelected] = useState("");
  const [roster, setRoster] = useState<{
      id: string;
      rows: Participant[];
    } | null>(null),
    [busy, setBusy] = useState(false),
    [showCreate, setShowCreate] = useState(false),
    [credentials, setCredentials] = useState<Credentials | null>(null),
    [grading, setGrading] = useState<TeacherAttempt | null>(null);
  const [review, setReview] = useState<{
    title: string;
    questions: LiveQuestion[];
    answerKey: TeacherAttempt["answerKey"];
  } | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);
  const refresh = useCallback(async () => {
    const [e, s] = await Promise.all([
      liveApi<LiveExam[]>("/teacher/exams"),
      liveApi<LiveSession[]>("/teacher/sessions"),
    ]);
    setExams(e);
    setSessions(s);
    setAuthorized(true);
    setSelected((current) => current || s[0]?.id || "");
    setReady(true);
  }, []);
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      liveApi<LiveExam[]>("/teacher/exams"),
      liveApi<LiveSession[]>("/teacher/sessions"),
    ])
      .then(([e, s]) => {
        if (cancelled) return;
        setExams(e);
        setSessions(s);
        setAuthorized(true);
        setSelected(s[0]?.id ?? "");
        setReady(true);
      })
      .catch((e) => {
        if (cancelled) return;
        if (!(e instanceof LiveApiError && e.status === 401))
          setError(e.message);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const loadRoster = useCallback(async (id: string) => {
    const rows = await liveApi<Participant[]>(
      `/teacher/sessions/${id}/participants`,
    );
    setRoster({ id, rows });
  }, []);
  useEffect(() => {
    if (!authorized || !selected) return;
    let cancelled = false;
    const load = () =>
      liveApi<Participant[]>(`/teacher/sessions/${selected}/participants`)
        .then((rows) => {
          if (!cancelled) setRoster({ id: selected, rows });
        })
        .catch((e) => {
          if (!cancelled) setError(e.message);
        });
    void load();
    const timer = setInterval(() => {
      void load();
    }, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [authorized, selected]);
  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Permintaan belum berhasil.");
    } finally {
      setBusy(false);
    }
  }
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action(async () => {
      await liveApi("/teacher/login", { password: form.get("password") });
      await refresh();
    });
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action(async () => {
      const lines = String(form.get("participants"))
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const participants = lines.map((line) => {
        const at = line.indexOf("|");
        if (at < 1)
          throw new Error("Gunakan format nomor|nama pada setiap baris.");
        return {
          code: line.slice(0, at).trim(),
          name: line.slice(at + 1).trim(),
        };
      });
      const result = await liveApi<Credentials>("/teacher/sessions", {
        examId: form.get("exam"),
        duration: Number(form.get("duration")),
        participants,
      });
      setShowCreate(false);
      setCredentials(result);
      setSelected(result.id);
      await refresh();
    });
  }
  const selectedSession = sessions.find((s) => s.id === selected);
  async function changeStatus(status: "open" | "closed") {
    await liveApi(`/teacher/sessions/${selected}/status`, { status });
    await refresh();
    await loadRoster(selected);
  }
  async function inspect(id: string) {
    await action(async () =>
      setGrading(await liveApi<TeacherAttempt>(`/teacher/attempts/${id}`)),
    );
  }
  async function exportAnswers() {
    await action(async () => {
      const result = await liveApi(`/teacher/sessions/${selected}/export`);
      downloadFile(
        `jawaban-${selected}.json`,
        JSON.stringify(result, null, 2),
        "application/json",
      );
    });
  }
  return (
    <div className="min-h-dvh">
      <a
        href="#konten"
        className="sr-only fixed left-3 top-3 z-50 bg-white p-3 focus:not-sr-only"
      >
        Lewati navigasi
      </a>
      <header className="border-b border-line bg-forest text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <Logo />
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="btn border border-white/60 text-white hover:bg-white/10"
            >
              Halaman peserta
            </Link>
            {authorized && (
              <button
                className="btn bg-lime text-forest hover:bg-white"
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await liveApi("/teacher/logout", {});
                    setAuthorized(false);
                    setSessions([]);
                    setRoster(null);
                    setGrading(null);
                    setCredentials(null);
                  })
                }
              >
                Keluar guru
              </button>
            )}
          </div>
        </div>
      </header>
      <main
        id="konten"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 py-7 sm:px-8 sm:py-10"
      >
        {!ready ? (
          <p role="status">Memeriksa sesi guru…</p>
        ) : !authorized ? (
          <section className="panel mx-auto max-w-md p-6 sm:p-8">
            <h1 className="text-2xl font-bold">Masuk ruang guru</h1>
            <p className="muted mt-3">
              Akses pengelolaan sesi, daftar peserta, jawaban, dan koreksi.
            </p>
            <form onSubmit={login} className="mt-6 space-y-5">
              <div>
                <label htmlFor="teacher-password" className="label">
                  Kata sandi guru
                </label>
                <input
                  id="teacher-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={200}
                  className="field"
                />
              </div>
              {error && <Notice>{error}</Notice>}
              <button className="btn btn-primary w-full" disabled={busy}>
                {busy ? "Memeriksa…" : "Masuk sebagai guru"}
              </button>
            </form>
          </section>
        ) : (
          <>
            <PageHeading
              title="Ruang guru"
              description="Kelola sesi ujian dan periksa jawaban yang diterima server. Sesi baru tetap tertutup sampai Anda membukanya."
              action={
                <button
                  className="btn btn-primary"
                  disabled={busy || !exams.length}
                  onClick={() => setShowCreate(true)}
                >
                  <Icon name="plus" />
                  Buat sesi ujian
                </button>
              }
            />
            {error && <Notice>{error}</Notice>}
            <section className="panel mb-7 p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Paket soal tersedia</h2>
              {exams.length ? (
                <ul className="mt-4 divide-y divide-line">
                  {exams.map((e) => (
                    <li
                      key={e.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-3"
                    >
                      <div>
                        <h3 className="font-semibold">{e.title}</h3>
                        <p className="muted mt-1">
                          {e.questionCount} soal · Kelas {e.classroom} · Durasi
                          awal {e.duration} menit
                        </p>
                      </div>
                      <button
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() =>
                          action(async () =>
                            setReview(await liveApi(`/teacher/exams/${e.id}`)),
                          )
                        }
                      >
                        Tinjau paket soal
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted mt-3">
                  Belum ada paket soal yang diimpor ke server.
                </p>
              )}
            </section>
            {sessions.length ? (
              <>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                  <div className="w-full max-w-xl">
                    <label className="label" htmlFor="select-live-session">
                      Sesi ujian
                    </label>
                    <select
                      className="field"
                      id="select-live-session"
                      value={selected}
                      onChange={(e) => setSelected(e.target.value)}
                    >
                      {sessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() =>
                      action(async () => {
                        await refresh();
                        if (selected) await loadRoster(selected);
                      })
                    }
                  >
                    Muat ulang status
                  </button>
                </div>
                {selectedSession && (
                  <section className="panel mb-6 p-5 sm:p-6">
                    <div className="flex flex-wrap justify-between gap-4">
                      <div>
                        <h2 className="text-xl font-bold">
                          Kode sesi:{" "}
                          <span className="tracking-wider">
                            {selectedSession.code}
                          </span>
                        </h2>
                        <p className="muted mt-2">
                          {selectedSession.duration_minutes} menit per peserta ·{" "}
                          {selectedSession.status === "draft"
                            ? "Belum dibuka"
                            : selectedSession.status === "open"
                              ? "Sedang dibuka"
                              : "Ditutup"}{" "}
                          · Hasil{" "}
                          {selectedSession.published
                            ? "sudah terbit"
                            : "belum terbit"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {selectedSession.status === "draft" && (
                          <button
                            className="btn btn-primary"
                            disabled={busy}
                            onClick={() =>
                              setConfirm({
                                title: "Buka sesi ujian?",
                                description:
                                  "Peserta dengan kode dan PIN yang sah akan dapat mulai mengerjakan. Timer dimulai saat setiap peserta menekan Mulai ujian.",
                                action: () => changeStatus("open"),
                              })
                            }
                          >
                            Buka sesi
                          </button>
                        )}
                        {selectedSession.status === "open" && (
                          <button
                            className="btn border border-danger bg-white text-danger hover:bg-paper"
                            disabled={busy}
                            onClick={() =>
                              setConfirm({
                                title: "Tutup sesi ujian?",
                                description:
                                  "Server akan menolak jawaban baru dan pengumpulan biasa. Jawaban yang sudah diterima tetap tersedia. Sesi tertutup tidak dibuka ulang.",
                                action: () => changeStatus("closed"),
                              })
                            }
                          >
                            Tutup sesi
                          </button>
                        )}
                        <button
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={exportAnswers}
                        >
                          Unduh jawaban JSON
                        </button>
                        <button
                          className="btn btn-secondary"
                          disabled={busy || selectedSession.status !== "closed"}
                          onClick={() =>
                            setConfirm({
                              title: selectedSession.published
                                ? "Tarik publikasi hasil?"
                                : "Terbitkan hasil?",
                              description: selectedSession.published
                                ? "Peserta sementara tidak dapat melihat nilai. Hasil dapat diperbaiki dan diterbitkan ulang."
                                : "Semua percobaan harus selesai dan seluruh jawaban tertulis sudah dinilai. Nilai akan tersedia bagi peserta setelah diterbitkan.",
                              action: async () => {
                                await liveApi(
                                  `/teacher/sessions/${selected}/${selectedSession.published ? "unpublish" : "publish"}`,
                                  {},
                                );
                                await refresh();
                              },
                            })
                          }
                        >
                          {selectedSession.published
                            ? "Tarik hasil"
                            : "Terbitkan hasil"}
                        </button>
                      </div>
                    </div>
                  </section>
                )}
                <section aria-labelledby="participant-list">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 id="participant-list" className="text-xl font-bold">
                      Peserta dan pengumpulan
                    </h2>
                    <p className="text-xs text-muted">
                      Status dimuat setiap 10 detik.
                    </p>
                  </div>
                  {roster?.id !== selected ? (
                    <p role="status">Memuat peserta…</p>
                  ) : (
                    <div className="space-y-3">
                      {roster.rows.map((p) => (
                        <article
                          key={p.id}
                          className="panel flex flex-wrap items-center justify-between gap-4 p-5"
                        >
                          <div className="min-w-0">
                            <h3 className="break-words font-semibold">
                              {p.code} · {p.name}
                            </h3>
                            <p className="muted mt-2">
                              {p.submitted_at
                                ? "Terkumpul di server"
                                : p.attemptId
                                  ? "Sudah mulai"
                                  : "Belum mulai"}
                              {p.attemptId
                                ? ` · ${p.answered} soal dijawab · Revisi ${p.revision}`
                                : ""}
                            </p>
                            {p.submitted_at && (
                              <p className="mt-1 text-xs text-muted">
                                Diterima{" "}
                                {new Date(p.submitted_at).toLocaleString(
                                  "id-ID",
                                  { timeZone: "Asia/Jakarta" },
                                )}{" "}
                                WIB
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {p.attemptId && (
                              <button
                                className="btn btn-secondary"
                                disabled={busy}
                                onClick={() => inspect(p.attemptId!)}
                              >
                                Periksa jawaban
                                <span className="sr-only"> {p.name}</span>
                              </button>
                            )}
                            <button
                              className="btn text-forest hover:bg-paper"
                              disabled={busy}
                              onClick={() =>
                                setConfirm({
                                  title: `Ganti PIN peserta ${p.code}?`,
                                  description:
                                    "PIN lama dan sesi masuk lama akan dicabut. Jawaban yang sudah tersimpan tidak dihapus. Simpan PIN pengganti setelah dibuat.",
                                  action: async () => {
                                    const result = await liveApi<{
                                      pin: string;
                                    }>(
                                      `/teacher/participants/${p.id}/reset-pin`,
                                      {},
                                    );
                                    setCredentials({
                                      id: selected,
                                      code: selectedSession!.code,
                                      credentials: [
                                        {
                                          id: p.id,
                                          code: p.code,
                                          name: p.name,
                                          pin: result.pin,
                                        },
                                      ],
                                    });
                                  },
                                })
                              }
                            >
                              Ganti PIN
                              <span className="sr-only"> {p.name}</span>
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <Empty title="Belum ada sesi ujian">
                <p>
                  Buat sesi dengan peserta yang sah, simpan kartu akses, lalu
                  buka sesi saat siap.
                </p>
              </Empty>
            )}
          </>
        )}
      </main>
      {showCreate && (
        <Modal
          title="Buat sesi ujian"
          onClose={() => !busy && setShowCreate(false)}
        >
          <form onSubmit={create} className="space-y-5">
            <div>
              <label className="label" htmlFor="live-exam">
                Paket soal
              </label>
              <select id="live-exam" name="exam" className="field">
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="live-duration">
                Durasi per peserta (menit)
              </label>
              <input
                id="live-duration"
                name="duration"
                type="number"
                min={5}
                max={180}
                defaultValue={90}
                required
                className="field"
              />
            </div>
            <div>
              <label className="label" htmlFor="live-participants">
                Daftar peserta
              </label>
              <p id="roster-help" className="muted mb-2">
                Satu peserta per baris: nomor|nama. Gunakan nomor yang sama
                seperti pada kartu akses. Maksimal 100 peserta.
              </p>
              <textarea
                id="live-participants"
                name="participants"
                aria-describedby="roster-help"
                className="field min-h-40"
                required
                maxLength={15000}
                placeholder={"01|Nama peserta pertama\n02|Nama peserta kedua"}
              />
            </div>
            {error && <Notice>{error}</Notice>}
            <p className="muted">
              PIN berbeda dibuat otomatis. Sesi belum dibuka setelah dibuat.
            </p>
            <button className="btn btn-primary w-full" disabled={busy}>
              {busy ? "Membuat sesi dan PIN…" : "Buat sesi dan kartu akses"}
            </button>
          </form>
        </Modal>
      )}
      {credentials && (
        <Modal
          title="Simpan kartu akses peserta"
          onClose={() => setCredentials(null)}
        >
          <p className="muted">
            Kode sesi <strong>{credentials.code}</strong>. PIN hanya ditampilkan
            saat dibuat. Simpan berkas ini dan bagikan setiap kartu hanya kepada
            peserta yang sesuai.
          </p>
          <div className="my-5 max-h-72 space-y-3 overflow-y-auto">
            {credentials.credentials.map((p) => (
              <div key={p.id} className="rounded-lg border border-control p-4">
                <p className="font-semibold">
                  {p.code} · {p.name}
                </p>
                <p className="mt-2">
                  PIN:{" "}
                  <strong className="tabular-nums tracking-widest">
                    {p.pin}
                  </strong>
                </p>
              </div>
            ))}
          </div>
          <button
            className="btn btn-primary w-full"
            onClick={() =>
              downloadFile(
                `kartu-akses-${credentials.code}.txt`,
                [
                  "Ruang Ujian",
                  `Kode sesi: ${credentials.code}`,
                  "Alamat: https://ruang-ujian-git.pages.dev",
                  ...credentials.credentials.map(
                    (p) =>
                      `\nNomor peserta: ${p.code}\nNama: ${p.name}\nPIN: ${p.pin}`,
                  ),
                ].join("\n"),
              )
            }
          >
            Unduh kartu akses
          </button>
        </Modal>
      )}
      {confirm && (
        <Modal title={confirm.title} onClose={() => !busy && setConfirm(null)}>
          <p className="muted">{confirm.description}</p>
          {error && <Notice>{error}</Notice>}
          <div className="mt-6 flex justify-end gap-3">
            <button
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Batal
            </button>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                action(async () => {
                  await confirm.action();
                  setConfirm(null);
                })
              }
            >
              {busy ? "Memproses…" : "Lanjutkan"}
            </button>
          </div>
        </Modal>
      )}
      {grading && (
        <GradePanel
          data={grading}
          onClose={() => setGrading(null)}
          onSave={async (manual) => {
            await liveApi(`/teacher/attempts/${grading.id}/grade`, {
              gradeRevision: grading.gradeRevision,
              manual,
            });
            setGrading(await liveApi(`/teacher/attempts/${grading.id}`));
            await refresh();
          }}
          onFinalize={async () => {
            await liveApi(`/teacher/attempts/${grading.id}/finalize`, {});
            setGrading(await liveApi(`/teacher/attempts/${grading.id}`));
            await loadRoster(selected);
          }}
        />
      )}
      {review && (
        <Modal title="Tinjauan paket soal guru" onClose={() => setReview(null)}>
          <p className="muted mb-5">
            {review.title}. Kunci dan rubrik berikut hanya tersedia melalui
            akses guru.
          </p>
          <div className="space-y-6">
            {review.questions.map((q) => (
              <article key={q.id} className="border-t border-line pt-4">
                <h3 className="font-semibold leading-relaxed">
                  {q.number}. {q.prompt}
                </h3>
                {q.media.map((m) => (
                  <Image
                    key={m.id}
                    src={`/api/media/${m.id}`}
                    alt={m.alt}
                    width={720}
                    height={480}
                    className="my-3 h-auto max-h-64 w-auto max-w-full rounded-lg"
                  />
                ))}
                <ol className="mt-2 list-inside list-[upper-alpha] text-sm">
                  {q.options.map((o, i) => (
                    <li key={i} className="py-1">
                      {o}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 whitespace-pre-wrap rounded-lg bg-paper p-3 text-sm">
                  {q.type === "Pilihan ganda"
                    ? `Kunci: ${String.fromCharCode(65 + (review.answerKey[q.id].correctIndex ?? 0))}`
                    : `Rubrik: ${review.answerKey[q.id].rubric}`}
                </p>
              </article>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
function GradePanel({
  data,
  onClose,
  onSave,
  onFinalize,
}: {
  data: TeacherAttempt;
  onClose: () => void;
  onSave: (manual: Record<string, ManualScore>) => Promise<void>;
  onFinalize: () => Promise<void>;
}) {
  const [manual, setManual] = useState(data.manual),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
      setMessage("Perubahan diterima server.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Belum tersimpan.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`Jawaban ${data.code} — ${data.name}`}
      onClose={() => !busy && onClose()}
    >
      <p className="muted">
        Skor PG otomatis: {data.automaticScore}/30. Belum dinilai:{" "}
        {data.pending} soal tertulis. Nilai nol berbeda dari belum dinilai.
      </p>
      {!data.submitted_at && (
        <div className="my-4 rounded-lg border border-control bg-paper p-4">
          <p className="muted">
            Peserta belum mengumpulkan. Jika waktu habis atau sesi ditutup,
            finalisasi hanya jawaban yang sudah diterima server.
          </p>
          <button
            className="btn btn-secondary mt-3"
            disabled={busy}
            onClick={() => act(onFinalize)}
          >
            Finalisasi jawaban server
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void act(() => onSave(manual));
        }}
      >
        <div className="mt-6 space-y-6">
          {data.questions.map((q) => (
            <article key={q.id} className="border-t border-line pt-4">
              <h3 className="font-semibold leading-relaxed">
                {q.number}. {q.prompt}
              </h3>
              <p className="my-3 whitespace-pre-wrap break-words rounded-lg bg-paper p-3 text-sm">
                <strong>Jawaban peserta: </strong>
                {q.type === "Pilihan ganda"
                  ? data.answers[q.id]
                    ? `${String.fromCharCode(65 + Number(data.answers[q.id]))}. ${q.options[Number(data.answers[q.id])]}`
                    : "Kosong"
                  : data.answers[q.id] || "Kosong"}
              </p>
              {q.type === "Pilihan ganda" ? (
                <p className="text-sm">
                  Kunci:{" "}
                  {String.fromCharCode(65 + data.answerKey[q.id].correctIndex!)}
                </p>
              ) : (
                <>
                  <p className="muted whitespace-pre-wrap">
                    Rubrik: {data.answerKey[q.id]?.rubric}
                  </p>
                  <div className="mt-3">
                    <label className="label" htmlFor={`score-${q.id}`}>
                      Skor soal {q.number} (0–{q.maxScore})
                    </label>
                    <input
                      id={`score-${q.id}`}
                      type="number"
                      min={0}
                      max={q.maxScore}
                      step="0.5"
                      disabled={!data.submitted_at || busy}
                      value={manual[q.id]?.score ?? ""}
                      placeholder="Belum dinilai"
                      className="field"
                      onChange={(e) =>
                        setManual({
                          ...manual,
                          [q.id]: {
                            score:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                            note: manual[q.id]?.note ?? "",
                          },
                        })
                      }
                    />
                  </div>
                  <div className="mt-3">
                    <label className="label" htmlFor={`note-${q.id}`}>
                      Catatan guru soal {q.number}
                    </label>
                    <textarea
                      id={`note-${q.id}`}
                      className="field"
                      maxLength={1000}
                      disabled={!data.submitted_at || busy}
                      value={manual[q.id]?.note ?? ""}
                      onChange={(e) =>
                        setManual({
                          ...manual,
                          [q.id]: {
                            score: manual[q.id]?.score ?? null,
                            note: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
        {error && <Notice>{error}</Notice>}
        <p role="status" className="muted my-3">
          {message}
        </p>
        <button
          className="btn btn-primary mt-5 w-full"
          type="submit"
          disabled={!data.submitted_at || busy}
        >
          {busy ? "Menyimpan…" : "Simpan koreksi ke server"}
        </button>
      </form>
    </Modal>
  );
}
