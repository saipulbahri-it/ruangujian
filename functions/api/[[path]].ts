export const onRequest = async (context: {
  request: Request;
  env: { SUPABASE_API_URL: string; SUPABASE_API_URL_DEMO?: string };
}): Promise<Response> => {
  const url = new URL(context.request.url);
  const demo =
    url.hostname === "demo.ruang-ujian-sd.pages.dev" ||
    url.hostname.startsWith("demo.");
  const base = demo
    ? context.env.SUPABASE_API_URL_DEMO
    : context.env.SUPABASE_API_URL;
  if (!base)
    return Response.json(
      {
        error: {
          code: "NOT_CONFIGURED",
          message: demo
            ? "Layanan demo belum terhubung. Hubungi admin."
            : "Layanan ujian belum terhubung. Hubungi guru.",
        },
      },
      { status: 503 },
    );
  const target = new URL(base.replace(/\/$/, "") + url.pathname + url.search);
  if (!["https:", "http:"].includes(target.protocol))
    return new Response("Invalid backend", { status: 503 });
  const headers = new Headers();
  for (const key of ["cookie", "content-type", "origin"]) {
    const value = context.request.headers.get(key);
    if (value) headers.set(key, value);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(target, {
      method: context.request.method,
      headers,
      body: ["GET", "HEAD"].includes(context.request.method)
        ? undefined
        : context.request.body,
      redirect: "manual",
      signal: controller.signal,
    });
    const outgoing = new Headers(response.headers);
    outgoing.set("Cache-Control", "no-store, private");
    outgoing.set("X-Content-Type-Options", "nosniff");
    outgoing.set("X-Frame-Options", "DENY");
    for (const key of [
      "access-control-allow-origin",
      "access-control-allow-credentials",
    ])
      outgoing.delete(key);
    return new Response(response.body, {
      status: response.status,
      headers: outgoing,
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "BACKEND_UNAVAILABLE",
          message:
            "Server belum merespons. Jawaban lokal tetap dipertahankan; coba lagi.",
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    clearTimeout(timer);
  }
};
