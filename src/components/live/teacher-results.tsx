"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { TeacherModuleShell } from "./teacher-module-shell";
import { TeacherSelect } from "./teacher-select";
import { useTeacherSessionSelection } from "./teacher-session-route";
import {
  TeacherModuleSkeleton,
  TeacherResourceRetry,
} from "./teacher-skeleton";
import { useTeacherResource } from "@/lib/teacher-resource";
import type { ManagedSession } from "./teacher-sessions";
import type { SessionReport, ResultRow } from "@/lib/teacher-types";
import {
  buildResultsWorkbook,
  buildDetailedResultsWorkbook,
  buildStudentPdf,
  formatQuestionAnswer,
  getQuestionScore,
  saveBytes,
} from "@/lib/teacher-files";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AppDialog } from "./app-dialog";
async function mediaForPdf(id: string) {
  const response = await fetch("/api/media/" + id, {
    credentials: "same-origin",
  });
  if (!response.ok)
    throw new Error("Gambar laporan belum dapat diunduh. Coba lagi.");
  let blob = await response.blob();
  if (blob.type === "image/webp") {
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    bitmap.close();
    blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Konversi gambar gagal."))),
        "image/png",
      ),
    );
  }
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type };
}
function SessionResults({ sessionId }: { sessionId: string }) {
  const report = useTeacherResource<SessionReport>(
    `/teacher/sessions/${sessionId}/results`,
  );
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [busy, setBusy] = useState(false),
    [previewOpen, setPreviewOpen] = useState(false),
    [previewStudentId, setPreviewStudentId] = useState(""),
    [error, setError] = useState("");
  async function exportFile(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function pdf(row: ResultRow) {
    if (!report.data) return;
    const response = await fetch("/fonts/NotoSans-Regular.ttf");
    if (!response.ok) throw new Error("Font laporan belum tersedia.");
    const bytes = await buildStudentPdf(
      report.data,
      row,
      new Uint8Array(await response.arrayBuffer()),
      mediaForPdf,
    );
    saveBytes(
      `hasil-${report.data.session.code}-${row.code}.pdf`,
      bytes,
      "application/pdf",
    );
  }
  const data = report.data;
  const previewStudent =
    data?.results.find((r) => r.id === previewStudentId) ?? null;
  const rows =
    data?.results.filter(
      (r) =>
        (filter === "all" ||
          (filter === "pending" ? r.value === null : r.value !== null)) &&
        `${r.code} ${r.name}`.toLowerCase().includes(query.toLowerCase()),
    ) ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{data?.session.title ?? "Rekap hasil"}</h2>
        </CardTitle>
        {data && (
          <p className="text-sm text-muted">
            {data.session.classroom} · {data.session.subject} ·{" "}
            {data.session.published
              ? "Hasil sudah terbit"
              : "Hasil belum terbit"}{" "}
            · {data.results.filter((r) => r.value !== null).length}/
            {data.results.length} nilai lengkap
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {error || report.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {error || report.error}
              {report.error && (
                <TeacherResourceRetry
                  onRetry={report.reload}
                  loading={report.loading}
                  label="Coba muat hasil lagi"
                />
              )}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Input
            aria-label="Cari hasil siswa"
            placeholder="Cari siswa atau nomor"
            className="sm:max-w-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <TeacherSelect
            aria-label="Filter kelengkapan nilai"
            className="w-full sm:w-60"
            value={filter}
            onValueChange={setFilter}
            options={[
              { value: "all", label: "Semua hasil" },
              { value: "pending", label: "Nilai belum lengkap" },
              { value: "complete", label: "Nilai lengkap" },
            ]}
          />
          <Button
            disabled={busy || !data}
            onClick={() =>
              void exportFile(async () =>
                saveBytes(
                  `rekap-${data!.session.code}.xlsx`,
                  await buildResultsWorkbook(data!),
                  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                ),
              )
            }
          >
            Unduh Excel kelas
          </Button>
          <Button
            variant="outline"
            disabled={!data || data.results.length === 0}
            onClick={() => {
              setPreviewStudentId(data!.results[0]?.id ?? "");
              setPreviewOpen(true);
            }}
          >
            Pratinjau rekap lengkap
          </Button>
          <Button
            variant="outline"
            disabled={busy || !data}
            onClick={() =>
              void exportFile(async () =>
                saveBytes(
                  `rekap-lengkap-${data!.session.code}.xlsx`,
                  await buildDetailedResultsWorkbook(data!),
                  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                ),
              )
            }
          >
            Unduh Excel lengkap
          </Button>
          <Button variant="outline" disabled={busy} onClick={report.reload}>
            Perbarui rekap
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          Nilai akhir 0–100 tersedia setelah pengumpulan dan koreksi lengkap.
          Tanda — berarti belum tersedia, berbeda dari nilai nol.
        </p>
        {report.loading && !report.data ? (
          <TeacherModuleSkeleton variant="table" label="Memuat hasil…" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No.</TableHead>
                <TableHead>Nama</TableHead>
                <TableHead>PG</TableHead>
                <TableHead>Manual</TableHead>
                <TableHead>Nilai /100</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tindakan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.code}</TableCell>
                  <TableCell className="min-w-40 whitespace-normal">
                    <strong>{r.name}</strong>
                    {r.history.length > 0 && (
                      <details className="mt-2 text-xs text-muted">
                        <summary>Riwayat {r.history.length} percobaan</summary>
                        <ul className="mt-2 space-y-1">
                          {r.history.map((h) => (
                            <li key={h.session_id}>
                              <Link
                                className="underline"
                                href={"/guru/hasil?session=" + h.session_id}
                              >
                                Sesi {h.code}
                              </Link>{" "}
                              ·{" "}
                              {h.value === null
                                ? "Belum lengkap"
                                : h.value + "/100"}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </TableCell>
                  <TableCell>{r.automaticScore}</TableCell>
                  <TableCell>{r.manualScore}</TableCell>
                  <TableCell className="text-lg font-bold">
                    {r.value ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={!r.submitted_at ? "neutral" : r.pending ? "warning" : "success"}>
                      {!r.submitted_at
                        ? "Belum mengumpulkan"
                        : r.pending
                          ? `${r.pending} belum dinilai`
                          : "Lengkap"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {r.attempt_id && (
                        <Link
                          href={`/guru/koreksi?session=${sessionId}&attempt=${r.attempt_id}`}
                          className={buttonVariants({ variant: "outline" })}
                        >
                          Koreksi
                        </Link>
                      )}
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => void exportFile(() => pdf(r))}
                      >
                        PDF individual<span className="sr-only"> {r.name}</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {previewOpen && data && (
        <AppDialog
          title={`Pratinjau rekap lengkap · ${data.session.title}`}
          onClose={() => setPreviewOpen(false)}
          className="sm:max-w-5xl"
          bodyClassName="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Card size="sm">
              <CardContent className="space-y-1 py-3">
                <p className="text-xs font-medium text-muted">Kelas</p>
                <p className="font-semibold">{data.session.classroom}</p>
                <p className="text-sm text-muted">{data.session.subject}</p>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardContent className="space-y-1 py-3">
                <p className="text-xs font-medium text-muted">Jumlah soal</p>
                <p className="text-xl font-semibold">{data.questions.length}</p>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardContent className="space-y-1 py-3">
                <p className="text-xs font-medium text-muted">Peserta</p>
                <p className="text-xl font-semibold">{data.results.length}</p>
              </CardContent>
            </Card>
          </div>
          <div className="space-y-2">
            <Label htmlFor="recap-preview-student">
              Pilih siswa untuk melihat jawaban
            </Label>
            <TeacherSelect
              id="recap-preview-student"
              aria-label="Pilih siswa untuk pratinjau rekap"
              value={previewStudent?.id ?? ""}
              onValueChange={setPreviewStudentId}
              options={data.results.map((student) => ({
                value: student.id,
                label: `${student.code} · ${student.name}`,
              }))}
            />
          </div>
          {previewStudent ? (
            <>
              <Card className="bg-paper/70">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted">Peserta</p>
                    <p className="font-semibold">
                      {previewStudent.code} · {previewStudent.name}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted">
                      Nilai akhir
                    </p>
                    <p className="text-xl font-bold">
                      {previewStudent.value ?? "—"}
                      <span className="text-sm font-normal text-muted">
                        {" "}
                        / 100
                      </span>
                    </p>
                  </div>
                  <Badge
                    variant={
                      !previewStudent.submitted_at
                        ? "neutral"
                        : previewStudent.pending
                          ? "warning"
                          : "success"
                    }
                  >
                    {!previewStudent.submitted_at
                      ? "Belum mengumpulkan"
                      : previewStudent.pending
                        ? `${previewStudent.pending} soal belum dinilai`
                        : "Koreksi lengkap"}
                  </Badge>
                </CardContent>
              </Card>
              <div className="space-y-3">
                {data.questions.map((question) => {
                  const answer = formatQuestionAnswer(
                    question,
                    previewStudent.answers[question.id],
                  );
                  const score = getQuestionScore(
                    data,
                    previewStudent,
                    question,
                  );
                  const pending =
                    !!previewStudent.submitted_at &&
                    question.type !== "Pilihan ganda" &&
                    score === null;
                  return (
                    <Card key={question.id} size="sm" className="gap-0">
                      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b bg-ui-muted/40 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">
                            Soal {String(question.number).padStart(2, "0")}
                          </Badge>
                          <Badge variant="neutral">{question.type}</Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              !previewStudent.submitted_at
                                ? "neutral"
                                : pending
                                  ? "warning"
                                  : "success"
                            }
                          >
                            {!previewStudent.submitted_at
                              ? "Belum mengumpulkan"
                              : pending
                                ? "Belum dinilai"
                                : question.type === "Pilihan ganda"
                                  ? "Otomatis"
                                  : "Dinilai"}
                          </Badge>
                          <span className="text-sm font-semibold tabular-nums">
                            {score === null ? "—" : score} /{" "}
                            {question.maxScore}
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4 py-4">
                        <h3 className="whitespace-pre-wrap text-base font-semibold leading-relaxed">
                          {question.prompt}
                        </h3>
                        {question.media.length > 0 && (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {question.media.map((media) => (
                              <figure
                                key={media.id}
                                className="overflow-hidden rounded-xl border bg-background p-2"
                              >
                                <Image
                                  src={`/api/media/${media.id}`}
                                  alt={media.alt}
                                  width={800}
                                  height={500}
                                  unoptimized
                                  className="max-h-72 w-full rounded-lg object-contain"
                                />
                                {media.alt && (
                                  <figcaption className="px-2 pt-2 text-xs text-muted">
                                    {media.alt}
                                  </figcaption>
                                )}
                              </figure>
                            ))}
                          </div>
                        )}
                        <div className="rounded-xl border bg-paper/60 p-4">
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                            Jawaban siswa
                          </p>
                          <p
                            className={`whitespace-pre-wrap break-words leading-relaxed ${answer === "Kosong" ? "italic text-muted" : ""}`}
                          >
                            {answer}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </>
          ) : (
            <p role="status">Belum ada data siswa untuk ditampilkan.</p>
          )}
        </AppDialog>
      )}
    </Card>
  );
}
function ResultsManager() {
  const sessions = useTeacherResource<ManagedSession[]>("/teacher/sessions");
  const { current, setSession: setSelected } = useTeacherSessionSelection(sessions.data);
  return (
    <>
      {sessions.error && (
        <Alert variant="destructive">
          <AlertDescription>
            {sessions.error}
            <TeacherResourceRetry
              onRetry={sessions.reload}
              loading={sessions.loading}
              label="Coba muat sesi hasil lagi"
            />
          </AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <label htmlFor="results-session" className="text-sm font-medium">
          Sesi hasil
        </label>
        <TeacherSelect
          id="results-session"
          value={current?.id ?? ""}
          onValueChange={setSelected}
          options={(sessions.data ?? []).map((s) => ({
            value: s.id,
            label: `${s.code} · ${s.title}${s.kind === "remedial" ? " · Remedial " + s.run_no : ""}`,
          }))}
        />
      </div>
      {sessions.loading && !sessions.data ? (
        <TeacherModuleSkeleton variant="table" label="Memuat sesi hasil…" />
      ) : current ? (
        <SessionResults key={current.id} sessionId={current.id} />
      ) : (
        !sessions.error && <p role="status">Belum ada sesi ujian.</p>
      )}
    </>
  );
}
export function TeacherResultsPage() {
  return (
    <TeacherModuleShell
      title="Hasil dan laporan"
      description="Periksa kelengkapan nilai, bandingkan riwayat remedial, dan unduh laporan kelas atau individual."
    >
      <ResultsManager />
    </TeacherModuleShell>
  );
}
