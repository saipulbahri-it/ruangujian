import { notFound } from "next/navigation";
import { ExamBuilder } from "@/components/exam-builder";
export const metadata = { title: "Buat ujian" };
export default function Page() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== "demo") notFound();
  return <ExamBuilder />;
}
