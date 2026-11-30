"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { answerCount, type Attempt } from "@/lib/model";
import { useWorkspace } from "@/lib/workspace";
import { Logo } from "./shell";
import { DataGate, Empty, Modal, Notice } from "./ui";
import { Icon } from "./icon";

function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export function StudentExam({ examId }: { examId?: string }) {
  const { data, loading, error, update, reset } = useWorkspace();
  const exam = data?.exams.find((e) => e.id === examId);
  const attempt = exam ? data?.attempts[exam.id] : undefined;
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState<"finish" | "restart" | null>(null);
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);
  const now = useClock();
  const remaining = attempt
    ? Math.min(
        attempt.exam.duration * 60,
        Math.max(0, Math.ceil((attempt.endsAt - now) / 1000)),
      )
    : 0;
  function start() {
    if (!exam) return;
    const failure = update((d) => ({
      ...d,
      attempts: {
        ...d.attempts,
        [exam.id]: {
          exam,
          answers: {},
          flagged: [],
          endsAt: Date.now() + exam.duration * 60_000,
          completedAt: null,
        },
      },
    }));
    setFailure(failure ?? "");
    setIndex(0);
    setSaved(false);
    setConfirm(null);
  }
  function change(mutate: (attempt: Attempt) => Attempt) {
    if (!exam) return;
    let locked = false;
    const failure = update((d) => {
      const current = d.attempts[exam.id];
      if (!current || current.completedAt || Date.now() >= current.endsAt) {
        locked = true;
        return d;
      }
      return { ...d, attempts: { ...d.attempts, [exam.id]: mutate(current) } };
    });
    setFailure(
      failure ??
        (locked
          ? "Jawaban tidak diubah: waktu habis atau simulasi sudah selesai di tab lain."
          : ""),
    );
    setSaved(!failure && !locked);
  }
  function finish() {
    if (!exam) return;
    const failure = update((d) => {
      const current = d.attempts[exam.id];
      if (!current || current.completedAt) return d;
      return {
        ...d,
        attempts: {
          ...d.attempts,
          [exam.id]: { ...current, completedAt: new Date().toISOString() },
        },
      };
    });
    setFailure(failure ?? "");
    setConfirm(null);
  }
  const q =
    attempt?.exam.questions[Math.min(index, attempt.exam.questions.length - 1)];
  return (
    <div className="min-h-dvh bg-paper">
      <a
        href="#konten"
        className="sr-only fixed left-3 top-3 z-50 bg-white p-3 focus:not-sr-only"
      >
        Langsung ke soal
      </a>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-7">
          <Logo />
          <Link href="/" className="btn btn-secondary text-xs sm:text-sm">
            Kembali ke ruang guru
          </Link>
        </div>
      </header>
      <main
        id="konten"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-6 sm:px-7 sm:py-10"
      >
        <p className="mb-6 rounded-lg border border-control bg-white px-4 py-3 text-xs leading-relaxed text-muted">
          <strong className="text-forest">Simulasi siswa.</strong> Jawaban hanya
          disimpan di browser ini. Tidak ada pengiriman ke sekolah, penilaian,
          atau verifikasi waktu server.
        </p>
        {failure && <Notice>{failure}</Notice>}
        {!data ? (
          <DataGate loading={loading} error={error} reset={reset} />
        ) : !exam ? (
          <Empty title="Draft ujian tidak ditemukan">
            <p>Pilih ujian dari ruang guru untuk memulai simulasi.</p>
            <Link href="/" className="btn btn-primary mt-5">
              Buka ruang guru
            </Link>
          </Empty>
        ) : !attempt ? (
          <section className="panel p-6 sm:p-10">
            <span className="tag">Kelas {exam.classroom}</span>
            <h1 className="mt-4 text-2xl font-bold sm:text-3xl">
              {exam.title}
            </h1>
            <p className="mt-3 text-muted">{exam.subject}</p>
            <dl className="my-7 grid grid-cols-2 gap-5 border-y border-line py-5">
              <div>
                <dt className="text-sm text-muted">Jumlah soal</dt>
                <dd className="mt-2 text-xl font-semibold">
                  {exam.questions.length} soal
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">Durasi simulasi</dt>
                <dd className="mt-2 text-xl font-semibold">
                  {exam.duration} menit
                </dd>
              </div>
            </dl>
            <h2 className="font-semibold">Sebelum mulai</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
              <li>Pilih jawaban atau ketik jawabanmu pada setiap soal.</li>
              <li>Tandai ragu-ragu jika ingin memeriksa soal kembali.</li>
              <li>
                Jawaban tersimpan di perangkat, termasuk setelah halaman dimuat
                ulang.
              </li>
              <li>
                Simulasi selesai saat kamu mengonfirmasi ringkasan jawaban.
              </li>
            </ul>
            <button className="btn btn-primary mt-8" onClick={start}>
              Mulai simulasi
            </button>
          </section>
        ) : attempt.completedAt ? (
          <section className="panel p-7 text-center sm:p-12">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lime text-forest">
              <Icon name="check" className="h-7 w-7" />
            </span>
            <h1 className="mt-6 text-2xl font-bold">Simulasi selesai</h1>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-muted">
              Kamu telah menjawab {answerCount(attempt)} dari{" "}
              {attempt.exam.questions.length} soal. Jawaban disimpan di
              perangkat ini, belum dikumpulkan ke server.
            </p>
            <p className="mt-4 text-xs text-muted">
              Selesai pada{" "}
              {new Date(attempt.completedAt).toLocaleString("id-ID", {
                timeZone: "Asia/Jakarta",
              })}{" "}
              WIB
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/" className="btn btn-primary">
                Kembali ke ruang guru
              </Link>
              <button
                className="btn btn-secondary"
                onClick={() => setConfirm("restart")}
              >
                Ulangi simulasi
              </button>
            </div>
          </section>
        ) : (
          q && (
            <>
              <div className="mb-6 flex flex-wrap items-start justify-between gap-5">
                <div>
                  <p className="text-sm text-muted">
                    {attempt.exam.subject} · Kelas {attempt.exam.classroom}
                  </p>
                  <h1 className="mt-2 text-xl font-bold sm:text-2xl">
                    {attempt.exam.title}
                  </h1>
                </div>
                <div className="rounded-lg border border-control bg-white px-4 py-2">
                  <p className="text-xs text-muted">Sisa waktu lokal</p>
                  <p className="mt-1 flex items-center gap-2 text-xl font-semibold tabular-nums">
                    <Icon name="clock" />
                    {Math.floor(remaining / 60)
                      .toString()
                      .padStart(2, "0")}
                    :{(remaining % 60).toString().padStart(2, "0")}
                  </p>
                </div>
              </div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">
                  <strong>
                    {answerCount(attempt)} dari {attempt.exam.questions.length}
                  </strong>{" "}
                  soal dijawab
                </p>
                <button
                  className="btn btn-secondary"
                  aria-expanded={showNumbers}
                  aria-controls="question-numbers"
                  onClick={() => setShowNumbers(!showNumbers)}
                >
                  Nomor soal
                </button>
              </div>
              <progress
                aria-label="Progres jawaban"
                value={answerCount(attempt)}
                max={attempt.exam.questions.length}
                className="mb-6 h-2 w-full accent-leaf"
              />
              {showNumbers && (
                <section
                  id="question-numbers"
                  aria-label="Navigasi nomor soal"
                  className="panel mb-5 p-5"
                >
                  <div className="flex flex-wrap gap-3">
                    {attempt.exam.questions.map((item, i) => (
                      <button
                        key={item.id}
                        aria-current={i === index ? "step" : undefined}
                        aria-label={`Soal ${i + 1}, ${attempt.answers[item.id]?.trim() ? "dijawab" : "kosong"}${attempt.flagged.includes(item.id) ? ", ragu-ragu" : ""}`}
                        className={`flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border px-3 font-semibold ${i === index ? "border-forest bg-forest text-white" : "border-control bg-white text-forest hover:bg-paper"}`}
                        onClick={() => setIndex(i)}
                      >
                        {i + 1}
                        {attempt.flagged.includes(item.id) ? (
                          <Icon name="flag" className="h-3 w-3" />
                        ) : attempt.answers[item.id]?.trim() ? (
                          <Icon name="check" className="h-3 w-3" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted">
                    Tanda centang: dijawab. Bendera: ragu-ragu.
                  </p>
                </section>
              )}
              {remaining === 0 && (
                <Notice>
                  Waktu simulasi habis. Jawaban tetap tersimpan; selesaikan
                  simulasi untuk melihat ringkasan.
                </Notice>
              )}
              <section
                className="panel p-5 sm:p-9"
                aria-labelledby="question-title"
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-leaf">
                    Soal {index + 1} dari {attempt.exam.questions.length}
                  </p>
                  <span className="tag">{q.type}</span>
                </div>
                <h2
                  id="question-title"
                  className="mb-7 break-words text-lg font-semibold leading-relaxed sm:text-xl"
                >
                  {q.prompt}
                </h2>
                {q.type === "Pilihan ganda" ? (
                  <fieldset disabled={remaining === 0} className="space-y-3">
                    <legend className="sr-only">
                      Pilih satu jawaban untuk soal {index + 1}
                    </legend>
                    {q.options.map((option, i) => (
                      <label
                        key={`${q.id}-${i}`}
                        className={`flex min-h-14 items-start gap-3 rounded-lg border p-4 ${attempt.answers[q.id] === String(i) ? "border-forest bg-paper" : "border-control hover:bg-paper"}`}
                      >
                        <input
                          className="mt-0.5 h-5 w-5 shrink-0 accent-forest"
                          type="radio"
                          name={q.id}
                          value={i}
                          checked={attempt.answers[q.id] === String(i)}
                          onChange={() =>
                            change((a) => ({
                              ...a,
                              answers: { ...a.answers, [q.id]: String(i) },
                            }))
                          }
                        />
                        <span className="break-words text-base leading-relaxed">
                          {String.fromCharCode(65 + i)}. {option}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <div>
                    <label htmlFor="written-answer" className="label">
                      Jawabanmu
                    </label>
                    <textarea
                      key={q.id}
                      id="written-answer"
                      className={`field ${q.type === "Uraian" ? "min-h-36" : "min-h-24"}`}
                      maxLength={5000}
                      disabled={remaining === 0}
                      value={attempt.answers[q.id] ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        change((a) => ({
                          ...a,
                          answers: { ...a.answers, [q.id]: value },
                        }));
                      }}
                      placeholder="Tulis jawaban di sini…"
                    />
                  </div>
                )}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-forest"
                      disabled={remaining === 0}
                      checked={attempt.flagged.includes(q.id)}
                      onChange={() =>
                        change((a) => ({
                          ...a,
                          flagged: a.flagged.includes(q.id)
                            ? a.flagged.filter((id) => id !== q.id)
                            : [...a.flagged, q.id],
                        }))
                      }
                    />
                    Tandai ragu-ragu
                  </label>
                  <p role="status" className="text-xs text-muted">
                    {saved
                      ? "Tersimpan di perangkat"
                      : "Penyimpanan lokal aktif"}
                  </p>
                </div>
              </section>
              <nav
                aria-label="Navigasi pengerjaan"
                className="sticky bottom-0 z-10 mt-5 flex flex-wrap justify-between gap-3 border-t border-line bg-paper py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              >
                <button
                  className="btn btn-secondary"
                  disabled={index === 0}
                  onClick={() => setIndex(index - 1)}
                >
                  Kembali
                </button>
                {index < attempt.exam.questions.length - 1 ? (
                  <button
                    className="btn btn-primary"
                    onClick={() => setIndex(index + 1)}
                  >
                    Lanjut
                  </button>
                ) : (
                  <button
                    className="btn btn-primary"
                    onClick={() => setConfirm("finish")}
                  >
                    Tinjau jawaban
                  </button>
                )}
              </nav>
            </>
          )
        )}
        {confirm && attempt && (
          <Modal
            title={
              confirm === "finish"
                ? "Selesaikan simulasi?"
                : "Mulai ulang simulasi?"
            }
            onClose={() => setConfirm(null)}
          >
            {confirm === "finish" ? (
              <>
                <p className="muted">
                  Periksa kembali sebelum menyelesaikan. Setelah selesai,
                  jawaban simulasi ini tidak dapat diubah.
                </p>
                <dl className="my-5 grid grid-cols-3 gap-3 rounded-lg bg-paper p-4 text-center">
                  <div>
                    <dt className="text-xs text-muted">Dijawab</dt>
                    <dd className="mt-2 text-xl font-semibold">
                      {answerCount(attempt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Kosong</dt>
                    <dd className="mt-2 text-xl font-semibold">
                      {attempt.exam.questions.length - answerCount(attempt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Ragu-ragu</dt>
                    <dd className="mt-2 text-xl font-semibold">
                      {attempt.flagged.length}
                    </dd>
                  </div>
                </dl>
                <p className="muted">
                  Ini hanya simulasi lokal. Tidak ada jawaban yang dikirim ke
                  server.
                </p>
              </>
            ) : (
              <p className="muted">
                Jawaban simulasi sebelumnya akan diganti. Draft ujian dan bank
                soal tetap tersimpan.
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                className="btn btn-secondary"
                onClick={() => setConfirm(null)}
              >
                {confirm === "finish" ? "Periksa lagi" : "Batal"}
              </button>
              <button
                className="btn btn-primary"
                onClick={confirm === "finish" ? finish : start}
              >
                {confirm === "finish" ? "Selesaikan simulasi" : "Mulai ulang"}
              </button>
            </div>
          </Modal>
        )}
      </main>
    </div>
  );
}
