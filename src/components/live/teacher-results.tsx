"use client";
import { useState } from "react";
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
  buildStudentPdf,
  saveBytes,
} from "@/lib/teacher-files";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
