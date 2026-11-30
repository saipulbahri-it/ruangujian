"use client";
import { useState } from "react";
import Link from "next/link";
import { useWorkspace } from "@/lib/workspace";
import { subjects } from "@/lib/model";
import { Shell } from "./shell";
import { Icon } from "./icon";
import { DataGate, Empty, Modal, Notice, PageHeading } from "./ui";

export function Dashboard() {
  const { data, loading, error, reset, update } = useWorkspace();
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const exams =
    data?.exams.filter(
      (e) =>
        (!subject || e.subject === subject) &&
        `${e.title} ${e.classroom}`.toLowerCase().includes(query.toLowerCase()),
    ) ?? [];
  return (
    <Shell>
      <PageHeading
        title="Siapkan ujian berikutnya"
        description="Susun soal, siapkan ujian, dan coba pengalaman siswa sebelum dibagikan."
        action={
          <Link href="/ujian/baru" className="btn btn-primary">
            <Icon name="plus" />
            Buat ujian
          </Link>
        }
      />
      {!data ? (
        <DataGate loading={loading} error={error} reset={reset} />
      ) : (
        <>
          <section
            aria-label="Ringkasan ruang kerja"
            className="mb-9 grid grid-cols-1 divide-y divide-line rounded-xl border border-line bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          >
            {[
              {
                value: data.exams.length,
                label: "Draft ujian",
                hint: "Siap untuk ditinjau",
                icon: "sheet",
              },
              {
                value: data.questions.length,
                label: "Soal tersimpan",
                hint: "Di bank soal perangkat ini",
                icon: "book",
              },
              {
                value: Object.values(data.attempts).filter((a) => a.completedAt)
                  .length,
                label: "Simulasi selesai",
                hint: "Hasil percobaan lokal",
                icon: "check",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between p-6"
              >
                <div>
                  <p className="text-sm text-muted">{item.label}</p>
                  <p className="mt-3 text-4xl font-semibold tabular-nums">
                    {item.value.toString().padStart(2, "0")}
                  </p>
                  <p className="mt-2 text-xs text-muted">{item.hint}</p>
                </div>
                <Icon
                  name={item.icon as "sheet" | "book" | "check"}
                  className="mt-1 h-6 w-6 text-leaf"
                />
              </div>
            ))}
          </section>
          <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_280px]">
            <section aria-labelledby="exam-title" className="min-w-0">
              <div className="mb-5 flex items-baseline justify-between gap-3">
                <h2 id="exam-title" className="text-xl font-bold">
                  Ujian Anda
                </h2>
                <span className="text-sm text-muted">{exams.length} draft</span>
              </div>
              <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_190px]">
                <div>
                  <label htmlFor="search-exam" className="sr-only">
                    Cari ujian
                  </label>
                  <div className="relative">
                    <Icon
                      name="search"
                      className="pointer-events-none absolute left-3 top-3 text-muted"
                    />
                    <input
                      id="search-exam"
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari nama ujian atau kelas…"
                      className="field pl-10"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="subject-filter" className="sr-only">
                    Filter mata pelajaran
                  </label>
                  <select
                    id="subject-filter"
                    className="field text-sm"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  >
                    <option value="">Semua mapel</option>
                    {subjects.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              {actionError && <Notice>{actionError}</Notice>}
              {exams.length ? (
                <div className="space-y-3">
                  {exams.map((exam) => (
                    <article className="panel p-5 sm:p-6" key={exam.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <span className="text-xs font-semibold text-leaf">
                          {exam.subject}
                        </span>
                        <span className="tag">Draft lokal</span>
                      </div>
                      <h3 className="mt-3 break-words text-lg font-semibold">
                        {exam.title}
                      </h3>
                      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                        <span>Kelas {exam.classroom}</span>
                        <span>{exam.questions.length} soal</span>
                        <span className="inline-flex items-center gap-1">
                          <Icon name="clock" className="h-4 w-4" />
                          {exam.duration} menit
                        </span>
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                        <Link
                          href={`/simulasi?ujian=${exam.id}`}
                          className="btn btn-secondary"
                        >
                          Coba sebagai siswa
                          <Icon name="arrow" className="h-4 w-4" />
                        </Link>
                        <button
                          className="btn text-danger hover:bg-paper"
                          onClick={() => setDeleteId(exam.id)}
                        >
                          Hapus<span className="sr-only"> {exam.title}</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <Empty title="Belum ada ujian yang cocok">
                  <p>Coba kata kunci lain atau buat draft ujian baru.</p>
                  <Link href="/ujian/baru" className="btn btn-primary mt-5">
                    Buat ujian
                  </Link>
                </Empty>
              )}
            </section>
            <aside className="space-y-5">
              <div className="rounded-xl bg-forest p-6 text-white">
                <span className="mb-6 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-lime text-forest">
                  <Icon name="book" />
                </span>
                <h2 className="text-xl font-semibold">
                  Mulai dari soal yang baik.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/85">
                  Kumpulkan pertanyaan di bank soal, lalu gunakan kembali untuk
                  ujian berikutnya.
                </p>
                <Link
                  href="/bank-soal"
                  className="btn mt-6 w-full bg-lime text-forest hover:bg-white"
                >
                  Buka bank soal
                </Link>
              </div>
              <div className="px-1">
                <h2 className="text-sm font-semibold">
                  Sebelum mengadakan ujian
                </h2>
                <ul className="mt-4 space-y-4 text-sm leading-relaxed text-muted">
                  <li className="flex gap-3">
                    <Icon name="check" className="mt-0.5 shrink-0 text-leaf" />
                    Periksa pertanyaan dan pilihan jawaban.
                  </li>
                  <li className="flex gap-3">
                    <Icon name="check" className="mt-0.5 shrink-0 text-leaf" />
                    Coba alur pengerjaan di layar siswa.
                  </li>
                  <li className="flex gap-3">
                    <Icon name="clock" className="mt-0.5 shrink-0 text-leaf" />
                    Sesuaikan durasi dengan jumlah soal.
                  </li>
                </ul>
                <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                  Pada versi ini, ujian belum dapat dibagikan kepada peserta.
                  Semua percobaan hanya berupa simulasi.
                </p>
              </div>
            </aside>
          </div>
        </>
      )}
      {deleteId && (
        <Modal title="Hapus draft ujian?" onClose={() => setDeleteId(null)}>
          <p className="muted">
            Draft dan jawaban simulasi terkait akan dihapus dari browser ini.
            Bank soal tetap tersimpan.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              className="btn btn-secondary"
              onClick={() => setDeleteId(null)}
            >
              Batal
            </button>
            <button
              className="btn bg-danger text-white hover:bg-danger/90"
              onClick={() => {
                const failure = update((d) => {
                  const attempts = { ...d.attempts };
                  delete attempts[deleteId];
                  return {
                    ...d,
                    exams: d.exams.filter((e) => e.id !== deleteId),
                    attempts,
                  };
                });
                setActionError(failure ?? "");
                setDeleteId(null);
              }}
            >
              Hapus draft
            </button>
          </div>
        </Modal>
      )}
    </Shell>
  );
}
