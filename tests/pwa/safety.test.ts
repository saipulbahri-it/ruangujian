import assert from "node:assert/strict";
import { test } from "node:test";
import {
  acknowledgeExamSafety,
  examSafetyRecord,
  isSafeForUpdate,
  isUpdateLocked,
  publishExamUpdateSafety,
  setUpdateLocked,
} from "../../src/components/pwa/exam-update-safety";

test("exam safety remains fail-closed until an explicit safe state is acknowledged", () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const entries = new Map<string, string>();
  const target = Object.assign(new EventTarget(), {
    location: { pathname: "/ujian" },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: target,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
    },
  });
  try {
    assert.equal(isSafeForUpdate(), false, "unknown student restoration blocks");
    publishExamUpdateSafety({ activeExam: true, unsentDrafts: true });
    const unsafe = examSafetyRecord()!;
    acknowledgeExamSafety(unsafe.revision);
    assert.equal(isSafeForUpdate(), false);
    target.dispatchEvent(new Event("pagehide"));
    assert.equal(examSafetyRecord()?.activeExam, true, "leaving never clears an exam");
    assert.equal(examSafetyRecord()?.unsentDrafts, true, "leaving never clears drafts");
    assert(entries.get("ruang-ujian:pwa:exam-safety:v1")?.includes(unsafe.revision));

    publishExamUpdateSafety({ activeExam: false, unsentDrafts: true });
    acknowledgeExamSafety(examSafetyRecord()!.revision);
    assert.equal(isSafeForUpdate(), false, "unsent draft alone still blocks");
    publishExamUpdateSafety({ activeExam: false, unsentDrafts: false });
    assert.equal(isSafeForUpdate(), false, "safe publication awaits acknowledgement");
    acknowledgeExamSafety(unsafe.revision);
    assert.equal(isSafeForUpdate(), false, "stale acknowledgements are ignored");
    acknowledgeExamSafety(examSafetyRecord()!.revision);
    assert.equal(isSafeForUpdate(), true);

    setUpdateLocked(true);
    assert.equal(isUpdateLocked(), true);
    setUpdateLocked(false);
    assert.equal(isUpdateLocked(), false);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (previousStorage) Object.defineProperty(globalThis, "sessionStorage", previousStorage);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});
