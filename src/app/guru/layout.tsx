import { Suspense, type ReactNode } from "react";
import { TeacherAuthProvider } from "@/components/live/teacher-auth";
import { TeacherAuthSkeleton } from "@/components/live/teacher-skeleton";

export default function GuruLayout({ children }: { children: ReactNode }) {
  return <TeacherAuthProvider>
    <Suspense fallback={<TeacherAuthSkeleton />}>{children}</Suspense>
  </TeacherAuthProvider>;
}
