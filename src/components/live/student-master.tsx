"use client";
import { useState, type FormEvent } from "react";
import { TeacherModuleShell, useTeacherIdentity } from "./teacher-module-shell";
import { TeacherSelect } from "./teacher-select";
import {
  TeacherModuleSkeleton,
  TeacherResourceRetry,
} from "./teacher-skeleton";
import { useTeacherResource } from "@/lib/teacher-resource";
import { liveApi } from "@/lib/live-api";
import {
  readStudentWorkbook,
  validateStudentImport,
} from "@/lib/teacher-files";
import type { MasterStudent } from "@/lib/teacher-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AppDialog } from "./app-dialog";
function StudentMaster() {
  const identity = useTeacherIdentity();
  const classes = useTeacherResource<{ id: string; name: string }[]>(
    "/teacher/classrooms",
  );
  const [classroom, setClassroom] = useState("IV-A");
  const students = useTeacherResource<MasterStudent[]>(
    "/teacher/students?classroom=" + encodeURIComponent(classroom),
  );
  const [query, setQuery] = useState(""),
    [draft, setDraft] = useState<MasterStudent | null>(null),
    [preview, setPreview] = useState<MasterStudent[]>([]),
    [updateExisting, setUpdateExisting] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const validation = validateStudentImport(
    preview,
    students.data ?? [],
    classroom,
    updateExisting,
  );
  async function action(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await action(async () => {
      await liveApi("/teacher/students", {
        students: [
          {
            ...draft,
            code: form.get("code"),
            name: form.get("name"),
            classroom,
            active: form.get("active") === "on" ? 1 : 0,
          },
        ],
      });
      setDraft(null);
      students.reload();
      setMessage("Data siswa diterima server.");
    });
  }
  return (
    <>
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="master-class">Kelas</Label>
            {classes.loading && !classes.data && (
              <TeacherModuleSkeleton variant="summary" label="Memuat kelas…" />
            )}
            <TeacherSelect
              id="master-class"
              value={classroom}
              onValueChange={(value) => {
                setClassroom(value);
                setPreview([]);
              }}
              options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.id }))}
            />
          </div>
          <Input
            aria-label="Cari siswa master"
            placeholder="Cari nama atau nomor"
            className="w-full sm:max-w-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            onClick={() =>
              setDraft({ code: "", name: "", classroom, active: 1 })
            }
          >
            Tambah siswa
          </Button>
          {identity.role === "admin" && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void action(async () => {
                  await liveApi("/teacher/classrooms", {
                    name: form.get("name"),
                  });
                  classes.reload();
                  setMessage("Kelas ditambahkan.");
                });
              }}
            >
              <Input
                name="name"
                aria-label="Nama kelas baru"
                placeholder="Kelas baru"
                required
                maxLength={80}
              />
              <Button variant="outline" type="submit" disabled={busy}>
                Tambah kelas
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
      {error || students.error || classes.error ? (
        <Alert variant="destructive">
          <AlertDescription>
            {error || students.error || classes.error}
            {students.error && (
              <TeacherResourceRetry
                onRetry={students.reload}
                loading={students.loading}
                label="Coba muat siswa lagi"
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
      {message && (
        <p role="status" className="text-sm text-forest">
          {message}
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Impor Excel siswa</h2>
          </CardTitle>
          <p className="text-sm text-muted">
            Pilih workbook .xlsx dengan kolom Nomor, Nama, dan Kelas (opsional).
            Maksimal 500 siswa, 2 MB. Data belum disimpan sebelum Anda
            mengonfirmasi pratinjau.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="file"
            accept=".xlsx"
            aria-label="Berkas Excel siswa"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void action(async () => {
                if (!file.name.toLowerCase().endsWith(".xlsx"))
                  throw new Error("Gunakan berkas .xlsx.");
                setPreview(
                  await readStudentWorkbook(
                    await file.arrayBuffer(),
                    classroom,
                  ),
                );
              });
            }}
          />
          {preview.length > 0 && (
            <>
              <Label>
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />{" "}
                Perbarui nama/status siswa yang nomornya sudah terdaftar
              </Label>
              <p className="text-sm">
                Pratinjau {preview.length} siswa;{" "}
                {validation.filter((v) => v.errors.length).length} baris perlu
                diperbaiki.
              </p>
              <div className="max-h-80 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nomor</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead>Validasi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {validation.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{r.student.code}</TableCell>
                        <TableCell className="whitespace-normal">
                          {r.student.name}
                        </TableCell>
                        <TableCell className="whitespace-normal text-danger">
                          {r.errors.join("; ") || "Siap diimpor"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <Button
                disabled={
                  busy ||
                  students.loading ||
                  validation.some((v) => v.errors.length > 0)
                }
                onClick={() =>
                  void action(async () => {
                    await liveApi("/teacher/students", {
                      students: preview,
                      updateExisting,
                    });
                    setPreview([]);
                    students.reload();
                    setMessage("Impor siswa diterima server.");
                  })
                }
              >
                Simpan {preview.length} siswa ke kelas {classroom}
              </Button>
              <Button variant="ghost" onClick={() => setPreview([])}>
                Batalkan pratinjau
              </Button>
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Daftar siswa {classroom}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {students.loading && !students.data ? (
            <TeacherModuleSkeleton variant="table" label="Memuat siswa…" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Tindakan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.data
                  ?.filter((s) =>
                    `${s.code} ${s.name}`
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.code}</TableCell>
                      <TableCell className="whitespace-normal">
                        {s.name}
                      </TableCell>
                      <TableCell>{s.active ? "Aktif" : "Nonaktif"}</TableCell>
                      <TableCell>
                        <Button variant="outline" onClick={() => setDraft(s)}>
                          Edit<span className="sr-only"> {s.name}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {draft && (
        <AppDialog
          title={draft.id ? "Edit siswa" : "Tambah siswa"}
          onClose={() => {
            if (!busy) setDraft(null);
          }}
        >
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="student-code">Nomor siswa</Label>
              <Input
                id="student-code"
                name="code"
                required
                pattern="[A-Za-z0-9-]{1,20}"
                defaultValue={draft.code}
                readOnly={!!draft.id}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-name">Nama siswa</Label>
              <Input
                id="student-name"
                name="name"
                required
                maxLength={100}
                defaultValue={draft.name}
              />
            </div>
            <Label>
              <input
                name="active"
                type="checkbox"
                defaultChecked={!!draft.active}
              />{" "}
              Siswa aktif
            </Label>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              Simpan siswa
            </Button>
          </form>
        </AppDialog>
      )}
    </>
  );
}
export function StudentMasterPage() {
  return (
    <TeacherModuleShell
      title="Peserta dan kelas"
      description="Kelola daftar siswa kelas dan gunakan kembali roster saat membuat sesi ujian."
    >
      <StudentMaster />
    </TeacherModuleShell>
  );
}
