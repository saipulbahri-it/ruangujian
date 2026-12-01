import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";

// Loopback-only static app + synthetic first-party API. No proxy or database.
const root = resolve("out");
const types = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".txt": "text/plain", ".ico": "image/x-icon",
};
createServer(async (req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  const json = (status, data, headers = {}) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
    res.end(JSON.stringify(data));
  };
  if (path === "/api/exam/join" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(body);
    if (payload.sessionCode === "SCHEDULED")
      return json(409, { error: { code: "SESSION_NOT_STARTED" } });
    if (payload.sessionCode !== "SAFARI-TEST" || payload.participantCode !== "01" || payload.pin !== "012345")
      return json(401, { error: { code: "INVALID_CREDENTIALS" } });
    return json(200, { ok: true }, {
      "Set-Cookie": "ru_student=synthetic; HttpOnly; SameSite=Lax; Path=/",
    });
  }
  if (path === "/api/student/me") {
    if (!req.headers.cookie?.split(";").some((cookie) => cookie.trim() === "ru_student=synthetic"))
      return json(401, { error: { code: "UNAUTHENTICATED" } });
    return json(200, {
      participant: {
        id: "synthetic-student", name: "Peserta Uji Safari", code: "01",
        sessionId: "synthetic-session", status: "open", title: "Ujian sintetis",
        classroom: "IV-A", duration: 90, questionCount: 40,
      },
      attempt: null,
    });
  }
  if (path.startsWith("/api/")) return json(404, { error: { code: "NOT_FOUND" } });
  const file = resolve(root, `.${decodeURIComponent(path)}`);
  if (file !== root && !file.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  for (const candidate of [file, `${file}.html`, resolve(file, "index.html")]) {
    try {
      if (!(await stat(candidate)).isFile()) continue;
      const body = await readFile(candidate);
      res.writeHead(200, { "Content-Type": types[extname(candidate)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      return res.end(body);
    } catch { /* Try Next static-export alternatives. */ }
  }
  res.writeHead(404);
  res.end();
}).listen(3181, "127.0.0.1", () => console.log("Synthetic Safari preview: http://127.0.0.1:3181"));
