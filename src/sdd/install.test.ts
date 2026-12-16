import { describe, expect, it, vi } from "vite-plus/test";

import {
  SDD_READ_CONCURRENCY,
  SddInstallError,
  type SddFileRead,
  type SddFileRpc,
  createEnvironmentSddFileRpc,
  ensureSddProtocol,
  serializeManifest,
  sha256Hex,
} from "./install";

const runtime = vi.hoisted(() => ({
  readResult: null as unknown,
  commandResult: null as unknown,
  calls: [] as { kind: string; input: unknown }[],
}));

vi.mock("@t3tools/client-runtime/errors", () => ({
  thrownErrorMessage: (error: unknown) => (error instanceof Error ? error.message : null),
}));
vi.mock("@t3tools/client-runtime/state/runtime", () => ({
  executeAtomQuery: async (_registry: unknown, query: unknown) => {
    runtime.calls.push({ kind: "read", input: query });
    return runtime.readResult;
  },
  runAtomCommand: async (_registry: unknown, _command: unknown, input: unknown) => {
    runtime.calls.push({ kind: "write", input });
    return runtime.commandResult;
  },
  squashAtomCommandFailure: (result: { error: unknown }) => result.error,
}));
vi.mock("~/rpc/atomRegistry", () => ({ appAtomRegistry: {} }));
vi.mock("~/i18n/messages", () => ({ m: (message: unknown) => message }));
vi.mock("~/state/projects", () => ({
  projectEnvironment: {
    readFile: (request: { input: unknown }) => request,
    writeFile: {},
  },
}));

const files = {
  "core.md": "# Core\nRules.\n",
  "stages/1-spec.md": "# Spec\r\nWindows line\r\n",
  "stages/2-plan.md": "# Plan\n",
  "templates/spec.md": "Unicode ✓ — ok\n",
};
const bundleSize = Object.keys(files).length;
const dir = ".sigma/sdd/1";
const manifestPath = `${dir}/manifest.json`;
const cwd = "/work/wt-a";
const environmentId = "env-1";

interface MockOptions {
  readonly initial?: Readonly<Record<string, string>>;
  /** Paths that read as links leaving the checkout. */
  readonly links?: readonly string[];
  /** Paths whose read is cut at the RPC's size limit. */
  readonly truncated?: readonly string[];
  /** Paths whose reads fail, as when a parent is a file or a link is broken. */
  readonly unreadable?: readonly string[];
  /** Fails the nth write (1-based) and every one after it until `heal()`. */
  readonly failWriteFrom?: number;
  /** Writes to these paths succeed but change nothing. */
  readonly dropWrites?: readonly string[];
  readonly delayMs?: number;
  /** Per-path read delay in ms, on top of `delayMs`. */
  readonly delayFor?: (path: string) => number;
  /** Runs as a read of `path` starts (`nth` counts that path's reads from 1); may change `disk`. */
  readonly onRead?: (path: string, nth: number, disk: Map<string, string>) => void;
}

function mockFileSystem(options: MockOptions = {}) {
  const disk = new Map<string, string>(Object.entries(options.initial ?? {}));
  const reads: string[] = [];
  const writes: string[] = [];
  /** Every read and write in the order it started, as `read:<path>` and `write:<path>`. */
  const events: string[] = [];
  const readCounts = new Map<string, number>();
  let inFlight = 0;
  let maxInFlight = 0;
  let failFrom = options.failWriteFrom ?? Infinity;
  const pause = (path = "") => {
    const ms = (options.delayMs ?? 0) + (options.delayFor?.(path) ?? 0);
    return ms ? new Promise((resolve) => setTimeout(resolve, ms)) : undefined;
  };
  const rpc: SddFileRpc = {
    async readFile(workdir, path): Promise<SddFileRead> {
      expect(workdir).toBe(cwd);
      reads.push(path);
      events.push(`read:${path}`);
      const nth = (readCounts.get(path) ?? 0) + 1;
      readCounts.set(path, nth);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await pause(path);
      } finally {
        inFlight -= 1;
      }
      options.onRead?.(path, nth, disk);
      if (options.unreadable?.includes(path)) throw new Error("ENOTDIR: not a directory");
      const contents = disk.get(path);
      if (contents === undefined) return { exists: false };
      return {
        exists: true,
        contents,
        writable: !options.links?.includes(path) && !options.truncated?.includes(path),
      };
    },
    async writeFile(workdir, path, contents) {
      expect(workdir).toBe(cwd);
      await pause();
      if (writes.length + 1 >= failFrom) throw new Error("EACCES: permission denied");
      writes.push(path);
      events.push(`write:${path}`);
      if (!options.dropWrites?.includes(path)) disk.set(path, contents);
    },
  };
  return {
    rpc,
    disk,
    reads,
    writes,
    events,
    maxInFlight: () => maxInFlight,
    heal: () => {
      failFrom = Infinity;
    },
  };
}

const ensure = (
  rpc: SddFileRpc,
  overrides: Partial<Parameters<typeof ensureSddProtocol>[0]> = {},
) => ensureSddProtocol({ environmentId, cwd, files, rpc, ...overrides });

async function failure(promise: Promise<unknown>): Promise<SddInstallError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(SddInstallError);
  return error as SddInstallError;
}

const installed = (): Record<string, string> => ({
  ...Object.fromEntries(Object.entries(files).map(([name, text]) => [`${dir}/${name}`, text])),
  [manifestPath]: serializeManifest("1", files),
});

describe("sha256Hex", () => {
  it("matches the standard test vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });

  it("agrees with the platform digest across block boundaries and unicode", async () => {
    for (const length of [1, 54, 55, 56, 63, 64, 65, 119, 120, 1000]) {
      const text = "é✓x".repeat(length).slice(0, length);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      const hex = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      expect(sha256Hex(text)).toBe(hex);
    }
  });
});

describe("first install", () => {
  it("writes every file under .sigma/sdd/1 and the manifest last", async () => {
    const fs = mockFileSystem();
    const result = await ensure(fs.rpc);

    expect(result.status).toBe("installed");
    expect(result.directory).toBe(dir);
    expect(fs.writes).toEqual([
      `${dir}/core.md`,
      `${dir}/stages/1-spec.md`,
      `${dir}/stages/2-plan.md`,
      `${dir}/templates/spec.md`,
      manifestPath,
    ]);
    expect(result.written).toEqual(fs.writes);
    for (const [name, text] of Object.entries(files))
      expect(fs.disk.get(`${dir}/${name}`)).toBe(text);
  });

  it("records a SHA-256 for every file in a sorted manifest", async () => {
    const fs = mockFileSystem();
    await ensure(fs.rpc);
    const manifest = JSON.parse(fs.disk.get(manifestPath)!) as {
      version: string;
      files: Record<string, string>;
    };
    expect(manifest.version).toBe("1");
    expect(Object.keys(manifest.files)).toEqual(Object.keys(files).toSorted());
    for (const [name, text] of Object.entries(files))
      expect(manifest.files[name]).toBe(sha256Hex(text));
    expect(fs.disk.get(manifestPath)!.endsWith("\n")).toBe(true);
  });

  it("only touches paths inside the versioned folder", async () => {
    const fs = mockFileSystem();
    await ensure(fs.rpc);
    for (const path of [...fs.reads, ...fs.writes]) expect(path.startsWith(`${dir}/`)).toBe(true);
  });

  it("installs a new version beside an existing one", async () => {
    const fs = mockFileSystem({ initial: installed() });
    const result = await ensure(fs.rpc, { version: "2" });
    expect(result.directory).toBe(".sigma/sdd/2");
    expect(result.status).toBe("installed");
    expect(fs.disk.get(`${dir}/core.md`)).toBe(files["core.md"]);
    expect(fs.disk.has(".sigma/sdd/2/manifest.json")).toBe(true);
  });
});

describe("repeat sends", () => {
  it("is unchanged and writes nothing when everything verifies", async () => {
    const fs = mockFileSystem();
    await ensure(fs.rpc);
    fs.writes.length = 0;
    fs.reads.length = 0;

    const again = await ensure(fs.rpc);
    expect(again).toEqual({ status: "unchanged", directory: dir, written: [] });
    expect(fs.writes).toEqual([]);
    expect(fs.reads).toHaveLength(bundleSize + 1);
  });

  it("ignores files in the folder that it does not own", async () => {
    const fs = mockFileSystem({ initial: { ...installed(), [`${dir}/notes.md`]: "mine" } });
    const result = await ensure(fs.rpc);
    expect(result.status).toBe("unchanged");
    expect(fs.disk.get(`${dir}/notes.md`)).toBe("mine");
  });

  it("serializes concurrent sends so files are written once", async () => {
    const fs = mockFileSystem({ delayMs: 1 });
    const [first, second, third] = await Promise.all([
      ensure(fs.rpc),
      ensure(fs.rpc),
      ensure(fs.rpc),
    ]);
    expect(first.status).toBe("installed");
    expect(second.status).toBe("unchanged");
    expect(third.status).toBe("unchanged");
    expect(fs.writes).toHaveLength(bundleSize + 1);
  });
});

describe("partial installs", () => {
  it("writes only the missing files and then the manifest", async () => {
    const fs = mockFileSystem({
      initial: {
        [`${dir}/core.md`]: files["core.md"],
        [`${dir}/stages/1-spec.md`]: files["stages/1-spec.md"],
      },
    });
    const result = await ensure(fs.rpc);
    expect(result.status).toBe("completed");
    expect(fs.writes).toEqual([
      `${dir}/stages/2-plan.md`,
      `${dir}/templates/spec.md`,
      manifestPath,
    ]);
  });

  it("finishes an install that failed part way, and never wrote the manifest early", async () => {
    const fs = mockFileSystem({ failWriteFrom: 3 });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("write-failed");
    expect(error.path).toBe(`${dir}/stages/2-plan.md`);
    expect(error.message).toContain("permission denied");
    expect(fs.disk.has(manifestPath)).toBe(false);

    fs.heal();
    const retry = await ensure(fs.rpc);
    expect(retry.status).toBe("completed");
    expect(fs.disk.get(manifestPath)).toBe(serializeManifest("1", files));
  });

  it("restores a file deleted after a complete install without touching the others", async () => {
    const fs = mockFileSystem({ initial: installed() });
    fs.disk.delete(`${dir}/stages/2-plan.md`);
    const result = await ensure(fs.rpc);
    expect(result).toEqual({
      status: "completed",
      directory: dir,
      written: [`${dir}/stages/2-plan.md`],
    });
    expect(fs.disk.get(`${dir}/stages/2-plan.md`)).toBe(files["stages/2-plan.md"]);
  });

  it("does not write a manifest over bytes that did not land", async () => {
    const fs = mockFileSystem({ dropWrites: [`${dir}/core.md`] });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("verify-failed");
    expect(error.path).toBe(`${dir}/core.md`);
    expect(fs.disk.has(manifestPath)).toBe(false);
  });

  it("reports a manifest that does not read back", async () => {
    const fs = mockFileSystem({ dropWrites: [manifestPath] });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("verify-failed");
    expect(error.path).toBe(manifestPath);
  });
});

describe("tamper detection", () => {
  it("refuses an edited file and writes nothing, not even missing files", async () => {
    const fs = mockFileSystem({ initial: installed() });
    fs.disk.set(`${dir}/core.md`, "# Core\nMy own rules.\n");
    fs.disk.delete(`${dir}/stages/2-plan.md`);
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("tampered");
    expect(error.path).toBe(`${dir}/core.md`);
    expect(error.message).toContain(dir);
    expect(fs.writes).toEqual([]);
    expect(fs.disk.get(`${dir}/core.md`)).toBe("# Core\nMy own rules.\n");
  });

  it("refuses a user file already sitting at an installer path", async () => {
    const fs = mockFileSystem({ initial: { [`${dir}/templates/spec.md`]: "user template" } });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("tampered");
    expect(error.path).toBe(`${dir}/templates/spec.md`);
    expect(fs.writes).toEqual([]);
    expect(fs.disk.get(`${dir}/templates/spec.md`)).toBe("user template");
  });

  it("detects a line-ending or whitespace change", async () => {
    const fs = mockFileSystem({ initial: installed() });
    fs.disk.set(`${dir}/stages/1-spec.md`, files["stages/1-spec.md"].replaceAll("\r\n", "\n"));
    expect((await failure(ensure(fs.rpc))).code).toBe("tampered");
  });

  it("refuses an edited manifest", async () => {
    const fs = mockFileSystem({ initial: installed() });
    const edited = serializeManifest("1", { ...files, "core.md": "something else" });
    fs.disk.set(manifestPath, edited);
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("manifest-invalid");
    expect(error.path).toBe(manifestPath);
    expect(fs.writes).toEqual([]);
  });

  it("refuses a manifest written for different bundled content of the same version", async () => {
    const fs = mockFileSystem({ initial: installed() });
    const error = await failure(
      ensure(fs.rpc, { files: { ...files, "core.md": "# Core v1.1\n" } }),
    );
    expect(error.code).toBe("manifest-invalid");
    expect(fs.writes).toEqual([]);
  });
});

describe("read concurrency", () => {
  const many = Object.fromEntries(
    Array.from({ length: 50 }, (_, i) => [`stages/f${String(i).padStart(2, "0")}.md`, `# ${i}\n`]),
  );
  const manyPath = (name: string) => `${dir}/stages/${name}.md`;
  const manyInstalled = (): Record<string, string> => ({
    ...Object.fromEntries(Object.entries(many).map(([name, text]) => [`${dir}/${name}`, text])),
    [manifestPath]: serializeManifest("1", many),
  });

  it("verifies a 50-file package with bounded parallel reads and no writes", async () => {
    const fs = mockFileSystem({ initial: manyInstalled(), delayMs: 2 });
    const result = await ensure(fs.rpc, { files: many });
    expect(result.status).toBe("unchanged");
    expect(fs.reads).toHaveLength(51);
    expect(new Set(fs.reads).size).toBe(51);
    expect(fs.writes).toEqual([]);
    expect(fs.maxInFlight()).toBeGreaterThan(1);
    expect(fs.maxInFlight()).toBeLessThanOrEqual(SDD_READ_CONCURRENCY);
  });

  it("reads the whole package before the first write and keeps the manifest last", async () => {
    const fs = mockFileSystem({ delayMs: 1 });
    const result = await ensure(fs.rpc, { files: many });
    expect(result.status).toBe("installed");
    const firstWrite = fs.events.findIndex((event) => event.startsWith("write:"));
    // 51 preflight reads (manifest and 50 files), then the first file's re-read, then its write.
    expect(firstWrite).toBe(52);
    expect(new Set(fs.events.slice(0, 51)).size).toBe(51);
    expect(fs.writes).toHaveLength(51);
    expect(fs.writes.at(-1)).toBe(manifestPath);
    expect(fs.maxInFlight()).toBeLessThanOrEqual(SDD_READ_CONCURRENCY);
  });

  it("reports the first problem in bundle order, whichever read finishes first", async () => {
    const fs = mockFileSystem({
      initial: {
        ...manyInstalled(),
        [manyPath("f03")]: "edited early",
        [manyPath("f40")]: "edited late",
      },
      delayFor: (path) => (path === manyPath("f03") ? 25 : 0),
    });
    fs.disk.delete(manyPath("f10"));
    const error = await failure(ensure(fs.rpc, { files: many }));
    expect(error.code).toBe("tampered");
    expect(error.path).toBe(manyPath("f03"));
    expect(fs.writes).toEqual([]);
  });

  it("stops starting reads once one fails, and writes nothing", async () => {
    const fs = mockFileSystem({ unreadable: [manyPath("f00")], delayMs: 1 });
    const error = await failure(ensure(fs.rpc, { files: many }));
    expect(error.code).toBe("read-failed");
    expect(error.path).toBe(manyPath("f00"));
    expect(fs.reads.length).toBeLessThanOrEqual(1 + SDD_READ_CONCURRENCY);
    expect(fs.writes).toEqual([]);
  });
});

describe("changes after the preflight", () => {
  const plan = `${dir}/stages/2-plan.md`;

  it("reads a missing path again right before writing it", async () => {
    const fs = mockFileSystem();
    await ensure(fs.rpc);
    const at = fs.events.indexOf(`write:${plan}`);
    expect(fs.events[at - 1]).toBe(`read:${plan}`);
    const manifestAt = fs.events.indexOf(`write:${manifestPath}`);
    expect(fs.events[manifestAt - 1]).toBe(`read:${manifestPath}`);
  });

  it("does not read paths that already verified a second time", async () => {
    const fs = mockFileSystem({ initial: { [`${dir}/core.md`]: files["core.md"] } });
    await ensure(fs.rpc);
    expect(fs.reads.filter((path) => path === `${dir}/core.md`)).toHaveLength(1);
  });

  it("never overwrites a file a user created after the preflight", async () => {
    const fs = mockFileSystem({
      onRead: (path, nth, disk) => {
        if (path === plan && nth === 2) disk.set(plan, "my plan");
      },
    });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("tampered");
    expect(error.path).toBe(plan);
    expect(fs.writes).toEqual([`${dir}/core.md`, `${dir}/stages/1-spec.md`]);
    expect(fs.disk.get(plan)).toBe("my plan");
    expect(fs.disk.has(manifestPath)).toBe(false);

    // The folder is not trusted on the next send either.
    fs.writes.length = 0;
    expect((await failure(ensure(fs.rpc))).code).toBe("tampered");
    expect(fs.writes).toEqual([]);
    expect(fs.disk.get(plan)).toBe("my plan");
  });

  it("accepts a file that appeared with exactly the bundled bytes", async () => {
    const fs = mockFileSystem({
      onRead: (path, nth, disk) => {
        if (path === plan && nth === 2) disk.set(plan, files["stages/2-plan.md"]);
      },
    });
    const result = await ensure(fs.rpc);
    expect(result.status).toBe("completed");
    expect(result.written).not.toContain(plan);
    expect(result.written.at(-1)).toBe(manifestPath);
    expect(fs.writes).not.toContain(plan);
    expect(fs.disk.get(manifestPath)).toBe(serializeManifest("1", files));
  });

  it("never overwrites a manifest a user created after the preflight", async () => {
    const fs = mockFileSystem({
      onRead: (path, nth, disk) => {
        if (path === manifestPath && nth === 2) disk.set(manifestPath, "my manifest");
      },
    });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("manifest-invalid");
    expect(error.path).toBe(manifestPath);
    expect(fs.writes).not.toContain(manifestPath);
    expect(fs.disk.get(manifestPath)).toBe("my manifest");
  });

  it("accepts a manifest that appeared with exactly the bundled bytes", async () => {
    const fs = mockFileSystem({
      onRead: (path, nth, disk) => {
        if (path === manifestPath && nth === 2)
          disk.set(manifestPath, serializeManifest("1", files));
      },
    });
    const result = await ensure(fs.rpc);
    expect(result.status).toBe("completed");
    expect(result.written).toHaveLength(bundleSize);
    expect(fs.writes).not.toContain(manifestPath);
  });
});

describe("unsafe checkouts", () => {
  it.each([
    ["a link that leaves the checkout", { links: [`${dir}/core.md`] }],
    ["a file too large to verify", { truncated: [`${dir}/core.md`] }],
  ])("fails closed on %s", async (_name, options) => {
    const fs = mockFileSystem({ ...options, initial: { [`${dir}/core.md`]: files["core.md"] } });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("not-writable");
    expect(error.path).toBe(`${dir}/core.md`);
    expect(fs.writes).toEqual([]);
  });

  it("fails closed on a manifest that is a link outside the checkout", async () => {
    const fs = mockFileSystem({ initial: installed(), links: [manifestPath] });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("not-writable");
    expect(fs.writes).toEqual([]);
  });

  it("names the folder when it cannot be read, as when .sigma is a file", async () => {
    const fs = mockFileSystem({ unreadable: [manifestPath] });
    const error = await failure(ensure(fs.rpc));
    expect(error.code).toBe("read-failed");
    expect(error.path).toBe(manifestPath);
    expect(error.message).toContain(".sigma");
    expect(fs.writes).toEqual([]);
  });

  it("fails closed when any bundled file cannot be read", async () => {
    const fs = mockFileSystem({ unreadable: [`${dir}/stages/2-plan.md`] });
    expect((await failure(ensure(fs.rpc))).code).toBe("read-failed");
    expect(fs.writes).toEqual([]);
  });

  it.each(["", "   ", "/work/\0evil"])(
    "rejects checkout %j before any file access",
    async (badCwd) => {
      const fs = mockFileSystem();
      const error = await failure(
        ensureSddProtocol({ environmentId, cwd: badCwd, files, rpc: fs.rpc }),
      );
      expect(error.code).toBe("invalid-cwd");
      expect(fs.reads).toEqual([]);
    },
  );

  it.each(["", "..", "../x", "1/2", "a b", ".hidden", "x".repeat(40)])(
    "rejects version %j",
    async (version) => {
      const fs = mockFileSystem();
      expect((await failure(ensure(fs.rpc, { version }))).code).toBe("invalid-files");
      expect(fs.reads).toEqual([]);
    },
  );
});

describe("unsafe bundles", () => {
  const unsafeNames = [
    "../escape.md",
    "stages/../../escape.md",
    "/etc/passwd",
    "C:/Windows/x.md",
    "C:\\x.md",
    "stages\\core.md",
    "a//b.md",
    "./core.md",
    ".",
    "..",
    "stages/",
    ".git/config",
    "stages/.git/config",
    "GIT/config",
    ".env",
    "stages/.hidden.md",
    "~/core.md",
    "core.md:stream",
    "core md",
    "manifest.json",
    "Manifest.JSON",
    "trailing.",
    "x".repeat(201),
  ];

  it.each(unsafeNames)("rejects bundled name %j without any file access", async (name) => {
    const fs = mockFileSystem();
    const error = await failure(ensure(fs.rpc, { files: { ...files, [name]: "x" } }));
    expect(error.code).toBe("unsafe-path");
    expect(fs.reads).toEqual([]);
    expect(fs.writes).toEqual([]);
  });

  it("rejects names that collide on a case-insensitive disk", async () => {
    const fs = mockFileSystem();
    const error = await failure(ensure(fs.rpc, { files: { "core.md": "a", "Core.md": "b" } }));
    expect(error.code).toBe("unsafe-path");
    expect(fs.reads).toEqual([]);
  });

  it("rejects a name used both as a file and as a folder", async () => {
    const fs = mockFileSystem();
    const error = await failure(ensure(fs.rpc, { files: { stages: "x", "stages/1.md": "y" } }));
    expect(error.code).toBe("unsafe-path");
    expect(fs.reads).toEqual([]);
  });

  it.each([
    ["no files", {}],
    ["binary content", { "core.md": "a\0b" }],
    ["a leading BOM", { "core.md": "\uFEFFa" }],
    ["a file over 1 MiB", { "core.md": "x".repeat(1024 * 1024 + 1) }],
  ])("rejects %s", async (_name, bad) => {
    const fs = mockFileSystem();
    const error = await failure(ensure(fs.rpc, { files: bad }));
    expect(error.code).toBe("invalid-files");
    expect(fs.reads).toEqual([]);
  });

  it("rejects too many files", async () => {
    const many = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`f${i}.md`, "x"]));
    const fs = mockFileSystem();
    expect((await failure(ensure(fs.rpc, { files: many }))).code).toBe("invalid-files");
  });
});

describe("environment file RPC", () => {
  it("reads like the capsules do and maps the result", async () => {
    runtime.calls.length = 0;
    const rpc = createEnvironmentSddFileRpc("env-9" as never);

    runtime.readResult = { _tag: "Success", value: { exists: false } };
    expect(await rpc.readFile("/work/x", `${dir}/core.md`)).toEqual({ exists: false });
    expect(runtime.calls[0]).toEqual({
      kind: "read",
      input: {
        environmentId: "env-9",
        input: { cwd: "/work/x", relativePath: `${dir}/core.md`, allowMissing: true },
      },
    });

    runtime.readResult = {
      _tag: "Success",
      value: { exists: true, contents: "a", truncated: false },
    };
    expect(await rpc.readFile("/work/x", "p")).toEqual({
      exists: true,
      contents: "a",
      writable: true,
    });
    runtime.readResult = {
      _tag: "Success",
      value: { exists: true, contents: "a", truncated: true },
    };
    expect(await rpc.readFile("/work/x", "p")).toMatchObject({ writable: false });
    runtime.readResult = {
      _tag: "Success",
      value: { exists: true, contents: "a", truncated: false, readOnly: true },
    };
    expect(await rpc.readFile("/work/x", "p")).toMatchObject({ writable: false });

    runtime.readResult = { _tag: "Failure", error: new Error("boom") };
    await expect(rpc.readFile("/work/x", "p")).rejects.toThrow("boom");
  });

  it("writes the exact cwd and path and surfaces failures", async () => {
    runtime.calls.length = 0;
    const rpc = createEnvironmentSddFileRpc("env-9" as never);

    runtime.commandResult = { _tag: "Success", value: {} };
    await rpc.writeFile("/work/x", `${dir}/core.md`, "text");
    expect(runtime.calls[0]).toEqual({
      kind: "write",
      input: {
        environmentId: "env-9",
        input: { cwd: "/work/x", relativePath: `${dir}/core.md`, contents: "text" },
      },
    });

    runtime.commandResult = { _tag: "Failure", error: new Error("denied") };
    await expect(rpc.writeFile("/work/x", "p", "t")).rejects.toThrow("denied");
  });
});
