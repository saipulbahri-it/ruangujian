import type { LiveQuestion, ManualScore } from "./live-types";
export type TeacherProfile = {
  id: string | null;
  name: string;
  role: "admin" | "teacher";
  assignments: { classroom: string; subject: string }[];
};
export type MasterStudent = {
  id?: string;
  code: string;
  name: string;
  classroom: string;
  active: number;
  revision?: number;
};
export type BankPackage = {
  id: string;
  bank_id: string;
  version: number;
  archived: number;
  title: string;
  subject: string;
  classroom: string;
  duration: number;
  questionCount?: number;
  questions: LiveQuestion[];
  answerKey: Record<string, { correctIndex?: number; rubric?: string }>;
};
export type SessionReadiness = {
  participants: number;
  started: number;
  incomplete: number;
  pending: number;
  canOpen: boolean;
  canPublish: boolean;
  openReasons: string[];
  publishReasons: string[];
};
export type ResultRow = {
  id: string;
  code: string;
  name: string;
  attempt_id: string | null;
  submitted_at: number | null;
  automaticScore: number;
  manualScore: number;
  pending: number;
  maxScore: number;
  value: number | null;
  answers: Record<string, string>;
  manual: Record<string, ManualScore>;
  history: {
    session_id: string;
    code: string;
    run_no: number;
    value: number | null;
  }[];
};
export type SessionReport = {
  session: {
    id: string;
    code: string;
    title: string;
    classroom: string;
    subject: string;
    published: number;
    run_no: number;
  };
  questions: LiveQuestion[];
  answerKey: BankPackage["answerKey"];
  results: ResultRow[];
};
