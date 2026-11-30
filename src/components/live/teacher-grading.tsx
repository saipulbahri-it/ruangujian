"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { LiveApiError } from "@/lib/live-api";
import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";
import { AppDialog } from "./app-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { TeacherSelect } from "./teacher-select";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { TeacherAttempt, ManualScore } from "@/lib/live-types";
import {
  isUpdateLocked,
  publishExamUpdateSafety,
  useExamUpdateSafety,
} from "@/components/pwa/exam-update-safety";

function GradeContainer({
  embedded,
  title,
  onClose,
  returnFocus,
  children,
}: {
  embedded: boolean;
  title: string;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null;
  children: ReactNode;
}) {
  return embedded ? (
    <section
      aria-label={title}
      className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <Button variant="outline" onClick={onClose}>
          Kembali ke hasil
        </Button>
      </div>
      {children}
    </section>
  ) : (
    <AppDialog
      returnFocus={returnFocus}
      title={title}
      onClose={onClose}
      scrollBody={false}
      className="flex max-h-[calc(100dvh-1rem)] flex-col gap-4 overflow-y-auto p-4 sm:max-w-5xl sm:p-6"
    >
      {children}
    </AppDialog>
  );
}

export function GradePanel({
  data,
  onClose,
  onSave,
  onFinalize,
  published = false,
  returnFocus,
  embedded = false,
  onReload,
  onAcceptLatest,
}: {
  data: TeacherAttempt;
  onClose: () => void;
  onSave: (manual: Record<string, ManualScore>) => Promise<void>;
  onFinalize: () => Promise<void>;
  published?: boolean;
  returnFocus?: () => HTMLElement | null;
  embedded?: boolean;
  onReload?: () => Promise<TeacherAttempt>;
  onAcceptLatest?: (data: TeacherAttempt) => void;
}) {
  const [manual, setManual] = useState(data.manual);
  const [saved, setSaved] = useState(data.manual);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [discard, setDiscard] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<HTMLElement | null>(null);
  const allowLeave = useRef(false);
  const [hasConflict, setHasConflict] = useState(false);
  const [latest, setLatest] = useState<TeacherAttempt | null>(null);
  const [choices, setChoices] = useState<Record<string, "mine" | "server">>({});
  const [filter, setFilter] = useState("written");
  const written = data.questions.filter((q) => q.type !== "Pilihan ganda");
  const firstUnmarked =
    written.find((q) => data.manual[q.id]?.score == null) ??
    written[0] ??
    data.questions[0];
  const [selected, setSelected] = useState(firstUnmarked?.id ?? "");
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dirty = JSON.stringify(manual) !== JSON.stringify(saved);
  const { updateLocked } = useExamUpdateSafety({
    activeExam: false,
    unsentDrafts: dirty,
  });
  const editable = !!data.submitted_at && !published && !data.published;
  const unmarked = written.filter((q) => manual[q.id]?.score == null).length;
  const visible = data.questions.filter(
    (q) =>
      filter === "all" ||
      (filter === "written" && q.type !== "Pilihan ganda") ||
      (filter === "pending" &&
        q.type !== "Pilihan ganda" &&
        manual[q.id]?.score == null),
  );
  // Keep the current question on screen when its score removes it from the pending filter.
  const question = data.questions.find((q) => q.id === selected) ?? visible[0];
  const index = visible.findIndex((q) => q.id === question?.id);
  const maxAutomatic = data.questions
    .filter((q) => q.type === "Pilihan ganda")
    .reduce((n, q) => n + q.maxScore, 0);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const navigate = (event: MouseEvent) => {
      if (
        allowLeave.current ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("a[href], [data-teacher-logout]")
          : null;
      if (
        !target ||
        target.getAttribute("target") === "_blank" ||
        target.getAttribute("href")?.startsWith("#")
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setPendingLeave(target);
      setDiscard(true);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty]);
  function select(id: string) {
    setSelected(id);
    titleRef.current?.focus();
  }
  function close() {
    if (busy) return;
    setPendingLeave(null);
    if (dirty) setDiscard(true);
    else onClose();
  }
  function change(id: string, value: Partial<ManualScore>) {
    if (busy || updateLocked || isUpdateLocked()) return;
    const next = {
      ...manual,
      [id]: {
        score: manual[id]?.score ?? null,
        note: manual[id]?.note ?? "",
        ...value,
      },
    };
    // Publish synchronously before a keystroke creates an unsaved draft so a
    // worker update cannot win the gap before React's effect runs.
    publishExamUpdateSafety({
      activeExam: false,
      unsentDrafts: JSON.stringify(next) !== JSON.stringify(saved),
    });
    setMessage("");
    setManual(next);
  }
  async function save() {
    if (busy || updateLocked || isUpdateLocked()) return;
    const invalid = written.find((q) => {
      const score = manual[q.id]?.score;
      return (
        score != null &&
        (!Number.isFinite(score) || score < 0 || score > q.maxScore)
      );
    });
    if (invalid) {
      setError(
        `Skor soal ${invalid.number} harus antara 0 dan ${invalid.maxScore}.`,
      );
      setSelected(invalid.id);
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await onSave(manual);
      publishExamUpdateSafety({ activeExam: false, unsentDrafts: false });
      setSaved(manual);
      setMessage("Koreksi diterima server.");
    } catch (e) {
      if (e instanceof LiveApiError && e.code === "GRADE_CONFLICT")
        setHasConflict(true);
      setError(
        e instanceof Error ? e.message : "Koreksi belum tersimpan. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function finalize() {
    if (busy || updateLocked || isUpdateLocked()) return;
    setBusy(true);
    setError("");
    try {
      await onFinalize();
      setMessage("Jawaban server sudah difinalisasi.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Belum dapat memfinalisasi jawaban.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <GradeContainer
        embedded={embedded}
        returnFocus={returnFocus}
        title={`Koreksi ${data.code} · ${data.name}`}
        onClose={close}
      >
        <div
          className={
            embedded
              ? "flex min-h-0 flex-col md:max-h-[calc(100dvh-20rem)]"
              : "flex min-h-0 flex-col md:max-h-[calc(100dvh-9rem)]"
          }
        >
          <div className="shrink-0 space-y-3 pb-4">
            {updateLocked && (
              <p role="status" className="text-sm text-muted-foreground">
                Menerapkan pembaruan aplikasi. Perubahan koreksi dinonaktifkan
                sementara.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Skor PG otomatis:{" "}
                <strong className="text-foreground">
                  {data.automaticScore}/{maxAutomatic}
                </strong>
              </p>
              <Badge
                variant={unmarked ? "warning" : "success"}
                className="h-auto max-w-full whitespace-normal leading-relaxed"
              >
                {unmarked} soal tertulis belum dinilai
              </Badge>
            </div>
            <Progress
              value={
                written.length
                  ? ((written.length - unmarked) / written.length) * 100
                  : 100
              }
              aria-label="Progres koreksi soal tertulis"
            />
            {!data.submitted_at && (
              <Alert>
                <AlertDescription>
                  Peserta belum mengumpulkan. Finalisasi hanya dapat dilakukan
                  setelah waktu habis atau sesi ditutup; hanya jawaban server
                  yang disertakan.
                  <Button
                    variant="outline"
                    className="mt-3 w-fit"
                    disabled={busy || updateLocked}
                    onClick={finalize}
                  >
                    Finalisasi jawaban server
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            {published && (
              <Alert>
                <AlertDescription>
                  Hasil sudah terbit. Tarik publikasi pada pengaturan sesi
                  sebelum mengubah koreksi.
                </AlertDescription>
              </Alert>
            )}
          </div>
          <div className="grid min-h-0 flex-1 gap-4 pb-4 md:overflow-y-auto md:grid-cols-[12rem_minmax(0,1fr)]">
            <aside aria-label="Navigasi koreksi" className="min-w-0 space-y-3">
              <Label htmlFor="grade-filter">Tampilkan soal</Label>
              <TeacherSelect
                id="grade-filter"
                value={filter}
                onValueChange={(value) => {
                  setFilter(value);
                  const first = data.questions.find(
                    (q) =>
                      value === "all" ||
                      (q.type !== "Pilihan ganda" &&
                        (value !== "pending" || manual[q.id]?.score == null)),
                  );
                  if (first) setSelected(first.id);
                }}
                options={[
                  { value: "written", label: "Soal tertulis" },
                  { value: "pending", label: "Belum dinilai" },
                  { value: "all", label: "Semua soal" },
                ]}
              />
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Nomor soal"
              >
                {visible.map((q) => (
                  <Button
                    key={q.id}
                    variant={q.id === question?.id ? "default" : "outline"}
                    className="w-11 px-0"
                    aria-label={`Soal ${q.number}${q.type !== "Pilihan ganda" ? (manual[q.id]?.score == null ? ", belum dinilai" : ", sudah dinilai") : ", pilihan ganda"}`}
                    aria-pressed={q.id === question?.id}
                    onClick={() => select(q.id)}
                  >
                    {q.number}
                    {q.type !== "Pilihan ganda" &&
                      manual[q.id]?.score != null && (
                        <Check className="size-3!" aria-hidden="true" />
                      )}
                  </Button>
                ))}
              </div>
              {!visible.length && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Tidak ada soal pada filter ini.
                </p>
              )}
            </aside>
            {question && (
              <div className="grid min-w-0 content-start items-start gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
                <Card>
                  <CardContent className="space-y-4 py-5">
                    <Badge variant="outline">{question.type}</Badge>
                    <h3
                      ref={titleRef}
                      tabIndex={-1}
                      className="text-base font-semibold leading-relaxed"
                    >
                      {question.number}. {question.prompt}
                    </h3>
                    {question.media.map((media) => (
                      <Image
                        key={media.id}
                        src={`/api/media/${media.id}`}
                        alt={media.alt}
                        width={760}
                        height={520}
                        unoptimized
                        className="max-h-40 w-full rounded-xl border border-border bg-white object-contain"
                      />
                    ))}
                    <div className="rounded-xl bg-ui-muted p-4">
                      <p className="text-xs font-medium text-muted-foreground">
                        Jawaban peserta
                      </p>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
                        {question.type === "Pilihan ganda"
                          ? data.answers[question.id]
                            ? `${String.fromCharCode(65 + Number(data.answers[question.id]))}. ${question.options[Number(data.answers[question.id])]}`
                            : "Kosong"
                          : data.answers[question.id] || "Kosong"}
                      </p>
                    </div>
                    {question.type === "Pilihan ganda" ? (
                      <p className="text-sm">
                        Kunci:{" "}
                        {String.fromCharCode(
                          65 + (data.answerKey[question.id]?.correctIndex ?? 0),
                        )}
                      </p>
                    ) : (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        <strong>Rubrik: </strong>
                        {data.answerKey[question.id]?.rubric}
                      </p>
                    )}
                  </CardContent>
                </Card>
                {question.type !== "Pilihan ganda" && (
                  <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)] lg:grid-cols-1">
                    <div className="space-y-2">
                      <Label htmlFor={`score-${question.id}`}>
                        Skor soal {question.number} (0–{question.maxScore})
                      </Label>
                      <Input
                        id={`score-${question.id}`}
                        type="number"
                        min={0}
                        max={question.maxScore}
                        step="0.5"
                        disabled={!editable || busy || updateLocked}
                        value={manual[question.id]?.score ?? ""}
                        placeholder="Belum dinilai"
                        onChange={(e) =>
                          change(question.id, {
                            score:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                          })
                        }
                      />
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Isi 0 untuk skor nol. Kosong berarti belum dinilai.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`note-${question.id}`}>
                        Catatan guru soal {question.number}
                      </Label>
                      <Textarea
                        id={`note-${question.id}`}
                        maxLength={1000}
                        disabled={!editable || busy || updateLocked}
                        value={manual[question.id]?.note ?? ""}
                        onChange={(e) =>
                          change(question.id, { note: e.target.value })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <footer className="shrink-0 space-y-3 border-t border-border pt-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {hasConflict && onReload && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    setLatest(await onReload());
                    setChoices({});
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Muat versi server untuk rekonsiliasi
              </Button>
            )}
            {!embedded && data.sessionId && (
              <Link
                href={`/guru/koreksi?session=${data.sessionId}&attempt=${data.id}`}
                className="inline-block text-sm font-medium text-forest underline"
              >
                Buka halaman koreksi khusus
              </Link>
            )}
            <p role="status" className="text-sm text-muted-foreground">
              {busy
                ? "Memproses…"
                : dirty
                  ? "Ada perubahan koreksi yang belum tersimpan."
                  : message || "Koreksi belum diubah."}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Soal sebelumnya"
                  disabled={index <= 0}
                  onClick={() => select(visible[index - 1].id)}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Soal berikutnya"
                  disabled={index < 0 || index >= visible.length - 1}
                  onClick={() => select(visible[index + 1].id)}
                >
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
              <Button
                disabled={
                  !editable || busy || updateLocked || !dirty || hasConflict
                }
                onClick={save}
              >
                <Save aria-hidden="true" />
                {busy ? "Menyimpan…" : "Simpan koreksi ke server"}
              </Button>
            </div>
          </footer>
        </div>
      </GradeContainer>
      {latest && (
        <AppDialog
          title="Rekonsiliasi perubahan nilai"
          onClose={() => setLatest(null)}
          className="sm:max-w-2xl"
        >
          <p className="mb-4 text-sm leading-relaxed text-muted">
            Perubahan pada soal yang berbeda digabungkan. Untuk soal yang
            sama-sama diubah, pilih nilai yang akan dipakai. Belum ada nilai
            yang ditulis sampai Anda menyimpan hasil rekonsiliasi.
          </p>
          <div className="space-y-4">
            {written
              .filter(
                (q) =>
                  JSON.stringify(saved[q.id]) !==
                    JSON.stringify(manual[q.id]) &&
                  JSON.stringify(saved[q.id]) !==
                    JSON.stringify(latest.manual[q.id]) &&
                  JSON.stringify(manual[q.id]) !==
                    JSON.stringify(latest.manual[q.id]),
              )
              .map((q) => (
                <fieldset
                  key={q.id}
                  disabled={updateLocked}
                  className="space-y-3 rounded-xl border border-border p-4"
                >
                  <legend className="font-semibold">Soal {q.number}</legend>
                  <Label>
                    <input
                      type="radio"
                      name={"conflict-" + q.id}
                      checked={(choices[q.id] ?? "server") === "server"}
                      onChange={() =>
                        setChoices({ ...choices, [q.id]: "server" })
                      }
                    />{" "}
                    Versi server:{" "}
                    {latest.manual[q.id]?.score ?? "Belum dinilai"} ·{" "}
                    {latest.manual[q.id]?.note}
                  </Label>
                  <Label>
                    <input
                      type="radio"
                      name={"conflict-" + q.id}
                      checked={choices[q.id] === "mine"}
                      onChange={() =>
                        setChoices({ ...choices, [q.id]: "mine" })
                      }
                    />{" "}
                    Perubahan saya: {manual[q.id]?.score ?? "Belum dinilai"} ·{" "}
                    {manual[q.id]?.note}
                  </Label>
                </fieldset>
              ))}
          </div>
          <Button
            className="mt-5"
            disabled={updateLocked}
            onClick={() => {
              if (updateLocked || isUpdateLocked()) return;
              const merged = { ...latest.manual };
              for (const q of written) {
                if (
                  JSON.stringify(saved[q.id]) === JSON.stringify(manual[q.id])
                )
                  continue;
                const serverChanged =
                  JSON.stringify(saved[q.id]) !==
                  JSON.stringify(latest.manual[q.id]);
                if (!serverChanged || choices[q.id] === "mine")
                  merged[q.id] = manual[q.id];
              }
              publishExamUpdateSafety({
                activeExam: false,
                unsentDrafts:
                  JSON.stringify(merged) !== JSON.stringify(latest.manual),
              });
              setManual(merged);
              setSaved(latest.manual);
              onAcceptLatest?.(latest);
              setLatest(null);
              setHasConflict(false);
              setError("");
              setMessage(
                "Versi terbaru dimuat. Periksa lalu simpan perubahan.",
              );
            }}
          >
            Terapkan pilihan rekonsiliasi
          </Button>
        </AppDialog>
      )}
      {discard && (
        <AppDialog
          title="Tutup tanpa menyimpan koreksi?"
          onClose={() => setDiscard(false)}
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            Perubahan skor dan catatan belum diterima server. Kembali untuk
            menyimpannya atau buang perubahan.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="outline" onClick={() => setDiscard(false)}>
              Kembali ke koreksi
            </Button>
            <Button
              variant="destructive"
              disabled={updateLocked}
              onClick={() => {
                if (updateLocked || isUpdateLocked()) return;
                publishExamUpdateSafety({
                  activeExam: false,
                  unsentDrafts: false,
                });
                setManual(saved);
                allowLeave.current = true;
                if (pendingLeave) {
                  pendingLeave.click();
                  setDiscard(false);
                } else onClose();
              }}
            >
              Buang perubahan
            </Button>
          </div>
        </AppDialog>
      )}
    </>
  );
}
