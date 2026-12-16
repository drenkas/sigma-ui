import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { detectInstalledVersion } from "./installed.mjs";
import { fetchSource, resolveRelease } from "./upstream.mjs";

const root = resolve(import.meta.dirname, "..");
const pinPath = join(root, "t3-version.json");
const work = join(root, ".work");
const json = (value) => JSON.stringify(value, null, 2) + "\n";

function run(cwd, command, args, overrides = {}) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(VITE_|GIT_|T3CODE_|VERCEL_|APP_VERSION$|NODE_ENV$|GITHUB_REPOSITORY$)/.test(key))
      delete env[key];
  }
  execFileSync(command, args, { cwd, env: { ...env, ...overrides }, stdio: "inherit" });
}

export async function overlay(source, project = root) {
  const patch = join(project, "patches/web.patch");
  const checksum = (await readFile(patch + ".sha256", "utf8")).split(" ")[0];
  if (
    createHash("sha256")
      .update(await readFile(patch))
      .digest("hex") !== checksum
  ) {
    throw new Error(
      "Integration patch checksum mismatch. Check patches/web.patch before building.",
    );
  }
  if (!(await stat(join(source, ".git"))).isDirectory())
    throw new Error("Expected an isolated Git checkout");
  const components = join(source, "apps/web/src/components/sigma");
  const scenarios = (await readdir(join(project, "scenarios"))).filter((name) =>
    name.endsWith(".e2e.ts"),
  );
  for (const path of [
    components,
    ...scenarios.map((name) => join(source, "scripts/scenarios", name)),
  ]) {
    if (existsSync(path)) throw new Error("Upstream already contains " + path);
  }
  run(source, "git", ["apply", "--whitespace=error", patch]);
  await mkdir(components);
  await cp(join(project, "src"), components, { recursive: true });
  for (const name of scenarios) {
    await cp(join(project, "scenarios", name), join(source, "scripts/scenarios", name), {
      force: false,
      errorOnExist: true,
    });
  }
}

async function compile(source, version) {
  const web = join(source, "apps/web");
  const bin = (name) => join(source, "node_modules/.bin", name);
  run(source, "pnpm", ["install", "--frozen-lockfile"]);
  run(web, join(web, "node_modules/.bin/gt"), ["generate"]);
  run(web, bin("effect-tsgo"), ["tsrs", "--noEmit"]);
  run(source, bin("vp"), [
    "test",
    "run",
    "apps/web/src/components/sigma",
    "apps/web/src/components/chat/composerPromptHistory.test.ts",
  ]);
  run(web, bin("vp"), ["build"], { APP_VERSION: version, T3CODE_WEB_SOURCEMAP: "0" });
  return join(web, "dist");
}

export async function publish(output, destination, pin) {
  if (!(await stat(join(output, "index.html"))).isFile()) throw new Error("Missing index.html");
  const marker = ".sigma-ui.json";
  await writeFile(join(output, marker), json(pin));
  await mkdir(resolve(destination, ".."), { recursive: true });
  const previous = destination + ".previous";
  async function checkBuild(path) {
    const installed = JSON.parse(await readFile(join(path, marker), "utf8"));
    if (installed.version !== pin.version || installed.commit !== pin.commit) {
      throw new Error("Existing build has a different T3 pin. Choose a clean output folder.");
    }
    if (!(await stat(join(path, "index.html"))).isFile())
      throw new Error("Incomplete build at " + path);
  }
  if (existsSync(previous)) {
    await checkBuild(previous);
    if (existsSync(destination)) {
      await checkBuild(destination);
      await rm(previous, { recursive: true });
    } else {
      await rename(previous, destination);
    }
  }
  if (existsSync(destination)) {
    await checkBuild(destination);
    await rename(destination, previous);
    try {
      await rename(output, destination);
    } catch (error) {
      await rename(previous, destination);
      throw error;
    }
    await rm(previous, { recursive: true });
  } else {
    await rename(output, destination);
  }
}

async function main(args) {
  const keep = args.includes("--keep-source");
  const pinned = args.includes("--pinned");
  const positional = args.filter((arg) => arg !== "--keep-source" && arg !== "--pinned");
  const explicit = positional.length === 2 && positional[0] === "update";
  if (positional.length && !explicit)
    throw new Error("Usage: npm run build [-- --pinned] or npm run update -- <version>");
  const current = JSON.parse(await readFile(pinPath, "utf8"));
  let target = explicit ? positional[1] : current.version;
  if (!explicit && !pinned) {
    const installed = await detectInstalledVersion();
    if (installed === null) {
      console.log("No installed T3 Code app found. Building the pinned version", current.version);
    } else if (installed !== current.version) {
      console.log("Installed T3 Code is", installed + "; pinned is", current.version);
      target = installed;
    }
  }
  const update = target !== current.version || explicit;
  const pin = update ? await resolveRelease(target) : current;
  if (pin.version === current.version && pin.commit !== current.commit) {
    throw new Error("The release tag moved. Verify the upstream commit before changing the pin.");
  }

  await mkdir(work, { recursive: true });
  const source = await mkdtemp(join(work, "t3-"));
  try {
    console.log("Fetching T3", pin.version, pin.commit);
    await fetchSource(pin, source);
    await overlay(source);
    const output = await compile(source, pin.version);
    const destination = join(root, "dist", pin.version);
    await publish(output, destination, pin);
    if (update && pin.version !== current.version) {
      const next = join(source, ".sigma-ui-next.json");
      await writeFile(next, json(pin), { flag: "wx" });
      await rename(next, pinPath);
    }
    console.log("In T3 Code, choose View → Use Custom Frontend… and select", destination);
  } finally {
    if (keep) console.log("Source checkout retained at", source);
    else await rm(source, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
