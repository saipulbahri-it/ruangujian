import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DemoSimulation } from "@/components/demo-simulation";
export const metadata = { title: "Simulasi siswa" };
export default function Page() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== "demo") notFound();
  return (
    <Suspense fallback={<p role="status">Memuat…</p>}>
      <DemoSimulation />
    </Suspense>
  );
}
