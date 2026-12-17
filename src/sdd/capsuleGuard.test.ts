import { describe, expect, it } from "vite-plus/test";

import {
  type CapsuleSendState,
  type CapsuleSendTarget,
  type CapsuleWaitOutcome,
  capsuleServerThread,
  capsuleSendUnchanged,
  capsuleTargetChange,
  capsuleTeamId,
  waitForCapsuleWatched,
} from "./capsuleGuard";
import type { SddComposerEdits } from "./send";

const BRIEF = 'Task capsule "Ship" (.sigma/capsules/ship-1a2b.md, shared with other chats):\nGo';

function state(capsule: CapsuleSendState["capsule"], workspace = false): CapsuleSendState {
  return { workspace, capsule };
}

describe("capsuleTeamId", () => {
  it("is the team a capsule suggests, and nothing for an error or no capsule", () => {
    expect(capsuleTeamId({ brief: BRIEF, teamId: "team-1" })).toBe("team-1");
    expect(capsuleTeamId({ brief: BRIEF })).toBeUndefined();
    expect(capsuleTeamId({ brief: BRIEF, teamId: null })).toBeUndefined();
    expect(capsuleTeamId({ error: "Reload the task" })).toBeUndefined();
    expect(capsuleTeamId(null)).toBeUndefined();
    expect(capsuleTeamId(undefined)).toBeUndefined();
  });
});

describe("capsuleSendUnchanged", () => {
  it("is true for the same capsule, brief and team", () => {
    const capsule = { brief: BRIEF, teamId: "team-1" };
    expect(capsuleSendUnchanged(state(capsule), state({ ...capsule }), false)).toBe(true);
    expect(capsuleSendUnchanged(state({ brief: BRIEF }), state({ brief: BRIEF }), false)).toBe(
      true,
    );
  });

  it("treats no capsule the same whether it is null or undefined", () => {
    expect(capsuleSendUnchanged(state(null), state(undefined), false)).toBe(true);
    expect(capsuleSendUnchanged(state(undefined), state(null), false)).toBe(true);
  });

  it("treats a missing team and a null team as the same team", () => {
    expect(
      capsuleSendUnchanged(state({ brief: BRIEF }), state({ brief: BRIEF, teamId: null }), false),
    ).toBe(true);
  });

  it("reports a capsule that appeared, null to assigned", () => {
    expect(capsuleSendUnchanged(state(null), state({ brief: BRIEF }), false)).toBe(false);
    expect(capsuleSendUnchanged(state(undefined), state({ brief: BRIEF }), false)).toBe(false);
  });

  it("reports a capsule that disappeared", () => {
    expect(capsuleSendUnchanged(state({ brief: BRIEF }), state(null), false)).toBe(false);
  });

  it("reports another capsule, whose path (its id) is in the brief", () => {
    const other = BRIEF.replace("ship-1a2b", "ship-9z8y");
    expect(other).not.toBe(BRIEF);
    expect(capsuleSendUnchanged(state({ brief: BRIEF }), state({ brief: other }), false)).toBe(
      false,
    );
  });

  it("reports an edited brief", () => {
    expect(
      capsuleSendUnchanged(state({ brief: BRIEF }), state({ brief: BRIEF + "\nAlso" }), false),
    ).toBe(false);
  });

  it("reports a team that was assigned, changed or removed", () => {
    const base = { brief: BRIEF };
    expect(capsuleSendUnchanged(state(base), state({ ...base, teamId: "team-1" }), false)).toBe(
      false,
    );
    expect(
      capsuleSendUnchanged(
        state({ ...base, teamId: "team-1" }),
        state({ ...base, teamId: "team-2" }),
        false,
      ),
    ).toBe(false);
    expect(capsuleSendUnchanged(state({ ...base, teamId: "team-1" }), state(base), false)).toBe(
      false,
    );
  });

  it("reports a workspace transition, either way, even with an identical brief", () => {
    const capsule = { brief: BRIEF, teamId: "team-1" };
    expect(capsuleSendUnchanged(state(capsule, false), state(capsule, true), false)).toBe(false);
    expect(capsuleSendUnchanged(state(capsule, true), state(capsule, false), false)).toBe(false);
    expect(capsuleSendUnchanged(state(capsule, true), state(capsule, true), false)).toBe(true);
  });

  it("reports a capsule that is being loaded again, whose latest content is not known yet", () => {
    const capsule = { brief: BRIEF };
    expect(capsuleSendUnchanged(state(capsule), state(capsule), true)).toBe(false);
    expect(capsuleSendUnchanged(state(null), state(null), true)).toBe(false);
  });

  it("reports a capsule that cannot be read now, and never trusts an error", () => {
    const error = { error: "Reload the task in Task capsules before sending this message." };
    expect(capsuleSendUnchanged(state({ brief: BRIEF }), state(error), false)).toBe(false);
    expect(capsuleSendUnchanged(state(error), state({ brief: BRIEF }), false)).toBe(false);
    expect(capsuleSendUnchanged(state(error), state(error), false)).toBe(false);
  });
});

const TARGET: CapsuleSendTarget = {
  environmentId: "environment-1",
  projectId: "project-a",
  workspaceRoot: "/work/a",
  worktreePath: null,
  groupId: "group-1",
  draftGroupId: null,
  draftWorkspaceMode: null,
};

describe("capsuleServerThread", () => {
  const detail = { group: "initial", deletedAt: null, archivedAt: null };
  const shell = { ...detail, group: "moved" };

  it("uses live detail before the shell arrives and uses the shell once present", () => {
    expect(capsuleServerThread(null, detail, "live", false)).toBe(detail);
    expect(capsuleServerThread(shell, detail, "live", true)).toBe(shell);
    expect(capsuleServerThread(null, detail, "live", true)).toBeNull();
  });

  it("rejects cached, deleted and archived detail", () => {
    expect(capsuleServerThread(null, detail, "cached", false)).toBeNull();
    expect(capsuleServerThread(shell, detail, "deleted", true)).toBeNull();
    expect(capsuleServerThread(null, { ...detail, deletedAt: "now" }, "live", false)).toBeNull();
    expect(capsuleServerThread(null, { ...detail, archivedAt: "now" }, "live", false)).toBeNull();
  });
});

describe("capsuleTargetChange", () => {
  it("is the same for an identical target, with or without a group or worktree", () => {
    expect(capsuleTargetChange(TARGET, { ...TARGET })).toBe("same");
    const plain = { ...TARGET, groupId: null };
    expect(capsuleTargetChange(plain, { ...plain })).toBe("same");
    const worktree = { ...TARGET, worktreePath: "/work/a-wt" };
    expect(capsuleTargetChange(worktree, { ...worktree })).toBe("same");
  });

  it("reports a chat moved from project A to project B, even into the same folder name", () => {
    expect(capsuleTargetChange(TARGET, { ...TARGET, projectId: "project-b" })).toBe("place");
    expect(
      capsuleTargetChange(TARGET, {
        ...TARGET,
        projectId: "project-b",
        workspaceRoot: "/work/b",
      }),
    ).toBe("place");
  });

  it("reports a project folder or worktree that is not the one the send was built for", () => {
    expect(capsuleTargetChange(TARGET, { ...TARGET, workspaceRoot: "/work/a-moved" })).toBe(
      "place",
    );
    expect(capsuleTargetChange(TARGET, { ...TARGET, worktreePath: "/work/a-wt" })).toBe("place");
    const worktree = { ...TARGET, worktreePath: "/work/a-wt" };
    expect(capsuleTargetChange(worktree, { ...worktree, worktreePath: null })).toBe("place");
  });

  it("reports an inherited group that was removed, replaced or newly joined", () => {
    expect(capsuleTargetChange(TARGET, { ...TARGET, groupId: null })).toBe("group");
    expect(capsuleTargetChange(TARGET, { ...TARGET, groupId: "group-2" })).toBe("group");
    expect(capsuleTargetChange({ ...TARGET, groupId: null }, TARGET)).toBe("group");
  });

  it("detects live workspace changes even when the capsule root is unchanged", () => {
    const folders = [
      { path: "/repo-a", name: "Repository A" },
      { path: "/repo-b", name: "Repository B" },
    ];
    const sent = { ...TARGET, workspaceProject: { title: "Capsule", trackedFolders: folders } };
    const live = (trackedFolders: typeof folders, title = "Capsule") => ({
      ...sent,
      workspaceProject: { title, trackedFolders },
    });
    expect(capsuleTargetChange(sent, live(folders.map((folder) => ({ ...folder }))))).toBe("same");
    expect(capsuleTargetChange(sent, live(folders.slice(1)))).toBe("place");
    expect(capsuleTargetChange(sent, live(folders.toReversed()))).toBe("place");
    expect(capsuleTargetChange(sent, live([{ ...folders[0]!, path: "/moved" }, folders[1]!]))).toBe(
      "place",
    );
    expect(capsuleTargetChange(sent, live(folders, "Renamed"))).toBe("place");
  });

  it("accepts an unchanged new draft and rejects changes to its routing or group", () => {
    const draft = {
      ...TARGET,
      groupId: null,
      draftGroupId: "group-1",
      draftWorkspaceMode: "local",
    };
    expect(capsuleTargetChange(draft, { ...draft })).toBe("same");
    expect(capsuleTargetChange(draft, { ...draft, draftGroupId: null })).toBe("group");
    expect(capsuleTargetChange(draft, { ...draft, groupId: "group-1" })).toBe("group");
    expect(capsuleTargetChange(draft, { ...draft, environmentId: "environment-2" })).toBe("place");
    expect(capsuleTargetChange(draft, { ...draft, draftWorkspaceMode: "worktree" })).toBe("place");
  });

  it("reports a place change before a group change when both moved", () => {
    expect(capsuleTargetChange(TARGET, { ...TARGET, projectId: "project-b", groupId: null })).toBe(
      "place",
    );
  });

  it("reports a thread, draft or project that is gone, and never trusts nothing", () => {
    expect(capsuleTargetChange(TARGET, null)).toBe("gone");
    expect(capsuleTargetChange(TARGET, undefined)).toBe("gone");
  });

  it("is caught by a wait that sees the move while it is in flight", async () => {
    let live: CapsuleSendTarget | null = { ...TARGET };
    const moved = async (to: CapsuleSendTarget | null) => {
      live = { ...TARGET };
      return await waitForCapsuleWatched({
        watch: () => () => "ready",
        wait: async () => {
          await Promise.resolve();
          live = to;
          return "installed";
        },
        changed: () => capsuleTargetChange(TARGET, live) !== "same",
      });
    };
    expect(await moved({ ...TARGET, projectId: "project-b" })).toEqual({ kind: "changed" });
    expect(await moved({ ...TARGET, groupId: null })).toEqual({ kind: "changed" });
    expect(await moved(null)).toEqual({ kind: "changed" });
    expect(await moved({ ...TARGET })).toEqual({ kind: "ready", value: "installed" });
  });
});

describe("waitForCapsuleWatched", () => {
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

  function waiting<T>(events: string[], value: T) {
    return async () => {
      events.push("wait");
      await Promise.resolve();
      events.push("waited");
      return value;
    };
  }

  it("is ready with the value of the wait when nothing changed", async () => {
    const events: string[] = [];
    const outcome = await waitForCapsuleWatched({
      watch: watcher(events),
      wait: waiting(events, "task"),
      changed: () => false,
    });
    expect(outcome).toEqual({ kind: "ready", value: "task" });
  });

  it("starts the watch before the wait and stops it before asking what changed", async () => {
    const events: string[] = [];
    await waitForCapsuleWatched({
      watch: watcher(events),
      wait: waiting(events, 1),
      changed: () => {
        events.push("changed?");
        return false;
      },
    });
    expect(events).toEqual(["watch", "wait", "waited", "stop", "changed?"]);
  });

  it("reports a model, runtime or permission edit made during the wait", async () => {
    for (const edits of ["edited", "attachments-cancelled"] as const) {
      const outcome = await waitForCapsuleWatched({
        watch: watcher([], () => edits),
        wait: waiting([], 1),
        changed: () => false,
      });
      expect(outcome, edits).toEqual({ kind: "changed" });
    }
  });

  it("sees a change made while the wait is in flight, not only one made before or after", async () => {
    let edited = false;
    const outcome = await waitForCapsuleWatched({
      watch: () => () => (edited ? "edited" : "ready"),
      wait: async () => {
        await Promise.resolve();
        edited = true;
        await Promise.resolve();
        return 1;
      },
      changed: () => false,
    });
    expect(outcome).toEqual({ kind: "changed" });
  });

  it("reports what the watch cannot see: content and pending attachments", async () => {
    const outcome = await waitForCapsuleWatched({
      watch: watcher([]),
      wait: waiting([], 1),
      changed: () => true,
    });
    expect(outcome).toEqual({ kind: "changed" });
  });

  it("reports a failure with its error, and the failure wins over a change", async () => {
    const boom = new Error("CAPSULE.md is missing");
    for (const edits of ["ready", "edited"] as const) {
      const outcome: CapsuleWaitOutcome<number> = await waitForCapsuleWatched({
        watch: watcher([], () => edits),
        wait: async () => {
          throw boom;
        },
        changed: () => true,
      });
      expect(outcome, edits).toEqual({ kind: "failed", error: boom });
    }
  });

  it("stops watching on every end, including a throw, a non-Error throw and a sync throw", async () => {
    for (const wait of [
      async () => {
        throw new Error("Not connected");
      },
      () => Promise.reject("boom"),
      () => {
        throw new Error("sync");
      },
      async () => 1,
    ]) {
      const events: string[] = [];
      const outcome = await waitForCapsuleWatched({
        watch: watcher(events),
        wait,
        changed: () => false,
      });
      expect(events).toEqual(["watch", "stop"]);
      expect(["ready", "failed"]).toContain(outcome.kind);
    }
  });

  it("does not ask what changed when the wait failed", async () => {
    let asked = false;
    await waitForCapsuleWatched({
      watch: watcher([]),
      wait: async () => {
        throw new Error("x");
      },
      changed: () => {
        asked = true;
        return true;
      },
    });
    expect(asked).toBe(false);
  });
});
