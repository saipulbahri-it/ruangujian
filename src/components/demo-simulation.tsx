"use client";
import { useSearchParams } from "next/navigation";
import { StudentExam } from "./student-exam";
export function DemoSimulation(){return <StudentExam examId={useSearchParams().get("ujian")??undefined}/>;}
