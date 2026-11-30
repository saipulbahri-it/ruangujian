import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Run only after `next build` and build-info generation. Never scan a data directory.
export async function buildPwa(output = resolve("out")) {
  const root = resolve(output);
  const routes = new Set([
    "/", "/offline", "/ujian", "/guru", "/guru/sesi", "/guru/bank-soal",
    "/guru/kelas", "/guru/hasil", "/guru/koreksi", "/guru/akun",
  ]);
  const files = [];
  async function walk(directory) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      if (item.isSymbolicLink()) continue;
      const path = resolve(directory, item.name);
      if (item.isDirectory()) await walk(path);
      else files.push(relative(root, path).split(sep).join("/"));
    }
  }
  await walk(root);
  const documents = {};
  const assets = [];
  for (const file of files.sort()) {
    if (file.endsWith(".html")) {
      const route = file === "index.html" ? "/" : "/" + file.replace(/(?:\/index)?\.html$/, "");
      if (routes.has(route)) documents[route] = "/" + file;
    } else if (
      (/^_next\/static\/.+\.(?:js|css|woff2?|ttf|otf|png|jpe?g|svg|webp|avif)$/.test(file)) ||
      (/^(?:fonts|illustrations|icons)\/[^?]+\.(?:woff2?|ttf|otf|png|jpe?g|svg|webp|avif)$/.test(file)) ||
      ["manifest.webmanifest", "build-info.json", "icon.svg", "apple-touch-icon.png"].includes(file)
    ) assets.push("/" + file);
  }
  if (!documents["/"] || !documents["/offline"] || !documents["/ujian"]) {
    throw new Error("PWA requires exported /, /offline and /ujian documents.");
  }
  for (const icon of ["icon-192.png", "icon-512.png", "maskable-192.png", "maskable-512.png", "apple-touch-icon.png"]) {
    if (!assets.includes("/icons/" + icon)) throw new Error(`Missing PWA icon: ${icon}`);
  }
  let buildInfo = {};
  try { buildInfo = JSON.parse(await readFile(resolve(root, "build-info.json"), "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const template = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const hash = createHash("sha256").update(template);
  for (const url of [...new Set([...Object.values(documents), ...assets])].sort()) {
    let content = await readFile(resolve(root, "." + url));
    if (url.endsWith(".html")) {
      // Idempotent if the postbuild step is repeated.
      content = Buffer.from(content.toString().replace(/<meta name="ruang-ujian-build" content="[^"]*"\s*\/?>/g, ""));
    }
    hash.update(url).update(content);
  }
  const fingerprint = hash.digest("hex").slice(0, 20);
  if (buildInfo.buildId !== undefined && (typeof buildInfo.buildId !== "string" || !/^[a-zA-Z0-9._-]{1,160}$/.test(buildInfo.buildId))) {
    throw new Error("build-info.buildId must be a safe, unique artifact identifier.");
  }
  const version = buildInfo.buildId || fingerprint;
  const config = { version, fingerprint, buildInfo, documents, assets };
  for (const url of Object.values(documents)) {
    const path = resolve(root, "." + url);
    const html = (await readFile(path, "utf8")).replace(/<meta name="ruang-ujian-build" content="[^"]*"\s*\/?>/g, "");
    await writeFile(path, html.replace("</head>", `<meta name="ruang-ujian-build" content="${version}"/></head>`));
  }
  const marker = "const PWA = null; // PWA_BUILD_CONFIG";
  if (!template.includes(marker)) throw new Error("Worker build marker missing");
  await writeFile(resolve(root, "sw.js"), template.replace(marker, `const PWA = ${JSON.stringify(config)};`));
  await writeFile(resolve(root, "pwa-build.json"), JSON.stringify(config, null, 2) + "\n");
  console.log(`PWA ${version}: ${Object.keys(documents).length} public shells, ${assets.length} assets`);
  return config;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildPwa(process.argv[2]);
}
