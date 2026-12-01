import { test } from "node:test";
import assert from "node:assert/strict";
import { requestAbort } from "../../src/lib/request-abort.ts";

test("request cancellation forwards the session reason", () => {
  const caller = new AbortController();
  const session = new AbortController();
  const request = requestAbort([caller.signal, undefined, session.signal], 25000);
  assert.equal(request.signal.aborted, false);
  session.abort(new DOMException("Sesi berakhir", "AbortError"));
  assert.equal(request.signal.aborted, true);
  assert.equal(request.signal.reason, session.signal.reason);
  request.dispose();
});

test("pre-aborted input keeps its reason and does not allocate a deadline", (t) => {
  const timer = t.mock.method(globalThis, "setTimeout");
  const caller = new AbortController();
  caller.abort("cancelled");
  const request = requestAbort([caller.signal], 25000);
  assert.equal(request.signal.aborted, true);
  assert.equal(request.signal.reason, "cancelled");
  assert.equal(timer.mock.callCount(), 0);
  request.dispose();
});

test("deadline aborts with TimeoutError and removes parent listeners", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const caller = new AbortController();
  const remove = t.mock.method(caller.signal, "removeEventListener");
  const request = requestAbort([caller.signal], 25000);
  t.mock.timers.tick(24999);
  assert.equal(request.signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(request.signal.reason.name, "TimeoutError");
  assert.equal(remove.mock.callCount(), 1);
});

test("dispose clears deadline and listeners without aborting completed work", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const caller = new AbortController();
  const remove = t.mock.method(caller.signal, "removeEventListener");
  const request = requestAbort([caller.signal], 25000);
  request.dispose();
  request.dispose();
  caller.abort();
  t.mock.timers.tick(25000);
  assert.equal(request.signal.aborted, false);
  assert.equal(remove.mock.callCount(), 1);
});
