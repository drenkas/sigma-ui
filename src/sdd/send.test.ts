import { describe, expect, it, vi } from "vite-plus/test";

import { withSigmaContext } from "../context";
import { type SddFileRpc, ensureSddProtocol } from "./install";
import { type SddProfile, buildSddBrief, DEFAULT_SDD_SETTINGS } from "./profile";
import {
  type SddInstaller,
  type SddSendInput,
  carriesSddContext,
  installSddProtocolForSend,
  planSddSend,
} from "./send";

const OFF = { enabled: false, members: [], instructions: "" };
const BRIEF = buildSddBrief({
  name: "Spec flow",
  roles: {
    analyst: OFF,
    architect: OFF,
    planner: OFF,
    research: OFF,
    workers: OFF,
    ui: OFF,
    qa: OFF,
    review: OFF,
  },
  sdd: DEFAULT_SDD_SETTINGS,
} satisfies SddProfile);

const ENV = "env-1";

function input(overrides: Partial<SddSendInput> = {}): SddSendInput {
  return {
    text: "Build the thing",
    setup: { brief: BRIEF, sdd: true },
    capsuleBrief: undefined,
    environmentId: ENV,
    projectEnvironmentId: ENV,
    threadEnvironmentId: ENV,
    workspaceRoot: "/repo",
    worktreePath: null,
    workspaceProject: false,
    worktreeMode: false,
    multipleModels: false,
    ...overrides,
  };
}

describe("carriesSddContext", () => {
  it("is true for a normal SDD send, with or without a capsule", () => {
    expect(carriesSddContext("Build it", { brief: BRIEF, sdd: true }, undefined)).toBe(true);
    expect(carriesSddContext("Build it", { brief: BRIEF, sdd: true }, "Task capsule: x")).toBe(
      true,
    );
  });

  it("is false for Team and Off sends, which must never install anything", () => {
    expect(carriesSddContext("Build it", { brief: "Team brief", sdd: false }, undefined)).toBe(
      false,
    );
    expect(carriesSddContext("Build it", { brief: "", sdd: false }, undefined)).toBe(false);
    expect(carriesSddContext("Build it", { brief: "", sdd: true }, "Task capsule: x")).toBe(false);
  });

  it("is false for provider commands and text that already carries a context", () => {
    const setup = { brief: BRIEF, sdd: true };
    expect(carriesSddContext("/compact", setup, undefined)).toBe(false);
    expect(carriesSddContext("  /review the diff", setup, undefined)).toBe(false);
    const sent = withSigmaContext("Build it", [], BRIEF, undefined, true);
    expect(carriesSddContext(sent, setup, undefined)).toBe(false);
  });

  it("agrees with what withSigmaContext sends", () => {
    for (const text of ["Build it", "/compact", "Plain\n\ntext"]) {
      const sddSends = withSigmaContext(text, [], BRIEF, undefined, true) !== text;
      expect(carriesSddContext(text, { brief: BRIEF, sdd: true }, undefined)).toBe(sddSends);
    }
  });
});

describe("planSddSend", () => {
  it("installs into the project root of a plain thread", () => {
    expect(planSddSend(input())).toEqual({ kind: "install", cwd: "/repo" });
  });

  it("installs into the thread's own worktree, never the project root", () => {
    expect(planSddSend(input({ worktreePath: "/repo/.worktrees/a" }))).toEqual({
      kind: "install",
      cwd: "/repo/.worktrees/a",
    });
    // The mode picker may still say worktree; the existing checkout is what the turn runs in.
    expect(planSddSend(input({ worktreePath: "/repo/.worktrees/a", worktreeMode: true }))).toEqual({
      kind: "install",
      cwd: "/repo/.worktrees/a",
    });
  });

  it("does nothing for Team, Off, commands and contextual text", () => {
    const none = { kind: "none" } as const;
    expect(planSddSend(input({ setup: { brief: "Team brief", sdd: false } }))).toEqual(none);
    expect(planSddSend(input({ setup: { brief: "", sdd: false } }))).toEqual(none);
    expect(planSddSend(input({ text: "/compact" }))).toEqual(none);
    expect(
      planSddSend(input({ text: withSigmaContext("Go", [], BRIEF, undefined, true) })),
    ).toEqual(none);
  });

  it("leaves ordinary sends alone even where SDD would be blocked", () => {
    const hostile = {
      multipleModels: true,
      workspaceProject: true,
      worktreeMode: true,
      projectEnvironmentId: "other",
    };
    expect(planSddSend(input({ ...hostile, setup: { brief: "Team brief", sdd: false } }))).toEqual({
      kind: "none",
    });
    expect(planSddSend(input({ ...hostile, setup: { brief: "", sdd: false } }))).toEqual({
      kind: "none",
    });
    expect(planSddSend(input({ ...hostile, text: "/compact" }))).toEqual({ kind: "none" });
  });

  it("blocks several models explicitly", () => {
    const plan = planSddSend(input({ multipleModels: true, worktreeMode: true }));
    expect(plan).toMatchObject({ kind: "blocked" });
    expect(plan.kind === "blocked" && plan.error).toMatch(/several models/);
    expect(plan.kind === "blocked" && plan.error).toMatch(/draft was kept/);
  });

  it("blocks a multi-folder task capsule instead of using its managed root", () => {
    const plan = planSddSend(input({ workspaceProject: true }));
    expect(plan.kind === "blocked" && plan.error).toMatch(/several folders/);
  });

  it("blocks a worktree that does not exist yet instead of falling back to the project root", () => {
    for (const worktreePath of [null, undefined, "", "   "]) {
      const plan = planSddSend(input({ worktreeMode: true, worktreePath }));
      expect(plan.kind).toBe("blocked");
      expect(plan.kind === "blocked" && plan.error).toMatch(/worktree does not exist yet/);
    }
  });

  it("blocks a project or thread that is on another environment", () => {
    expect(planSddSend(input({ projectEnvironmentId: "other" })).kind).toBe("blocked");
    expect(planSddSend(input({ threadEnvironmentId: "other" })).kind).toBe("blocked");
  });

  it("blocks when there is no checkout folder at all", () => {
    for (const workspaceRoot of ["", "  "]) {
      const plan = planSddSend(input({ workspaceRoot }));
      expect(plan.kind === "blocked" && plan.error).toMatch(/no checkout folder/);
    }
  });

  it("checks the blocks in a fixed order, several models first", () => {
    const plan = planSddSend(
      input({ multipleModels: true, workspaceProject: true, projectEnvironmentId: "other" }),
    );
    expect(plan.kind === "blocked" && plan.error).toMatch(/several models/);
  });
});

function memoryRpc(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const writes: string[] = [];
  const rpc: SddFileRpc = {
    readFile: async (_cwd, path) =>
      files.has(path)
        ? { exists: true, contents: files.get(path)!, writable: true }
        : { exists: false },
    writeFile: async (_cwd, path, contents) => {
      writes.push(path);
      files.set(path, contents);
    },
  };
  return { rpc, files, writes };
}

const BUNDLE = { "core.md": "# Core\n", "stages/spec.md": "# Spec\n" };

function installerOver(rpc: SddFileRpc, calls: { environmentId: string; cwd: string }[] = []) {
  return async (): Promise<SddInstaller> => ({
    files: BUNDLE,
    ensure: (request) => {
      calls.push({ environmentId: request.environmentId, cwd: request.cwd });
      return ensureSddProtocol({ ...request, rpc });
    },
  });
}

describe("installSddProtocolForSend", () => {
  it("installs the bundle in the exact cwd of the environment and resolves null", async () => {
    const { rpc, files } = memoryRpc();
    const calls: { environmentId: string; cwd: string }[] = [];
    const result = await installSddProtocolForSend(
      { environmentId: ENV, cwd: "/repo/.worktrees/a" },
      installerOver(rpc, calls),
    );
    expect(result).toBeNull();
    expect(calls).toEqual([{ environmentId: ENV, cwd: "/repo/.worktrees/a" }]);
    expect([...files.keys()].toSorted()).toEqual([
      ".sigma/sdd/1/core.md",
      ".sigma/sdd/1/manifest.json",
      ".sigma/sdd/1/stages/spec.md",
    ]);
  });

  it("is repeatable: a second send reads and writes nothing", async () => {
    const { rpc, writes } = memoryRpc();
    await installSddProtocolForSend({ environmentId: ENV, cwd: "/repo" }, installerOver(rpc));
    writes.length = 0;
    expect(
      await installSddProtocolForSend({ environmentId: ENV, cwd: "/repo" }, installerOver(rpc)),
    ).toBeNull();
    expect(writes).toEqual([]);
  });

  it("fails closed on a file the user edited, naming it and keeping the draft", async () => {
    const first = memoryRpc();
    await installSddProtocolForSend({ environmentId: ENV, cwd: "/repo" }, installerOver(first.rpc));
    const edited = memoryRpc(Object.fromEntries(first.files));
    edited.files.set(".sigma/sdd/1/core.md", "# My own core\n");
    const result = await installSddProtocolForSend(
      { environmentId: ENV, cwd: "/repo" },
      installerOver(edited.rpc),
    );
    expect(result).toMatch(/message was not sent/);
    expect(result).toMatch(/draft was kept/);
    expect(result).toMatch(/\.sigma\/sdd\/1\/core\.md/);
    expect(result).toMatch(/\/repo/);
    expect(edited.writes).toEqual([]);
    expect(edited.files.get(".sigma/sdd/1/core.md")).toBe("# My own core\n");
  });

  it("fails closed when a read or write fails", async () => {
    const broken: SddFileRpc = {
      readFile: async () => {
        throw new Error("Not connected");
      },
      writeFile: async () => undefined,
    };
    const result = await installSddProtocolForSend(
      { environmentId: ENV, cwd: "/repo" },
      installerOver(broken),
    );
    expect(result).toMatch(/Not connected/);
    expect(result).toMatch(/message was not sent/);
  });

  it("fails closed when the installer or bundle cannot be loaded", async () => {
    const load = vi.fn(async () => {
      throw new Error("Failed to fetch dynamically imported module");
    });
    const result = await installSddProtocolForSend({ environmentId: ENV, cwd: "/repo" }, load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(result).toMatch(/Failed to fetch dynamically imported module/);
    expect(result).toMatch(/draft was kept/);
  });

  it("never throws, even for a non-Error failure", async () => {
    const result = await installSddProtocolForSend(
      { environmentId: ENV, cwd: "/repo" },
      async () => ({
        files: BUNDLE,
        ensure: () => Promise.reject("boom"),
      }),
    );
    expect(result).toMatch(/Unknown error/);
  });
});
