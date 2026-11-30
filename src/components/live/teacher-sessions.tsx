"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { TeacherModuleShell } from "./teacher-module-shell";
import { TeacherSelect } from "./teacher-select";
import { useTeacherSessionSelection } from "./teacher-session-route";
import {
  TeacherModuleSkeleton,
  TeacherResourceRetry,
} from "./teacher-skeleton";
import { AppDialog } from "./app-dialog";
import { useTeacherResource } from "@/lib/teacher-resource";
import { liveApi } from "@/lib/live-api";
import { AccessCardsDialog, SessionAccessCardsButton } from "./access-cards-dialog";
import type { AccessCards } from "@/lib/access-cards";
import type { LiveSession } from "@/lib/live-types";
import type { SessionReadiness } from "@/lib/teacher-types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
export type ManagedSession = LiveSession & {
  archived: number;
  kind: string;
  run_no: number;
  parent_id: string | null;
};
export { AccessCardsDialog };
export type { AccessCards };
function SessionDetail({
  session,
  onChanged,
}: {
  session: ManagedSession;
  onChanged: () => void;
}) {
  const checks = useTeacherResource<SessionReadiness>(
    `/teacher/sessions/${session.id}/readiness`,
  );
  const people = useTeacherResource<
    { id: string; name: string; code: string; submitted_at: number | null }[]
  >(`/teacher/sessions/${session.id}/participants`);
  const [confirm, setConfirm] = useState<{
      title: string;
      description: string;
      path: string;
      data: unknown;
    } | null>(null),
    [kind, setKind] = useState<"duplicate" | "remedial" | null>(null),
    [chosen, setChosen] = useState<string[]>([]),
    [cards, setCards] = useState<AccessCards | null>(null),
    [savedCards, setSavedCards] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function mutate(path: string, data: unknown) {
    setBusy(true);
    setError("");
    try {
      await liveApi(path, data);
      setConfirm(null);
      checks.reload();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function duplicate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await liveApi<AccessCards>(
        `/teacher/sessions/${session.id}/duplicate`,
        {
          kind,
          duration: Number(form.get("duration")),
          participantIds: kind === "remedial" ? chosen : undefined,
        },
      );
      setKind(null);
      setCards(result);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{session.title}</h2>
        </CardTitle>
        <p className="text-sm text-muted">
          {session.code} · {session.classroom} · {session.duration_minutes}{" "}
          menit · Percobaan {session.run_no}
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge variant={session.status === "open" ? "info" : session.status === "closed" ? "neutral" : "warning"}>
            {session.status === "open"
              ? "Berlangsung"
              : session.status === "closed"
                ? "Ditutup"
                : "Belum dibuka"}
          </Badge>
          <Badge variant={session.published ? "success" : "warning"}>
            {session.published ? "Hasil terbit" : "Belum terbit"}
          </Badge>
          {session.archived ? <Badge variant="neutral">Arsip</Badge> : null}
        </div>
        <div className="flex flex-wrap gap-3">
          <SessionAccessCardsButton key={session.id} session={session} />
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {error || checks.error || people.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {error || checks.error || people.error}
              {checks.error && (
                <TeacherResourceRetry
                  onRetry={checks.reload}
                  loading={checks.loading}
                  label="Coba muat kesiapan sesi lagi"
                />
              )}
              {people.error && (
                <TeacherResourceRetry
                  onRetry={people.reload}
                  loading={people.loading}
                  label="Coba muat peserta sesi lagi"
                />
              )}
            </AlertDescription>
          </Alert>
        ) : null}
        <section className="space-y-3">
          <h3 className="font-semibold">Checklist sebelum dibuka</h3>
          {checks.loading && !checks.data ? (
            <TeacherModuleSkeleton
              variant="summary"
              label="Memeriksa kelengkapan…"
            />
          ) : (
            <>
              <p className="text-sm">
                {checks.data?.participants ?? 0} peserta ·{" "}
                {checks.data?.started ?? 0} sudah mulai
              </p>
              {session.status === "draft" &&
                checks.data?.openReasons.map((reason) => (
                  <p key={reason} className="text-sm text-danger">
                    {reason}
                  </p>
                ))}
              {session.status === "draft" && (
                <Label>
                  <input
                    type="checkbox"
                    checked={savedCards}
                    onChange={(e) => setSavedCards(e.target.checked)}
                  />{" "}
                  Saya sudah menyimpan kartu akses dan menyiapkan pembagiannya
                </Label>
              )}
            </>
          )}
        </section>
        <section className="space-y-3">
          <h3 className="font-semibold">Kesiapan publikasi hasil</h3>
          {checks.loading && !checks.data ? (
            <TeacherModuleSkeleton
              variant="summary"
              label="Memuat kesiapan publikasi…"
            />
          ) : !checks.data ? (
            <p className="text-sm text-muted">
              Kesiapan publikasi belum dapat diverifikasi.
            </p>
          ) : checks.data.publishReasons.length ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {checks.data.publishReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-forest">
              Seluruh percobaan dan koreksi siap dipublikasikan.
            </p>
          )}
          <Link
            href={"/guru/hasil?session=" + session.id}
            className={buttonVariants({ variant: "outline" })}
          >
            Buka hasil dan koreksi
          </Link>
        </section>
        <div className="flex flex-wrap gap-3">
          {session.status === "draft" && (
            <Button
              disabled={busy || !checks.data?.canOpen || !savedCards}
              onClick={() =>
                setConfirm({
                  title: "Buka sesi ujian?",
                  description: `${checks.data?.participants} peserta dapat mulai mengerjakan dengan kode dan PIN masing-masing.`,
                  path: `/teacher/sessions/${session.id}/status`,
                  data: { status: "open" },
                })
              }
            >
              Buka sesi
            </Button>
          )}
          {session.status === "open" && (
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: "Tutup sesi ujian?",
                  description: `${checks.data?.incomplete ?? 0} percobaan belum difinalisasi. Jawaban baru akan ditolak setelah sesi ditutup.`,
                  path: `/teacher/sessions/${session.id}/status`,
                  data: { status: "closed" },
                })
              }
            >
              Tutup sesi
            </Button>
          )}
          <Button
            variant="outline"
            disabled={busy || (!session.published && !checks.data?.canPublish)}
            onClick={() =>
              setConfirm({
                title: session.published
                  ? "Tarik publikasi hasil?"
                  : "Terbitkan hasil?",
                description: session.published
                  ? "Hasil sementara tidak terlihat oleh siswa dan koreksi dapat diperbarui."
                  : "Siswa akan dapat melihat hasil pribadinya.",
                path: `/teacher/sessions/${session.id}/${session.published ? "unpublish" : "publish"}`,
                data: {},
              })
            }
          >
            {session.published ? "Tarik publikasi" : "Terbitkan hasil"}
          </Button>
          <Button variant="outline" onClick={() => setKind("duplicate")}>
            Duplikasi sesi
          </Button>
          <Button
            variant="outline"
            disabled={session.status !== "closed"}
            onClick={() => {
              setChosen([]);
              setKind("remedial");
            }}
          >
            Buat remedial
          </Button>
          <Button
            variant="ghost"
            disabled={busy || session.status === "open"}
            onClick={() =>
              setConfirm({
                title: session.archived ? "Pulihkan sesi?" : "Arsipkan sesi?",
                description:
                  "Jawaban, nilai dan riwayat tetap tersimpan. Sesi yang diarsipkan tidak muncul di monitoring aktif.",
                path: `/teacher/sessions/${session.id}/archive`,
                data: { archived: session.archived ? 0 : 1 },
              })
            }
          >
            {session.archived ? "Pulihkan sesi" : "Arsipkan sesi"}
          </Button>
        </div>
        {confirm && (
          <AppDialog
            title={confirm.title}
            onClose={() => {
              if (!busy) setConfirm(null);
            }}
          >
            <p className="text-sm leading-relaxed text-muted">
              {confirm.description}
            </p>
            {error && (
              <p role="alert" className="mt-3 text-danger">
                {error}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                disabled={busy}
                onClick={() => void mutate(confirm.path, confirm.data)}
              >
                Konfirmasi
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                Batal
              </Button>
            </div>
          </AppDialog>
        )}
        {kind && (
          <AppDialog
            title={kind === "remedial" ? "Siapkan remedial" : "Duplikasi sesi"}
            onClose={() => {
              if (!busy) setKind(null);
            }}
          >
            <form onSubmit={duplicate} className="space-y-4">
              <p className="text-sm text-muted">
                Paket soal yang sama tetap dipakai. Sesi dan PIN baru dibuat;
                jawaban/nilai sumber tidak berubah.
              </p>
              <div className="space-y-2">
                <Label htmlFor="duplicate-duration">Durasi (menit)</Label>
                <Input
                  id="duplicate-duration"
                  name="duration"
                  type="number"
                  min={5}
                  max={180}
                  required
                  defaultValue={session.duration_minutes}
                />
              </div>
              {kind === "remedial" && (
                <fieldset className="max-h-72 space-y-3 overflow-auto">
                  <legend className="mb-3 font-medium">
                    Pilih peserta remedial
                  </legend>
                  {people.loading && !people.data && (
                    <TeacherModuleSkeleton
                      variant="table"
                      label="Memuat peserta remedial…"
                    />
                  )}
                  {people.error && (
                    <Alert variant="destructive">
                      <AlertDescription>
                        {people.error}
                        <TeacherResourceRetry
                          onRetry={people.reload}
                          loading={people.loading}
                          label="Coba muat peserta remedial lagi"
                        />
                      </AlertDescription>
                    </Alert>
                  )}
                  {people.data?.map((p) => (
                    <Label key={p.id} className="flex min-h-11">
                      <input
                        type="checkbox"
                        disabled={!p.submitted_at}
                        checked={chosen.includes(p.id)}
                        onChange={(e) =>
                          setChosen(
                            e.target.checked
                              ? [...chosen, p.id]
                              : chosen.filter((id) => id !== p.id),
                          )
                        }
                      />
                      {p.code} · {p.name}
                      {!p.submitted_at ? " (belum mengumpulkan)" : ""}
                    </Label>
                  ))}
                </fieldset>
              )}
              {error && (
                <p role="alert" className="text-danger">
                  {error}
                </p>
              )}
              <Button
                type="submit"
                disabled={busy || (kind === "remedial" && !chosen.length)}
              >
                Buat sesi baru dan PIN
              </Button>
            </form>
          </AppDialog>
        )}
        {cards && (
          <AccessCardsDialog cards={{ ...cards, classroom: session.classroom }} onClose={() => setCards(null)} />
        )}
      </CardContent>
    </Card>
  );
}
function SessionManager() {
  const resource = useTeacherResource<ManagedSession[]>("/teacher/sessions");
  const { selected, current: selectedSession, setSession: setSelected, href } = useTeacherSessionSelection(resource.data);
  const [filterOverride, setFilter] = useState<string | null>(null),
    [query, setQuery] = useState("");
  const filter = filterOverride ?? (selectedSession?.archived ? "archived" : "active");
  const shown =
    resource.data?.filter(
      (s) =>
        (filter === "all" ||
          (filter === "archived" ? !!s.archived : !s.archived)) &&
        `${s.title} ${s.code}`.toLowerCase().includes(query.toLowerCase()),
    ) ?? [];
  const current = shown.find((s) => s.id === selected) ?? selectedSession;
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Cari sesi"
          placeholder="Cari nama atau kode sesi"
          className="sm:max-w-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <TeacherSelect
          aria-label="Status arsip sesi"
          className="w-full sm:w-48"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: "active", label: "Sesi aktif" },
            { value: "archived", label: "Arsip" },
            { value: "all", label: "Semua sesi" },
          ]}
        />
        <Link href={href("/guru")} className={buttonVariants()}>
          Buat sesi dari monitoring
        </Link>
      </div>
      {resource.error && (
        <Alert variant="destructive">
          <AlertDescription>
            {resource.error}
            <TeacherResourceRetry
              onRetry={resource.reload}
              loading={resource.loading}
              label="Coba muat sesi lagi"
            />
          </AlertDescription>
        </Alert>
      )}
      {resource.loading && !resource.data ? (
        <TeacherModuleSkeleton variant="table" label="Memuat sesi…" />
      ) : shown.length ? (
        <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <ul className="space-y-3">
            {shown.map((s) => (
              <li key={s.id}>
                <Button
                  variant={current?.id === s.id ? "default" : "outline"}
                  className="h-auto w-full justify-start rounded-2xl p-4 text-left"
                  onClick={() => setSelected(s.id)}
                  aria-pressed={current?.id === s.id}
                >
                  <span>
                    <span className="block font-semibold">{s.title}</span>
                    <span className="mt-2 block text-xs">
                      {s.code} · {s.status === "open" ? "Berlangsung" : s.status === "closed" ? "Ditutup" : "Belum dibuka"} ·{" "}
                      {s.kind === "remedial" ? "Remedial " + s.run_no : "Ujian"}{" "}
                      · {s.submitted}/{s.participants} terkumpul
                    </span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          {current && (
            <SessionDetail
              key={current.id}
              session={current}
              onChanged={() => {
                setSelected(current.id);
                resource.reload();
              }}
            />
          )}
        </div>
      ) : !resource.error ? (
        <p className="rounded-xl bg-white p-6 text-sm text-muted">
          Tidak ada sesi pada filter ini.
        </p>
      ) : null}
    </>
  );
}
export function TeacherSessionsPage() {
  return (
    <TeacherModuleShell
      title="Sesi ujian"
      description="Kelola sesi aktif, arsip, duplikasi dan remedial dengan checklist pembukaan serta kesiapan publikasi."
    >
      <SessionManager />
    </TeacherModuleShell>
  );
}
