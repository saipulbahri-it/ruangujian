"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import { TeacherLogin } from "./teacher-login";
import { Notice } from "../ui";
import type { MasterStudent, TeacherProfile } from "@/lib/teacher-types";
import { AppDialog as Modal } from "./app-dialog";
import { TeacherWorkspace, type Participant } from "./teacher-workspace";
import { GradePanel } from "./teacher-grading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { downloadFile, liveApi, LiveApiError } from "@/lib/live-api";
import type {
  LiveExam,
  LiveSession,
  TeacherAttempt,
  LiveQuestion,
} from "@/lib/live-types";

type Credentials = {
  id: string;
  code: string;
  credentials: { id: string; code: string; name: string; pin: string }[];
};
export function TeacherRoom() {
  const dialogReturn = useRef<HTMLElement | null>(null);
  const masterRequest = useRef(0);
  const masterExam = useRef<string | null>(null);
  const [identity, setIdentity] = useState<TeacherProfile | null>(null);
  const [useMaster, setUseMaster] = useState(false);
  const [masterRoster, setMasterRoster] = useState<MasterStudent[] | null>(
    null,
  );
  const [ready, setReady] = useState(false),
    [authorized, setAuthorized] = useState(false),
    [error, setError] = useState("");
  const [exams, setExams] = useState<LiveExam[]>([]),
    [sessions, setSessions] = useState<LiveSession[]>([]),
    [selected, setSelected] = useState("");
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
    setExams(e);
    const active = s.filter((s) => !s.archived);
    setSessions(active);
    setAuthorized(true);
    setSelected((current) =>
      active.some((s) => s.id === current) ? current : active[0]?.id || "",
    );
    setReady(true);
  }, []);
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      liveApi<LiveExam[]>("/teacher/exams"),
      liveApi<LiveSession[]>("/teacher/sessions"),
    ])
      .then(([e, s]) => {
        if (cancelled) return;
        setExams(e);
        const active = s.filter((s) => !s.archived);
        setSessions(active);
        setAuthorized(true);
        setSelected(active[0]?.id ?? "");
        setReady(true);
      })
      .catch((e) => {
        if (cancelled) return;
        if (!(e instanceof LiveApiError && e.status === 401))
          setError(
            e instanceof LiveApiError && e.code === "NETWORK_ERROR"
              ? "Belum terhubung. Periksa koneksi internet Anda, lalu coba lagi."
              : e.message,
          );
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const [rosterUpdatedAt, setRosterUpdatedAt] = useState<number | null>(null);
  const [rosterError, setRosterError] = useState("");
  useEffect(() => {
    if (!authorized) return;
    const controller = new AbortController();
    liveApi<TeacherProfile>("/teacher/me", undefined, controller.signal)
      .then((p) => {
        if (!controller.signal.aborted) setIdentity(p);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authorized]);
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
  const loadRoster = useCallback(async (id: string) => {
    const rows = await liveApi<Participant[]>(
      `/teacher/sessions/${id}/participants`,
    );
    setRoster({ id, rows });
    setRosterUpdatedAt(Date.now());
    setRosterError("");
  }, []);
  useEffect(() => {
    if (!authorized || !selected) return;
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
  }, [authorized, selected]);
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
      setError(e instanceof Error ? e.message : "Permintaan belum berhasil.");
    } finally {
      setBusy(false);
    }
  }
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !ready) return;
    const form = new FormData(event.currentTarget);
    await action(async () => {
      try {
        await liveApi("/teacher/login", {
          username: String(form.get("username") ?? "").trim() || undefined,
          password: form.get("password"),
        });
        await refresh();
      } catch (e) {
        if (e instanceof LiveApiError && e.code === "NETWORK_ERROR") {
          throw new Error(
            "Belum terhubung. Periksa koneksi internet Anda, lalu coba lagi.",
          );
        }
        throw e;
      }
    });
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
      setCredentials(result);
      setSelected(result.id);
      await refresh();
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
  if (!authorized) {
    return (
      <TeacherLogin
        ready={ready}
        busy={busy}
        error={error}
        onSubmit={login}
        onClearError={() => setError("")}
      />
    );
  }
  return (
    <>
      <TeacherWorkspace
        teacherName={identity?.name}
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
        onLogout={() =>
          action(async () => {
            await liveApi("/teacher/logout", {});
            setAuthorized(false);
            setSessions([]);
            setRoster(null);
            setGrading(null);
            setCredentials(null);
          })
        }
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
              <select
                id="live-exam"
                name="exam"
                className="field rounded-full border-control bg-input/20"
                onChange={(e) => {
                  if (useMaster) void action(() => loadMaster(e.target.value));
                }}
              >
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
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
        <Modal
          returnFocus={() => dialogReturn.current}
          title="Simpan kartu akses peserta"
          onClose={() => setCredentials(null)}
        >
          <p className="muted">
            Kode sesi <strong>{credentials.code}</strong>. PIN hanya ditampilkan
            saat dibuat. Simpan berkas ini dan bagikan setiap kartu hanya kepada
            peserta yang sesuai.
          </p>
          <div className="my-5 max-h-72 space-y-3 overflow-y-auto">
            {credentials.credentials.map((p) => (
              <div key={p.id} className="rounded-lg border border-control p-4">
                <p className="font-semibold">
                  {p.code} · {p.name}
                </p>
                <p className="mt-2">
                  PIN:{" "}
                  <strong className="tabular-nums tracking-widest">
                    {p.pin}
                  </strong>
                </p>
              </div>
            ))}
          </div>
          <Button
            className="w-full"
            onClick={() =>
              downloadFile(
                `kartu-akses-${credentials.code}.txt`,
                [
                  "Ruang Ujian",
                  `Kode sesi: ${credentials.code}`,
                  `Alamat: ${window.location.origin}`,
                  ...credentials.credentials.map(
                    (p) =>
                      `\nNomor peserta: ${p.code}\nNama: ${p.name}\nPIN: ${p.pin}`,
                  ),
                ].join("\n"),
              )
            }
          >
            Unduh kartu akses
          </Button>
        </Modal>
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
