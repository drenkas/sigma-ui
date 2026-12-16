import { describe, expect, it } from "vite-plus/test";

import {
  type CapsuleSendState,
  type CapsuleWaitOutcome,
  capsuleSendUnchanged,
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
