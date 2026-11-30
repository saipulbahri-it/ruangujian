import { notFound } from "next/navigation";
import { QuestionBank } from "@/components/question-bank";
export const metadata = { title: "Bank soal" };
export default function Page() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== "demo") notFound();
  return <QuestionBank />;
}
