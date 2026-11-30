import { Dashboard } from "@/components/dashboard";
import { JoinExam } from "@/components/live/join";
export default function Page() {
  return process.env.NEXT_PUBLIC_APP_MODE === "demo" ? (
    <Dashboard />
  ) : (
    <JoinExam />
  );
}
