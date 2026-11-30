import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { createBuildInfo } from "./build-info.mjs";

const command = process.argv[2] ?? "build";
if (!["build", "dev"].includes(command))
  throw new Error("Perintah build harus build atau dev.");
const info = createBuildInfo();
await writeFile("public/build-info.json", JSON.stringify(info, null, 2) + "\n");
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", command, ...process.argv.slice(3)],
  {
    stdio: "inherit",
    env: { ...process.env, RUANG_UJIAN_BUILD_INFO: JSON.stringify(info) },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
const code = await new Promise((resolve, reject) => {
  child.on("error", reject);
  child.on("exit", (status) => resolve(status ?? 1));
});
if (code !== 0) process.exit(Number(code));
if (command === "build") {
  const { buildPwa } = await import("./build-pwa.mjs");
  await buildPwa();
}
