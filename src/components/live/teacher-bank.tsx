"use client";
import { useState, type FormEvent } from "react";
import Image from "next/image";
import { TeacherModuleShell, useTeacherIdentity } from "./teacher-module-shell";
import {
  TeacherModuleSkeleton,
  TeacherResourceRetry,
} from "./teacher-skeleton";
import { AppDialog } from "./app-dialog";
import { useTeacherResource } from "@/lib/teacher-resource";
import { liveApi } from "@/lib/live-api";
import type { BankPackage } from "@/lib/teacher-types";
import type { LiveQuestion } from "@/lib/live-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { TeacherSelect } from "./teacher-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
const newQuestion = (number: number): LiveQuestion => ({
  id: crypto.randomUUID(),
  number,
  type: "Pilihan ganda",
  prompt: "",
  options: ["", "", "", ""],
  maxScore: 1,
  media: [],
});
function PackageEditor({
  initial,
  onClose,
  onSaved,
}: {
  initial: BankPackage;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(initial),
    [selected, setSelected] = useState(initial.questions[0].id),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(false),
    [showKey, setShowKey] = useState(false),
    [discard, setDiscard] = useState(false);
  const q =
    draft.questions.find((q) => q.id === selected) ?? draft.questions[0];
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  function patchQuestion(value: Partial<LiveQuestion>) {
    setDraft((d) => ({
      ...d,
      questions: d.questions.map((x) =>
        x.id === q.id ? { ...x, ...value } : x,
      ),
    }));
  }
  function close() {
    if (busy) return;
    if (dirty) setDiscard(true);
    else onClose();
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await liveApi(
        "/teacher/banks" + (initial.id ? "/" + initial.id : ""),
        draft,
      );
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AppDialog
        title={
          initial.id
            ? `Edit paket · versi ${initial.version}`
            : "Paket soal baru"
        }
        onClose={close}
        className="sm:max-w-5xl"
      >
        <form onSubmit={save} className="space-y-5">
          <fieldset disabled={busy} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="bank-title">Nama paket</Label>
                <Input
                  id="bank-title"
                  required
                  minLength={3}
                  maxLength={160}
                  value={draft.title}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bank-subject">Mata pelajaran</Label>
                <Input
                  id="bank-subject"
                  required
                  maxLength={80}
                  value={draft.subject}
                  onChange={(e) =>
                    setDraft({ ...draft, subject: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bank-class">Kelas</Label>
                <Input
                  id="bank-class"
                  required
                  maxLength={80}
                  value={draft.classroom}
                  onChange={(e) =>
                    setDraft({ ...draft, classroom: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bank-duration">Durasi awal (menit)</Label>
                <Input
                  id="bank-duration"
                  type="number"
                  required
                  min={5}
                  max={180}
                  value={draft.duration}
                  onChange={(e) =>
                    setDraft({ ...draft, duration: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                {draft.questions.length} soal · Bobot{" "}
                {draft.questions.reduce((n, q) => n + q.maxScore, 0)}
              </p>
              <Button variant="outline" onClick={() => setPreview(!preview)}>
                {preview ? "Kembali ke editor" : "Pratinjau paket"}
              </Button>
            </div>
            {preview ? (
              <>
                <Label>
                  <input
                    type="checkbox"
                    checked={showKey}
                    onChange={(e) => setShowKey(e.target.checked)}
                  />{" "}
                  Tampilkan kunci/rubrik guru
                </Label>
                {draft.questions.map((q) => (
                  <Card key={q.id}>
                    <CardContent className="space-y-3 py-4">
                      <h3 className="font-semibold">
                        {q.number}. {q.prompt}
                      </h3>
                      {q.media.map((m) => (
                        <Image
                          key={m.id}
                          src={"/api/media/" + m.id}
                          alt={m.alt}
                          width={640}
                          height={400}
                          unoptimized
                          className="max-h-60 w-full object-contain"
                        />
                      ))}
                      {q.options.map((option, i) => (
                        <p key={i}>
                          {String.fromCharCode(65 + i)}. {option}
                        </p>
                      ))}
                      {showKey && (
                        <p className="rounded-lg bg-paper p-3 text-sm">
                          {q.type === "Pilihan ganda"
                            ? "Kunci: " +
                              String.fromCharCode(
                                65 + (draft.answerKey[q.id]?.correctIndex ?? 0),
                              )
                            : "Rubrik: " +
                              (draft.answerKey[q.id]?.rubric ?? "")}{" "}
                          · Bobot {q.maxScore}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </>
            ) : (
              <div className="grid gap-5 md:grid-cols-[12rem_minmax(0,1fr)]">
                <aside className="space-y-3">
                  <p className="text-sm font-medium">Nomor soal</p>
                  <div className="flex flex-wrap gap-2">
                    {draft.questions.map((x) => (
                      <Button
                        key={x.id}
                        variant={x.id === q.id ? "default" : "outline"}
                        className="w-11 px-0"
                        onClick={() => setSelected(x.id)}
                      >
                        {x.number}
                      </Button>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    disabled={draft.questions.length >= 100}
                    onClick={() => {
                      const item = newQuestion(draft.questions.length + 1);
                      setDraft({
                        ...draft,
                        questions: [...draft.questions, item],
                        answerKey: {
                          ...draft.answerKey,
                          [item.id]: { correctIndex: 0 },
                        },
                      });
                      setSelected(item.id);
                    }}
                  >
                    Tambah soal
                  </Button>
                </aside>
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="question-type">Jenis soal</Label>
                      <TeacherSelect
                        id="question-type"
                        value={q.type}
                        onValueChange={(value) => {
                          const type = value as LiveQuestion["type"];
                          patchQuestion({
                            type,
                            options:
                              type === "Pilihan ganda" ? ["", "", "", ""] : [],
                            maxScore: type === "Pilihan ganda" ? 1 : 5,
                          });
                          setDraft((d) => ({
                            ...d,
                            answerKey: {
                              ...d.answerKey,
                              [q.id]:
                                type === "Pilihan ganda"
                                  ? { correctIndex: 0 }
                                  : { rubric: "" },
                            },
                          }));
                        }}
                        options={["Pilihan ganda", "Isian singkat", "Uraian"].map((type) => ({ value: type, label: type }))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="question-weight">Bobot maksimum</Label>
                      <Input
                        id="question-weight"
                        type="number"
                        min={0.5}
                        max={100}
                        step={0.5}
                        required
                        value={q.maxScore}
                        onChange={(e) =>
                          patchQuestion({ maxScore: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="question-prompt">
                      Pertanyaan soal {q.number}
                    </Label>
                    <Textarea
                      id="question-prompt"
                      required
                      maxLength={5000}
                      value={q.prompt}
                      onChange={(e) =>
                        patchQuestion({ prompt: e.target.value })
                      }
                    />
                  </div>
                  {q.type === "Pilihan ganda" ? (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {q.options.map((text, i) => (
                          <div className="space-y-2" key={i}>
                            <Label htmlFor={"option-" + i}>
                              Pilihan {String.fromCharCode(65 + i)}
                            </Label>
                            <Input
                              id={"option-" + i}
                              required
                              maxLength={1000}
                              value={text}
                              onChange={(e) =>
                                patchQuestion({
                                  options: q.options.map((value, index) =>
                                    index === i ? e.target.value : value,
                                  ),
                                })
                              }
                            />
                          </div>
                        ))}
                      </div>
                      <Button
                        variant="outline"
                        disabled={q.options.length >= 8}
                        onClick={() =>
                          patchQuestion({ options: [...q.options, ""] })
                        }
                      >
                        Tambah pilihan
                      </Button>
                      <div className="space-y-2">
                        <Label htmlFor="question-key">Kunci jawaban</Label>
                        <TeacherSelect
                          id="question-key"
                          value={String(draft.answerKey[q.id]?.correctIndex ?? 0)}
                          onValueChange={(value) =>
                            setDraft({
                              ...draft,
                              answerKey: {
                                ...draft.answerKey,
                                [q.id]: {
                                  correctIndex: Number(value),
                                },
                              },
                            })
                          }
                          options={q.options.map((_, i) => ({ value: String(i), label: String.fromCharCode(65 + i) }))}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="question-rubric">Rubrik penilaian</Label>
                      <Textarea
                        id="question-rubric"
                        required
                        maxLength={5000}
                        value={draft.answerKey[q.id]?.rubric ?? ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            answerKey: {
                              ...draft.answerKey,
                              [q.id]: { rubric: e.target.value },
                            },
                          })
                        }
                      />
                    </div>
                  )}
                  <div className="space-y-3 rounded-xl border border-border p-4">
                    <Label htmlFor="question-image">Gambar soal</Label>
                    <Input
                      id="question-image"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={!initial.id || q.media.length >= 5}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = "";
                        if (!file) return;
                        setBusy(true);
                        setError("");
                        void (async () => {
                          try {
                            if (file.size > 2000000)
                              throw new Error("Gambar maksimal 2 MB.");
                            const bytes = new Uint8Array(
                              await file.arrayBuffer(),
                            );
                            let binary = "";
                            for (const b of bytes)
                              binary += String.fromCharCode(b);
                            const media = await liveApi<{ id: string }>(
                              "/teacher/media",
                              {
                                examId: initial.id,
                                mime: file.type,
                                base64: btoa(binary),
                              },
                            );
                            patchQuestion({
                              media: [
                                ...q.media,
                                {
                                  id: media.id,
                                  alt: `Gambar soal ${q.number}`,
                                },
                              ],
                            });
                          } catch (e) {
                            setError((e as Error).message);
                          } finally {
                            setBusy(false);
                          }
                        })();
                      }}
                    />
                    {!initial.id && (
                      <p className="text-xs text-muted">
                        Simpan paket pertama kali, lalu edit untuk menambahkan
                        gambar.
                      </p>
                    )}
                    {q.media.map((m, i) => (
                      <div key={m.id} className="space-y-2">
                        <Image
                          src={"/api/media/" + m.id}
                          alt={m.alt}
                          width={400}
                          height={250}
                          unoptimized
                          className="max-h-44 w-full object-contain"
                        />
                        <Label htmlFor={"image-alt-" + i}>
                          Deskripsi gambar {i + 1}
                        </Label>
                        <Input
                          id={"image-alt-" + i}
                          required
                          maxLength={300}
                          value={m.alt}
                          onChange={(e) =>
                            patchQuestion({
                              media: q.media.map((x) =>
                                x.id === m.id
                                  ? { ...x, alt: e.target.value }
                                  : x,
                              ),
                            })
                          }
                        />
                        <Button
                          variant="destructive"
                          onClick={() =>
                            patchQuestion({
                              media: q.media.filter((x) => x.id !== m.id),
                            })
                          }
                        >
                          Lepas gambar
                        </Button>
                      </div>
                    ))}
                  </div>
                  <Button
                    variant="destructive"
                    disabled={draft.questions.length <= 1}
                    onClick={() => {
                      const list = draft.questions
                        .filter((x) => x.id !== q.id)
                        .map((x, i) => ({ ...x, number: i + 1 }));
                      setDraft({
                        ...draft,
                        questions: list,
                        answerKey: Object.fromEntries(
                          Object.entries(draft.answerKey).filter(
                            ([id]) => id !== q.id,
                          ),
                        ),
                      });
                      setSelected(list[0].id);
                    }}
                  >
                    Hapus soal {q.number}
                  </Button>
                </div>
              </div>
            )}
          </fieldset>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <p className="text-xs leading-relaxed text-muted">
            Penyimpanan membuat versi baru. Sesi yang sudah ada tetap
            menggunakan versi sebelumnya.
          </p>
          <Button type="submit" disabled={busy}>
            {busy
              ? "Menyimpan…"
              : initial.id
                ? "Simpan versi baru"
                : "Simpan paket pertama"}
          </Button>
        </form>
      </AppDialog>
      {discard && (
        <AppDialog
          title="Buang perubahan paket?"
          onClose={() => setDiscard(false)}
        >
          <p className="text-sm text-muted">Perubahan editor belum disimpan.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button onClick={() => setDiscard(false)}>Kembali ke editor</Button>
            <Button variant="destructive" onClick={onClose}>
              Buang perubahan
            </Button>
          </div>
        </AppDialog>
      )}
    </>
  );
}
function BankManager() {
  const profile = useTeacherIdentity();
  const list = useTeacherResource<BankPackage[]>("/teacher/banks");
  const [draft, setDraft] = useState<BankPackage | null>(null),
    [versions, setVersions] = useState<
      { id: string; version: number; title: string }[] | null
    >(null),
    [showArchived, setShowArchived] = useState(false),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function edit(id: string) {
    setBusy(true);
    setError("");
    try {
      setDraft(await liveApi("/teacher/banks/" + id));
      setVersions(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Cari paket soal"
          placeholder="Cari nama paket atau mapel"
          className="sm:max-w-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Label>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />{" "}
          Sertakan arsip
        </Label>
        <Button
          onClick={() => {
            const q = newQuestion(1);
            setDraft({
              id: "",
              bank_id: "",
              version: 1,
              archived: 0,
              title: "",
              subject:
                profile.assignments[0]?.subject === "*"
                  ? "Matematika"
                  : (profile.assignments[0]?.subject ?? "Matematika"),
              classroom: profile.assignments[0]?.classroom ?? "IV-A",
              duration: 90,
              questions: [q],
              answerKey: { [q.id]: { correctIndex: 0 } },
            });
          }}
        >
          Buat paket soal
        </Button>
      </div>
      {error || list.error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {error || list.error}
            {list.error && (
              <TeacherResourceRetry
                onRetry={list.reload}
                loading={list.loading}
                label="Coba muat bank soal lagi"
              />
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      {list.loading && !list.data ? (
        <TeacherModuleSkeleton variant="table" label="Memuat bank soal…" />
      ) : (
        <div className="space-y-4">
          {list.data
            ?.filter(
              (b) =>
                (showArchived || !b.archived) &&
                `${b.title} ${b.subject}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
            )
            .map((b) => (
              <Card key={b.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
                  <div className="space-y-2">
                    <h2 className="font-semibold">{b.title}</h2>
                    <p className="text-sm text-muted">
                      {b.subject} · {b.classroom} · {b.questionCount} soal
                    </p>
                    <Badge variant={b.archived ? "neutral" : "info"}>
                      Versi {b.version}
                      {b.archived ? " · Diarsipkan" : ""}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void edit(b.id)}
                    >
                      Edit / pratinjau
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        try {
                          setVersions(
                            await liveApi(
                              "/teacher/banks/" + b.id + "/versions",
                            ),
                          );
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      Riwayat versi
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await liveApi("/teacher/banks/" + b.id + "/archive", {
                            archived: b.archived ? 0 : 1,
                          });
                          list.reload();
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      {b.archived ? "Pulihkan" : "Arsipkan"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
        </div>
      )}
      {draft && (
        <PackageEditor
          initial={draft}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null);
            list.reload();
          }}
        />
      )}
      {versions && (
        <AppDialog
          title="Riwayat versi paket"
          onClose={() => setVersions(null)}
        >
          <ul className="space-y-3">
            {versions.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <span>
                  Versi {v.version} · {v.title}
                </span>
                <Button variant="outline" onClick={() => void edit(v.id)}>
                  Buka versi {v.version}
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs leading-relaxed text-muted">
            Versi lama dapat ditinjau. Menyimpan dari versi usang ditolak agar
            perubahan terbaru tidak tertimpa.
          </p>
        </AppDialog>
      )}
    </>
  );
}
export function TeacherBankPage() {
  return (
    <TeacherModuleShell
      title="Bank soal"
      description="Susun soal, kunci, rubrik dan gambar dalam paket berversi yang aman untuk ujian yang sudah berjalan."
    >
      <BankManager />
    </TeacherModuleShell>
  );
}
