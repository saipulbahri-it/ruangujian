import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const fixture = resolve(".local/auth-pwa-verification/preview");
const port = Number(process.env.PWA_TEST_PORT ?? 3180);
const inspector = Number(process.env.PWA_TEST_INSPECTOR_PORT ?? 9240);
if ([port, inspector].some((value) => !Number.isInteger(value) || value < 1024 || value > 65535))
  throw new Error("Port preview/inspector PWA tidak valid.");
const config = JSON.parse(await readFile("out/pwa-build.json", "utf8").catch(() => {
  throw new Error("Run npm run build before the production PWA suite.");
}));
if (!config.version) throw new Error("Postbuild PWA metadata missing.");
await rm(fixture, { force: true, recursive: true });
await mkdir(fixture, { recursive: true });
await cp(resolve("out"), resolve(fixture, "out"), { recursive: true });
// No project Functions, secrets, remote databases, or production bindings.
await writeFile(resolve(fixture, "wrangler.jsonc"), JSON.stringify({
  name: "ruang-ujian-pwa-test",
  pages_build_output_dir: "./out",
  compatibility_date: "2026-11-30",
}));
const child = spawn(resolve("node_modules/.bin/wrangler"), [
  "pages", "dev", "out", "--ip", "127.0.0.1", "--port", String(port),
  "--inspector-port", String(inspector), "--persist-to", resolve(fixture, ".wrangler-pwa"),
], { cwd: fixture, stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => { process.exitCode = code || 0; });
