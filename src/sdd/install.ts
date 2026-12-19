/**
 * Installs the bundled SDD protocol into a thread's checkout; send only after `ensureSddProtocol`
 * resolves, since it throws `SddInstallError` when the checkout cannot be trusted. Only
 * `.sigma/sdd/<version>/` is read or written: the whole bundle is read first, a missing file is
 * written, a differing one is never replaced, and the manifest is written last.
 */

import type { EnvironmentId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

// A manifest that does not match the bundle is refused, so bump this whenever bundled content changes.
export const SDD_PROTOCOL_VERSION = "2";
export const SDD_ROOT = ".sigma/sdd";
export const SDD_MANIFEST_FILE = "manifest.json";

/** What a read with `allowMissing: true` resolves to. */
export type SddFileRead =
  | { readonly exists: false }
  | {
      readonly exists: true;
      readonly contents: string;
      /** False when the read was truncated, or a link takes the path outside the checkout. */
      readonly writable: boolean;
    };

/**
 * The environment's project file RPCs, bound to one environment. `readFile` must resolve a missing
 * file as `{ exists: false }` and throw on every other failure. `writeFile` must create missing
 * parent directories (the upstream RPC does) and throw on failure. Paths are checkout-relative.
 */
export interface SddFileRpc {
  readonly readFile: (cwd: string, relativePath: string) => Promise<SddFileRead>;
  readonly writeFile: (cwd: string, relativePath: string, contents: string) => Promise<void>;
}

export interface SddManifest {
  readonly version: string;
  readonly files: Readonly<Record<string, string>>;
}

export type SddInstallStatus = "installed" | "completed" | "unchanged";

export interface SddInstallResult {
  /**
   * `installed`: everything was written by this call. `completed`: some files were already there
   * and the rest, or the manifest, were written. `unchanged`: verified, nothing written.
   */
  readonly status: SddInstallStatus;
  /** Checkout-relative folder that holds the protocol, e.g. `.sigma/sdd/2`. */
  readonly directory: string;
  /** Checkout-relative paths written by this call, in order; the manifest comes last when written. */
  readonly written: readonly string[];
}

const SddInstallErrorCode = Schema.Literals([
  "invalid-cwd",
  "invalid-files",
  "unsafe-path",
  "read-failed",
  "not-writable",
  "tampered",
  "manifest-invalid",
  "write-failed",
  "verify-failed",
]);
export type SddInstallErrorCode = typeof SddInstallErrorCode.Type;

export class SddInstallError extends Schema.TaggedError<SddInstallError>()("SddInstallError", {
  code: SddInstallErrorCode,
  message: Schema.String,
  /** Checkout-relative path the error is about, or null. */
  path: Schema.NullOr(Schema.String),
}) {}

function installError(
  code: SddInstallErrorCode,
  message: string,
  path: string | null = null,
): SddInstallError {
  return new SddInstallError({ code, message, path });
}

/** Most file reads in flight at once; each read is a round trip to the environment. */
export const SDD_READ_CONCURRENCY = 8;
const MAX_FILES = 200;
const MAX_PATH_LENGTH = 200;
// The file RPC reads at most 1 MiB; a larger file could never be verified again.
const MAX_FILE_BYTES = 1024 * 1024;
const encoder = new TextEncoder();

// Hand-rolled SHA-256: crypto.subtle needs a secure context, which a remote HTTP environment may lack.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256 of the UTF-8 bytes of `text`, as 64 lowercase hex characters. */
export function sha256Hex(text: string): string {
  const bytes = encoder.encode(text);
  const bitLength = bytes.length * 8;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(padded.length - 4, bitLength >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (value: number, bits: number) => (value >>> bits) | (value << (32 - bits));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15]!;
      const w2 = w[i - 2]!;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h[0]!;
    let b = h[1]!;
    let c = h[2]!;
    let d = h[3]!;
    let e = h[4]!;
    let f = h[5]!;
    let g = h[6]!;
    let hh = h[7]!;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const choice = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + choice + K[i]! + w[i]!) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + majority) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }
  return Array.from(h, (word) => word.toString(16).padStart(8, "0")).join("");
}

// A conservative file name alphabet: no spaces, backslashes, drive letters, `~`, or NTFS stream
// and 8.3 tricks, and no leading dot, so `.git`, `.env` and similar names can never match.
const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

function unsafeKey(key: string, why: string): never {
  throw installError(
    "unsafe-path",
    `Refusing to install the SDD protocol: bundled file name ${JSON.stringify(key)} ${why}. ` +
      "This is a bug in the app bundle; reinstall or update Sigma UI.",
    key,
  );
}

function checkRelativeKey(key: string): void {
  if (key.length === 0 || key.length > MAX_PATH_LENGTH) unsafeKey(key, "has an unsupported length");
  for (const segment of key.split("/")) {
    if (segment === "" || segment === "." || segment === "..")
      unsafeKey(key, "is not a clean relative path");
    if (!SEGMENT.test(segment)) unsafeKey(key, "contains characters that are not allowed");
    if (segment.endsWith(".") || segment.toLowerCase() === "git")
      unsafeKey(key, "uses a reserved name");
  }
  if (key.toLowerCase() === SDD_MANIFEST_FILE) unsafeKey(key, "collides with the manifest");
}

function normalizeBundle(files: Readonly<Record<string, string>>): ReadonlyMap<string, string> {
  const keys = Object.keys(files).toSorted();
  if (keys.length === 0 || keys.length > MAX_FILES)
    throw installError(
      "invalid-files",
      `The bundled SDD protocol has ${keys.length} files; expected between 1 and ${MAX_FILES}.`,
    );
  // Names that differ only by case are one file on a case-insensitive disk.
  const folded = new Set<string>();
  const folders = new Set<string>();
  const bundle = new Map<string, string>();
  for (const key of keys) {
    checkRelativeKey(key);
    const lower = key.toLowerCase();
    if (folded.has(lower))
      unsafeKey(key, "collides with another bundled name on a case-insensitive disk");
    folded.add(lower);
    const contents = files[key];
    if (typeof contents !== "string" || contents.includes("\0"))
      throw installError(
        "invalid-files",
        `Bundled SDD file ${JSON.stringify(key)} must be non-binary text.`,
        key,
      );
    // The RPC strips a BOM on read, so a bundled one could never verify.
    if (contents.startsWith("﻿") || encoder.encode(contents).length > MAX_FILE_BYTES)
      throw installError(
        "invalid-files",
        `Bundled SDD file ${JSON.stringify(key)} starts with a BOM or is larger than 1 MiB.`,
        key,
      );
    const parts = lower.split("/");
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/"));
    bundle.set(key, contents);
  }
  for (const key of keys)
    if (folders.has(key.toLowerCase())) unsafeKey(key, "is also used as a folder");
  return bundle;
}

function checkVersion(version: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(version) || version.includes(".."))
    throw installError(
      "invalid-files",
      `SDD protocol version ${JSON.stringify(version)} is not a safe folder name.`,
    );
}

function checkCwd(cwd: string): void {
  if (typeof cwd !== "string" || cwd.trim() === "" || cwd.includes("\0"))
    throw installError(
      "invalid-cwd",
      "The thread has no checkout folder, so the SDD protocol cannot be installed. " +
        "Open the thread in a project or worktree and try again.",
    );
}

/** The manifest text for a bundle: sorted keys, two-space JSON, trailing newline. */
export function serializeManifest(
  version: string,
  files: Readonly<Record<string, string>> | ReadonlyMap<string, string>,
): string {
  const entries = files instanceof Map ? [...files] : Object.entries(files);
  const digests: Record<string, string> = {};
  for (const [key, contents] of entries.toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    digests[key] = sha256Hex(contents);
  const manifest: SddManifest = { version, files: digests };
  return JSON.stringify(manifest, null, 2) + "\n";
}

export interface EnsureSddProtocolInput {
  /** The environment the thread's checkout lives on. Used for the default `rpc` and to scope locking. */
  readonly environmentId: EnvironmentId | string;
  /** The exact checkout of the active thread: its worktree path, not the project root. */
  readonly cwd: string;
  /** Bundled files by path relative to the version folder: `core.md`, `stages/*.md`, `templates/*`. */
  readonly files: Readonly<Record<string, string>>;
  /** Defaults to {@link SDD_PROTOCOL_VERSION}. */
  readonly version?: string;
  /** Overrides the environment file RPC; tests pass a mock file system here. */
  readonly rpc?: SddFileRpc;
}

/**
 * Makes the checkout hold exactly the bundled protocol, or throws `SddInstallError`; reads only
 * when everything verifies. Calls per environment, checkout and version are serialized. The file
 * RPC has no create-exclusive write, so a file created between the pre-write read and the write is
 * replaced; the next send detects any difference.
 */
export function ensureSddProtocol(input: EnsureSddProtocolInput): Promise<SddInstallResult> {
  const version = input.version ?? SDD_PROTOCOL_VERSION;
  try {
    checkCwd(input.cwd);
    checkVersion(version);
  } catch (error) {
    return Promise.reject(error);
  }
  const key = `${input.environmentId}\u0000${input.cwd}\u0000${version}`;
  const run = (queues.get(key) ?? Promise.resolve()).then(() => install(input, version));
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  queues.set(key, tail);
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key);
  });
  return run;
}

const queues = new Map<string, Promise<void>>();

function reason(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "unknown error";
}

async function readFile(rpc: SddFileRpc, cwd: string, path: string): Promise<SddFileRead> {
  try {
    return await rpc.readFile(cwd, path);
  } catch (error) {
    throw installError(
      "read-failed",
      `Could not read ${path} in this checkout (${reason(error)}). ` +
        "Check that the folder exists, is readable and is not blocked by a file or broken link at " +
        ".sigma, then send again.",
      path,
    );
  }
}

async function writeFile(rpc: SddFileRpc, cwd: string, path: string, contents: string) {
  try {
    await rpc.writeFile(cwd, path, contents);
  } catch (error) {
    throw installError(
      "write-failed",
      `Could not write ${path} (${reason(error)}). The install is incomplete and is finished on ` +
        "the next send; if it keeps failing, check the folder's permissions.",
      path,
    );
  }
}

function resetAdvice(directory: string): string {
  return (
    `Move or delete ${directory} (or restore it from version control) and send again; ` +
    "the protocol is then installed fresh."
  );
}

// A link that stays inside the checkout is followed; only one that leaves it is refused.
function notWritable(directory: string, path: string): SddInstallError {
  return installError(
    "not-writable",
    `${path} is a link that leaves this checkout, or is too large to verify. ` +
      resetAdvice(directory),
    path,
  );
}

/** `true` when the read is exactly `expected`, `false` when the file is absent, otherwise throws. */
function judgeFile(file: SddFileRead, directory: string, path: string, expected: string): boolean {
  if (!file.exists) return false;
  if (!file.writable) throw notWritable(directory, path);
  if (file.contents !== expected)
    throw installError(
      "tampered",
      `${path} differs from the bundled protocol file, so Sigma will not overwrite it. ` +
        resetAdvice(directory),
      path,
    );
  return true;
}

/** Like `judgeFile` for the manifest, which has its own error code. */
function judgeManifest(
  file: SddFileRead,
  directory: string,
  path: string,
  expected: string,
): boolean {
  if (!file.exists) return false;
  if (!file.writable) throw notWritable(directory, path);
  if (file.contents !== expected)
    throw installError(
      "manifest-invalid",
      `${path} does not match the SDD protocol bundled with this app (it was edited, or ` +
        `written by another version). ${resetAdvice(directory)}`,
      path,
    );
  return true;
}

interface Expectation {
  readonly path: string;
  readonly contents: string;
}

/**
 * Reads every expectation with at most `SDD_READ_CONCURRENCY` calls in flight and judges them in
 * list order, so which problem is reported never depends on which read finished first. After a
 * read fails no new read starts. Resolves to whether each file is present and exact; with
 * `requirePresent`, an absent file throws `verify-failed` instead.
 */
async function readAndJudge(
  rpc: SddFileRpc,
  cwd: string,
  directory: string,
  items: readonly Expectation[],
  requirePresent: boolean,
): Promise<boolean[]> {
  const reads: (SddFileRead | undefined)[] = new Array(items.length);
  const failures = new Map<number, SddInstallError>();
  let next = 0;
  const worker = async () => {
    while (failures.size === 0 && next < items.length) {
      const index = next++;
      try {
        reads[index] = await readFile(rpc, cwd, items[index]!.path);
      } catch (error) {
        failures.set(index, error as SddInstallError);
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(SDD_READ_CONCURRENCY, items.length) }, () => worker()),
  );

  // Reads start in list order and always finish, so every entry before the first failure is set.
  const present: boolean[] = [];
  for (const [index, item] of items.entries()) {
    const failure = failures.get(index);
    if (failure) throw failure;
    const exact = judgeFile(reads[index]!, directory, item.path, item.contents);
    if (!exact && requirePresent)
      throw installError(
        "verify-failed",
        `${item.path} was written but cannot be read back. The install is incomplete; send again.`,
        item.path,
      );
    present.push(exact);
  }
  return present;
}

async function install(input: EnsureSddProtocolInput, version: string): Promise<SddInstallResult> {
  const { cwd } = input;
  const rpc = input.rpc ?? createEnvironmentSddFileRpc(input.environmentId as EnvironmentId);
  const bundle = normalizeBundle(input.files);
  const directory = `${SDD_ROOT}/${version}`;
  const manifestPath = `${directory}/${SDD_MANIFEST_FILE}`;
  const manifestSource = serializeManifest(version, bundle);

  // The manifest decides whether this is a first or interrupted install or a finished one.
  const manifestExists = judgeManifest(
    await readFile(rpc, cwd, manifestPath),
    directory,
    manifestPath,
    manifestSource,
  );

  // Check every file before writing any: one that differs fails the call with nothing changed.
  const expected: Expectation[] = [...bundle].map(([file, contents]) => ({
    path: `${directory}/${file}`,
    contents,
  }));
  const present = await readAndJudge(rpc, cwd, directory, expected, false);

  // A user can create or edit a missing path after the checks above, so each is read once more
  // right before it is written. A path that now holds other bytes is never replaced.
  const written: Expectation[] = [];
  for (const [index, item] of expected.entries()) {
    if (present[index]) continue;
    const current = await readFile(rpc, cwd, item.path);
    if (judgeFile(current, directory, item.path, item.contents)) continue;
    await writeFile(rpc, cwd, item.path, item.contents);
    written.push(item);
  }
  // Read back what was written, so the manifest never vouches for bytes that did not land.
  await readAndJudge(rpc, cwd, directory, written, true);

  const writtenPaths = written.map((item) => item.path);
  if (!manifestExists) {
    const current = await readFile(rpc, cwd, manifestPath);
    if (!judgeManifest(current, directory, manifestPath, manifestSource)) {
      await writeFile(rpc, cwd, manifestPath, manifestSource);
      writtenPaths.push(manifestPath);
    }
    const confirmed = await readFile(rpc, cwd, manifestPath);
    if (!confirmed.exists || confirmed.contents !== manifestSource)
      throw installError(
        "verify-failed",
        `${manifestPath} was written but does not read back the same. Send again.`,
        manifestPath,
      );
  }

  return {
    status:
      writtenPaths.length === 0
        ? "unchanged"
        : writtenPaths.length === bundle.size + 1
          ? "installed"
          : "completed",
    directory,
    written: writtenPaths,
  };
}

export type SddRpcOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string | null };

export interface SddRpcReadValue {
  readonly exists?: boolean | undefined;
  readonly contents: string;
  readonly truncated: boolean;
  readonly readOnly?: boolean | undefined;
}

/** The two project file calls, already bound to one environment. */
export interface SddFileTransport {
  readonly read: (input: {
    readonly cwd: string;
    readonly relativePath: string;
    readonly allowMissing: true;
  }) => Promise<SddRpcOutcome<SddRpcReadValue>>;
  readonly write: (input: {
    readonly cwd: string;
    readonly relativePath: string;
    readonly contents: string;
  }) => Promise<SddRpcOutcome<unknown>>;
}

function unwrap<T>(outcome: SddRpcOutcome<T>): T {
  if (!outcome.ok) throw new Error(outcome.message ?? "Request failed.");
  return outcome.value;
}

/** Maps transport outcomes to `SddFileRpc`: a read is writable only when whole and not a foreign link. */
export function createSddFileRpc(transport: SddFileTransport): SddFileRpc {
  return {
    async readFile(cwd, relativePath) {
      const value = unwrap(await transport.read({ cwd, relativePath, allowMissing: true }));
      if (value.exists === false) return { exists: false };
      return {
        exists: true,
        contents: value.contents,
        writable: !value.truncated && value.readOnly !== true,
      };
    },
    async writeFile(cwd, relativePath, contents) {
      unwrap(await transport.write({ cwd, relativePath, contents }));
    },
  };
}

let runtime: Promise<{
  readonly executeAtomQuery: typeof import("@t3tools/client-runtime/state/runtime").executeAtomQuery;
  readonly runAtomCommand: typeof import("@t3tools/client-runtime/state/runtime").runAtomCommand;
  readonly squashAtomCommandFailure: typeof import("@t3tools/client-runtime/state/runtime").squashAtomCommandFailure;
  readonly thrownErrorMessage: typeof import("@t3tools/client-runtime/errors").thrownErrorMessage;
  readonly appAtomRegistry: typeof import("~/rpc/atomRegistry").appAtomRegistry;
  readonly projectEnvironment: typeof import("~/state/projects").projectEnvironment;
  readonly m: typeof import("~/i18n/messages").m;
}> | null = null;

// Loaded on first use, so this module stays importable without the app runtime.
function loadRuntime() {
  runtime ??= Promise.all([
    import("@t3tools/client-runtime/errors"),
    import("@t3tools/client-runtime/state/runtime"),
    import("~/rpc/atomRegistry"),
    import("~/state/projects"),
    import("~/i18n/messages"),
  ]).then(([errors, state, registry, projects, messages]) => ({
    executeAtomQuery: state.executeAtomQuery,
    runAtomCommand: state.runAtomCommand,
    squashAtomCommandFailure: state.squashAtomCommandFailure,
    thrownErrorMessage: errors.thrownErrorMessage,
    appAtomRegistry: registry.appAtomRegistry,
    projectEnvironment: projects.projectEnvironment,
    m: messages.m,
  }));
  runtime.catch(() => {
    runtime = null;
  });
  return runtime;
}

/** File RPC for one environment, with the same read and write calls `capsules.ts` makes. */
export function createEnvironmentSddFileRpc(environmentId: EnvironmentId): SddFileRpc {
  return createSddFileRpc({
    async read(input) {
      const app = await loadRuntime();
      const result = await app.executeAtomQuery(
        app.appAtomRegistry,
        app.projectEnvironment.readFile({ environmentId, input }),
        { label: "Read SDD protocol", refresh: true, reportFailure: false, reportDefect: false },
      );
      if (result._tag === "Failure")
        return {
          ok: false,
          message: app.thrownErrorMessage(app.squashAtomCommandFailure(result), app.m),
        };
      return { ok: true, value: result.value };
    },
    async write(input) {
      const app = await loadRuntime();
      const result = await app.runAtomCommand(
        app.appAtomRegistry,
        app.projectEnvironment.writeFile,
        { environmentId, input },
        { label: "Install SDD protocol", reportFailure: false },
      );
      if (result._tag === "Failure")
        return {
          ok: false,
          message: app.thrownErrorMessage(app.squashAtomCommandFailure(result), app.m),
        };
      return { ok: true, value: result.value };
    },
  });
}
