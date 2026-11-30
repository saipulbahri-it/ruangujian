"use client";
import { useState, type FormEvent } from "react";
import { TeacherModuleShell, useTeacherIdentity } from "./teacher-module-shell";
import {
  TeacherModuleSkeleton,
  TeacherResourceRetry,
} from "./teacher-skeleton";
import { AppDialog } from "./app-dialog";
import { useTeacherResource } from "@/lib/teacher-resource";
import { liveApi } from "@/lib/live-api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { TeacherSelect } from "./teacher-select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
type Account = {
  id?: string;
  username: string;
  name: string;
  role: "admin" | "teacher";
  active: number;
  assignments: { classroom: string; subject: string }[];
};
function AccountManager() {
  const accounts = useTeacherResource<Account[]>("/teacher/accounts");
  const classes = useTeacherResource<{ id: string }[]>("/teacher/classrooms");
  const [draft, setDraft] = useState<Account | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await liveApi("/teacher/accounts", {
        ...draft,
        password: String(form.get("password") ?? "") || undefined,
      });
      setDraft(null);
      accounts.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>
            <h2>Akun dan penugasan guru</h2>
          </CardTitle>
          <Button
            onClick={() =>
              setDraft({
                username: "",
                name: "",
                role: "teacher",
                active: 1,
                assignments: [
                  {
                    classroom: classes.data?.[0]?.id ?? "IV-A",
                    subject: "Matematika",
                  },
                ],
              })
            }
          >
            Tambah akun guru
          </Button>
        </div>
        <p className="text-sm leading-relaxed text-muted">
          Guru hanya dapat mengakses kelas dan mata pelajaran yang ditugaskan.
          Perubahan akun mencabut sesi masuk lama. Akun pengelola awal tetap
          tersedia untuk administrasi.
        </p>
      </CardHeader>
      <CardContent>
        {error || accounts.error || classes.error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {error || accounts.error || classes.error}
              {accounts.error && (
                <TeacherResourceRetry
                  onRetry={accounts.reload}
                  loading={accounts.loading}
                  label="Coba muat akun lagi"
                />
              )}
              {classes.error && (
                <TeacherResourceRetry
                  onRetry={classes.reload}
                  loading={classes.loading}
                  label="Coba muat kelas lagi"
                />
              )}
            </AlertDescription>
          </Alert>
        ) : null}
        {accounts.loading && !accounts.data ? (
          <TeacherModuleSkeleton variant="table" label="Memuat akun…" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama / username</TableHead>
                <TableHead>Peran</TableHead>
                <TableHead>Penugasan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tindakan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.data?.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="whitespace-normal">
                    <strong>{a.name}</strong>
                    <span className="mt-1 block text-xs text-muted">
                      {a.username}
                    </span>
                  </TableCell>
                  <TableCell>
                    {a.role === "admin" ? "Administrator" : "Guru"}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {a.role === "admin"
                      ? "Seluruh kelas/mapel"
                      : a.assignments
                          .map((t) => t.classroom + " / " + t.subject)
                          .join(", ")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={a.active ? "success" : "neutral"}>
                      {a.active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      onClick={() => setDraft(structuredClone(a))}
                    >
                      Edit akun<span className="sr-only"> {a.name}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {draft && (
          <AppDialog
            title={draft.id ? "Edit akun guru" : "Akun guru baru"}
            onClose={() => {
              if (!busy) setDraft(null);
            }}
          >
            <form onSubmit={save} className="space-y-4">
              <fieldset disabled={busy} className="space-y-4">
                {classes.loading && !classes.data && (
                  <TeacherModuleSkeleton
                    variant="summary"
                    label="Memuat kelas penugasan…"
                  />
                )}
                <div className="space-y-2">
                  <Label htmlFor="account-name">Nama guru</Label>
                  <Input
                    id="account-name"
                    required
                    maxLength={100}
                    value={draft.name}
                    onChange={(e) =>
                      setDraft({ ...draft, name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-username">Username</Label>
                  <Input
                    id="account-username"
                    required
                    pattern="[a-z0-9._-]{3,80}"
                    minLength={3}
                    maxLength={80}
                    autoComplete="off"
                    value={draft.username}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        username: e.target.value.toLowerCase(),
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-password">
                    {draft.id
                      ? "Kata sandi pengganti (opsional)"
                      : "Kata sandi awal"}
                  </Label>
                  <Input
                    id="account-password"
                    name="password"
                    type="password"
                    required={!draft.id}
                    minLength={12}
                    maxLength={200}
                    autoComplete="new-password"
                  />
                  <p className="text-xs text-muted">
                    Minimal 12 karakter. Bagikan langsung kepada guru yang
                    bersangkutan.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account-role">Peran</Label>
                  <TeacherSelect
                    id="account-role"
                    value={draft.role}
                    onValueChange={(value) =>
                      setDraft({
                        ...draft,
                        role: value as Account["role"],
                      })
                    }
                    options={[
                      { value: "teacher", label: "Guru dengan penugasan" },
                      { value: "admin", label: "Administrator seluruh kelas" },
                    ]}
                  />
                </div>
                <Label>
                  <input
                    type="checkbox"
                    checked={!!draft.active}
                    onChange={(e) =>
                      setDraft({ ...draft, active: e.target.checked ? 1 : 0 })
                    }
                  />{" "}
                  Akun aktif
                </Label>
                {draft.role === "teacher" && (
                  <fieldset className="space-y-3">
                    <legend className="mb-3 font-semibold">
                      Penugasan kelas dan mapel
                    </legend>
                    {draft.assignments.map((a, i) => (
                      <div
                        key={i}
                        className="grid gap-2 rounded-xl border border-border p-3"
                      >
                        <Label htmlFor={"assign-class-" + i}>
                          Kelas {i + 1}
                        </Label>
                        <TeacherSelect
                          id={"assign-class-" + i}
                          value={a.classroom}
                          onValueChange={(value) =>
                            setDraft({
                              ...draft,
                              assignments: draft.assignments.map((x, n) =>
                                n === i
                                  ? { ...x, classroom: value }
                                  : x,
                              ),
                            })
                          }
                          options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.id }))}
                        />
                        <Label htmlFor={"assign-subject-" + i}>
                          Mata pelajaran {i + 1}
                        </Label>
                        <Input
                          id={"assign-subject-" + i}
                          required
                          maxLength={80}
                          value={a.subject}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              assignments: draft.assignments.map((x, n) =>
                                n === i ? { ...x, subject: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <p className="text-xs text-muted">
                          Isi * untuk seluruh mapel pada kelas ini.
                        </p>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              assignments: draft.assignments.filter(
                                (_, n) => n !== i,
                              ),
                            })
                          }
                        >
                          Hapus penugasan {i + 1}
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          assignments: [
                            ...draft.assignments,
                            {
                              classroom: classes.data?.[0]?.id ?? "IV-A",
                              subject: "",
                            },
                          ],
                        })
                      }
                    >
                      Tambah penugasan
                    </Button>
                  </fieldset>
                )}
              </fieldset>
              {error && (
                <p role="alert" className="text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={busy}>
                Simpan akun dan penugasan
              </Button>
            </form>
          </AppDialog>
        )}
      </CardContent>
    </Card>
  );
}
function PasswordForm() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [changed, setChanged] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (form.get("password") !== form.get("confirmation")) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await liveApi("/teacher/me/password", {
        currentPassword: form.get("current"),
        password: form.get("password"),
      });
      setChanged(true);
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
          <h2>Ubah kata sandi saya</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {changed ? (
          <div className="space-y-3">
            <p role="status" className="text-sm">
              Kata sandi sudah diganti dan semua sesi akun dicabut.
            </p>
            <Button onClick={() => window.location.reload()}>
              Masuk kembali
            </Button>
          </div>
        ) : (
          <form onSubmit={save} className="max-w-md space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password-current">Kata sandi saat ini</Label>
              <Input
                id="password-current"
                name="current"
                type="password"
                required
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password-new">Kata sandi baru</Label>
              <Input
                id="password-new"
                name="password"
                type="password"
                minLength={12}
                maxLength={200}
                required
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password-confirm">
                Konfirmasi kata sandi baru
              </Label>
              <Input
                id="password-confirm"
                name="confirmation"
                type="password"
                minLength={12}
                maxLength={200}
                required
                autoComplete="new-password"
              />
            </div>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              Ganti kata sandi dan cabut sesi
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
const actionLabels: Record<string, string> = {
  "teacher.updated": "Akun atau penugasan diperbarui",
  "teacher.password_changed": "Kata sandi diganti",
  "classroom.created": "Kelas ditambahkan",
  "students.imported": "Master siswa disimpan",
  "bank.archived": "Arsip paket diubah",
  "bank.version_created": "Versi paket disimpan",
  "media.created": "Gambar ditambahkan",
  "session.created": "Sesi dibuat",
  "session.duplicate": "Sesi diduplikasi",
  "session.remedial": "Remedial dibuat",
  "session.archived": "Arsip sesi diubah",
  "session.deleted": "Sesi dihapus",
  "session.open": "Sesi dibuka",
  "session.closed": "Sesi ditutup",
  "results.published": "Hasil diterbitkan",
  "results.unpublished": "Publikasi hasil ditarik",
  "results.exported": "Jawaban diekspor",
  "attempt.graded": "Koreksi disimpan",
  "attempt.finalized": "Percobaan difinalisasi",
  "participant.pin_reset": "PIN peserta diganti",
};
function AccountWorkspace() {
  const profile = useTeacherIdentity();
  const [query, setQuery] = useState(""),
    [page, setPage] = useState(1);
  const logs = useTeacherResource<
    {
      id: string;
      action: string;
      actor_name: string;
      object_id: string;
      created_at: number;
      details: Record<string, unknown>;
    }[]
  >("/teacher/audit");
  const filtered = (logs.data ?? []).filter((l) =>
    `${l.actor_name} ${actionLabels[l.action] ?? l.action}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages);
  return (
    <>
      {profile.role === "admin" ? (
        <AccountManager />
      ) : (
        <Card>
          <CardContent className="space-y-3 py-5">
            <h2 className="font-semibold">Penugasan saya</h2>
            {profile.assignments.map((a) => (
              <p key={a.classroom + a.subject}>
                {a.classroom} ·{" "}
                {a.subject === "*" ? "Seluruh mapel" : a.subject}
              </p>
            ))}
          </CardContent>
        </Card>
      )}
      {profile.id && <PasswordForm />}
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Riwayat tindakan dan perubahan nilai</h2>
          </CardTitle>
          <p className="text-sm text-muted">
            Maksimal 200 tindakan terbaru
            {profile.role === "teacher" ? " oleh akun Anda" : ""}.
          </p>
          <Input
            aria-label="Cari riwayat tindakan"
            placeholder="Cari nama guru atau tindakan"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="max-w-sm"
          />
          <Button variant="outline" className="w-fit" onClick={logs.reload}>
            Perbarui riwayat
          </Button>
        </CardHeader>
        <CardContent>
          {logs.error && (
            <Alert variant="destructive">
              <AlertDescription>
                {logs.error}
                <TeacherResourceRetry
                  onRetry={logs.reload}
                  loading={logs.loading}
                  label="Coba muat riwayat lagi"
                />
              </AlertDescription>
            </Alert>
          )}
          {logs.loading && !logs.data ? (
            <TeacherModuleSkeleton variant="table" label="Memuat riwayat…" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Pelaku</TableHead>
                  <TableHead>Tindakan</TableHead>
                  <TableHead>Rincian</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered
                  .slice((currentPage - 1) * 20, currentPage * 20)
                  .map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        {new Date(l.created_at).toLocaleString("id-ID")}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {l.actor_name}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {actionLabels[l.action] ?? l.action}
                      </TableCell>
                      <TableCell>
                        <details>
                          <summary>Lihat perubahan</summary>
                          <pre className="mt-2 max-w-xl whitespace-pre-wrap break-words rounded-lg bg-paper p-3 text-xs">
                            {JSON.stringify(l.details, null, 2)}
                          </pre>
                        </details>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
          {logs.data && (
            <nav
              aria-label="Halaman riwayat"
              className="mt-4 flex flex-wrap items-center gap-3"
            >
              <p className="text-sm text-muted">
                {filtered.length} tindakan · Halaman {currentPage} dari {pages}
              </p>
              <Button
                variant="outline"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                disabled={currentPage === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                Berikutnya
              </Button>
            </nav>
          )}
        </CardContent>
      </Card>
    </>
  );
}
export function TeacherAccountsPage() {
  return (
    <TeacherModuleShell
      title="Akun dan riwayat"
      description="Kelola akses individual dan telusuri tindakan sesi serta perubahan penilaian."
    >
      <AccountWorkspace />
    </TeacherModuleShell>
  );
}
