import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createBuildInfo } from "./build-info.mjs";

test("metadata publik memakai allowlist dan identitas artefak unik", () => {
  const env = {
    CF_PAGES_COMMIT_SHA: "a".repeat(40),
    CF_PAGES_BRANCH: "staging",
    NEXT_PUBLIC_APP_MODE: "demo",
    AUTH_SECRET: "contoh-rahasia-yang-tidak-boleh-diterbitkan",
    DATABASE_URL: "postgres://private.invalid/production",
  };
  const info = createBuildInfo({ env });
  assert.equal(info.commit, env.CF_PAGES_COMMIT_SHA);
  assert.equal(info.branch, "staging");
  assert.equal(info.mode, "demo");
  assert.match(info.buildId, /^[a-f0-9]{24}$/);
  assert.notEqual(createBuildInfo({ env }).buildId, info.buildId);
  assert.equal(JSON.stringify(info).includes(env.AUTH_SECRET), false);
  assert.equal(JSON.stringify(info).includes(env.DATABASE_URL), false);
});

test("konfigurasi Next menolak bypass wrapper dan memakai metadata yang sama", () => {
  const runConfig = (metadata) =>
    execFileSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        "const {default:config}=await import('./next.config.ts'); process.stdout.write(config.env.NEXT_PUBLIC_BUILD_INFO)",
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, RUANG_UJIAN_BUILD_INFO: metadata },
      },
    );
  assert.throws(() => runConfig(""), /Jalankan Next melalui npm/);
  const metadata = JSON.stringify({
    appVersion: "fixture",
    buildId: "fixture",
  });
  assert.equal(runConfig(metadata), metadata);
});

test("checkout tanpa Git tidak mengarang commit atau status bersih", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "ruang-build-info-"));
  try {
    await writeFile(join(cwd, "package.json"), '{"version":"0.1.0"}');
    const info = createBuildInfo({ cwd, env: {} });
    assert.equal(info.commit, null);
    assert.equal(info.branch, null);
    assert.equal(info.dirty, null);
    assert.deepEqual(info.history, []);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test("sumber termodifikasi ditandai tanpa membuka nama file lokal", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "ruang-build-info-"));
  const git = (...args) =>
    execFileSync("git", args, { cwd, stdio: "pipe", encoding: "utf8" }).trim();
  try {
    await writeFile(join(cwd, "package.json"), '{"version":"0.1.0"}');
    git("init", "-b", "dev");
    git("add", "package.json");
    git(
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-m",
      "Fixture build",
    );
    const clean = createBuildInfo({ cwd, env: {} });
    assert.equal(clean.dirty, false);
    assert.equal(clean.commit, git("rev-parse", "HEAD"));
    await writeFile(join(cwd, "private-fixture-name.txt"), "not public");
    const dirty = createBuildInfo({
      cwd,
      env: { CF_PAGES_COMMIT_SHA: "invalid", CF_PAGES_BRANCH: "<invalid>" },
    });
    assert.equal(dirty.dirty, true);
    assert.equal(dirty.commit, clean.commit);
    assert.equal(dirty.branch, null);
    assert.equal(JSON.stringify(dirty).includes("private-fixture-name"), false);
    const exported = join(cwd, "exported-source");
    await mkdir(exported);
    await writeFile(join(exported, "package.json"), '{"version":"0.1.0"}');
    const unknownSource = createBuildInfo({ cwd: exported, env: {} });
    assert.equal(unknownSource.commit, null);
    assert.equal(unknownSource.dirty, null);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
