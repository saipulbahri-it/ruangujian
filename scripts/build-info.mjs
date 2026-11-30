import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const sha = (value) =>
  typeof value === "string" && /^[a-f0-9]{40}$/i.test(value)
    ? value.toLowerCase()
    : null;

export function createBuildInfo({
  cwd = process.cwd(),
  env = process.env,
} = {}) {
  let sourceIsCheckoutRoot = false;
  try {
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    sourceIsCheckoutRoot = realpathSync(root) === realpathSync(cwd);
  } catch {
    // An exported source tree must not inherit an enclosing checkout identity.
  }
  const git = (...args) => {
    if (!sourceIsCheckoutRoot) return null;
    try {
      return execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      return null;
    }
  };
  const pkg = JSON.parse(readFileSync(resolve(cwd, "package.json"), "utf8"));
  const require = createRequire(resolve(cwd, "package.json"));
  const dependency = (name) => {
    try {
      return require(`${name}/package.json`).version;
    } catch {
      return null;
    }
  };
  const commit = sha(env.CF_PAGES_COMMIT_SHA) ?? sha(git("rev-parse", "HEAD"));
  const branchCandidate =
    env.CF_PAGES_BRANCH ?? git("branch", "--show-current");
  const branch =
    branchCandidate && /^[a-zA-Z0-9._/-]{1,120}$/.test(branchCandidate)
      ? branchCandidate
      : null;
  const status = git("status", "--porcelain", "--untracked-files=normal");
  const builtAt = new Date().toISOString();
  const history = (git("log", "-12", "--format=%H%x09%cI%x09%s") ?? "")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      const [id, date, ...subject] = line.split("\t");
      return sha(id)
        ? [{ commit: id, date, subject: subject.join(" ").slice(0, 180) }]
        : [];
    });
  return {
    schemaVersion: 1,
    appVersion: pkg.version,
    commit,
    branch,
    builtAt,
    dirty: status === null ? null : status.length > 0,
    buildId: createHash("sha256")
      .update(`${commit}:${builtAt}:${randomUUID()}`)
      .digest("hex")
      .slice(0, 24),
    mode: env.NEXT_PUBLIC_APP_MODE === "demo" ? "demo" : "live",
    frameworks: { next: dependency("next"), react: dependency("react") },
    history,
  };
}
