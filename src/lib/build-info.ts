export type BuildInfo = {
  schemaVersion: number;
  appVersion: string;
  commit: string | null;
  branch: string | null;
  builtAt: string | null;
  dirty: boolean | null;
  buildId: string | null;
  mode: string;
  frameworks: { next: string | null; react: string | null };
  history: { commit: string; date: string; subject: string }[];
};

export const buildInfo: BuildInfo = process.env.NEXT_PUBLIC_BUILD_INFO
  ? JSON.parse(process.env.NEXT_PUBLIC_BUILD_INFO)
  : {
      schemaVersion: 1,
      appVersion: "tidak diketahui",
      commit: null,
      branch: null,
      builtAt: null,
      dirty: null,
      buildId: null,
      mode: "live",
      frameworks: { next: null, react: null },
      history: [],
    };

export function deploymentEnvironment(hostname: string, port = "") {
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname))
    return port === "8788" ? "QA" : "Local / pengujian";
  if (hostname === "ruang-ujian-sd.pages.dev") return "Production";
  for (const name of ["demo", "dev", "staging"])
    if (hostname === `${name}.ruang-ujian-sd.pages.dev`)
      return name === "dev" ? "Dev" : name === "demo" ? "Demo" : "Staging";
  return "Preview / domain lain";
}
