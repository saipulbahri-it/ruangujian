import { z } from "zod";

export const subjects = ["Pendidikan Pancasila", "Seni Rupa"] as const;
export const questionSchema = z
  .object({
    id: z.string().min(1),
    subject: z.enum(subjects),
    type: z.enum(["Pilihan ganda", "Isian singkat", "Uraian"]),
    prompt: z
      .string()
      .trim()
      .min(10, "Pertanyaan minimal 10 karakter.")
      .max(2000),
    options: z.array(z.string().trim().max(500)).max(4),
  })
  .superRefine((q, ctx) => {
    if (
      q.type === "Pilihan ganda" &&
      (q.options.length !== 4 || q.options.some((o) => !o))
    )
      ctx.addIssue({
        code: "custom",
        message: "Isi keempat pilihan jawaban.",
        path: ["options"],
      });
    if (
      q.type === "Pilihan ganda" &&
      new Set(q.options.map((o) => o.toLowerCase())).size !== 4
    )
      ctx.addIssue({
        code: "custom",
        message: "Pilihan jawaban harus berbeda.",
        path: ["options"],
      });
  });
export type Question = z.infer<typeof questionSchema>;
export const examSchema = z
  .object({
    id: z.string(),
    title: z.string().trim().min(5).max(120),
    subject: z.enum(subjects),
    classroom: z.enum(["IV-A", "IV-B", "V-A"]),
    duration: z.number().int().min(5).max(180),
    questions: z.array(questionSchema).min(1),
    createdAt: z.string(),
  })
  .refine((e) => e.questions.every((q) => q.subject === e.subject), {
    message: "Semua soal harus sesuai mata pelajaran.",
  });
export type Exam = z.infer<typeof examSchema>;
const attemptSchema = z.object({
  exam: examSchema,
  answers: z.record(z.string(), z.string().max(5000)),
  flagged: z.array(z.string()),
  endsAt: z.number(),
  completedAt: z.string().nullable(),
});
export type Attempt = z.infer<typeof attemptSchema>;
export const workspaceSchema = z.object({
  version: z.literal(1),
  questions: z.array(questionSchema),
  exams: z.array(examSchema),
  attempts: z.record(z.string(), attemptSchema),
});
export type Workspace = z.infer<typeof workspaceSchema>;

const questions: Question[] = [
  {
    id: "q1",
    subject: "Pendidikan Pancasila",
    type: "Pilihan ganda",
    prompt: "Lambang sila pertama Pancasila adalah …",
    options: ["Bintang", "Rantai", "Pohon beringin", "Kepala banteng"],
  },
  {
    id: "q2",
    subject: "Pendidikan Pancasila",
    type: "Pilihan ganda",
    prompt: "Saat teman menyampaikan pendapat, sikap yang baik adalah …",
    options: [
      "Mendengarkan dengan saksama",
      "Memotong pembicaraan",
      "Meninggalkan ruangan",
      "Berbicara sendiri",
    ],
  },
  {
    id: "q3",
    subject: "Pendidikan Pancasila",
    type: "Isian singkat",
    prompt: "Apa nama kegiatan mengambil keputusan bersama melalui pembahasan?",
    options: [],
  },
  {
    id: "q4",
    subject: "Pendidikan Pancasila",
    type: "Uraian",
    prompt:
      "Tuliskan satu contoh sikap gotong royong yang dapat kamu lakukan di sekolah.",
    options: [],
  },
  {
    id: "q5",
    subject: "Seni Rupa",
    type: "Pilihan ganda",
    prompt: "Campuran warna merah dan kuning menghasilkan warna …",
    options: ["Jingga", "Hijau", "Ungu", "Biru"],
  },
  {
    id: "q6",
    subject: "Seni Rupa",
    type: "Uraian",
    prompt: "Ceritakan benda di sekitarmu yang memiliki pola berulang.",
    options: [],
  },
];
export const initialWorkspace: Workspace = {
  version: 1,
  questions,
  attempts: {},
  exams: [
    {
      id: "pancasila-demo",
      title: "Latihan nilai-nilai Pancasila",
      subject: "Pendidikan Pancasila",
      classroom: "IV-A",
      duration: 30,
      questions: questions.slice(0, 4),
      createdAt: "2026-11-30T00:00:00.000Z",
    },
    {
      id: "seni-demo",
      title: "Mengenal warna dan pola",
      subject: "Seni Rupa",
      classroom: "IV-A",
      duration: 20,
      questions: questions.slice(4),
      createdAt: "2026-11-30T00:00:00.000Z",
    },
  ],
};

export function answerCount(attempt: Attempt) {
  return attempt.exam.questions.filter((q) => attempt.answers[q.id]?.trim())
    .length;
}
