import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { accessCardsText, parseAccessCardsText, validateAccessCards, type AccessCards } from "../../src/lib/access-cards";
import { buildExamLink, normalizeAppUrl, sessionCodeFromSearch } from "../../src/lib/exam-link";
import { accessCardLayout, buildAccessCardsPdf } from "../../src/lib/access-cards-pdf";

const appUrl = "https://ujian.example/";
const fixture = (count = 1): AccessCards => ({
  id: "test-only", code: "CONTOH01", classroom: "IV-A", title: "Ujian contoh sintetis",
  credentials: Array.from({ length: count }, (_, i) => ({
    id: `test-${i}`, code: String(i + 1).padStart(2, "0"),
    name: `Peserta Contoh ${i + 1}`, pin: String(123000 + i),
  })),
});

test("QR URL contains only the session, never participant identity or PIN", () => {
  const link = new URL(buildExamLink(appUrl, " contoh01 "));
  assert.equal(link.origin, "https://ujian.example");
  assert.equal(link.pathname, "/");
  assert.deepEqual([...link.searchParams], [["sesi", "CONTOH01"]]);
  assert.equal(link.hash, "");
});

test("public application URL is normalized and unsafe/ambiguous targets rejected", () => {
  assert.equal(normalizeAppUrl(" https://ujian.example "), appUrl);
  for (const input of [
    "javascript:alert(1)", "http://ujian.example", "https://localhost",
    "https://127.0.0.1", "https://[::1]", "https://user:secret@ujian.example",
    "https://ujian.example/guru", "https://ujian.example/?pin=123456",
    "https://ujian.example/#pin", "not a URL",
  ]) assert.throws(() => normalizeAppUrl(input));
});

test("QR prefill rejects malformed or repeated codes and allows leading zeros", () => {
  assert.equal(sessionCodeFromSearch(new URLSearchParams("sesi=00ab12cd")), "00AB12CD");
  for (const query of ["", "sesi=", "sesi=A&sesi=B", "sesi=%3Cscript%3E", `sesi=${"A".repeat(41)}`])
    assert.equal(sessionCodeFromSearch(new URLSearchParams(query)), "");
  assert.throws(() => buildExamLink(appUrl, "not/a/session"));
});

test("legacy text formats import without changing PINs or losing leading zeros", () => {
  for (const label of ["Nomor", "Nomor peserta"]) {
    const parsed = parseAccessCardsText(`\uFEFFRuang Ujian\r\nAlamat: ${appUrl}\r\nKode sesi: CONTOH01\r\n\r\n${label}: 001\r\nNama: Peserta Contoh Élise\r\nPIN: 001234\r\n`);
    assert.equal(parsed.cards.credentials[0].code, "001");
    assert.equal(parsed.cards.credentials[0].pin, "001234");
    assert.equal(parsed.cards.credentials[0].name, "Peserta Contoh Élise");
    assert.equal(parsed.appUrl, appUrl);
  }
});

test("text backup round trips all participants and optional metadata", () => {
  const cards = fixture(31);
  const parsed = parseAccessCardsText(accessCardsText(cards, appUrl));
  assert.equal(parsed.cards.code, cards.code);
  assert.equal(parsed.cards.title, cards.title);
  assert.equal(parsed.cards.classroom, cards.classroom);
  assert.deepEqual(parsed.cards.credentials.map(({ code, name, pin }) => ({ code, name, pin })),
    cards.credentials.map(({ code, name, pin }) => ({ code, name, pin })));
});

test("incomplete, oversized, duplicated and malformed credentials are refused", () => {
  const prefix = "Ruang Ujian\nKode sesi: CONTOH01\n";
  for (const input of [
    prefix, `${prefix}Nomor: 01\nNama: Contoh\n`,
    `${prefix}Nomor: 01\nNama: Contoh\nPIN: 12345\n`,
    `${prefix}Nama: Contoh\nPIN: 123456\n`,
    `${prefix}Nomor: 01\nNama: Contoh\nPIN: 123456\nNomor: 01\nNama: Duplikat\nPIN: 654321`,
    `${prefix}Kode sesi: LAIN\nNomor: 01\nNama: Contoh\nPIN: 123456`,
    "x".repeat(256001),
  ]) assert.throws(() => parseAccessCardsText(input));
  assert.throws(() => validateAccessCards(fixture(0)));
  assert.throws(() => validateAccessCards(fixture(101)));
});

test("A4 PDFs paginate 1, 6, 7, 31 and 100 cards without splitting a card", async () => {
  const font = new Uint8Array(await readFile("public/fonts/NotoSans-Regular.ttf"));
  for (const count of [1, 6, 7, 31, 100]) {
    const cards = fixture(count);
    cards.credentials[0].name = "Peserta Contoh Élise d’Ávila untuk uji nama panjang tanpa pemotongan informasi";
    const bytes = await buildAccessCardsPdf(cards, appUrl, font);
    assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
    const doc = await PDFDocument.load(bytes);
    assert.equal(doc.getPageCount(), Math.ceil(count / 6));
    for (const page of doc.getPages()) {
      assert.equal(page.getWidth(), accessCardLayout.pageWidth);
      assert.equal(page.getHeight(), accessCardLayout.pageHeight);
    }
  }
  const lastBottom = accessCardLayout.pageHeight - accessCardLayout.top -
    3 * accessCardLayout.height - 2 * accessCardLayout.gap;
  assert.ok(lastBottom >= accessCardLayout.margin - 0.01);
  assert.equal(accessCardLayout.quietModules, 4);
});
