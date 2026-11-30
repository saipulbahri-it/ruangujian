"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AppDialog } from "./app-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { downloadFile, liveApi } from "@/lib/live-api";
import { saveBytes } from "@/lib/teacher-files";
import { accessCardsText, validateAccessCards, type AccessCards } from "@/lib/access-cards";
import { buildExamLink, normalizeAppUrl } from "@/lib/exam-link";
import type { LiveSession } from "@/lib/live-types";

export function AccessCardsDialog({
  cards, onClose, initialAppUrl, returnFocus,
}: {
  cards: AccessCards;
  onClose: () => void;
  initialAppUrl?: string;
  returnFocus?: () => HTMLElement | null;
}) {
  const id = useId();
  const [appUrl, setAppUrl] = useState(() => initialAppUrl || window.location.origin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [preview, setPreview] = useState<{ url: string; source: string } | null>(null);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [printRequested, setPrintRequested] = useState(false);
  const printTrigger = useRef<HTMLButtonElement | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const previewUrl = useRef("");
  const pendingPrint = useRef(false);
  const job = useRef<AbortController | null>(null);
  const source = JSON.stringify([cards, appUrl]);
  const currentPreview = preview?.source === source ? preview : null;
  useEffect(() => () => {
    job.current?.abort();
    pendingPrint.current = false;
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = "";
  }, [source]);
  let urlError = "", qrLink = "";
  try { qrLink = buildExamLink(appUrl, cards.code); }
  catch (e) { urlError = (e as Error).message; }

  function printPreview() {
    try {
      const target = frame.current?.contentWindow;
      if (!target || !currentPreview) throw new Error("Pratinjau belum siap.");
      target.addEventListener("afterprint", () => printTrigger.current?.focus(), { once: true });
      target.focus();
      target.print();
      setPrintRequested(true);
    } catch {
      setError("Dialog cetak belum dapat dibuka di browser ini. Gunakan Unduh PDF siap cetak, lalu cetak dari pembaca PDF.");
    } finally {
      printTrigger.current?.focus();
    }
  }

  async function preparePdf(action: "print" | "preview" | "download") {
    if (busy || urlError) return;
    setError(""); setPrintRequested(false);
    if (action === "print" && currentPreview && previewLoaded) {
      printPreview();
      return;
    }
    setBusy(true); setReady(false);
    const controller = new AbortController();
    job.current?.abort();
    job.current = controller;
    try {
      const response = await fetch("/fonts/NotoSans-Regular.ttf", {
        signal: controller.signal, credentials: "omit", cache: "force-cache",
      });
      if (!response.ok) throw new Error("Font kartu belum dapat dimuat. Coba lagi atau simpan berkas teks dahulu.");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const { buildAccessCardsPdf } = await import("@/lib/access-cards-pdf");
      const pdf = await buildAccessCardsPdf(cards, appUrl, bytes);
      if (controller.signal.aborted) return;
      if (action === "download") {
        saveBytes(`kartu-akses-${cards.code}.pdf`, pdf, "application/pdf");
        setReady(true);
      } else {
        if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
        const url = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }));
        previewUrl.current = url;
        pendingPrint.current = action === "print";
        setPreviewLoaded(false);
        setPreview({ url, source });
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "PDF belum berhasil dibuat. Simpan berkas teks sebelum menutup.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <AppDialog title="Simpan kartu akses peserta" onClose={onClose} returnFocus={returnFocus}>
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Kode ujian <strong>{cards.code}</strong> · {cards.credentials.length} kartu.
          Cetak atau simpan PDF, lalu bagikan kartu hanya kepada peserta yang sesuai.
          Kartu dapat dibuka kembali dari panel sesi ini oleh guru berwenang.
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-url`}>URL aplikasi untuk QR</Label>
          <Input id={`${id}-url`} type="url" value={appUrl} disabled={busy}
            autoComplete="off" spellCheck={false}
            aria-invalid={!!urlError} aria-describedby={`${id}-url-help`}
            onChange={(event) => {
              setAppUrl(event.target.value); setReady(false); setError("");
              setPreview(null); setPreviewLoaded(false); setPrintRequested(false);
            }} />
          <p id={`${id}-url-help`} className="break-words text-sm text-muted-foreground">
            {urlError || "Gunakan alamat yang bisa dibuka di ponsel peserta. QR mengisi kode ujian saja, bukan nomor atau PIN."}
          </p>
          {qrLink && <p className="break-all text-xs text-muted-foreground">Isi QR: {qrLink}</p>}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          PDF A4 berisi 6 kartu per halaman dengan garis potong. Cetak ukuran asli
          (100%), satu sisi, lalu gunting. QR tetap jelas pada cetak hitam-putih.
        </p>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {ready && <p role="status" className="text-sm">PDF siap. Buka hasil unduhan untuk mencetak. Simpan berkas ini secara pribadi.</p>}
        {printRequested && <p role="status" className="text-sm">Perintah cetak sudah diminta ke browser. Pilih printer dan kertas A4. Ini belum memastikan kertas sudah tercetak.</p>}
        <div className="flex flex-wrap gap-3">
          <Button ref={printTrigger} disabled={busy || !!urlError || !cards.credentials.length} onClick={() => void preparePdf("print")}>
            {busy ? "Menyiapkan kartu…" : "Cetak kartu"}
          </Button>
          <Button variant="outline" disabled={busy || !!urlError || !cards.credentials.length} onClick={() => void preparePdf("preview")}>Pratinjau kartu</Button>
          <Button variant="outline" disabled={busy || !!urlError || !cards.credentials.length} onClick={() => void preparePdf("download")}>Unduh PDF siap cetak</Button>
          <Button variant="outline" disabled={busy} onClick={() => {
            try {
              let url = appUrl;
              try { url = normalizeAppUrl(appUrl); } catch { /* Preserve a text backup even before the public URL is known. */ }
              downloadFile(`kartu-akses-${cards.code}.txt`, accessCardsText(cards, url));
              setError("");
            } catch (e) { setError((e as Error).message); }
          }}>Simpan berkas teks</Button>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Jika dialog cetak tidak muncul atau ponsel tidak mendukung pratinjau PDF,
          pilih Unduh PDF siap cetak dan cetak dari berkas tersebut.
        </p>
        {currentPreview && <section className="flex flex-col gap-2" aria-label="Pratinjau cetak kartu">
          <h2 className="font-semibold">Pratinjau A4</h2>
          <iframe key={currentPreview.url} ref={frame} title="Pratinjau PDF kartu akses"
            src={currentPreview.url} width="595" height="420"
            className="h-[420px] w-full rounded-lg border bg-white"
            onLoad={() => {
              if (previewUrl.current !== currentPreview.url) return;
              setPreviewLoaded(true);
              if (pendingPrint.current) {
                pendingPrint.current = false;
                printPreview();
              }
            }} />
        </section>}
        <div className="flex max-h-64 flex-col gap-3 overflow-y-auto" aria-label="Daftar kartu peserta">
          {cards.credentials.map((person) => (
            <Card key={person.id}>
              <CardContent className="flex flex-col gap-2 py-3">
                <p className="break-words font-semibold">{person.code} · {person.name}</p>
                <p className="font-semibold tabular-nums tracking-widest">PIN {person.pin}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Berkas berisi PIN. Jangan unggah atau kirim ke grup. Jika PIN lama sudah
          diganti, kartu lama tidak berlaku. Membuat PDF tidak mengganti PIN atau membuka sesi.
        </p>
      </div>
    </AppDialog>
  );
}

export function SessionAccessCardsButton({
  session,
}: {
  session: Pick<LiveSession, "id" | "code" | "title" | "classroom">;
}) {
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<AccessCards | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => {
    ++generation.current;
    request.current?.abort();
  }, []);
  async function load() {
    if (busy) return;
    const current = ++generation.current;
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setOpen(true); setBusy(true); setError(""); setCards(null);
    try {
      const result = await liveApi<AccessCards>(
        `/teacher/sessions/${encodeURIComponent(session.id)}/access-cards`,
        undefined, controller.signal,
      );
      if (current !== generation.current) return;
      if (result.id !== session.id || result.code !== session.code)
        throw new Error("Kartu yang diterima tidak sesuai dengan sesi terpilih. Tutup dan pilih sesi kembali.");
      setCards(validateAccessCards(result));
    } catch (e) {
      if (current === generation.current) setError((e as Error).message);
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  function close() {
    ++generation.current;
    request.current?.abort();
    setOpen(false);
    setCards(null);
    setBusy(false);
    setError("");
  }
  return (
    <>
      <Button ref={trigger} variant="outline" aria-label={`Cetak kartu akses sesi ${session.code}`}
        disabled={busy} onClick={() => void load()}>
        Cetak kartu akses
      </Button>
      {open && !cards && <AppDialog title={`Cetak kartu sesi ${session.code}`} onClose={close}
        returnFocus={() => trigger.current}>
        <div className="flex flex-col gap-4">
          <p className="font-medium">{session.title} · {session.classroom}</p>
          {busy && <p role="status" className="text-sm">Mengambil kartu sesi ini…</p>}
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          {error && <Button variant="outline" disabled={busy} onClick={() => void load()}>Coba ambil kartu lagi</Button>}
        </div>
      </AppDialog>}
      {open && cards && <AccessCardsDialog cards={cards}
        onClose={close} returnFocus={() => trigger.current} />}
    </>
  );
}
