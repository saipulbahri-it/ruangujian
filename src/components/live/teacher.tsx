"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import { useTeacherAuth } from "./teacher-auth";
import { TeacherModuleSkeleton } from "./teacher-skeleton";
import { TeacherModuleShell } from "./teacher-module-shell";
import { TeacherSelect } from "./teacher-select";
import { useTeacherSessionSelection } from "./teacher-session-route";
import { Notice } from "../ui";
import type { MasterStudent } from "@/lib/teacher-types";
import { AppDialog as Modal } from "./app-dialog";
import { TeacherWorkspace, type Participant } from "./teacher-workspace";
import { GradePanel } from "./teacher-grading";
import { AccessCardsDialog } from "./access-cards-dialog";
import type { AccessCards as Credentials } from "@/lib/access-cards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { downloadFile, liveApi as requestApi } from "@/lib/live-api";
import { requestAbort } from "@/lib/request-abort";
import type {
  LiveExam,
  LiveSession,
  TeacherAttempt,
  LiveQuestion,
} from "@/lib/live-types";

export function TeacherRoom() {
  const { profile: identity, logout } = useTeacherAuth();
  const mounted = useRef(true);
  const requestController = useRef(new AbortController());
  const liveApi = useCallback(
    <T,>(
      path: string,
      data?: unknown,
      signal?: AbortSignal,
      method?: "GET" | "POST" | "DELETE",
    ) => {
      const pending = requestAbort([signal, requestController.current.signal]);
      return requestApi<T>(path, data, pending.signal, method)
        .finally(pending.dispose);
    },
    [],
  );
  const dialogReturn = useRef<HTMLElement | null>(null);
  const masterRequest = useRef(0);
  const masterExam = useRef<string | null>(null);
  const [useMaster, setUseMaster] = useState(false);
  const [masterRoster, setMasterRoster] = useState<MasterStudent[] | null>(
    null,
  );
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [error, setError] = useState("");
  const [exams, setExams] = useState<LiveExam[]>([]),
    [sessions, setSessions] = useState<LiveSession[]>([]);
  const { selected, setSession: setSelected } = useTeacherSessionSelection(
    loading || loadError ? undefined : sessions,
  );
  const [roster, setRoster] = useState<{
      id: string;
      rows: Participant[];
    } | null>(null),
    [busy, setBusy] = useState(false),
    [showCreate, setShowCreate] = useState(false),
    [credentials, setCredentials] = useState<Credentials | null>(null),
    [grading, setGrading] = useState<TeacherAttempt | null>(null);
  const [review, setReview] = useState<{
    title: string;
    questions: LiveQuestion[];
    answerKey: TeacherAttempt["answerKey"];
  } | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
    confirmLabel?: string;
    danger?: boolean;
  } | null>(null);
  const refresh = useCallback(async () => {
    const [e, s] = await Promise.all([
      liveApi<LiveExam[]>("/teacher/exams"),
      liveApi<LiveSession[]>("/teacher/sessions"),
    ]);
    if (!mounted.current) return;
    setExams(e);
    const active = s.filter((s) => !s.archived);
    setSessions(active);
  }, [liveApi]);
  const loadInitial = useCallback(async () => {
    const signal = requestController.current.signal;
    try {
      await refresh();
    } catch (e) {
      if (mounted.current && !signal.aborted)
        setLoadError((e as Error).message);
    } finally {
      if (mounted.current && !signal.aborted) setLoading(false);
    }
  }, [refresh]);
  useEffect(() => {
    mounted.current = true;
    requestController.current = new AbortController();
    const controller = requestController.current;
    void loadInitial();
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [loadInitial]);
  const [rosterUpdatedAt, setRosterUpdatedAt] = useState<number | null>(null);
  const [rosterError, setRosterError] = useState("");
  async function loadMaster(examId: string) {
    const request = ++masterRequest.current;
    masterExam.current = null;
    setMasterRoster(null);
    const exam = exams.find((e) => e.id === examId);
    if (!exam) throw new Error("Pilih paket soal terlebih dahulu.");
    const rows = await liveApi<MasterStudent[]>(
      "/teacher/students?classroom=" + encodeURIComponent(exam.classroom),
    );
    if (masterRequest.current === request) {
      masterExam.current = examId;
      setMasterRoster(rows.filter((s) => s.active));
    }
  }
  const loadRoster = useCallback(
    async (id: string) => {
      const rows = await liveApi<Participant[]>(
        `/teacher/sessions/${id}/participants`,
      );
      setRoster({ id, rows });
      setRosterUpdatedAt(Date.now());
      setRosterError("");
    },
    [liveApi],
  );
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    const load = () =>
      liveApi<Participant[]>(`/teacher/sessions/${selected}/participants`)
        .then((rows) => {
          if (!cancelled) {
            setRoster({ id: selected, rows });
            setRosterUpdatedAt(Date.now());
            setRosterError("");
          }
        })
        .catch((e) => {
          if (!cancelled) setRosterError(e.message);
        });
    void load();
    const timer = setInterval(() => {
      void load();
    }, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [selected, liveApi]);
  async function action(work: () => Promise<void>) {
    const focused = document.activeElement as HTMLElement | null;
    if (
      focused &&
      focused !== document.body &&
      !focused.closest('[role="dialog"]')
    )
      dialogReturn.current = focused;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      if (mounted.current)
        setError(e instanceof Error ? e.message : "Permintaan belum berhasil.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action(async () => {
      if (
        useMaster &&
        (masterExam.current !== form.get("exam") ||
          !masterRoster?.length ||
          masterRoster.length > 100)
      )
        throw new Error(
          "Roster belum siap atau jumlah siswa di luar batas 1–100 peserta per sesi.",
        );
      const lines = String(form.get("participants"))
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const participants = useMaster
        ? (masterRoster ?? []).map((s) => ({
            code: s.code,
            name: s.name,
            studentId: s.id,
          }))
        : lines.map((line) => {
            const at = line.indexOf("|");
            if (at < 1)
              throw new Error("Gunakan format nomor|nama pada setiap baris.");
            return {
              code: line.slice(0, at).trim(),
              name: line.slice(at + 1).trim(),
            };
          });
      const result = await liveApi<Credentials>("/teacher/sessions", {
        examId: form.get("exam"),
        duration: Number(form.get("duration")),
        participants,
      });
      setShowCreate(false);
      const exam = exams.find((item) => item.id === form.get("exam"));
      setCredentials({ ...result, title: exam?.title, classroom: exam?.classroom });
      await refresh();
      setSelected(result.id);
    });
  }
  const selectedSession = sessions.find((s) => s.id === selected);
  async function changeStatus(status: "open" | "closed") {
    await liveApi(`/teacher/sessions/${selected}/status`, { status });
    await refresh();
    await loadRoster(selected);
  }
  async function inspect(id: string) {
    await action(async () =>
      setGrading(await liveApi<TeacherAttempt>(`/teacher/attempts/${id}`)),
    );
  }
  async function exportAnswers() {
    await action(async () => {
      const result = await liveApi(`/teacher/sessions/${selected}/export`);
      downloadFile(
        `jawaban-${selected}.json`,
        JSON.stringify(result, null, 2),
        "application/json",
      );
    });
  }
  async function deleteSession() {
    await action(async () => {
      await liveApi(
        `/teacher/sessions/${selected}/delete`,
        undefined,
        undefined,
        "DELETE",
      );
      setSessions((current) => current.filter((s) => s.id !== selected));
      setSelected("");
      setRoster(null);
      await refresh();
    });
  }
  if (loading || loadError)
    return (
      <TeacherModuleShell
        title="Monitoring"
        description="Kelola sesi ujian dan pantau peserta kelas."
      >
        {loading ? (
          <TeacherModuleSkeleton />
        ) : (
          <div className="space-y-4">
            <p role="alert">{loadError}</p>
            <Button
              onClick={() => {
                setLoading(true);
                setLoadError("");
                void loadInitial();
              }}
            >
              Coba muat data lagi
            </Button>
          </div>
        )}
      </TeacherModuleShell>
    );
  return (
    <>
      <TeacherWorkspace
        teacherName={identity.name}
        exams={exams}
        sessions={sessions}
        selected={selected}
        onSelect={setSelected}
        roster={roster}
        updatedAt={rosterUpdatedAt}
        rosterError={rosterError}
        error={error}
        busy={busy}
        onCreate={() => {
          dialogReturn.current = document.activeElement as HTMLElement;
          ++masterRequest.current;
          masterExam.current = null;
          setUseMaster(false);
          setMasterRoster(null);
          setShowCreate(true);
        }}
        onRefresh={() =>
          action(async () => {
            await refresh();
            if (selected) await loadRoster(selected);
          })
        }
        onLogout={() => void logout()}
        onInspect={inspect}
        onResetPin={(p) =>
          setConfirm({
            title: `Ganti PIN peserta ${p.code}?`,
            description:
              "PIN lama dan sesi masuk lama akan dicabut. Jawaban yang sudah tersimpan tidak dihapus. Simpan PIN pengganti setelah dibuat.",
            action: async () => {
              const result = await liveApi<{ pin: string }>(
                `/teacher/participants/${p.id}/reset-pin`,
                {},
              );
              setCredentials({
                id: selected,
                code: selectedSession!.code,
                title: selectedSession!.title,
                classroom: selectedSession!.classroom,
                credentials: [
                  { id: p.id, code: p.code, name: p.name, pin: result.pin },
                ],
              });
            },
          })
        }
        onReview={(id) =>
          action(async () => setReview(await liveApi(`/teacher/exams/${id}`)))
        }
        actions={
          selectedSession ? (
            <>
              {selectedSession.status === "draft" && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    setConfirm({
                      title: "Buka sesi ujian?",
                      description:
                        "Peserta dengan kode dan PIN yang sah akan dapat mulai mengerjakan. Timer dimulai saat setiap peserta menekan Mulai ujian.",
                      action: () => changeStatus("open"),
                    })
                  }
                >
                  Buka sesi
                </Button>
              )}
              {selectedSession.status === "open" && (
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() =>
                    setConfirm({
                      title: "Tutup sesi ujian?",
                      description:
                        "Server akan menolak jawaban baru dan pengumpulan biasa. Jawaban yang sudah diterima tetap tersedia. Sesi tertutup tidak dibuka ulang.",
                      action: () => changeStatus("closed"),
                    })
                  }
                >
                  Tutup sesi
                </Button>
              )}
              <Button variant="outline" disabled={busy} onClick={exportAnswers}>
                Unduh jawaban JSON
              </Button>
              <Button
                variant="outline"
                disabled={busy || selectedSession.status !== "closed"}
                onClick={() =>
                  setConfirm({
                    title: selectedSession.published
                      ? "Tarik publikasi hasil?"
                      : "Terbitkan hasil?",
                    description: selectedSession.published
                      ? "Peserta sementara tidak dapat melihat nilai. Hasil dapat diperbaiki dan diterbitkan ulang."
                      : "Semua percobaan harus selesai dan seluruh jawaban tertulis sudah dinilai. Nilai akan tersedia bagi peserta setelah diterbitkan.",
                    action: async () => {
                      await liveApi(
                        `/teacher/sessions/${selected}/${selectedSession.published ? "unpublish" : "publish"}`,
                        {},
                      );
                      await refresh();
                    },
                  })
                }
              >
                {selectedSession.published ? "Tarik hasil" : "Terbitkan hasil"}
              </Button>
              {selectedSession.status !== "open" &&
                !selectedSession.published && (
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onClick={() =>
                      setConfirm({
                        title: "Hapus sesi ujian?",
                        description:
                          "Peserta, PIN, jawaban, dan kartu akses sesi ini akan dihapus permanen. Kode sesi tidak dapat dipakai lagi.",
                        confirmLabel: "Hapus permanen",
                        danger: true,
                        action: deleteSession,
                      })
                    }
                  >
                    Hapus sesi
                  </Button>
                )}
            </>
          ) : null
        }
      />
      {showCreate && (
        <Modal
          returnFocus={() => dialogReturn.current}
          title="Buat sesi ujian"
          onClose={() => !busy && setShowCreate(false)}
        >
          <form onSubmit={create} className="space-y-5">
            <div>
              <Label className="label" htmlFor="live-exam">
                Paket soal
              </Label>
              <TeacherSelect
                id="live-exam"
                name="exam"
                required
                onValueChange={(value) => {
                  if (useMaster) void action(() => loadMaster(value));
                }}
                options={exams.map((e) => ({ value: e.id, label: e.title }))}
              />
            </div>
            <div>
              <Label className="label" htmlFor="live-duration">
                Durasi per peserta (menit)
              </Label>
              <Input
                id="live-duration"
                name="duration"
                type="number"
                min={5}
                max={180}
                defaultValue={90}
                required
                className="min-h-12"
              />
            </div>
            <div className="space-y-3">
              <Label>
                <input
                  type="checkbox"
                  checked={useMaster}
                  onChange={(e) => {
                    setUseMaster(e.target.checked);
                    if (e.target.checked) {
                      const form = e.currentTarget.form!;
                      void action(() =>
                        loadMaster(String(new FormData(form).get("exam"))),
                      );
                    }
                  }}
                />{" "}
                Gunakan roster master kelas paket ini
              </Label>
              {useMaster && (
                <p className="text-sm text-muted">
                  {masterRoster
                    ? `${masterRoster.length} siswa aktif siap digunakan. Nama dan nomor disalin sebagai snapshot sesi.`
                    : "Memuat roster…"}
                </p>
              )}
            </div>
            <div>
              <Label className="label" htmlFor="live-participants">
                Daftar peserta
              </Label>
              <p id="roster-help" className="muted mb-2">
                Satu peserta per baris: nomor|nama. Gunakan nomor yang sama
                seperti pada kartu akses. Maksimal 100 peserta.
              </p>
              <Textarea
                id="live-participants"
                name="participants"
                aria-describedby="roster-help"
                className="min-h-40"
                required={!useMaster}
                disabled={useMaster}
                maxLength={15000}
                placeholder={"01|Nama peserta pertama\n02|Nama peserta kedua"}
              />
            </div>
            {error && <Notice>{error}</Notice>}
            <p className="muted">
              PIN berbeda dibuat otomatis. Sesi belum dibuka setelah dibuat.
            </p>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Membuat sesi dan PIN…" : "Buat sesi dan kartu akses"}
            </Button>
          </form>
        </Modal>
      )}
      {credentials && (
        <AccessCardsDialog
          returnFocus={() => dialogReturn.current}
          cards={credentials}
          onClose={() => setCredentials(null)}
        />
      )}
      {confirm && (
        <Modal
          returnFocus={() => dialogReturn.current}
          title={confirm.title}
          onClose={() => !busy && setConfirm(null)}
        >
          <p className="muted">{confirm.description}</p>
          {error && <Notice>{error}</Notice>}
          <div className="mt-6 flex justify-end gap-3">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Batal
            </Button>
            <Button
              variant={confirm.danger ? "destructive" : "default"}
              disabled={busy}
              onClick={() =>
                action(async () => {
                  await confirm.action();
                  setConfirm(null);
                })
              }
            >
              {confirm.danger
                ? busy
                  ? "Menghapus…"
                  : (confirm.confirmLabel ?? "Hapus permanen")
                : busy
                  ? "Memproses…"
                  : "Lanjutkan"}
            </Button>
          </div>
        </Modal>
      )}
      {grading && (
        <GradePanel
          returnFocus={() => dialogReturn.current}
          key={grading.id}
          data={grading}
          published={!!selectedSession?.published}
          onReload={() => liveApi(`/teacher/attempts/${grading.id}`)}
          onAcceptLatest={setGrading}
          onClose={() => setGrading(null)}
          onSave={async (manual) => {
            await liveApi(`/teacher/attempts/${grading.id}/grade`, {
              gradeRevision: grading.gradeRevision,
              manual,
            });
            setGrading(await liveApi(`/teacher/attempts/${grading.id}`));
            await refresh();
          }}
          onFinalize={async () => {
            await liveApi(`/teacher/attempts/${grading.id}/finalize`, {});
            setGrading(await liveApi(`/teacher/attempts/${grading.id}`));
            await loadRoster(selected);
          }}
        />
      )}
      {review && (
        <Modal
          returnFocus={() => dialogReturn.current}
          title="Tinjauan paket soal guru"
          onClose={() => setReview(null)}
        >
          <p className="muted mb-5">
            {review.title}. Kunci dan rubrik berikut hanya tersedia melalui
            akses guru.
          </p>
          <div className="space-y-6">
            {review.questions.map((q) => (
              <article key={q.id} className="border-t border-line pt-4">
                <h3 className="font-semibold leading-relaxed">
                  {q.number}. {q.prompt}
                </h3>
                {q.media.map((m) => (
                  <Image
                    key={m.id}
                    src={`/api/media/${m.id}`}
                    alt={m.alt}
                    width={720}
                    height={480}
                    className="my-3 h-auto max-h-64 w-auto max-w-full rounded-lg"
                  />
                ))}
                <ol className="mt-2 list-inside list-[upper-alpha] text-sm">
                  {q.options.map((o, i) => (
                    <li key={i} className="py-1">
                      {o}
                    </li>
                  ))}
                </ol>
                <p className="mt-3 whitespace-pre-wrap rounded-lg bg-paper p-3 text-sm">
                  {q.type === "Pilihan ganda"
                    ? `Kunci: ${String.fromCharCode(65 + (review.answerKey[q.id].correctIndex ?? 0))}`
                    : `Rubrik: ${review.answerKey[q.id].rubric}`}
                </p>
              </article>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
