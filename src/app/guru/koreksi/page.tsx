import { Suspense } from "react";
import { TeacherGradePage } from "@/components/live/teacher-grade-page";
export const metadata = { title: "Koreksi jawaban" };
export default function Page() {
  return (
    <Suspense fallback={<p role="status">Memuat koreksi…</p>}>
      <TeacherGradePage />
    </Suspense>
  );
}
