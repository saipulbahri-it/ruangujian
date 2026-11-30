import type { PDFFont, PDFPage } from "pdf-lib";
import { validateAccessCards, type AccessCards } from "./access-cards";
import { buildExamLink, normalizeAppUrl } from "./exam-link";

const mm = (value: number) => value * 72 / 25.4;
export const accessCardLayout = {
  pageWidth: mm(210), pageHeight: mm(297),
  margin: mm(10), gap: mm(4), width: mm(93), height: mm(86),
  top: mm(21), perPage: 6, qrSize: mm(34), quietModules: 4,
};

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  // Break long words too, rather than clipping names or URLs.
  for (const word of text.split(/\s+/u)) {
    if (line && font.widthOfTextAtSize(`${line} ${word}`, size) <= width) {
      line += ` ${word}`;
      continue;
    }
    if (line) { lines.push(line); line = ""; }
    for (const character of word) {
      if (line && font.widthOfTextAtSize(line + character, size) > width) {
        lines.push(line); line = "";
      }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fit(text: string, font: PDFFont, width: number, maximumLines: number, initial: number, minimum: number) {
  for (let size = initial; size >= minimum; size -= 0.25) {
    const lines = wrap(text, font, size, width);
    if (lines.length <= maximumLines) return { lines, size };
  }
  throw new Error("Ada teks yang terlalu panjang untuk kartu. Periksa nama, judul, atau URL sebelum mencetak.");
}

export async function buildAccessCardsPdf(input: AccessCards, appUrl: string, fontBytes: Uint8Array) {
  const cards = validateAccessCards(input);
  const baseUrl = normalizeAppUrl(appUrl);
  const link = buildExamLink(baseUrl, cards.code);
  const [{ PDFDocument, rgb }, { default: fontkit }, { default: QRCode }] = await Promise.all([
    import("pdf-lib"), import("@pdf-lib/fontkit"), import("qrcode"),
  ]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  doc.setTitle(`Kartu akses ${cards.code}`);
  doc.setAuthor("Ruang Ujian");
  doc.setSubject("Kartu peserta A4, 6 kartu per halaman. Simpan secara pribadi.");
  const qr = QRCode.create(link, { errorCorrectionLevel: "M" });
  const black = rgb(0, 0, 0), grey = rgb(0.35, 0.35, 0.35);
  const layout = accessCardLayout;
  const total = Math.ceil(cards.credentials.length / layout.perPage);
  let page: PDFPage;
  const text = (value: string, x: number, y: number, size: number) =>
    page.drawText(value, { x, y, size, font, color: black });
  const block = (value: string, x: number, y: number, width: number, lines: number, size: number, minimum: number, leading: number) => {
    const fitted = fit(value, font, width, lines, size, minimum);
    fitted.lines.forEach((line, index) => text(line, x, y - index * leading, fitted.size));
  };
  cards.credentials.forEach((person, index) => {
    const position = index % layout.perPage;
    if (position === 0) {
      page = doc.addPage([layout.pageWidth, layout.pageHeight]);
      text("Kartu akses peserta · A4 · Cetak 100% · Gunting pada garis putus-putus", layout.margin, layout.pageHeight - mm(12), 8);
      text(`${Math.floor(index / layout.perPage) + 1} / ${total}`, layout.pageWidth - mm(23), mm(4), 8);
    }
    const x = layout.margin + (position % 2) * (layout.width + layout.gap);
    const y = layout.pageHeight - layout.top - (Math.floor(position / 2) + 1) * layout.height - Math.floor(position / 2) * layout.gap;
    const left = x + mm(4), inner = layout.width - mm(8);
    page.drawRectangle({ x, y, width: layout.width, height: layout.height, borderWidth: 0.5, borderColor: grey, borderDashArray: [3, 3] });
    text("Kartu masuk ujian", left, y + mm(80), 12);
    const context = [cards.classroom ? `Kelas ${cards.classroom}` : "", cards.title].filter(Boolean).join(" · ");
    if (context) block(context, left, y + mm(74), inner, 2, 8.5, 6.5, mm(3.5));
    block(person.name, left, y + mm(64), inner, 3, 11.5, 8, mm(4.5));
    const valueWidth = mm(47);
    for (const [label, value, baseline, size] of [
      ["Kode ujian", cards.code, 44, 14],
      ["Nomor kamu", person.code, 30, 14],
      ["PIN dari guru", person.pin, 16, 16],
    ] as const) {
      text(label, left, y + mm(baseline + 6), 8);
      block(value, left, y + mm(baseline), valueWidth, 2, size, 8, mm(4));
    }
    const qrX = x + layout.width - mm(4) - layout.qrSize;
    const qrY = y + mm(24);
    const moduleSize = layout.qrSize / (qr.modules.size + 2 * layout.quietModules);
    // Four blank modules on all sides; vector squares stay sharp on paper.
    page.drawRectangle({ x: qrX, y: qrY, width: layout.qrSize, height: layout.qrSize, color: rgb(1, 1, 1) });
    for (let row = 0; row < qr.modules.size; row++) {
      for (let column = 0; column < qr.modules.size; column++) {
        if (qr.modules.get(row, column))
          page.drawRectangle({
            x: qrX + (column + layout.quietModules) * moduleSize,
            y: qrY + (qr.modules.size - row - 1 + layout.quietModules) * moduleSize,
            width: moduleSize, height: moduleSize, color: black,
          });
      }
    }
    text("Pindai untuk buka ujian", qrX, y + mm(20), 8);
    text("Kode ujian terisi otomatis.", qrX, y + mm(16), 7);
    block(baseUrl, left, y + mm(9), inner, 2, 7.5, 6.5, mm(3));
    text("Isi nomor dan PIN, lalu masuk. Jangan bagikan PIN.", left, y + mm(2.5), 7);
  });
  return doc.save();
}
