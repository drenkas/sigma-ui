import { execFile } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const OFFICIAL_REMOTE = "https://github.com/pingdotgg/t3code.git";

const NUM = "(?:0|[1-9]\\d*)";
const VERSION_RE = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-nightly\\.\\d{8}\\.${NUM})?$`);
const SHA_RE = /^[0-9a-f]{40}$/;

// Allowlisted env: no ambient GIT_* settings, no credentials, no user config.
const PASSTHROUGH = [
  "PATH",
  "TMPDIR",
  "LANG",
  "LC_ALL",
  "HTTPS_PROXY",
  "https_proxy",
  "HTTP_PROXY",
  "http_proxy",
  "NO_PROXY",
  "no_proxy",
  "ALL_PROXY",
  "SSL_CERT_FILE",
  "SSL_CERT_DIR",
];

function gitEnv(remote) {
  const env = {};
  for (const key of PASSTHROUGH) if (process.env[key] !== undefined) env[key] = process.env[key];
  env.GIT_CONFIG_GLOBAL = "/dev/null";
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.GIT_TERMINAL_PROMPT = "0";
  env.GIT_ASKPASS = "true";
  env.GIT_ALLOW_PROTOCOL = remote === OFFICIAL_REMOTE ? "https" : "https:file";
  return env;
}

const HARDENING = [
  "-c",
  "core.hooksPath=/dev/null",
  "-c",
  "credential.helper=",
  "-c",
  "core.fsmonitor=false",
  "-c",
  "advice.detachedHead=false",
];

async function git(args, { cwd, remote }) {
  try {
    const { stdout } = await run("git", [...HARDENING, ...args], {
      cwd,
      env: gitEnv(remote),
      timeout: 300_000,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    const detail = String(error.stderr ?? error.message ?? "")
      .trim()
      .split("\n")
      .slice(-3)
      .join(" | ");
    throw new Error(`git ${args[0]} failed${detail ? `: ${detail}` : ""}`);
  }
}

function assertVersion(version) {
  if (typeof version !== "string" || !VERSION_RE.test(version)) {
    throw new Error(`Invalid version: ${JSON.stringify(version)}`);
  }
}

// `options.remote` exists for tests against a local repository.
export async function resolveRelease(version, { remote = OFFICIAL_REMOTE } = {}) {
  assertVersion(version);
  const ref = `refs/tags/v${version}`;
  const out = await git(["ls-remote", remote, ref, `${ref}^{}`], { remote });
  let direct;
  let peeled;
  for (const line of out.split("\n")) {
    const [sha, name] = line.trim().split(/\s+/);
    if (name === ref) direct = sha;
    else if (name === `${ref}^{}`) peeled = sha;
  }
  const commit = peeled ?? direct;
  if (!commit) throw new Error(`Release tag v${version} not found`);
  if (!SHA_RE.test(commit)) throw new Error(`Unexpected commit id for v${version}`);
  return { version, commit };
}

export async function fetchSource(pin, directory, { remote = OFFICIAL_REMOTE } = {}) {
  if (!pin || typeof pin !== "object") throw new Error("Invalid pin");
  assertVersion(pin.version);
  if (typeof pin.commit !== "string" || !SHA_RE.test(pin.commit)) {
    throw new Error(`Invalid commit SHA: ${JSON.stringify(pin.commit)}`);
  }
  if (typeof directory !== "string" || !isAbsolute(directory)) {
    throw new Error("Directory must be an absolute path");
  }
  const info = await stat(directory).catch(() => null);
  if (!info?.isDirectory()) throw new Error("Directory must exist");
  if ((await readdir(directory)).length > 0) throw new Error("Directory must be empty");

  const ref = `refs/tags/v${pin.version}`;
  const opts = { cwd: directory, remote };
  await git(["init", "-q", "--template="], opts);
  await git(
    ["fetch", "-q", "--depth=1", "--no-tags", "--no-recurse-submodules", remote, `+${ref}:${ref}`],
    opts,
  );
  const actual = (await git(["rev-parse", "--verify", `${ref}^{commit}`], opts)).trim();
  if (actual !== pin.commit) {
    throw new Error(`Tag v${pin.version} resolves to ${actual}, expected ${pin.commit}`);
  }
  await git(["checkout", "-q", "--detach", "--force", pin.commit], opts);
  const head = (await git(["rev-parse", "HEAD"], opts)).trim();
  if (head !== pin.commit) throw new Error(`Checked out ${head}, expected ${pin.commit}`);
  return { version: pin.version, commit: pin.commit };
}
