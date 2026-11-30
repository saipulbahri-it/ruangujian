"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

export type ExamUpdateSafety = { activeExam: boolean; unsentDrafts: boolean };
type StoredSafety = ExamUpdateSafety & { revision: string; acknowledged?: string };
const KEY = "ruang-ujian:pwa:exam-safety:v1";
const CHANGE = "ruang-ujian:exam-safety-change";
const LOCK = "ruang-ujian:pwa-update-lock";
let locked = false;
let memory: StoredSafety | null = null;
let storageFailed = false;

function stored(): StoredSafety | null {
  if (memory) return memory;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null ||
      !("activeExam" in value) || typeof value.activeExam !== "boolean" ||
      !("unsentDrafts" in value) || typeof value.unsentDrafts !== "boolean" ||
      !("revision" in value) || typeof value.revision !== "string") {
      storageFailed = true;
      return null;
    }
    memory = value as StoredSafety;
    return memory;
  } catch { storageFailed = true; return null; }
}

/** Publish immediately before starting an exam or creating a draft as well as
 * through the hook. Unsafe state survives unmount/reload in this tab. Never put
 * answers, identities, or tokens in this coordination record. */
export function publishExamUpdateSafety(safety: ExamUpdateSafety) {
  const previous = stored();
  if (previous?.activeExam === safety.activeExam && previous.unsentDrafts === safety.unsentDrafts) return;
  memory = { ...safety, revision: crypto.randomUUID() };
  try { sessionStorage.setItem(KEY, JSON.stringify(memory)); storageFailed = false; }
  catch { storageFailed = true; }
  window.dispatchEvent(new Event(CHANGE));
}

export function examSafetyRecord() { return stored(); }

export function acknowledgeExamSafety(revision: string) {
  const record = stored();
  if (!record || record.revision !== revision) return;
  memory = { ...record, acknowledged: revision };
  try { sessionStorage.setItem(KEY, JSON.stringify(memory)); }
  catch { storageFailed = true; }
}

export function isSafeForUpdate() {
  const record = stored();
  if (storageFailed) return false;
  // /ujian is unknown until its owner explicitly reports its recovered state.
  if (!record) return !/^\/ujian(?:\/|$)/.test(window.location.pathname);
  return !record.activeExam && !record.unsentDrafts && record.acknowledged === record.revision;
}

export function setUpdateLocked(value: boolean) {
  locked = value;
  window.dispatchEvent(new Event(LOCK));
}

export function isUpdateLocked() { return locked; }
function subscribeLock(callback: () => void) {
  window.addEventListener(LOCK, callback);
  return () => window.removeEventListener(LOCK, callback);
}

/** Mount in the student owner. Do not clear safety on unmount: the next owner
 * must explicitly confirm that no exam/draft remains. While updateLocked,
 * starting an exam or mutating a draft must be disabled. */
export function useExamUpdateSafety(safety: ExamUpdateSafety) {
  useLayoutEffect(() => {
    publishExamUpdateSafety({ activeExam: safety.activeExam, unsentDrafts: safety.unsentDrafts });
  }, [safety.activeExam, safety.unsentDrafts]);
  const updateLocked = useSyncExternalStore(subscribeLock, isUpdateLocked, () => false);
  return { updateLocked };
}

export const examSafetyChangeEvent = CHANGE;
