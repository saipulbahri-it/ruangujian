"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TeacherModuleShell } from "./teacher-module-shell";
import { TeacherModuleSkeleton } from "./teacher-skeleton";
import { GradePanel } from "./teacher-grading";
import { TeacherSelect } from "./teacher-select";
import { useTeacherResource } from "@/lib/teacher-resource";
import { liveApi } from "@/lib/live-api";
import type { TeacherAttempt, ManualScore } from "@/lib/live-types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
function GradeController() {
  const search = useSearchParams(),
    router = useRouter(),
    session = search.get("session") ?? "",
    attempt = search.get("attempt") ?? "";
  const record = useTeacherResource<TeacherAttempt>(
    attempt ? "/teacher/attempts/" + encodeURIComponent(attempt) : null,
  );
  const roster = useTeacherResource<
    {
      id: string;
      code: string;
      name: string;
      attemptId: string | null;
      submitted_at: number | null;
      pending?: number;
    }[]
  >(
    session
      ? "/teacher/sessions/" + encodeURIComponent(session) + "/participants"
      : null,
  );
  const [snapshot, setSnapshot] = useState<TeacherAttempt | null>(null),
    [filter, setFilter] = useState("all");
  const data = snapshot?.id === attempt ? snapshot : record.data;
  const people =
    roster.data?.filter(
      (p) =>
        p.attemptId &&
        (filter === "all" || (p.submitted_at && (p.pending ?? 1) > 0)),
    ) ?? [];
  const at = people.findIndex((p) => p.attemptId === attempt);
  const href = (id: string) =>
    `/guru/koreksi?session=${encodeURIComponent(session)}&attempt=${encodeURIComponent(id)}`;
  if (!session || !attempt)
    return (
      <p>
        Pilih siswa pada{" "}
        <Link href="/guru/hasil" className="underline">
          halaman hasil
        </Link>{" "}
        untuk memulai koreksi.
      </p>
    );
  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Navigasi siswa</h2>
            <TeacherSelect
              aria-label="Filter siswa koreksi"
              className="w-full sm:w-64"
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: "all", label: "Semua yang sudah mulai" },
                { value: "pending", label: "Tertulis belum dinilai" },
              ]}
            />
            <div className="flex flex-wrap gap-2">
              {at > 0 && (
                <Link
                  className={buttonVariants({ variant: "outline" })}
                  href={href(people[at - 1].attemptId!)}
                >
                  Siswa sebelumnya
                </Link>
              )}
              {at >= 0 && at < people.length - 1 && (
                <Link
                  className={buttonVariants({ variant: "outline" })}
                  href={href(people[at + 1].attemptId!)}
                >
                  Siswa berikutnya
                </Link>
              )}
            </div>
          </div>
          <div
            className="flex max-h-40 flex-wrap gap-2 overflow-auto"
            aria-label="Daftar siswa koreksi"
          >
            {roster.loading && !roster.data && (
              <TeacherModuleSkeleton
                variant="summary"
                label="Memuat daftar siswa koreksi…"
              />
            )}
            {people.map((p) => (
              <Link
                className={buttonVariants({
                  variant: p.attemptId === attempt ? "default" : "outline",
                })}
                href={href(p.attemptId!)}
                aria-current={p.attemptId === attempt ? "page" : undefined}
                key={p.id}
              >
                {p.code} · {p.name}
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
      {record.error || roster.error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {record.error || roster.error}
            <Button
              variant="outline"
              className="mt-3 w-fit"
              disabled={record.loading || roster.loading}
              onClick={() => {
                record.reload();
                roster.reload();
              }}
            >
              Coba muat ulang
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {!data && record.loading ? (
        <TeacherModuleSkeleton
          variant="form"
          label="Memuat jawaban dan rubrik…"
        />
      ) : !data ? null : data.sessionId && data.sessionId !== session ? (
        <p role="alert" className="text-danger">
          Percobaan bukan bagian dari sesi yang dipilih.
        </p>
      ) : (
        <GradePanel
          key={data.id}
          embedded
          data={data}
          published={!!data.published}
          onClose={() => router.push("/guru/hasil?session=" + session)}
          onSave={async (manual: Record<string, ManualScore>) => {
            await liveApi(`/teacher/attempts/${data.id}/grade`, {
              gradeRevision: data.gradeRevision,
              manual,
            });
            setSnapshot(await liveApi(`/teacher/attempts/${data.id}`));
            roster.reload();
          }}
          onFinalize={async () => {
            await liveApi(`/teacher/attempts/${data.id}/finalize`, {});
            setSnapshot(await liveApi(`/teacher/attempts/${data.id}`));
            roster.reload();
          }}
          onReload={() => liveApi(`/teacher/attempts/${data.id}`)}
          onAcceptLatest={setSnapshot}
        />
      )}
    </div>
  );
}
export function TeacherGradePage() {
  return (
    <TeacherModuleShell
      title="Koreksi jawaban"
      description="Bandingkan jawaban dengan rubrik, pindah antar siswa/soal, dan simpan koreksi setelah ditinjau."
    >
      <GradeController />
    </TeacherModuleShell>
  );
}
