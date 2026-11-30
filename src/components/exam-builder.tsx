"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { examSchema, subjects } from "@/lib/model";
import { useWorkspace } from "@/lib/workspace";
import { Shell } from "./shell";
import { DataGate, Empty, Notice, PageHeading } from "./ui";

export function ExamBuilder() {
  const { data, loading, error, update, reset } = useWorkspace();
  const router = useRouter();
  const [subject, setSubject] = useState<string>(subjects[0]);
  const [selected, setSelected] = useState<string[]>([]);
  const [failure, setFailure] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const form = new FormData(event.currentTarget);
    const parsed = examSchema.safeParse({
      id: crypto.randomUUID(),
      title: form.get("title"),
      subject,
      classroom: form.get("classroom"),
      duration: Number(form.get("duration")),
      questions: data.questions.filter(
        (q) => q.subject === subject && selected.includes(q.id),
      ),
      createdAt: new Date().toISOString(),
    });
    if (!parsed.success) {
      setFailure(
        "Periksa nama ujian (minimal 5 karakter), durasi 5–180 menit, dan pilih setidaknya satu soal.",
      );
      return;
    }
    const error = update((d) => ({ ...d, exams: [parsed.data, ...d.exams] }));
    if (error) setFailure(error);
    else router.push("/");
  }
  const available = data?.questions.filter((q) => q.subject === subject) ?? [];
  const count = available.filter((q) => selected.includes(q.id)).length;
  return (
    <Shell>
      <PageHeading
        title="Siapkan ujian baru"
        description="Tentukan kelas dan durasi, lalu pilih pertanyaan dari bank soal. Ujian disimpan sebagai draft lokal."
      />
      {!data ? (
        <DataGate loading={loading} error={error} reset={reset} />
      ) : (
        <form
          onSubmit={submit}
          className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_290px]"
        >
          <div className="space-y-6">
            <section
              className="panel p-5 sm:p-7"
              aria-labelledby="exam-settings"
            >
              <h2 id="exam-settings" className="mb-6 text-lg font-semibold">
                Informasi ujian
              </h2>
              <div className="space-y-5">
                <div>
                  <label htmlFor="exam-name" className="label">
                    Nama ujian
                  </label>
                  <input
                    name="title"
                    id="exam-name"
                    className="field"
                    required
                    minLength={5}
                    maxLength={120}
                    placeholder="Contoh: Latihan Pancasila bab 1"
                  />
                </div>
                <div>
                  <label htmlFor="exam-subject" className="label">
                    Mata pelajaran
                  </label>
                  <select
                    id="exam-subject"
                    className="field"
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      setSelected([]);
                    }}
                  >
                    {subjects.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="exam-class" className="label">
                      Kelas
                    </label>
                    <select id="exam-class" name="classroom" className="field">
                      {["IV-A", "IV-B", "V-A"].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="exam-duration" className="label">
                      Durasi (menit)
                    </label>
                    <input
                      id="exam-duration"
                      name="duration"
                      type="number"
                      min={5}
                      max={180}
                      defaultValue={30}
                      required
                      className="field"
                    />
                  </div>
                </div>
              </div>
            </section>
            <section
              className="panel p-5 sm:p-7"
              aria-labelledby="choose-questions"
            >
              <div className="mb-5 flex flex-wrap justify-between gap-2">
                <h2 id="choose-questions" className="text-lg font-semibold">
                  Pilih soal
                </h2>
                <span className="text-sm text-muted">{count} dipilih</span>
              </div>
              {available.length ? (
                <fieldset className="space-y-3">
                  <legend className="sr-only">Soal untuk ujian</legend>
                  {available.map((q) => (
                    <label
                      key={q.id}
                      className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-4 ${selected.includes(q.id) ? "border-forest bg-paper" : "border-control hover:bg-paper"}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1 h-5 w-5 shrink-0 accent-forest"
                        checked={selected.includes(q.id)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, q.id]
                              : selected.filter((id) => id !== q.id),
                          )
                        }
                      />
                      <span className="min-w-0">
                        <span className="block break-words text-sm leading-relaxed">
                          {q.prompt}
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          {q.type}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <Empty title="Belum ada soal untuk mapel ini">
                  <Link href="/bank-soal" className="btn btn-secondary mt-3">
                    Tambah di bank soal
                  </Link>
                </Empty>
              )}
            </section>
          </div>
          <aside className="panel p-6 xl:sticky xl:top-6">
            <h2 className="text-lg font-semibold">Draft Anda</h2>
            <p className="mt-4 text-4xl font-semibold tabular-nums">
              {count}
              <span className="ml-2 text-base font-normal text-muted">
                soal
              </span>
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              Salinan soal akan disimpan bersama draft. Mengedit bank soal tidak
              mengubah isi draft ini.
            </p>
            {failure && <Notice>{failure}</Notice>}
            <button className="btn btn-primary mt-6 w-full" type="submit">
              Simpan draft ujian
            </button>
            <Link
              href="/"
              className="btn mt-2 w-full text-muted hover:bg-paper"
            >
              Batal
            </Link>
            <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              Publikasi dan kode akses peserta tersedia setelah integrasi
              server.
            </p>
          </aside>
        </form>
      )}
    </Shell>
  );
}
