import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { splitSigmaContext, withSigmaContext } from "../context";
import {
  sddCompactedSinceBrief,
  sddDeliveredHistory,
  sddPendingSteers,
  sddQueuedHistory,
  sddSendHistory,
} from "./compaction";

type Projection = Parameters<typeof sddCompactedSinceBrief>[0];
type Intent = "turn_start" | "queued_turn" | "steer" | "promoted_queued_to_steer";

const at = (second: number) => DateTime.makeUnsafe(Date.UTC(2026, 2, 17, 19, 0, second));

interface Sent {
  readonly id: string;
  readonly text: string;
  readonly intent?: Intent;
  readonly status?: "completed" | "pending" | "failed" | "cancelled" | "interrupted";
  /** When the user typed it: a steer keeps this, a queued message has none until it runs. */
  readonly startedAt?: number | null;
  /** When the provider read it. */
  readonly completedAt?: number | null;
  readonly updatedAt?: number;
  readonly runId?: string | null;
  readonly ordinal?: number;
  readonly notification?: true;
  readonly delegatedCompletion?: true;
  readonly withoutItem?: true;
}

interface Compaction {
  readonly status?: "completed" | "running" | "failed";
  readonly startedAt?: number;
  readonly completedAt?: number | null;
  readonly updatedAt?: number;
  readonly runId?: string;
  readonly ordinal?: number;
}

interface Run {
  readonly id: string;
  readonly status: string;
  /** For a run still waiting its turn: the message it will deliver and where it stands. */
  readonly userMessageId?: string;
  readonly queuePosition?: number | null;
  readonly ordinal?: number;
  readonly providerThreadId?: string;
  readonly providerInstanceId?: string;
  readonly startedAt?: DateTime.Utc | null;
  readonly completedAt?: DateTime.Utc | null;
  readonly freshContext?: true;
}

function projection(
  sent: readonly Sent[],
  compactions: readonly Compaction[] = [],
  runs: readonly Run[] = [],
): Projection {
  return {
    runs,
    messages: sent.map(({ id, text, runId, notification, delegatedCompletion }) => ({
      id,
      role: "user",
      text,
      runId,
      notification,
      delegatedCompletion,
      createdAt: at(0),
    })),
    turnItems: [
      ...sent
        .filter((one) => !one.withoutItem)
        .map((one, index) => ({
          type: "user_message",
          id: `item-${one.id}`,
          messageId: one.id,
          runId: one.runId === undefined ? `run-${one.id}` : one.runId,
          ordinal: one.ordinal ?? index * 100,
          inputIntent: one.intent ?? "turn_start",
          status: one.status ?? "completed",
          startedAt: one.startedAt == null ? null : at(one.startedAt),
          completedAt: one.completedAt == null ? null : at(one.completedAt),
          updatedAt: at(one.updatedAt ?? 0),
        })),
      ...compactions.map((one, index) => ({
        type: "compaction",
        id: `compaction-${index}`,
        runId: one.runId ?? "run-compaction",
        ordinal: one.ordinal ?? 900 + index,
        status: one.status ?? "completed",
        startedAt: at(one.startedAt ?? 0),
        completedAt: one.completedAt === undefined ? at(0) : one.completedAt && at(one.completedAt),
        updatedAt: at(one.updatedAt ?? one.completedAt ?? 0),
      })),
    ],
  } as unknown as Projection;
}

const ids = (history: readonly { id: string }[]) => history.map((message) => message.id);
const full = (text: string, brief: string) => withSigmaContext(text, [], brief, undefined, true);
const next = (text: string, history: Projection, brief: string) =>
  withSigmaContext(
    text,
    sddDeliveredHistory(history),
    brief,
    undefined,
    true,
    0,
    false,
    sddCompactedSinceBrief(history),
  );

describe("reuse of delivered SDD in a queued follow-up", () => {
  const brief = "Brief A";
  const setup: Sent = { id: "setup", text: full("Start", brief), completedAt: 10 };
  const first: Run = {
    id: "run-setup",
    status: "completed",
    userMessageId: "setup",
    ordinal: 1,
    providerThreadId: "conversation",
    providerInstanceId: "codex",
  };
  const active: Run = {
    id: "run-next",
    status: "running",
    userMessageId: "next",
    ordinal: 2,
    providerThreadId: "conversation",
    providerInstanceId: "codex",
  };
  const bare: Sent = { id: "next", text: "Continue", completedAt: 20 };
  const waiting: Run = {
    id: "run-waiting",
    userMessageId: "waiting",
    status: "queued",
    ordinal: 3,
    providerInstanceId: "codex",
  };
  const send = (
    history: Projection,
    reuse: NonNullable<Parameters<typeof sddSendHistory>[2]> = {
      providerInstanceId:
        active.providerInstanceId as Projection["runs"][number]["providerInstanceId"],
    },
  ) => {
    const read = sddSendHistory(history, true, reuse);
    return withSigmaContext(
      "Follow-up",
      read.messages,
      brief,
      undefined,
      true,
      1,
      false,
      sddCompactedSinceBrief(history),
      read.selfContained,
    );
  };

  it("reuses a newer setup when a retained older opening prompt has no turn item", () => {
    const old: Sent = {
      ...setup,
      runId: first.id,
      text: full("Old prompt", "Brief B"),
      withoutItem: true,
    };
    const newer = { ...bare, text: full("Next prompt", brief) };
    const settled = { ...first, startedAt: at(0), completedAt: at(15) };
    expect(send(projection([old, newer], [], [settled, active]))).toBe("Follow-up");
    for (const ambiguous of [
      { ...settled, completedAt: null },
      { ...settled, completedAt: at(20) },
      { ...settled, userMessageId: "another-prompt" },
    ]) {
      expect(send(projection([old, newer], [], [ambiguous, active]))).toBe(full("Follow-up", brief));
    }
  });

  it.each(["cancelled", "failed", "interrupted"] as const)(
    "guards reuse after a conflicting %s steer until a newer setup is confirmed",
    (status) => {
      const started = { ...first, startedAt: at(0), completedAt: at(30) };
      for (const intent of ["steer", "promoted_queued_to_steer"] as const) {
        const stopped: Sent = {
          id: "stop",
          runId: first.id,
          text: full("Maybe read", "Brief B"),
          intent,
          status,
          updatedAt: 30,
        };
        expect(send(projection([setup, stopped, bare], [], [started, active]))).toBe(
          full("Follow-up", brief),
        );
        expect(send(projection([setup, stopped, bare], [], [first, active]))).toBe("Follow-up");
        const newer = { ...bare, text: full("Reconfirmed", brief), completedAt: 40 };
        expect(send(projection([setup, stopped, newer], [], [started, active]))).toBe("Follow-up");
      }
    },
  );

  it("reuses delivery from an earlier run in the same provider conversation", () => {
    expect(send(projection([setup, bare], [], [first, active]))).toBe("Follow-up");
    for (const run of [
      { ...active, freshContext: true as const },
      { ...active, providerThreadId: "other-conversation" },
    ]) {
      expect(send(projection([setup, bare], [], [first, run]))).toBe(full("Follow-up", brief));
    }
    expect(send(projection([setup, bare], [], [{ ...first, status: "rolled_back" }, active]))).toBe(
      full("Follow-up", brief),
    );
    expect(
      send(projection([setup, bare], [{ status: "running", updatedAt: 25 }], [first, active])),
    ).toBe(full("Follow-up", brief));
  });

  it("ignores notifications and queued delegated completion messages without user items", () => {
    const notification: Sent = {
      id: "notice",
      text: full("Reported output", "Unrelated"),
      notification: true,
      withoutItem: true,
    };
    const completion: Sent = {
      id: "waiting",
      text: "Delegated work completed",
      delegatedCompletion: true,
      withoutItem: true,
    };
    const history = projection(
      [setup, bare, notification, completion],
      [],
      [first, active, waiting],
    );
    const notificationItem = {
      type: "notification",
      id: "notification-item",
      status: "completed",
      runId: active.id,
      ordinal: 400,
      completedAt: at(23),
    } as Projection["turnItems"][number];
    expect(send({ ...history, turnItems: [...history.turnItems, notificationItem] })).toBe(
      "Follow-up",
    );
    for (const text of ["Continue", full("Repeated", brief)]) {
      const itemless = { id: "itemless", text, withoutItem: true } as const;
      expect(send(projection([setup, bare, itemless], [], [first, active]))).toBe("Follow-up");
    }
    for (const text of ["/compact", full("Changed", "Brief B")]) {
      const itemless = { id: "itemless", text, withoutItem: true } as const;
      expect(send(projection([setup, bare, itemless], [], [first, active]))).toBe(
        full("Follow-up", brief),
      );
    }
    expect(send(projection([setup, bare], [], [first, active, waiting]))).toBe(
      full("Follow-up", brief),
    );
    expect(send(projection([setup], [], [first, active]))).toBe(full("Follow-up", brief));
  });

  it("only reuses the active provider and rechecks its conversation after completion", () => {
    const running = projection([setup, bare], [], [first, active]);
    const previousRun = running.runs[1]!;
    const reuse = { providerInstanceId: previousRun.providerInstanceId, previousRun };
    expect(
      send(running, { providerInstanceId: "claudeAgent" as typeof reuse.providerInstanceId }),
    ).toBe(full("Follow-up", brief));
    const completed = { ...active, status: "completed" };
    expect(send(projection([setup, bare], [], [first, completed]), reuse)).toBe("Follow-up");
    for (const run of [
      { ...completed, providerThreadId: "new-conversation" },
      { ...active, status: "waiting" },
      { ...active, status: "interrupted" },
    ]) {
      expect(send(projection([setup, bare], [], [first, run]), reuse)).toBe(
        full("Follow-up", brief),
      );
    }
    expect(send(projection([setup, bare], [{ completedAt: 25 }], [first, completed]), reuse)).toBe(
      full("Follow-up", brief),
    );
  });

  it("guards conflicting input from intervening runs that started and were not rolled back", () => {
    const laterRun = { ...active, ordinal: 3 };
    const intervening = {
      ...active,
      id: "run-intervening",
      userMessageId: "intervening",
    };
    for (const text of ["/compact", full("Replace", "Brief B")]) {
      const input: Sent = { id: "intervening", text, status: "failed" };
      for (const [status, startedAt, expected] of [
        ["interrupted", at(15), full("Follow-up", brief)],
        ["failed", at(15), full("Follow-up", brief)],
        ["rolled_back", at(15), "Follow-up"],
        ["failed", null, "Follow-up"],
      ] as const) {
        expect(
          send(
            projection(
              [setup, input, bare],
              [],
              [first, { ...intervening, status, startedAt }, laterRun],
            ),
          ),
        ).toBe(expected);
      }
    }
  });

  it("allows known bare waiting inputs and guards commands, setups, and queued provider changes", () => {
    for (const [intent, runId] of [
      ["queued_turn", waiting.id],
      ["promoted_queued_to_steer", active.id],
    ] as const) {
      const runs = intent === "queued_turn" ? [first, active, waiting] : [first, active];
      const pending: Sent = {
        id: "waiting",
        text: "/src/file.ts",
        status: "pending",
        intent,
        runId,
      };
      expect(send(projection([setup, bare, pending], [], runs))).toBe("Follow-up");
      for (const text of ["/compact", "/model other", full("Replace", "Brief B")]) {
        expect(send(projection([setup, bare, { ...pending, text }], [], runs))).toBe(
          full("Follow-up", brief),
        );
      }
    }
    const pending: Sent = { id: "waiting", text: "Bare", status: "pending" };
    for (const run of [
      { ...waiting, freshContext: true as const },
      { ...waiting, providerInstanceId: "claudeAgent" },
    ]) {
      expect(send(projection([setup, bare, pending], [], [first, active, run]))).toBe(
        full("Follow-up", brief),
      );
    }
  });
});

describe("SDD delivered history", () => {
  it("sends a changed setup in full after a queued message that was cancelled before it ran", () => {
    const first = full("Start", "Brief A");
    // The setup changed to B while A's turn was active, so the queued message carried all of B.
    const queued = full("Queued", "Brief B");
    const sent: Sent[] = [
      { id: "a", text: first, completedAt: 10 },
      { id: "b", text: queued, intent: "queued_turn", status: "pending" },
    ];
    expect(ids(sddDeliveredHistory(projection(sent)))).toEqual(["a"]);
    // Cancelling the run leaves its message and its pending item behind for good.
    const cancelled = projection(sent, [], [{ id: "run-b", status: "cancelled" }]);
    expect(ids(sddDeliveredHistory(cancelled))).toEqual(["a"]);
    expect(next("Next", cancelled, "Brief B")).toBe(full("Next", "Brief B"));
    // A and a send that goes back to A still agree.
    expect(next("Next", cancelled, "Brief A")).toBe("Next");
  });

  it("keeps a delivered setup that a later queued message only repeated", () => {
    const first = full("Start", "Brief A");
    const history = projection([
      { id: "a", text: first, completedAt: 10 },
      { id: "b", text: "Queued", intent: "queued_turn", status: "pending" },
    ]);
    expect(next("Next", history, "Brief A")).toBe("Next");
  });

  it("does not let a queued message rely on another message that has not run", () => {
    const first = full("Start", "Brief A");
    const queuedOne = full("One", "Brief B");
    const sendingTwo = projection([
      { id: "a", text: first, completedAt: 10 },
      { id: "one", text: queuedOne, intent: "queued_turn", status: "pending" },
    ]);
    // Dropped as a bare "Two" here, it would reach the provider before B if the user moved it up.
    expect(next("Two", sendingTwo, "Brief B")).toBe(full("Two", "Brief B"));
  });

  it("reads messages in the order the provider read them, not the order they were queued", () => {
    const history = projection([
      { id: "a", text: full("Start", "Brief A"), completedAt: 10 },
      // Queued first, moved behind the next one and so read last.
      { id: "one", text: full("One", "Brief B"), intent: "queued_turn", completedAt: 30 },
      { id: "two", text: full("Two", "Brief A"), intent: "queued_turn", completedAt: 20 },
    ]);
    expect(ids(sddDeliveredHistory(history))).toEqual(["a", "two", "one"]);
    expect(next("Next", history, "Brief B")).toBe("Next");
    expect(next("Next", history, "Brief A")).toBe(full("Next", "Brief A"));
  });

  it("orders messages read in the same instant by their position in the thread", () => {
    const history = projection([
      { id: "late", text: "late", completedAt: 10, ordinal: 20 },
      { id: "early", text: "early", completedAt: 10, ordinal: 10 },
    ]);
    expect(ids(sddDeliveredHistory(history))).toEqual(["early", "late"]);
  });

  it("leaves out messages that failed to start, have no turn item, or were rolled back", () => {
    const history = projection(
      [
        { id: "failed", text: "failed", status: "failed", completedAt: 10 },
        { id: "unread", text: "unread", status: "pending", completedAt: null },
        { id: "rolled", text: "rolled", completedAt: 20, runId: "run-rolled" },
        { id: "kept", text: "kept", completedAt: 30 },
      ],
      [],
      [
        { id: "run-rolled", status: "rolled_back" },
        { id: "run-kept", status: "completed" },
      ],
    );
    const lost = { ...history, turnItems: history.turnItems.slice(0, 3) };
    expect(ids(sddDeliveredHistory(history))).toEqual(["kept"]);
    expect(ids(sddDeliveredHistory(lost))).toEqual([]);
  });

  it("is empty before anything was read, so the first send is in full", () => {
    const empty = projection([]);
    expect(sddDeliveredHistory(empty)).toEqual([]);
    expect(next("Go", empty, "Brief A")).toBe(full("Go", "Brief A"));
  });
});

const CLEARED = "Stop using the previous Sigma team and capsule for this thread.";
const SDD_ENDED = "The previous SDD setup, its reminder and its task no longer apply.";

describe("queued history", () => {
  const waiting = (id: string, text = id): Sent => ({
    id,
    text,
    intent: "queued_turn",
    status: "pending",
  });
  const run = (id: string, queuePosition: number | null, status = "queued"): Run => ({
    id: `run-${id}`,
    status,
    userMessageId: id,
    queuePosition,
    ordinal: 10,
  });

  it("lists what was read, then what waits its turn in queue order", () => {
    const history = projection(
      [
        { id: "read", text: "read", completedAt: 10 },
        waiting("later"),
        waiting("sooner"),
        waiting("preparing"),
      ],
      [],
      [run("later", 2), run("sooner", 1), run("preparing", null, "preparing")],
    );
    expect(ids(sddQueuedHistory(history))).toEqual(["read", "sooner", "later", "preparing"]);
    expect(ids(sddDeliveredHistory(history))).toEqual(["read"]);
  });

  it("leaves out what was cancelled, rolled back or never queued, and names no message twice", () => {
    const history = projection(
      [
        { id: "read", text: "read", completedAt: 10 },
        waiting("cancelled"),
        waiting("failed"),
        waiting("kept"),
      ],
      [],
      [
        run("cancelled", 1, "cancelled"),
        run("failed", 2, "failed"),
        run("kept", 3),
        // Its message is not in the projection.
        run("missing", 4),
        // Already read, so it is not queued a second time.
        run("read", 5),
      ],
    );
    expect(ids(sddQueuedHistory(history))).toEqual(["read", "kept"]);
  });

  it("is the delivered history when nothing queues", () => {
    const history = projection([{ id: "read", text: "read", completedAt: 10 }]);
    expect(sddQueuedHistory(history)).toEqual(sddDeliveredHistory(history));
  });
});

describe("pending steers", () => {
  const steer = (id: string, text = id, intent: Intent = "steer", ordinal?: number): Sent => ({
    id,
    text,
    intent,
    status: "pending",
    startedAt: 10,
    ...(ordinal === undefined ? {} : { ordinal }),
  });

  it("lists steers the provider has not read, steered or promoted, in thread order", () => {
    const history = projection(
      [
        { id: "read", text: "read", completedAt: 10 },
        steer("late", "late", "steer", 300),
        steer("promoted", "promoted", "promoted_queued_to_steer", 200),
        { id: "queued", text: "queued", intent: "queued_turn", status: "pending" },
        // Read, dropped by Stop, rolled back, or not a steer at all.
        { id: "done", text: "done", intent: "steer", completedAt: 20 },
        { id: "failed", text: "failed", intent: "steer", status: "failed" },
        { ...steer("rolled", "rolled", "steer", 400), runId: "run-rolled" },
      ],
      [],
      [{ id: "run-rolled", status: "rolled_back" }],
    );
    expect(ids(sddPendingSteers(history))).toEqual(["promoted", "late"]);
  });

  it("is never part of what the provider read", () => {
    const history = projection([steer("a", full("Start", "Brief A"))]);
    expect(ids(sddDeliveredHistory(history))).toEqual([]);
    expect(next("Next", history, "Brief A")).toBe(full("Next", "Brief A"));
  });

  it("joins the queued history once, ahead of what still waits, even when it was requeued", () => {
    const history = projection(
      [
        { id: "read", text: "read", completedAt: 10 },
        steer("steer"),
        { id: "waiting", text: "waiting", intent: "queued_turn", status: "pending" },
      ],
      [],
      [
        { id: "run-waiting", status: "queued", userMessageId: "waiting", queuePosition: 1 },
        // A steer left unread when its run ended runs next as a queued run of its own.
        { id: "run-requeued", status: "queued", userMessageId: "steer", queuePosition: 0 },
      ],
    );
    expect(ids(sddQueuedHistory(history))).toEqual(["read", "steer", "waiting"]);
  });

  it("makes a send carry its whole setup, and only when a steer is pending", () => {
    const none = projection([{ id: "read", text: "read", completedAt: 10 }]);
    expect(sddSendHistory(none, false)).toEqual({
      messages: sddDeliveredHistory(none),
      selfContained: false,
    });
    expect(sddSendHistory(none, true).selfContained).toBe(true);
    const steered = projection([{ id: "read", text: "read", completedAt: 10 }, steer("steer")]);
    expect(ids(sddSendHistory(steered, false).messages)).toEqual(["read", "steer"]);
    expect(sddSendHistory(steered, false).selfContained).toBe(true);
  });
});

describe("Sigma sends after a queued message", () => {
  const A = "Brief A";
  const B = "Brief B";
  const delivered = (text = full("Start", A)): Sent => ({ id: "a", text, completedAt: 10 });
  const queuedRun = (id: string, position: number): Run => ({
    id: `run-${id}`,
    status: "queued",
    userMessageId: id,
    queuePosition: position,
    ordinal: position + 1,
  });
  const pending = (id: string, text: string): Sent => ({
    id,
    text,
    intent: "queued_turn",
    status: "pending",
  });
  /** What the composer sends for a message that queues: it can be moved ahead of any other. */
  const enqueue = (text: string, history: Projection, brief: string) =>
    withSigmaContext(
      text,
      sddQueuedHistory(history),
      brief,
      undefined,
      true,
      0,
      false,
      sddCompactedSinceBrief(history),
      true,
    );
  const contextOf = (text: string) => splitSigmaContext(text).context;
  const teamSetup = withSigmaContext("Start", [], "Review team", "Brief");

  it("lets a queued SDD message be moved ahead of one queued before it", () => {
    const history = projection([delivered()]);
    // A repeats the delivered setup; B is queued after the setup changed.
    const queuedA = enqueue("A", history, A);
    const queuedB = enqueue("B", history, B);
    // Bare, A would run as B once B is moved in front of it.
    expect(queuedA).toBe(full("A", A));
    expect(queuedB).toBe(full("B", B));
    // And an ordinary reply, once both have run, still leaves out what the provider just read.
    const ran = projection([
      delivered(),
      { id: "b", text: queuedB, completedAt: 20 },
      { id: "qa", text: queuedA, completedAt: 30 },
    ]);
    expect(next("C", ran, A)).toBe("C");
    expect(next("C", ran, B)).toBe(full("C", B));
  });

  it("carries a queued message's setup however many are queued ahead of it", () => {
    const history = projection(
      [delivered(), pending("one", full("One", B)), pending("two", full("Two", A))],
      [],
      [queuedRun("one", 1), queuedRun("two", 2)],
    );
    expect(enqueue("Three", history, A)).toBe(full("Three", A));
    expect(enqueue("Three", history, B)).toBe(full("Three", B));
  });

  it("leaves a steer to the setup the provider has read", () => {
    const history = projection(
      [delivered(), pending("one", full("One", B))],
      [],
      [queuedRun("one", 1)],
    );
    expect(next("Steer", history, A)).toBe("Steer");
  });

  it("carries the clear when leaving SDD, and only after something held a setup", () => {
    const sent = (text: string, history: Projection) =>
      withSigmaContext(
        text,
        sddQueuedHistory(history),
        "",
        undefined,
        false,
        0,
        false,
        false,
        true,
      );
    const afterSdd = projection([delivered()]);
    expect(contextOf(sent("Off", afterSdd))).toBe(`${CLEARED} ${SDD_ENDED}`);
    // A clear already queued ahead is not relied on: it may be moved behind this message.
    const withClear = projection(
      [delivered(), pending("clear", sent("Off", afterSdd))],
      [],
      [queuedRun("clear", 1)],
    );
    expect(contextOf(sent("Off again", withClear))).toBe(`${CLEARED} ${SDD_ENDED}`);
    // An ordinary chat gets nothing.
    expect(sent("Hi", projection([{ id: "x", text: "hi", completedAt: 10 }]))).toBe("Hi");
    expect(sent("Hi", projection([]))).toBe("Hi");
  });

  it("does not count a clear that was queued and cancelled as sent", () => {
    const afterSdd = projection([delivered()]);
    // SDD was delivered, then the chat switched to Off and queued a message that carried the clear.
    const clear = withSigmaContext(
      "Queued",
      sddQueuedHistory(afterSdd),
      "",
      undefined,
      false,
      0,
      false,
      false,
      true,
    );
    expect(contextOf(clear)).toBe(`${CLEARED} ${SDD_ENDED}`);
    const cancelled = projection(
      [delivered(), pending("clear", clear)],
      [],
      [{ ...queuedRun("clear", 1), status: "cancelled" }],
    );
    // The raw thread shows the clear, so a send that reads it leaves the clear out and the lead
    // keeps working under SDD.
    const raw = cancelled.messages;
    expect(withSigmaContext("Next", raw, "", undefined)).toBe("Next");
    // What the provider read does not include it, so the next Off send detaches SDD again.
    expect(ids(sddDeliveredHistory(cancelled))).toEqual(["a"]);
    expect(contextOf(withSigmaContext("Next", sddDeliveredHistory(cancelled), "", undefined))).toBe(
      `${CLEARED} ${SDD_ENDED}`,
    );
  });

  it("does not count a cancelled Team setup as sent, and keeps repeating a read one out", () => {
    const team = (text: string, history: Projection, brief: string) =>
      withSigmaContext(text, sddDeliveredHistory(history), "Review team", brief);
    const read = team("Start", projection([]), "Brief A");
    const history = projection([{ id: "t", text: read, completedAt: 10 }]);
    expect(team("Next", history, "Brief A")).toBe("Next");
    const queuedB = team("Queued", history, "Brief B");
    expect(contextOf(queuedB)).toContain("Brief B");
    const cancelled = projection(
      [{ id: "t", text: read, completedAt: 10 }, pending("b", queuedB)],
      [],
      [{ ...queuedRun("b", 1), status: "cancelled" }],
    );
    // Cancelled before it ran, B was never read: the send that goes back to B carries it.
    expect(team("Next", cancelled, "Brief B")).toBe(team("Next", projection([]), "Brief B"));
    expect(team("Next", cancelled, "Brief A")).toBe("Next");
  });

  describe("with a steer the provider has not read", () => {
    const steer = (id: string, text: string, intent: Intent = "steer"): Sent => ({
      id,
      text,
      intent,
      status: "pending",
      startedAt: 10,
    });
    const path = "/src/a.ts needs review";
    /** What the composer sends: its history is a queue's, or a steer's behind a pending steer. */
    const send = (
      text: string,
      history: Projection,
      setup: { team: string; capsule?: string; sdd?: boolean },
      queues = false,
    ) => {
      const read = sddSendHistory(history, queues);
      return withSigmaContext(
        text,
        read.messages,
        setup.team,
        setup.capsule,
        setup.sdd ?? false,
        0,
        false,
        sddCompactedSinceBrief(history),
        read.selfContained,
      );
    };
    const off = { team: "" };

    it("clears a Team or SDD steer that a queued Off message would otherwise leave active", () => {
      for (const [setup, cleared] of [
        [teamSetup, CLEARED],
        [full("Start", A), `${CLEARED} ${SDD_ENDED}`],
      ] as const) {
        for (const intent of ["steer", "promoted_queued_to_steer"] as const) {
          // The chat held no setup before the steer, and the steer is still unread.
          const history = projection([steer("s", setup, intent)]);
          expect(contextOf(send("Off", history, off, true)), intent).toBe(cleared);
          // Behind a delivered setup, the pending one still decides what to name.
          const behind = projection([delivered(teamSetup), steer("s", setup, intent)]);
          expect(contextOf(send("Off", behind, off, true)), intent).toBe(cleared);
        }
      }
    });

    it("clears for another steer sent before the first was read", () => {
      const history = projection([steer("s", full("Start", A))]);
      expect(contextOf(send("Off", history, off))).toBe(`${CLEARED} ${SDD_ENDED}`);
      // A clear that is itself still pending is not relied on either.
      const again = projection([
        steer("s", full("Start", A)),
        steer("clear", send("Off", history, off)),
      ]);
      expect(contextOf(send("Off again", again, off))).toBe(`${CLEARED} ${SDD_ENDED}`);
    });

    it("never lets a pending steer leave out a setup the provider has not read", () => {
      // The steer is not read yet, so the same setup again must not rely on it.
      const history = projection([steer("s", teamSetup)]);
      expect(send("Next", history, { team: "Review team", capsule: "Brief" })).toBe(
        withSigmaContext("Next", [], "Review team", "Brief"),
      );
      const sdd = projection([steer("s", full("Start", A))]);
      expect(send("Next", sdd, { team: A, sdd: true })).toBe(full("Next", A));
    });

    it("sends a refresh that delivered history needs even when a steer is pending", () => {
      // The brief was read, then the context was compacted; a steer that repeats it is unread.
      const brief = full("Start", A);
      const compacted = projection(
        [delivered(brief), steer("s", brief)],
        [{ startedAt: 12, completedAt: 20 }],
      );
      expect(send("Next", compacted, { team: A, sdd: true })).toBe(full("Next", A));
      // Ordinary delivered history still leaves the unchanged brief out.
      expect(send("Next", projection([delivered(brief)]), { team: A, sdd: true })).toBe("Next");
    });

    it("adds nothing to a chat that never held a setup, steered or not", () => {
      const history = projection([steer("s", "hello"), { id: "r", text: "hi", completedAt: 5 }]);
      expect(send("Off", history, off, true)).toBe("Off");
      expect(send("Off", history, off)).toBe("Off");
      expect(send(path, history, off)).toBe(path);
    });

    it("keeps real commands as typed and a path as a message when clearing", () => {
      const history = projection([steer("s", full("Start", A))]);
      expect(send("/compact", history, off)).toBe("/compact");
      expect(contextOf(send(path, history, off))).toBe(`${CLEARED} ${SDD_ENDED}`);
    });
  });

  describe("a path sent after SDD was followed by a queued Team", () => {
    const path = "/src/a.ts needs review";
    const team = withSigmaContext("Queued", [], "Review team", "Brief");
    const history = projection([delivered(), pending("team", team)], [], [queuedRun("team", 1)]);
    const send = (text: string, setup: { team: string; capsule?: string }) =>
      withSigmaContext(
        text,
        sddQueuedHistory(history),
        setup.team,
        setup.capsule,
        false,
        0,
        false,
        false,
        true,
      );

    it("still clears SDD for Off, since SDD stays in force until the Team runs", () => {
      const sent = send(path, { team: "" });
      expect(splitSigmaContext(sent).text).toBe(path);
      expect(contextOf(sent)).toBe(`${CLEARED} ${SDD_ENDED}`);
    });

    it("still carries a Team setup that replaces it, naming SDD", () => {
      const sent = send(path, { team: "Review team", capsule: "Brief" });
      expect(splitSigmaContext(sent).text).toBe(path);
      expect(contextOf(sent)).toContain(SDD_ENDED);
      expect(contextOf(sent)).toContain("Review team");
    });

    it("keeps actual provider commands exactly as typed", () => {
      for (const text of ["/compact", "  /model gpt-5", "/review\nthe diff"]) {
        expect(send(text, { team: "" }), text).toBe(text);
        expect(send(text, { team: "Review team", capsule: "Brief" }), text).toBe(text);
      }
    });

    it("leaves a path alone when no SDD was ever involved", () => {
      const onlyTeam = projection(
        [delivered(teamSetup), pending("team", team)],
        [],
        [queuedRun("team", 1)],
      );
      const sent = withSigmaContext(
        path,
        sddQueuedHistory(onlyTeam),
        "",
        undefined,
        false,
        0,
        false,
        false,
        true,
      );
      expect(sent).toBe(path);
    });
  });
});

describe("SDD compaction since the brief", () => {
  const brief = full("Start", "Brief A");

  it("is false without a read brief, whatever the queue holds", () => {
    expect(sddCompactedSinceBrief(projection([]))).toBe(false);
    const queued = projection(
      [{ id: "a", text: brief, intent: "queued_turn", status: "pending" }],
      [{ completedAt: 20 }],
    );
    expect(sddCompactedSinceBrief(queued)).toBe(false);
  });

  it("is true for a completed or running compaction after the brief, false before it", () => {
    const sent: Sent[] = [{ id: "a", text: brief, startedAt: 10, completedAt: 10 }];
    expect(sddCompactedSinceBrief(projection(sent, [{ completedAt: 20 }]))).toBe(true);
    expect(sddCompactedSinceBrief(projection(sent, [{ completedAt: 5 }]))).toBe(false);
    expect(
      sddCompactedSinceBrief(
        projection(sent, [{ status: "running", completedAt: null, updatedAt: 20 }]),
      ),
    ).toBe(true);
    expect(sddCompactedSinceBrief(projection(sent, [{ status: "failed", completedAt: 20 }]))).toBe(
      false,
    );
  });

  it("counts a prompt queued behind /compact from when it ran, so it is not stale", () => {
    const history = projection(
      [
        { id: "compact", text: "/compact", completedAt: 20 },
        // Typed before the compaction, drained after it.
        { id: "a", text: brief, intent: "queued_turn", startedAt: 25, completedAt: 25 },
      ],
      [{ completedAt: 22 }],
    );
    expect(sddCompactedSinceBrief(history)).toBe(false);
    expect(next("Next", history, "Brief A")).toBe("Next");
  });

  it("counts a steer consumed after an automatic compaction from when it was read", () => {
    const steered = projection(
      [{ id: "a", text: brief, intent: "steer", startedAt: 10, completedAt: 30 }],
      // Compaction began after the steer was typed and ended before the provider took it up.
      [{ startedAt: 12, completedAt: 20 }],
    );
    expect(sddCompactedSinceBrief(steered)).toBe(false);
    expect(next("Next", steered, "Brief A")).toBe("Next");
    const promoted = projection(
      [
        {
          id: "a",
          text: brief,
          intent: "promoted_queued_to_steer",
          startedAt: 10,
          completedAt: 30,
        },
      ],
      [{ startedAt: 12, completedAt: 20 }],
    );
    expect(sddCompactedSinceBrief(promoted)).toBe(false);
  });

  it("still refreshes when the compaction ends after the steer was read", () => {
    const steered = projection(
      [{ id: "a", text: brief, intent: "steer", startedAt: 10, completedAt: 15 }],
      [{ startedAt: 12, completedAt: 20 }],
    );
    expect(sddCompactedSinceBrief(steered)).toBe(true);
    expect(next("Next", steered, "Brief A")).toBe(full("Next", "Brief A"));
  });

  it("refreshes while a steer sent during compaction has not been read yet", () => {
    const history = projection(
      [
        { id: "old", text: brief, completedAt: 5 },
        {
          id: "steer",
          text: full("Steer", "Brief A"),
          intent: "steer",
          status: "pending",
          startedAt: 10,
        },
      ],
      [{ startedAt: 12, completedAt: 20 }],
    );
    expect(sddCompactedSinceBrief(history)).toBe(true);
    expect(next("Next", history, "Brief A")).toBe(full("Next", "Brief A"));
  });

  it("settles a compaction in the same instant by run, then by position", () => {
    const sent: Sent[] = [{ id: "a", text: brief, completedAt: 10, runId: "run-a", ordinal: 100 }];
    const same = (compaction: Compaction) =>
      sddCompactedSinceBrief(projection(sent, [{ completedAt: 10, ...compaction }]));
    expect(same({ runId: "run-a", ordinal: 50 })).toBe(true);
    expect(same({ runId: "other", ordinal: 100 })).toBe(true);
    expect(same({ runId: "other", ordinal: 99 })).toBe(false);
  });

  it("ignores a brief that was rolled back and uses the one before it", () => {
    const rolled = projection(
      [
        { id: "a", text: brief, completedAt: 10 },
        { id: "b", text: full("Again", "Brief B"), completedAt: 30, runId: "run-b" },
      ],
      [{ completedAt: 20 }],
      [{ id: "run-b", status: "rolled_back" }],
    );
    expect(sddCompactedSinceBrief(rolled)).toBe(true);
  });
});
