import { test, expect } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import {
  readStudentWorkbook,
  validateStudentImport,
  buildResultsWorkbook,
  buildDetailedResultsWorkbook,
  buildStudentPdf,
} from "../../src/lib/teacher-files";
import type { SessionReport } from "../../src/lib/teacher-types";

const report: SessionReport = {
  session: {
    id: "report-test",
    code: "CONTOH01",
    title: "Laporan contoh – Asesmen kelas IV-A",
    classroom: "IV-A",
    subject: "Matematika",
    published: 0,
    run_no: 1,
  },
  questions: [
    {
      id: "q1",
      number: 1,
      type: "Uraian",
      prompt: "Jelaskan pengertian kerja sama dan berikan contoh.",
      options: [],
      maxScore: 10,
      media: [],
    },
  ],
  answerKey: {
    q1: { rubric: "Jawaban jelas, sesuai materi, dan disertai contoh." },
  },
  results: [
    {
      id: "p1",
      code: "01",
      name: "Siswa Contoh – Nilai nol",
      attempt_id: "a1",
      submitted_at: 1,
      automaticScore: 0,
      manualScore: 0,
      pending: 0,
      maxScore: 10,
      value: 0,
      answers: { q1: "“Belajar bersama” dan kerja kelompok.\n".repeat(70) },
      manual: { q1: { score: 0, note: "Jawaban perlu diperbaiki." } },
      history: [],
    },
    {
      id: "p2",
      code: "02",
      name: "Siswa Contoh Lengkap",
      attempt_id: "a2",
      submitted_at: 1,
      automaticScore: 0,
      manualScore: 10,
      pending: 0,
      maxScore: 10,
      value: 100,
      answers: { q1: "Contoh lengkap" },
      manual: { q1: { score: 10, note: "" } },
      history: [],
    },
    {
      id: "p3",
      code: "03",
      name: "Siswa Belum Dinilai",
      attempt_id: "a3",
      submitted_at: 1,
      automaticScore: 0,
      manualScore: 0,
      pending: 1,
      maxScore: 10,
      value: null,
      answers: {},
      manual: {},
      history: [],
    },
  ],
};

test("Excel siswa: nomor berawalan nol, pratinjau duplikat, formula dan ukuran ZIP", async () => {
  const wb = new ExcelJS.Workbook(),
    sheet = wb.addWorksheet("Siswa");
  sheet.addRows([
    ["Nomor", "Nama", "Kelas"],
    [1, "Siswa Contoh", "IV-A"],
    ["02", "Siswa Kedua", "IV-A"],
  ]);
  sheet.getCell("A2").numFmt = "00";
  const bytes = await wb.xlsx.writeBuffer(),
    buffer = new Uint8Array(bytes).buffer;
  const rows = await readStudentWorkbook(buffer, "IV-A");
  expect(rows[0].code).toBe("01");
  expect(rows[1].name).toBe("Siswa Kedua");
  expect(
    validateStudentImport([rows[0], rows[0]], [], "IV-A", false).every((r) =>
      r.errors.includes("Nomor duplikat dalam berkas"),
    ),
  ).toBe(true);
  expect(
    validateStudentImport(rows, [rows[0]], "IV-A", false)[0].errors,
  ).toContain("Nomor sudah terdaftar");
  expect(
    validateStudentImport(rows, [rows[0]], "IV-A", true)[0].errors,
  ).toEqual([]);
  sheet.getCell("B2").value = { formula: '"Nama"', result: "Nama" };
  await expect(
    readStudentWorkbook(
      new Uint8Array(await wb.xlsx.writeBuffer()).buffer,
      "IV-A",
    ),
  ).rejects.toThrow(/formula/);
  const bomb = buffer.slice(0),
    view = new DataView(bomb);
  for (let i = 0; i < view.byteLength - 46; i++)
    if (view.getUint32(i, true) === 0x02014b50) {
      view.setUint32(i + 24, 25000000, true);
      break;
    }
  await expect(readStudentWorkbook(bomb, "IV-A")).rejects.toThrow(
    /terlalu besar/,
  );
});

test("rekap Excel membedakan nol, nilai lengkap, dan belum dinilai", async () => {
  await mkdir(".local/module-verification", { recursive: true });
  const bytes = await buildResultsWorkbook(report);
  await writeFile(".local/module-verification/rekap-contoh.xlsx", bytes);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer as ArrayBuffer);
  const sheet = wb.getWorksheet("Rekap nilai")!;
  expect(sheet.columnCount).toBe(9);
  expect(sheet.getCell("A2").value).toBe("01");
  expect(sheet.getCell("G2").value).toBe(0);
  expect(sheet.getCell("G3").value).toBe(100);
  expect(sheet.getCell("G4").value).toBe(null);
  expect(sheet.getCell("H4").value).toBe(1);
});

test("Excel rekap lengkap mencantumkan jawaban, nomor soal, skor dan catatan", async () => {
  const bytes = await buildDetailedResultsWorkbook(report);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer as ArrayBuffer);
  const summary = wb.getWorksheet("Rekap nilai")!;
  expect(summary.getCell("J1").value).toBe("01");
  expect(summary.getCell("J2").value).toContain("Belajar bersama");
  const details = wb.getWorksheet("Jawaban per soal")!;
  expect(details.getCell("D1").value).toBe("No. Soal");
  expect(details.getCell("G1").value).toBe("Jawaban siswa");
  expect(details.getCell("D2").value).toBe(1);
  expect(details.getCell("G2").value).toContain("Belajar bersama");
  expect(details.getCell("I2").value).toBe(0);
  expect(details.getCell("K2").value).toBe("Jawaban perlu diperbaiki.");
  expect(details.getCell("G4").value).toBe("Kosong");
  expect(details.getCell("I4").value).toBeNull();
});

test("Excel lengkap membuat kolom jawaban dengan nomor soal berformat dua digit", async () => {
  const questions = Array.from({ length: 40 }, (_, index) => ({
    ...report.questions[0],
    id: `question-${index + 1}`,
    number: index + 1,
    ...(index === 0
      ? {
          type: "Pilihan ganda" as const,
          options: ["Opsi A", "Opsi B", "Opsi C", "Opsi D"],
          maxScore: 1,
        }
      : {}),
  }));
  const answers = Object.fromEntries(
    questions.map((question, index) => [
      question.id,
      index === 0 ? "1" : `Jawaban ${String(index + 1).padStart(2, "0")}`,
    ]),
  );
  const workbookReport: SessionReport = {
    ...report,
    questions,
    answerKey: Object.fromEntries(
      questions.map((question, index) => [
        question.id,
        index === 0
          ? { correctIndex: 1 }
          : { rubric: "Jawaban jelas." },
      ]),
    ),
    results: [{ ...report.results[0], answers }],
  };
  const bytes = await buildDetailedResultsWorkbook(workbookReport);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer as ArrayBuffer);
  const summary = wb.getWorksheet("Rekap nilai")!;
  expect(summary.getCell(1, 10).value).toBe("01");
  expect(summary.getCell(1, 49).value).toBe("40");
  expect(summary.getCell(2, 10).value).toBe("B");
  expect(summary.getCell(2, 11).value).toBe("Jawaban 02");
  expect(summary.getCell(2, 49).value).toBe("Jawaban 40");
  expect(summary.getColumn(10).width).toBe(8);
  expect(summary.getColumn(11).width).toBe(12);
  expect(summary.getColumn(11).alignment?.wrapText).toBe(true);
});

test("PDF A4 individual memuat Unicode, jawaban panjang, nilai nol dan halaman lanjutan", async () => {
  await mkdir(".local/module-verification", { recursive: true });
  const font = new Uint8Array(await readFile("public/fonts/NotoSans-Regular.ttf"));
  const bytes = await buildStudentPdf(report, report.results[0], font);
  await writeFile(".local/module-verification/hasil-contoh.pdf", bytes);
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  for (const p of pdf.getPages()) {
    expect(p.getWidth()).toBeCloseTo(595.28, 1);
    expect(p.getHeight()).toBeCloseTo(841.89, 1);
  }
  expect(pdf.getTitle()).toContain("01");
});
