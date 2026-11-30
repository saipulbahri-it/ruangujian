import { normalizeSessionCode } from "./exam-link";

export type AccessCards = {
  id: string;
  code: string;
  title?: string;
  classroom?: string;
  credentials: { id: string; code: string; name: string; pin: string }[];
};

function cleanText(value: string, maximum: number, label: string) {
  const text = value.replace(/\s+/gu, " ").trim();
  if (!text || text.length > maximum || /[\u0000-\u001f\u007f]/u.test(text))
    throw new Error(`${label} tidak valid atau terlalu panjang.`);
  return text;
}

export function validateAccessCards(cards: AccessCards): AccessCards {
  const code = normalizeSessionCode(cards.code);
  if (!cards.credentials.length || cards.credentials.length > 100)
    throw new Error("Kartu harus berisi 1–100 peserta.");
  const seen = new Set<string>();
  const credentials = cards.credentials.map((person) => {
    if (!/^[A-Za-z0-9-]{1,20}$/.test(person.code))
      throw new Error("Nomor peserta tidak valid. Angka nol di awal harus tetap ditulis.");
    if (seen.has(person.code)) throw new Error("Ada nomor peserta yang berulang.");
    seen.add(person.code);
    if (!/^\d{6}$/.test(person.pin)) throw new Error("Setiap PIN harus terdiri dari 6 angka.");
    return { ...person, name: cleanText(person.name, 100, "Nama peserta") };
  });
  return {
    ...cards, code, credentials,
    title: cards.title ? cleanText(cards.title, 200, "Judul ujian") : undefined,
    classroom: cards.classroom ? cleanText(cards.classroom, 80, "Kelas") : undefined,
  };
}

export function accessCardsText(input: AccessCards, appUrl: string) {
  const cards = validateAccessCards(input);
  return [
    "Ruang Ujian",
    `Alamat: ${appUrl}`,
    `Kode sesi: ${cards.code}`,
    ...(cards.title ? [`Ujian: ${cards.title}`] : []),
    ...(cards.classroom ? [`Kelas: ${cards.classroom}`] : []),
    ...cards.credentials.map((person) =>
      `\nNomor peserta: ${person.code}\nNama: ${person.name}\nPIN: ${person.pin}`,
    ),
  ].join("\n");
}

/** Import the previously downloaded plaintext locally, without rotating any PIN. */
export function parseAccessCardsText(text: string): { cards: AccessCards; appUrl: string } {
  if (text.length > 256_000) throw new Error("Berkas kartu maksimal 256 KB.");
  let code = "", appUrl = "", title = "", classroom = "";
  const credentials: AccessCards["credentials"] = [];
  let person: Partial<AccessCards["credentials"][number]> | null = null;
  const finish = () => {
    if (!person) return;
    if (!person.code || !person.name || !person.pin)
      throw new Error("Ada kartu yang belum lengkap. Nomor, nama, dan PIN wajib tersedia.");
    credentials.push({ id: `import-${credentials.length + 1}`, code: person.code, name: person.name, pin: person.pin });
    person = null;
  };
  const unique = (previous: string, next: string) => {
    if (previous) throw new Error("Header kartu berulang. Gunakan satu berkas untuk satu sesi.");
    return next;
  };
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line === "Ruang Ujian") continue;
    const match = /^(Kode sesi|Kode ujian|Alamat|Ujian|Kelas|Nomor peserta|Nomor|Nama|PIN):\s*(.*)$/i.exec(line);
    if (!match) throw new Error("Format tidak dikenali. Pilih berkas .txt kartu akses yang diunduh dari aplikasi.");
    const [, key, value] = match;
    switch (key.toLowerCase()) {
      case "kode sesi": case "kode ujian": code = unique(code, value); break;
      case "alamat": appUrl = unique(appUrl, value); break;
      case "ujian": title = unique(title, value); break;
      case "kelas": classroom = unique(classroom, value); break;
      case "nomor": case "nomor peserta":
        finish(); person = { code: value }; break;
      case "nama": case "pin":
        if (!person) throw new Error("Nomor peserta harus mendahului nama dan PIN.");
        if (key.toLowerCase() === "nama") person.name = unique(person.name ?? "", value);
        else person.pin = unique(person.pin ?? "", value);
        break;
    }
  }
  finish();
  return { cards: validateAccessCards({ id: "imported", code, title, classroom, credentials }), appUrl };
}
