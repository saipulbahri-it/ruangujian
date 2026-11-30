"use client";
import { useState, type FormEvent } from "react";
import { questionSchema, subjects, type Question } from "@/lib/model";
import { useWorkspace } from "@/lib/workspace";
import { Shell } from "./shell";
import { Icon } from "./icon";
import { DataGate, Empty, Modal, Notice, PageHeading } from "./ui";

function QuestionForm({
  question,
  save,
}: {
  question?: Question;
  save: (q: Question) => string | null;
}) {
  const [type, setType] = useState<Question["type"]>(
    question?.type ?? "Pilihan ganda",
  );
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = questionSchema.safeParse({
      id: question?.id ?? crypto.randomUUID(),
      type,
      subject: form.get("subject"),
      prompt: form.get("prompt"),
      options:
        type === "Pilihan ganda"
          ? [0, 1, 2, 3].map((i) => form.get(`option-${i}`))
          : [],
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError(save(parsed.data) ?? "");
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="question-subject" className="label">
          Mata pelajaran
        </label>
        <select
          name="subject"
          id="question-subject"
          className="field"
          defaultValue={question?.subject}
        >
          {subjects.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="question-type" className="label">
          Jenis soal
        </label>
        <select
          id="question-type"
          className="field"
          value={type}
          onChange={(e) => setType(e.target.value as Question["type"])}
        >
          {["Pilihan ganda", "Isian singkat", "Uraian"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="question-prompt" className="label">
          Pertanyaan
        </label>
        <textarea
          name="prompt"
          id="question-prompt"
          className="field min-h-28"
          required
          minLength={10}
          maxLength={2000}
          defaultValue={question?.prompt}
          placeholder="Tuliskan pertanyaan yang mudah dipahami siswa…"
        />
      </div>
      {type === "Pilihan ganda" && (
        <fieldset className="space-y-3">
          <legend className="label">Pilihan jawaban</legend>
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <label htmlFor={`option-${i}`} className="mb-1 block text-sm">
                Pilihan {String.fromCharCode(65 + i)}
              </label>
              <input
                id={`option-${i}`}
                name={`option-${i}`}
                className="field"
                required
                maxLength={500}
                defaultValue={question?.options[i] ?? ""}
              />
            </div>
          ))}
        </fieldset>
      )}
      <p className="muted">
        Kunci jawaban dan penilaian belum tersedia pada versi demo ini.
      </p>
      {error && <Notice>{error}</Notice>}
      <button className="btn btn-primary w-full" type="submit">
        Simpan soal
      </button>
    </form>
  );
}
export function QuestionBank() {
  const { data, loading, error, update, reset } = useWorkspace();
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [editing, setEditing] = useState<Question | "new" | null>(null);
  const [deleting, setDeleting] = useState<Question | null>(null);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const questions =
    data?.questions.filter(
      (q) =>
        (!subject || q.subject === subject) &&
        q.prompt.toLowerCase().includes(query.toLowerCase()),
    ) ?? [];
  function save(q: Question) {
    const failure = update((d) => ({
      ...d,
      questions:
        editing === "new"
          ? [...d.questions, q]
          : d.questions.map((old) => (old.id === q.id ? q : old)),
    }));
    if (!failure) {
      setEditing(null);
      setMessage("Soal tersimpan di perangkat ini.");
    }
    return failure;
  }
  return (
    <Shell>
      <PageHeading
        title="Bank soal"
        description="Simpan pertanyaan hari ini, gunakan kembali di ujian berikutnya. Perubahan soal tidak mengubah draft ujian yang sudah dibuat."
        action={
          <button
            className="btn btn-primary"
            onClick={() => setEditing("new")}
            disabled={!data}
          >
            <Icon name="plus" />
            Tambah soal
          </button>
        }
      />
      {!data ? (
        <DataGate loading={loading} error={error} reset={reset} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-[1fr_240px]">
            <div>
              <label htmlFor="question-search" className="label">
                Cari pertanyaan
              </label>
              <input
                id="question-search"
                type="search"
                className="field"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ketik bagian pertanyaan…"
              />
            </div>
            <div>
              <label htmlFor="question-filter" className="label">
                Mata pelajaran
              </label>
              <select
                id="question-filter"
                className="field"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="">Semua mata pelajaran</option>
                {subjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
          <p role="status" className="mb-4 text-sm text-muted">
            {message ||
              `${questions.length} soal ditampilkan · Data demo lokal`}
          </p>
          {actionError && <Notice>{actionError}</Notice>}
          {questions.length ? (
            <div className="space-y-4">
              {questions.map((q, i) => (
                <article key={q.id} className="panel p-5 sm:p-6">
                  <div className="flex gap-4">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-paper text-sm font-semibold tabular-nums">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="tag">{q.type}</span>
                        <span className="text-xs text-muted">{q.subject}</span>
                      </div>
                      <h2 className="break-words text-base font-semibold leading-relaxed">
                        {q.prompt}
                      </h2>
                      {q.options.length > 0 && (
                        <ol className="mt-4 grid list-inside list-[upper-alpha] gap-2 text-sm text-muted sm:grid-cols-2">
                          {q.options.map((o, index) => (
                            <li key={index} className="break-words">
                              {o}
                            </li>
                          ))}
                        </ol>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          className="btn btn-secondary"
                          onClick={() => setEditing(q)}
                        >
                          Edit<span className="sr-only"> soal {i + 1}</span>
                        </button>
                        <button
                          className="btn text-danger hover:bg-paper"
                          onClick={() => setDeleting(q)}
                        >
                          Hapus<span className="sr-only"> soal {i + 1}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Belum ada soal yang cocok">
              <p>Ubah pencarian atau tambahkan pertanyaan baru.</p>
            </Empty>
          )}
        </>
      )}
      {editing && (
        <Modal
          title={editing === "new" ? "Tambah soal" : "Edit soal"}
          onClose={() => setEditing(null)}
        >
          <QuestionForm
            question={editing === "new" ? undefined : editing}
            save={save}
          />
        </Modal>
      )}
      {deleting && (
        <Modal title="Hapus soal dari bank?" onClose={() => setDeleting(null)}>
          <p className="muted">
            Soal ini akan dihapus dari bank soal. Snapshot pada draft ujian yang
            sudah dibuat tetap tersedia.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button
              className="btn btn-secondary"
              onClick={() => setDeleting(null)}
            >
              Batal
            </button>
            <button
              className="btn bg-danger text-white hover:bg-danger/90"
              onClick={() => {
                const failure = update((d) => ({
                  ...d,
                  questions: d.questions.filter((q) => q.id !== deleting.id),
                }));
                setActionError(failure ?? "");
                if (!failure) setMessage("Soal dihapus dari bank soal.");
                setDeleting(null);
              }}
            >
              Hapus soal
            </button>
          </div>
        </Modal>
      )}
    </Shell>
  );
}
