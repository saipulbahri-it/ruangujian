import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPwa } from "../../scripts/build-pwa.mjs";

test("postbuild derives only public shells and static assets from the export; deterministic and versioned", async () => {
  const root = await mkdtemp(join(tmpdir(), "ruang-ujian-pwa-test-"));
  try {
    const fixtures = {
      "index.html": "<html><head></head><body>synthetic join</body></html>",
      "offline.html": "<html><head></head><body>synthetic offline</body></html>",
      "ujian.html": "<html><head></head><body>synthetic student shell</body></html>",
      "guru/hasil.html": "<html><head></head><body>synthetic report shell without data</body></html>",
      "private-report.html": "DO NOT CACHE",
      "_next/static/chunks/abc123.js": "/* synthetic chunk */",
      "_next/static/chunks/abc123.js.map": "DO NOT CACHE",
      "_next/static/media/font123.woff2": "synthetic font",
      "fonts/font.ttf": "synthetic font",
      "api/media/question.png": "DO NOT CACHE",
      "exports/grades.csv": "DO NOT CACHE",
      "ujian.txt": "DO NOT CACHE",
      "icons/icon-192.png": "synthetic icon",
      "icons/icon-512.png": "synthetic icon",
      "icons/maskable-192.png": "synthetic icon",
      "icons/maskable-512.png": "synthetic icon",
      "icons/apple-touch-icon.png": "synthetic icon",
      "manifest.webmanifest": "{}",
      "build-info.json": JSON.stringify({ schemaVersion: 1, buildId: "synthetic-A", appVersion: "0.0.0-test" }),
    };
    for (const [file, body] of Object.entries(fixtures)) {
      const path = join(root, file);
      await mkdir(join(path, ".."), { recursive: true });
      await writeFile(path, body);
    }
    const first = await buildPwa(root);
    assert.equal(first.version, "synthetic-A");
    assert.equal(first.documents["/guru/hasil"], "/guru/hasil.html");
    assert.equal(first.documents["/private-report"], undefined);
    assert(first.assets.includes("/_next/static/chunks/abc123.js"));
    assert(first.assets.includes("/fonts/font.ttf"));
    assert(!first.assets.some((path) => /\/api\/|exports|\.txt$|\.map$/.test(path)));
    const worker = await readFile(join(root, "sw.js"), "utf8");
    assert(!worker.includes("const PWA = null;"));
    assert((await readFile(join(root, "index.html"), "utf8")).includes('content="synthetic-A"'));
    const second = await buildPwa(root);
    assert.equal(second.fingerprint, first.fingerprint);
    assert.equal((await readFile(join(root, "index.html"), "utf8")).match(/name="ruang-ujian-build"/g).length, 1);
    await writeFile(join(root, "_next/static/chunks/abc123.js"), "/* synthetic B */");
    const third = await buildPwa(root);
    assert.notEqual(third.fingerprint, first.fingerprint);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("postbuild fails closed when mandatory offline shell is missing", async () => {
  const root = await mkdtemp(join(tmpdir(), "ruang-ujian-pwa-missing-"));
  try {
    await writeFile(join(root, "index.html"), "synthetic");
    await assert.rejects(buildPwa(root), /requires exported/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
