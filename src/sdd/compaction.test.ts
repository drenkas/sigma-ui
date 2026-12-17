import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { splitSigmaContext, withSigmaContext } from "../context";
import { sddCompactedSinceBrief, sddDeliveredHistory, sddQueuedHistory } from "./compaction";

type Projection = Parameters<typeof sddCompactedSinceBrief>[0];
type Intent = "turn_start" | "queued_turn" | "steer" | "promoted_queued_to_steer";

const at = (second: number) => DateTime.makeUnsafe(Date.UTC(2026, 2, 17, 19, 0, second));

interface Sent {
  readonly id: string;
  readonly text: string;
  readonly intent?: Intent;
  readonly status?: "completed" | "pending" | "failed";
  /** When the user typed it: a steer keeps this, a queued message has none until it runs. */
  readonly startedAt?: number | null;
  /** When the provider read it. */
  readonly completedAt?: number | null;
  readonly runId?: string | null;
  readonly ordinal?: number;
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
}

function projection(
  sent: readonly Sent[],
  compactions: readonly Compaction[] = [],
  runs: readonly Run[] = [],
): Projection {
  return {
    runs,
    messages: sent.map(({ id, text }) => ({ id, role: "user", text, createdAt: at(0) })),
    turnItems: [
      ...sent.map((one, index) => ({
        type: "user_message",
        id: `item-${one.id}`,
        messageId: one.id,
        runId: one.runId === undefined ? `run-${one.id}` : one.runId,
        ordinal: one.ordinal ?? index * 100,
        inputIntent: one.intent ?? "turn_start",
        status: one.status ?? "completed",
        startedAt: one.startedAt == null ? null : at(one.startedAt),
        completedAt: one.completedAt == null ? null : at(one.completedAt),
        updatedAt: at(0),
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
