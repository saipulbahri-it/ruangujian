import type { MasterStudent, SessionReport, ResultRow } from "./teacher-types";
import type { LiveQuestion } from "./live-types";

function validateZip(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let end = -1;
  for (
    let i = view.byteLength - 22;
    i >= Math.max(0, view.byteLength - 65558);
    i--
  )
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) throw new Error("Berkas bukan workbook XLSX yang valid.");
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true),
    total = 0;
  if (count > 5000) throw new Error("Struktur workbook terlalu besar.");
  for (let i = 0; i < count; i++) {
    if (
      offset + 46 > view.byteLength ||
      view.getUint32(offset, true) !== 0x02014b50
    )
      throw new Error("Struktur workbook rusak.");
    if (view.getUint16(offset + 8, true) & 1)
      throw new Error("Workbook berkunci tidak didukung.");
    total += view.getUint32(offset + 24, true);
    if (total > 20000000)
      throw new Error(
        "Isi workbook terlalu besar setelah dibuka (maksimal 20 MB).",
      );
    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }
}
export async function readStudentWorkbook(
  buffer: ArrayBuffer,
  defaultClass: string,
): Promise<MasterStudent[]> {
  if (buffer.byteLength > 2000000)
    throw new Error("Berkas Excel maksimal 2 MB.");
  validateZip(buffer);
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw new Error(
      "Berkas Excel tidak dapat dibaca. Gunakan berkas .xlsx yang valid.",
    );
  }
  const sheet = wb.worksheets[0];
  if (!sheet) throw new Error("Workbook tidak berisi lembar kerja.");
  if (sheet.rowCount > 510) throw new Error("Maksimal 500 siswa per impor.");
  let header = 0,
    codeColumn = 0,
    nameColumn = 0,
    classColumn = 0;
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  for (let row = 1; row <= Math.min(10, sheet.rowCount); row++) {
    sheet.getRow(row).eachCell((cell, column) => {
      const text = normalize(cell.text);
      if (
        ["no", "nomor", "noabsen", "nomorabsen", "kode", "code"].includes(text)
      )
        codeColumn = column;
      if (["nama", "namasiswa", "namapesertadidik", "name"].includes(text))
        nameColumn = column;
      if (["kelas", "classroom"].includes(text)) classColumn = column;
    });
    if (codeColumn && nameColumn) {
      header = row;
      break;
    }
    codeColumn = 0;
    nameColumn = 0;
    classColumn = 0;
  }
  if (!header)
    throw new Error(
      "Header wajib memuat Nomor dan Nama. Kolom Kelas opsional.",
    );
  const students: MasterStudent[] = [];
  for (let r = header + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const cells = [
      row.getCell(codeColumn),
      row.getCell(nameColumn),
      ...(classColumn ? [row.getCell(classColumn)] : []),
    ];
    if (cells.some((c) => c.type === ExcelJS.ValueType.Formula))
      throw new Error(
        `Baris ${r} memakai formula. Ubah menjadi nilai sebelum mengimpor.`,
      );
    const codeCell = row.getCell(codeColumn);
    let code = codeCell.text.trim();
    if (typeof codeCell.value === "number" && /^0+$/.test(codeCell.numFmt))
      code = String(codeCell.value).padStart(codeCell.numFmt.length, "0");
    const name = row.getCell(nameColumn).text.trim();
    if (!code && !name) continue;
    students.push({
      code,
      name,
      classroom: classColumn
        ? row.getCell(classColumn).text.trim() || defaultClass
        : defaultClass,
      active: 1,
    });
  }
  if (!students.length) throw new Error("Tidak ada siswa yang dapat diimpor.");
  return students;
}
export function validateStudentImport(
  rows: MasterStudent[],
  existing: MasterStudent[],
  classroom: string,
  updateExisting: boolean,
) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.code, (counts.get(r.code) ?? 0) + 1);
  return rows.map((row, index) => ({
    row: index + 1,
    student: row,
    errors: [
      ...(!/^[A-Za-z0-9-]{1,20}$/.test(row.code) ? ["Nomor tidak valid"] : []),
      ...(!row.name.trim() || row.name.length > 100
        ? ["Nama wajib diisi, maksimal 100 karakter"]
        : []),
      ...(row.classroom !== classroom
        ? ["Kelas berbeda dari kelas yang dipilih"]
        : []),
      ...((counts.get(row.code) ?? 0) > 1
        ? ["Nomor duplikat dalam berkas"]
        : []),
      ...(!updateExisting && existing.some((s) => s.code === row.code)
        ? ["Nomor sudah terdaftar"]
        : []),
    ],
  }));
}
export function saveBytes(filename: string, bytes: Uint8Array, mime: string) {
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: mime }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function buildResultsWorkbook(report: SessionReport) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Ruang Ujian";
  addResultsOverview(wb, report);
  const meta = wb.addWorksheet("Informasi");
  meta.addRows([
    ["Ruang Ujian", report.session.title],
    ["Kelas", report.session.classroom],
    ["Kode sesi", report.session.code],
    ["Publikasi", report.session.published ? "Sudah terbit" : "Belum terbit"],
    ["Catatan", "Nilai kosong berarti belum tersedia; nol adalah nilai sah."],
  ]);
  meta.columns = [{ width: 20 }, { width: 80 }];
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
function addResultsOverview(
  wb: import("exceljs").Workbook,
  report: SessionReport,
  includeQuestionAnswers = false,
) {
  const sheet = wb.addWorksheet("Rekap nilai");
  const summaryColumns = [
    { header: "Nomor", key: "code", width: 12 },
    { header: "Nama", key: "name", width: 32 },
    { header: "Status", key: "status", width: 24 },
    { header: "Skor PG", key: "pg", width: 14 },
    { header: "Skor manual", key: "manual", width: 16 },
    { header: "Skor maksimum", key: "maximum", width: 18 },
    { header: "Nilai 0–100", key: "value", width: 16 },
    { header: "Belum dinilai", key: "pending", width: 16 },
    { header: "Percobaan ke", key: "run", width: 16 },
  ];
  const questionColumns = includeQuestionAnswers
    ? report.questions.map((question, index) => {
        const header = String(question.number).padStart(2, "0");
      const longestAnswer = report.results.reduce((max, student) => {
        const answer = formatQuestionColumnAnswer(
          question,
          student.answers[question.id],
        );
        return answer
          .split(/\r?\n/)
          .reduce((lineMax, line) => Math.max(lineMax, line.length), max);
      }, header.length);
        const width =
          question.type === "Pilihan ganda"
            ? 8
          : Math.min(42, Math.max(12, longestAnswer + 2));
        return {
          header,
          key: `question${index}`,
          width,
          style: { alignment: { vertical: "top" as const, wrapText: true } },
        };
      })
    : [];
  sheet.columns = [...summaryColumns, ...questionColumns];
  for (const r of report.results)
    sheet.addRow({
      code: r.code,
      name: r.name,
      status: !r.submitted_at
        ? "Belum mengumpulkan"
        : r.pending
          ? "Koreksi belum lengkap"
          : "Koreksi lengkap",
      pg: r.automaticScore,
      manual: r.manualScore,
      maximum: r.maxScore,
      value: r.value,
      pending: r.pending,
      run: report.session.run_no,
      ...(includeQuestionAnswers
        ? Object.fromEntries(
            report.questions.map((question, index) => [
              `question${index}`,
              formatQuestionColumnAnswer(question, r.answers[question.id]),
            ]),
          )
        : {}),
    });
  sheet.getColumn("code").numFmt = "@";
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF174538" },
  };
  sheet.views = [
    {
      state: "frozen",
      ySplit: 1,
      ...(includeQuestionAnswers ? { xSplit: summaryColumns.length } : {}),
    },
  ];
  sheet.autoFilter = {
    from: "A1",
    to: sheet.getCell(sheet.rowCount || 1, sheet.columnCount).address,
  };
}
export function formatQuestionAnswer(question: LiveQuestion, answer?: string) {
  if (!answer?.trim()) return "Kosong";
  if (question.type !== "Pilihan ganda") return answer;
  const index = Number(answer);
  if (!Number.isInteger(index) || index < 0 || index >= question.options.length)
    return answer;
  return `${String.fromCharCode(65 + index)}. ${question.options[index]}`;
}
function formatQuestionColumnAnswer(
  question: LiveQuestion,
  answer?: string,
) {
  if (question.type !== "Pilihan ganda")
    return formatQuestionAnswer(question, answer);
  if (!answer?.trim()) return "Kosong";
  const index = Number(answer);
  if (!Number.isInteger(index) || index < 0 || index >= question.options.length)
    return answer;
  return String.fromCharCode(65 + index);
}
function questionKey(report: SessionReport, question: LiveQuestion) {
  const key = report.answerKey[question.id];
  if (question.type !== "Pilihan ganda" || key?.correctIndex === undefined)
    return key?.rubric ?? "";
  const answer = question.options[key.correctIndex];
  return `${String.fromCharCode(65 + key.correctIndex)}${answer ? `. ${answer}` : ""}`;
}
export function getQuestionScore(
  report: SessionReport,
  student: ResultRow,
  question: LiveQuestion,
) {
  if (student.submitted_at === null) return null;
  if (question.type !== "Pilihan ganda")
    return student.manual[question.id]?.score ?? null;
  const answer = student.answers[question.id];
  if (!answer?.trim()) return 0;
  return answer === String(report.answerKey[question.id]?.correctIndex)
    ? question.maxScore
    : 0;
}
export async function buildDetailedResultsWorkbook(report: SessionReport) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Ruang Ujian";
  addResultsOverview(wb, report, true);
  const details = wb.addWorksheet("Jawaban per soal");
  details.columns = [
    { header: "Nomor", key: "code", width: 12 },
    { header: "Nama", key: "name", width: 30 },
    { header: "Status peserta", key: "status", width: 24 },
    { header: "No. Soal", key: "questionNumber", width: 12 },
    { header: "Jenis soal", key: "type", width: 18 },
    {
      header: "Pertanyaan",
      key: "prompt",
      width: 48,
      style: { alignment: { vertical: "top", wrapText: true } },
    },
    {
      header: "Jawaban siswa",
      key: "answer",
      width: 48,
      style: { alignment: { vertical: "top", wrapText: true } },
    },
    {
      header: "Kunci / rubrik",
      key: "key",
      width: 40,
      style: { alignment: { vertical: "top", wrapText: true } },
    },
    { header: "Skor soal", key: "score", width: 14 },
    { header: "Skor maksimum", key: "maximum", width: 16 },
    {
      header: "Catatan guru",
      key: "note",
      width: 40,
      style: { alignment: { vertical: "top", wrapText: true } },
    },
    { header: "Percobaan ke", key: "run", width: 14 },
  ];
  for (const student of report.results)
    for (const question of report.questions)
      details.addRow({
        code: student.code,
        name: student.name,
        status: !student.submitted_at
          ? "Belum mengumpulkan"
          : student.pending
            ? "Koreksi belum lengkap"
            : "Koreksi lengkap",
        questionNumber: question.number,
        type: question.type,
        prompt: question.prompt,
        answer: formatQuestionAnswer(
          question,
          student.answers[question.id],
        ),
        key: questionKey(report, question),
        score: getQuestionScore(report, student, question),
        maximum: question.maxScore,
        note: student.manual[question.id]?.note ?? "",
        run: report.session.run_no,
      });
  details.getColumn("code").numFmt = "@";
  details.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  details.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF174538" },
  };
  details.views = [{ state: "frozen", ySplit: 1 }];
  details.autoFilter = {
    from: "A1",
    to: "L" + (details.rowCount || 1),
  };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
export async function buildStudentPdf(
  report: SessionReport,
  student: ResultRow,
  fontBytes: Uint8Array,
  loadMedia?: (id: string) => Promise<{ bytes: Uint8Array; mime: string }>,
) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  doc.setTitle(`Hasil ${student.code} - ${student.name}`);
  doc.setAuthor("Ruang Ujian");
  let page = doc.addPage([595.28, 841.89]),
    y = 795;
  const margin = 44,
    width = 507;
  const next = () => {
    page = doc.addPage([595.28, 841.89]);
    y = 795;
  };
  function text(value: string, size = 10, bold = false) {
    const lines: string[] = [];
    for (const paragraph of value.split("\n")) {
      let line = "";
      const words: string[] = [];
      for (const word of paragraph.split(/\s+/)) {
        if (font.widthOfTextAtSize(word, size) <= width) {
          words.push(word);
          continue;
        }
        let chunk = "";
        for (const character of word) {
          if (
            chunk &&
            font.widthOfTextAtSize(chunk + character, size) > width
          ) {
            words.push(chunk);
            chunk = character;
          } else chunk += character;
        }
        if (chunk) words.push(chunk);
      }
      for (const word of words) {
        const candidate = line ? line + " " + word : word;
        if (font.widthOfTextAtSize(candidate, size) > width && line) {
          lines.push(line);
          line = word;
        } else line = candidate;
      }
      lines.push(line);
    }
    for (const line of lines) {
      if (y < size * 1.5 + margin) next();
      page.drawText(line, {
        x: margin,
        y,
        size,
        font,
        color: bold ? rgb(0.09, 0.27, 0.22) : rgb(0.1, 0.21, 0.17),
      });
      y -= size * 1.5;
    }
    y -= 4;
  }
  text("Ruang Ujian", 20, true);
  text(report.session.title, 12, true);
  text(
    `${report.session.classroom} | ${report.session.subject} | Sesi ${report.session.code}`,
  );
  text(`${student.code} | ${student.name}`, 12, true);
  text(
    `Nilai: ${student.value === null ? "Belum tersedia" : student.value + "/100"} | PG: ${student.automaticScore} | Manual: ${student.manualScore} | Maksimum: ${student.maxScore}`,
  );
  text(
    !student.submitted_at
      ? "Peserta belum mengumpulkan."
      : student.pending
        ? `Masih ada ${student.pending} soal tertulis belum dinilai.`
        : report.session.published
          ? "Hasil sudah diterbitkan."
          : "Koreksi lengkap, hasil belum diterbitkan.",
  );
  for (const q of report.questions) {
    y -= 10;
    text(`${q.number}. ${q.prompt}`, 11, true);
    for (const media of q.media) {
      if (!loadMedia) continue;
      const data = await loadMedia(media.id);
      const image =
        data.mime === "image/jpeg"
          ? await doc.embedJpg(data.bytes)
          : await doc.embedPng(data.bytes);
      const scale = Math.min(width / image.width, 180 / image.height, 1);
      const h = image.height * scale;
      if (y - h < margin) next();
      page.drawImage(image, {
        x: margin,
        y: y - h,
        width: image.width * scale,
        height: h,
      });
      y -= h + 10;
    }
    const answer = student.answers[q.id];
    text(
      "Jawaban: " +
        (q.type === "Pilihan ganda"
          ? answer === undefined || answer === ""
            ? "Kosong"
            : String.fromCharCode(65 + Number(answer)) +
              ". " +
              q.options[Number(answer)]
          : answer || "Kosong"),
    );
    if (q.type === "Pilihan ganda")
      text(
        "Kunci: " +
          String.fromCharCode(65 + (report.answerKey[q.id]?.correctIndex ?? 0)),
      );
    else {
      text(
        `Skor: ${student.manual[q.id]?.score ?? "Belum dinilai"} / ${q.maxScore}`,
      );
      text("Rubrik: " + (report.answerKey[q.id]?.rubric ?? ""));
      if (student.manual[q.id]?.note)
        text("Catatan guru: " + student.manual[q.id].note);
    }
  }
  if (student.history.length) {
    text("Riwayat percobaan", 12, true);
    for (const h of student.history)
      text(
        `Sesi ${h.code}, percobaan ${h.run_no}: ${h.value === null ? "Belum tersedia" : h.value + "/100"}`,
      );
  }
  doc.getPages().forEach((p, i) =>
    p.drawText(`${i + 1} / ${doc.getPageCount()}`, {
      x: margin,
      y: 22,
      size: 9,
      font,
      color: rgb(0.3, 0.4, 0.35),
    }),
  );
  return doc.save();
}
