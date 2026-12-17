import { describe, expect, it, vi } from "vite-plus/test";

import { withSigmaContext } from "../context";
import * as install from "./install";
import { type SddProfile, buildSddBrief, DEFAULT_SDD_SETTINGS } from "./profile";
import {
  type SddComposerEdits,
  type SddInstaller,
  type SddSendInput,
  carriesSddContext,
  installSddProtocolForSend,
  installSddProtocolWatched,
  planSddSend,
  sddSetupUnchanged,
} from "./send";

type SddFileRpc = install.SddFileRpc;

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
    projectIsScratch: false,
    attachments: 0,
    approvalFeedback: false,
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
    for (const workspace of [false, true]) {
      for (const text of ["Build it", "/compact", "Plain\n\ntext", "/src/a.ts needs review"]) {
        for (const attachments of [0, 1]) {
          const sddSends =
            withSigmaContext(text, [], BRIEF, undefined, true, attachments, workspace) !== text;
          expect(
            carriesSddContext(text, { brief: BRIEF, sdd: true }, undefined, attachments, workspace),
            `${text} with ${attachments} attachments`,
          ).toBe(sddSends);
        }
      }
    }
  });

  it("follows T3: a path is a normal message, and so is any message with attachments", () => {
    const setup = { brief: BRIEF, sdd: true };
    expect(carriesSddContext("/src/a.ts needs review", setup, undefined)).toBe(true);
    expect(carriesSddContext("/Users/me/app/main.ts", setup, undefined)).toBe(true);
    expect(carriesSddContext("/compact", setup, undefined, 1)).toBe(true);
    expect(carriesSddContext("/compact", setup, undefined, 0)).toBe(false);
  });
});

describe("sddSetupUnchanged", () => {
  it("compares the brief, which holds auto-commit, and the SDD flag", () => {
    const setup = { brief: BRIEF, sdd: true };
    expect(sddSetupUnchanged(setup, { brief: BRIEF, sdd: true })).toBe(true);
    const autoCommit = buildSddBrief({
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
      sdd: { ...DEFAULT_SDD_SETTINGS, autoCommit: !DEFAULT_SDD_SETTINGS.autoCommit },
    } satisfies SddProfile);
    expect(autoCommit).not.toBe(BRIEF);
    expect(sddSetupUnchanged(setup, { brief: autoCommit, sdd: true })).toBe(false);
    expect(sddSetupUnchanged(setup, { brief: BRIEF, sdd: false })).toBe(false);
    expect(sddSetupUnchanged(setup, { brief: "Team brief", sdd: false })).toBe(false);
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

  it("installs a Local workspace send without a worktree at the capsule root", () => {
    const workspaceRoot = "/managed/capsules/task";
    expect(planSddSend(input({ workspaceProject: true, workspaceRoot }))).toEqual({
      kind: "install",
      cwd: workspaceRoot,
    });
  });

  it.each([
    { worktreePath: "/worktrees/task" },
    { worktreePath: "/managed/capsules/task" },
    { worktreePath: "" },
    { worktreePath: undefined },
    { worktreeMode: true },
  ])("blocks a workspace send that is not a Local thread without a worktree (%o)", (target) => {
    const workspace = { workspaceProject: true, workspaceRoot: "/managed/capsules/task" };
    const plan = planSddSend(input({ ...workspace, ...target }));
    expect(plan.kind).toBe("blocked");
    expect(plan.kind === "blocked" && plan.error).toMatch(/switch to Local mode/i);
    expect(plan.kind === "blocked" && plan.error).toMatch(/draft was kept/i);
  });

  it("blocks a worktree that does not exist yet instead of falling back to the project root", () => {
    for (const worktreePath of [null, undefined, "", "   "]) {
      const plan = planSddSend(input({ worktreeMode: true, worktreePath }));
      expect(plan.kind).toBe("blocked");
      expect(plan.kind === "blocked" && plan.error).toMatch(/worktree does not exist yet/);
    }
  });

  it("blocks a No project scratch draft, whose folder the server allocates later", () => {
    for (const worktreePath of [null, undefined, "", "   "]) {
      const plan = planSddSend(input({ projectIsScratch: true, worktreePath }));
      expect(plan.kind).toBe("blocked");
      expect(plan.kind === "blocked" && plan.error).toMatch(/No project/);
      expect(plan.kind === "blocked" && plan.error).toMatch(/draft was kept/);
    }
    // Even with the worktree picker off: the scratch root is never where the turn runs.
    expect(planSddSend(input({ projectIsScratch: true, worktreeMode: false })).kind).toBe(
      "blocked",
    );
  });

  it("installs for a scratch thread that already has its own folder", () => {
    expect(planSddSend(input({ projectIsScratch: true, worktreePath: "/scratch/2026-a" }))).toEqual(
      {
        kind: "install",
        cwd: "/scratch/2026-a",
      },
    );
  });

  it("leaves ordinary scratch sends alone", () => {
    const none = { kind: "none" } as const;
    const scratch = { projectIsScratch: true };
    expect(planSddSend(input({ ...scratch, setup: { brief: "Team brief", sdd: false } }))).toEqual(
      none,
    );
    expect(planSddSend(input({ ...scratch, setup: { brief: "", sdd: false } }))).toEqual(none);
    expect(planSddSend(input({ ...scratch, text: "/compact" }))).toEqual(none);
  });

  it("does nothing for approval feedback, which sends bare text and starts no turn", () => {
    const none = { kind: "none" } as const;
    expect(planSddSend(input({ approvalFeedback: true }))).toEqual(none);
    // Not even the blocks apply: nothing is installed and nothing is refused.
    expect(
      planSddSend(
        input({
          approvalFeedback: true,
          multipleModels: true,
          workspaceProject: true,
          projectIsScratch: true,
          projectEnvironmentId: "other",
        }),
      ),
    ).toEqual(none);
    expect(planSddSend(input({ approvalFeedback: false })).kind).toBe("install");
  });

  it("plans from T3's command rule: paths and attachments are normal messages", () => {
    expect(planSddSend(input({ text: "/src/a.ts needs review" }))).toEqual({
      kind: "install",
      cwd: "/repo",
    });
    expect(planSddSend(input({ text: "/compact", attachments: 1 }))).toEqual({
      kind: "install",
      cwd: "/repo",
    });
    expect(planSddSend(input({ text: "/compact", attachments: 0 }))).toEqual({ kind: "none" });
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
      return install.ensureSddProtocol({ ...request, rpc });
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

describe("installSddProtocolWatched", () => {
  /** A watch that records when it starts and stops, and reports `edits` when stopped. */
  function watcher(events: string[], edits: () => SddComposerEdits = () => "ready") {
    return () => {
      events.push("watch");
      return () => {
        events.push("stop");
        return edits();
      };
    };
  }

  it("is ready when the install worked and nothing changed", async () => {
    const { rpc, files } = memoryRpc();
    const events: string[] = [];
    const outcome = await installSddProtocolWatched(
      { environmentId: ENV, cwd: "/repo", watch: watcher(events), changed: () => false },
      installerOver(rpc),
    );
    expect(outcome).toEqual({ kind: "ready" });
    expect(files.size).toBe(3);
    expect(events).toEqual(["watch", "stop"]);
  });

  it("watches the whole wait: from before the installer loads until the install is done", async () => {
    const events: string[] = [];
    const { rpc } = memoryRpc();
    const load = async (): Promise<SddInstaller> => {
      events.push("load");
      return {
        files: BUNDLE,
        ensure: async (request) => {
          events.push("ensure");
          const result = await install.ensureSddProtocol({ ...request, rpc });
          events.push("ensured");
          return result;
        },
      };
    };
    await installSddProtocolWatched(
      {
        environmentId: ENV,
        cwd: "/repo",
        watch: watcher(events),
        changed: () => {
          events.push("changed?");
          return false;
        },
      },
      load,
    );
    expect(events).toEqual(["watch", "load", "ensure", "ensured", "stop", "changed?"]);
  });

  it("reports a change made during the wait, which must stop the send", async () => {
    for (const edits of ["edited", "attachments-cancelled"] as const) {
      const { rpc } = memoryRpc();
      const outcome = await installSddProtocolWatched(
        { environmentId: ENV, cwd: "/repo", watch: watcher([], () => edits), changed: () => false },
        installerOver(rpc),
      );
      expect(outcome, edits).toEqual({ kind: "changed" });
    }
  });

  it("reports what the watch cannot see: content, pending attachments and the SDD setup", async () => {
    const { rpc } = memoryRpc();
    const outcome = await installSddProtocolWatched(
      { environmentId: ENV, cwd: "/repo", watch: watcher([]), changed: () => true },
      installerOver(rpc),
    );
    expect(outcome).toEqual({ kind: "changed" });
  });

  it("skips the installation when the workspace destination moves during lazy loading", async () => {
    let writeError: string | null = null;
    const ensure = vi.fn();
    const outcome = await installSddProtocolWatched(
      {
        environmentId: ENV,
        cwd: "/managed/capsules/task",
        watch: watcher([]),
        changed: () => false,
        readWriteError: () => writeError,
      },
      async () => {
        await Promise.resolve();
        writeError = "Workspace changed";
        return { files: BUNDLE, ensure };
      },
    );
    expect(ensure).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({
      kind: "failed",
      error: expect.stringContaining("Workspace changed"),
    });
  });

  it("stops workspace writes when the destination moves during installer reads", async () => {
    let writeError: string | null = null;
    const writeFile = vi.fn(async () => {});
    using mockRpc = vi.spyOn(install, "createEnvironmentSddFileRpc").mockReturnValue({
      readFile: async () => {
        await Promise.resolve();
        writeError = "Workspace changed";
        return { exists: false };
      },
      writeFile,
    });
    const outcome = await installSddProtocolWatched({
      environmentId: ENV,
      cwd: "/managed/capsules/task",
      watch: watcher([]),
      changed: () => false,
      readWriteError: () => writeError,
    });
    expect(mockRpc).toHaveBeenCalledWith(ENV);
    expect(writeFile).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({
      kind: "failed",
      error: expect.stringContaining("Workspace changed"),
    });
  });

  it("asks for the setup again only once the install is back", async () => {
    let setup = { brief: BRIEF, sdd: true };
    const before = setup;
    const { rpc } = memoryRpc();
    const load = async (): Promise<SddInstaller> => ({
      files: BUNDLE,
      ensure: async (request) => {
        // Auto-commit is flipped while the install is in flight.
        setup = { brief: BRIEF + "\nautoCommit is OFF", sdd: true };
        return install.ensureSddProtocol({ ...request, rpc });
      },
    });
    const outcome = await installSddProtocolWatched(
      {
        environmentId: ENV,
        cwd: "/repo",
        watch: watcher([]),
        changed: () => !sddSetupUnchanged(before, setup),
      },
      load,
    );
    expect(outcome).toEqual({ kind: "changed" });
  });

  it("shows an install failure, even when the draft also changed", async () => {
    const broken: SddFileRpc = {
      readFile: async () => {
        throw new Error("Not connected");
      },
      writeFile: async () => undefined,
    };
    for (const edits of ["ready", "edited"] as const) {
      const outcome = await installSddProtocolWatched(
        {
          environmentId: ENV,
          cwd: "/repo",
          watch: watcher([], () => edits),
          changed: () => true,
        },
        installerOver(broken),
      );
      expect(outcome.kind).toBe("failed");
      expect(outcome.kind === "failed" && outcome.error).toMatch(/Not connected/);
      expect(outcome.kind === "failed" && outcome.error).toMatch(/draft was kept/);
    }
  });

  it("stops watching even when the load fails", async () => {
    const events: string[] = [];
    const outcome = await installSddProtocolWatched(
      { environmentId: ENV, cwd: "/repo", watch: watcher(events), changed: () => false },
      async () => {
        throw new Error("Failed to fetch dynamically imported module");
      },
    );
    expect(outcome.kind).toBe("failed");
    expect(events).toEqual(["watch", "stop"]);
  });
});
