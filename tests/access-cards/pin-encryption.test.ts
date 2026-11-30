import assert from "node:assert/strict";
import { test } from "node:test";
import { accessCardKey, decryptAccessCardPin, encryptAccessCardPin } from "../../server/access-card-pins.ts";

const binding = { id: "synthetic-person", sessionId: "synthetic-session", pinHash: "synthetic-current-hash" };
test("PIN encryption uses nonextractable keys, unique nonces, and authenticates participant/session/current hash", async () => {
  const key = await accessCardKey({ ACCESS_CARD_KEY: "12".repeat(32) });
  assert.equal(key.extractable, false);
  const a = await encryptAccessCardPin("001234", binding, key);
  const b = await encryptAccessCardPin("001234", binding, key);
  assert.notEqual(a, b);
  assert.match(a, /^v1:[0-9a-f]{24}:[0-9a-f]{44}$/);
  assert.equal(await decryptAccessCardPin(a, binding, key), "001234");
  for (const changed of [{ id: "other" }, { sessionId: "other" }, { pinHash: "new-hash" }])
    await assert.rejects(() => decryptAccessCardPin(a, { ...binding, ...changed }, key), /Kartu akses belum dapat dibuka/);
  await assert.rejects(() => decryptAccessCardPin(a.slice(0, -2) + (a.endsWith("00") ? "01" : "00"), binding, key));
  const otherKey = await accessCardKey({ ACCESS_CARD_KEY: "34".repeat(32) });
  await assert.rejects(() => decryptAccessCardPin(a, binding, otherKey));
});

test("missing or malformed card key fails closed without falling back to the database auth secret", async () => {
  for (const key of [undefined, "", "12", "g".repeat(64)])
    await assert.rejects(() => accessCardKey({ ACCESS_CARD_KEY: key }), /belum dikonfigurasi/);
});
