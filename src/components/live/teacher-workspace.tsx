"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock3,
  LogOut,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { Logo } from "../shell";
import { TeacherNav } from "./teacher-nav";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import type { LiveExam, LiveSession } from "@/lib/live-types";

export type Participant = {
  id: string;
  code: string;
  name: string;
  attemptId: string | null;
  started_at: number | null;
  ends_at: number | null;
  submitted_at: number | null;
  revision: number;
  answered: number;
};

function participantStatus(p: Participant, closed: boolean) {
  return p.submitted_at
    ? "submitted"
    : !p.attemptId
      ? "not-started"
      : closed || (p.ends_at !== null && p.ends_at <= Date.now())
        ? "needs-finalize"
        : "working";
}
const statusLabels: Record<string, string> = {
  submitted: "Terkumpul",
  "not-started": "Belum mulai",
  "needs-finalize": "Perlu finalisasi",
  working: "Mengerjakan",
};

export function TeacherWorkspace({
  exams,
  teacherName = "Ibu Nadia Karlina, S.Pd., Gr.",
  sessions,
  selected,
  onSelect,
  roster,
  updatedAt,
  rosterError,
  error,
  busy,
  onCreate,
  onRefresh,
  onLogout,
  onInspect,
  onResetPin,
  onReview,
  actions,
}: {
  exams: LiveExam[];
  teacherName?: string;
  sessions: LiveSession[];
  selected: string;
  onSelect: (id: string) => void;
  roster: { id: string; rows: Participant[] } | null;
  updatedAt: number | null;
  rosterError: string;
  error: string;
  busy: boolean;
  onCreate: () => void;
  onRefresh: () => void;
  onLogout: () => void;
  onInspect: (id: string) => void;
  onResetPin: (p: Participant) => void;
  onReview: (id: string) => void;
  actions: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [pageIndex, setPageIndex] = useState(0);
  const [tab, setTab] = useState(sessions.length ? "participants" : "packages");
  const session = sessions.find((s) => s.id === selected);
  const rows = roster?.id === selected ? roster.rows : null;
  const closed = session?.status === "closed";
  const counts = {
    total: rows?.length ?? 0,
    notStarted: rows?.filter((p) => !p.attemptId).length ?? 0,
    submitted: rows?.filter((p) => p.submitted_at).length ?? 0,
    working:
      rows?.filter((p) => participantStatus(p, closed) === "working").length ??
      0,
    waiting: rows?.filter((p) => !p.submitted_at).length ?? 0,
  };
  const visible =
    rows?.filter(
      (p) =>
        (filter === "all" ||
          (filter === "waiting"
            ? !p.submitted_at
            : participantStatus(p, closed) === filter)) &&
        `${p.name} ${p.code}`
          .toLocaleLowerCase("id")
          .includes(query.trim().toLocaleLowerCase("id")),
    ) ?? [];
  const questionCount = exams.find(
    (e) => e.id === session?.exam_id,
  )?.questionCount;
  const pageCount = Math.max(1, Math.ceil(visible.length / 10));
  const currentPage = Math.min(pageIndex, pageCount - 1);
  const pageRows = visible.slice(currentPage * 10, currentPage * 10 + 10);
  function resetSearch(id: string) {
    setQuery("");
    setFilter("all");
    setPageIndex(0);
    onSelect(id);
  }
  function actionsFor(p: Participant) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {p.attemptId && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onInspect(p.attemptId!)}
          >
            Periksa jawaban<span className="sr-only"> {p.name}</span>
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                aria-label={`Tindakan ${p.name}`}
              />
            }
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onResetPin(p)}>
              Ganti PIN<span className="sr-only"> {p.name}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }
  function status(p: Participant) {
    const key = participantStatus(p, closed);
    return (
      <Badge
        variant={key === "submitted" ? "default" : "secondary"}
        className="h-auto min-h-6 whitespace-normal"
      >
        {statusLabels[key]}
      </Badge>
    );
  }
  function progress(p: Participant) {
    return (
      <div className="min-w-28 space-y-1.5">
        <p className="text-xs text-muted-foreground">
          {p.answered}
          {questionCount ? `/${questionCount}` : ""} soal terkirim
        </p>
        {questionCount ? (
          <Progress
            aria-label={`Progres jawaban ${p.name}`}
            value={Math.min(100, (p.answered / questionCount) * 100)}
          />
        ) : null}
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-paper text-foreground">
      <a
        href="#konten"
        className="sr-only fixed left-3 top-3 z-50 rounded-lg bg-white p-3 focus:not-sr-only"
      >
        Lewati navigasi
      </a>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Logo />
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/" className={buttonVariants({ variant: "ghost" })}>
              Halaman peserta
            </Link>
            <Button variant="outline" disabled={busy} onClick={onLogout}>
              <LogOut aria-hidden="true" />
              Keluar guru
            </Button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl">
        <TeacherNav />
      </div>
      <main
        id="konten"
        tabIndex={-1}
        className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8 sm:py-9"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Ruang guru</h1>
            <p className="mt-2 text-sm font-medium">{teacherName}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Kelas IV-A · SDN 53 Banda Aceh
            </p>
          </div>
          <Button disabled={busy || !exams.length} onClick={onCreate}>
            <Plus aria-hidden="true" />
            Buat sesi ujian
          </Button>
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {sessions.length > 0 ? (
          <>
            <Card className="gap-0">
              <CardContent className="flex flex-wrap items-end justify-between gap-4 py-5">
                <div className="w-full min-w-0 max-w-xl">
                  <label
                    htmlFor="select-live-session"
                    className="mb-2 block text-sm font-medium"
                  >
                    Sesi ujian
                  </label>
                  <select
                    id="select-live-session"
                    value={selected}
                    onChange={(e) => resetSearch(e.target.value)}
                    className="field rounded-full border-control bg-input/20"
                  >
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {session?.status === "open"
                      ? "Sedang dibuka"
                      : session?.status === "closed"
                        ? "Ditutup"
                        : "Belum dibuka"}
                  </Badge>
                  <Badge variant="outline">
                    {session?.published ? "Hasil terbit" : "Hasil belum terbit"}
                  </Badge>
                </div>
              </CardContent>
            </Card>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { label: "Peserta", value: counts.total, icon: Users },
                { label: "Mengerjakan", value: counts.working, icon: Clock3 },
                {
                  label: "Terkumpul",
                  value: counts.submitted,
                  icon: CheckCircle2,
                },
                {
                  label: "Belum mengumpulkan",
                  value: counts.waiting,
                  icon: BookOpen,
                },
              ].map((s) => (
                <Card key={s.label} size="sm" className="gap-2">
                  <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <CardTitle className="text-xs font-medium leading-relaxed text-muted-foreground sm:text-sm">
                      {s.label}
                    </CardTitle>
                    <s.icon
                      className="size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  </CardHeader>
                  <CardContent className="text-3xl font-semibold tabular-nums">
                    {rows ? s.value : "—"}
                    {s.label === "Belum mengumpulkan" && rows && (
                      <p className="mt-2 text-xs font-normal text-muted-foreground">
                        {counts.notStarted} belum mulai
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        ) : null}
        <Tabs
          value={sessions.length ? tab : "packages"}
          onValueChange={(value) => setTab(String(value))}
        >
          <TabsList className="mb-4 grid h-auto w-full grid-cols-3 sm:w-fit">
            <TabsTrigger
              value="participants"
              className="min-h-11 whitespace-normal px-3"
              disabled={!sessions.length}
            >
              Peserta
            </TabsTrigger>
            <TabsTrigger
              value="packages"
              className="min-h-11 whitespace-normal px-3"
            >
              Paket soal
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              className="min-h-11 whitespace-normal px-3"
              disabled={!session}
            >
              Pengaturan sesi
            </TabsTrigger>
          </TabsList>
          <TabsContent value="participants">
            <Card className="gap-4">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">
                      <h2 id="participant-list">Peserta dan pengumpulan</h2>
                    </CardTitle>
                    <p
                      className="mt-2 text-xs text-muted-foreground"
                      role="status"
                    >
                      {updatedAt && rows
                        ? `Terakhir diperbarui ${new Date(updatedAt).toLocaleTimeString("id-ID")} · Setiap 10 detik`
                        : "Memuat status peserta…"}
                    </p>
                  </div>
                  <Button variant="outline" disabled={busy} onClick={onRefresh}>
                    <RefreshCw aria-hidden="true" />
                    Muat ulang status
                  </Button>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <div className="relative min-w-0 flex-1 basis-52">
                    <Search
                      className="pointer-events-none absolute left-3 top-4 size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      aria-label="Cari peserta"
                      type="search"
                      placeholder="Cari nama atau nomor peserta"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPageIndex(0);
                      }}
                      className="pl-10"
                    />
                  </div>
                  <select
                    aria-label="Filter status peserta"
                    className="field w-full rounded-full border-control bg-input/20 sm:w-auto"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPageIndex(0);
                    }}
                  >
                    <option value="all">Semua status</option>
                    <option value="waiting">Belum mengumpulkan</option>
                    <option value="not-started">Belum mulai</option>
                    <option value="working">Mengerjakan</option>
                    <option value="needs-finalize">Perlu finalisasi</option>
                    <option value="submitted">Terkumpul</option>
                  </select>
                </div>
              </CardHeader>
              <CardContent>
                {rosterError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertDescription>
                      Gagal memperbarui status. Data terakhir tetap ditampilkan.{" "}
                      {rosterError}
                    </AlertDescription>
                  </Alert>
                )}
                {!rows ? (
                  <p
                    role="status"
                    className="py-8 text-center text-muted-foreground"
                  >
                    Memuat peserta…
                  </p>
                ) : (
                  <>
                    <p
                      className="mb-3 text-xs text-muted-foreground"
                      role="status"
                    >
                      Menampilkan {visible.length} dari {rows.length} peserta
                    </p>
                    {visible.length ? (
                      <>
                        <div className="hidden md:block">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>No.</TableHead>
                                <TableHead>Nama peserta</TableHead>
                                <TableHead>Progres</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Tindakan</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {pageRows.map((p) => (
                                <TableRow key={p.id}>
                                  <TableCell className="tabular-nums">
                                    {p.code}
                                  </TableCell>
                                  <TableCell className="max-w-64 whitespace-normal font-medium">
                                    {p.name}
                                    {p.submitted_at && (
                                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                                        Diterima{" "}
                                        {new Date(
                                          p.submitted_at,
                                        ).toLocaleTimeString("id-ID")}
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell>{progress(p)}</TableCell>
                                  <TableCell>{status(p)}</TableCell>
                                  <TableCell>{actionsFor(p)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                        <ul className="divide-y divide-border md:hidden">
                          {pageRows.map((p) => (
                            <li
                              key={p.id}
                              className="space-y-3 py-4 first:pt-0"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <h3 className="min-w-0 break-words text-sm font-semibold">
                                  {p.code} · {p.name}
                                </h3>
                                {status(p)}
                              </div>
                              {progress(p)}
                              {actionsFor(p)}
                            </li>
                          ))}
                        </ul>
                        {visible.length > 10 && (
                          <nav
                            aria-label="Halaman peserta"
                            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
                          >
                            <p
                              className="text-xs text-muted-foreground"
                              role="status"
                            >
                              Halaman {currentPage + 1} dari {pageCount}
                            </p>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                disabled={currentPage === 0}
                                onClick={() => setPageIndex(currentPage - 1)}
                              >
                                Sebelumnya
                              </Button>
                              <Button
                                variant="outline"
                                disabled={currentPage === pageCount - 1}
                                onClick={() => setPageIndex(currentPage + 1)}
                              >
                                Berikutnya
                              </Button>
                            </div>
                          </nav>
                        )}
                      </>
                    ) : (
                      <div className="py-10 text-center">
                        <p className="font-medium">Peserta tidak ditemukan</p>
                        <p className="mt-2 text-sm text-muted-foreground">
                          Coba nama, nomor, atau status lain.
                        </p>
                        <Button
                          variant="outline"
                          className="mt-4"
                          onClick={() => {
                            setQuery("");
                            setFilter("all");
                            setPageIndex(0);
                          }}
                        >
                          Reset pencarian
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="packages">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Paket soal tersedia</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Periksa pertanyaan dan kunci sebelum membuat sesi.
                </p>
              </CardHeader>
              <CardContent>
                {exams.length ? (
                  <ul className="divide-y divide-border">
                    {exams.map((e) => (
                      <li
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0"
                      >
                        <div className="min-w-0">
                          <h2 className="font-semibold">{e.title}</h2>
                          <p className="mt-2 text-sm text-muted-foreground">
                            {e.questionCount} soal · Kelas {e.classroom} ·{" "}
                            {e.duration} menit
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() => onReview(e.id)}
                        >
                          Tinjau paket soal
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Belum ada paket soal yang diimpor ke server.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="settings">
            {session && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    Pengaturan sesi {session.code}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {session.duration_minutes} menit per peserta.{" "}
                    {counts.waiting} peserta belum mengumpulkan.
                  </p>
                </CardHeader>
                <CardContent>
                  <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
                    Publikasi tersedia setelah sesi ditutup, percobaan yang
                    dimulai difinalisasi, dan seluruh jawaban tertulis dinilai.
                    Server memeriksa kelengkapannya sebelum menerbitkan hasil.
                  </p>
                  <div className="flex flex-wrap gap-3">{actions}</div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
        {!sessions.length && (
          <Card>
            <CardContent className="py-8 text-center">
              <h2 className="font-semibold">Belum ada sesi ujian</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Pilih paket soal, siapkan peserta, lalu buat sesi pertama.
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
