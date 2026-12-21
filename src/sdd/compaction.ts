import type {
  OrchestrationV2RunStatus,
  OrchestrationV2ThreadProjection,
} from "@t3tools/contracts";
import { isSlashCommand } from "@t3tools/shared/composerTrigger";
import * as DateTime from "effect/DateTime";

import { splitSigmaContext } from "../context";
import { SDD_CONTEXT_REMINDER } from "./profile";

type Projection = Pick<OrchestrationV2ThreadProjection, "messages" | "turnItems" | "runs">;
type UserItem = Extract<Projection["turnItems"][number], { type: "user_message" }>;
type Message = Projection["messages"][number];
type Run = Projection["runs"][number];

function isComposerInput(message: Message) {
  return (
    message.role === "user" &&
    message.notification === undefined &&
    message.delegatedCompletion === undefined
  );
}

interface Delivery {
  readonly message: Message;
  readonly item: UserItem;
  /** When the provider read the message, not when it was typed, queued or steered. */
  readonly at: DateTime.Utc;
}

/**
 * The user messages the provider has read, in the order it read them. A message counts only once
 * its user turn item is completed: queued or cancelled messages, those of rolled-back runs and ones
 * with no item are left out, so the next send carries the full SDD block. Delivery time is the
 * item's completion time (a steer is read after it was sent), so reordering the queue changes it.
 */
function deliveries(projection: Projection): Delivery[] {
  const rolledBack = new Set(
    projection.runs.filter((run) => run.status === "rolled_back").map((run) => run.id),
  );
  const items = new Map<string, UserItem>();
  for (const item of projection.turnItems) {
    if (item.type === "user_message") items.set(item.messageId, item);
  }
  const delivered: Delivery[] = [];
  for (const message of projection.messages) {
    if (!isComposerInput(message)) continue;
    const item = items.get(message.id);
    if (item?.status !== "completed" || item.completedAt === null) continue;
    if (item.runId !== null && rolledBack.has(item.runId)) continue;
    delivered.push({ message, item, at: item.completedAt });
  }
  return delivered.toSorted(
    (left, right) => DateTime.Order(left.at, right.at) || left.item.ordinal - right.item.ordinal,
  );
}

/**
 * The user messages a Sigma setup may treat as already shown to the provider, in delivery order.
 * SDD, Team and Off all pass this to `withSigmaContext` in place of the projected messages, so a
 * clear that was queued and cancelled never counts as sent.
 */
export function sddDeliveredHistory(projection: Projection): readonly Message[] {
  return deliveries(projection).map((delivery) => delivery.message);
}

/**
 * The steers sent into a running turn that the provider has not confirmed reading, in thread order.
 * The provider takes one up between its tool calls, so a later send cannot tell whether it still
 * holds the setup. Such a steer may hold a setup to detach, but it never counts as one already shown.
 */
export function sddPendingSteers(projection: Projection): readonly Message[] {
  const rolledBack = new Set(
    projection.runs.filter((run) => run.status === "rolled_back").map((run) => run.id),
  );
  const messages = new Map(projection.messages.map((message) => [message.id, message]));
  return projection.turnItems
    .filter(
      (item): item is UserItem =>
        item.type === "user_message" &&
        item.status === "pending" &&
        (item.inputIntent === "steer" || item.inputIntent === "promoted_queued_to_steer") &&
        !(item.runId !== null && rolledBack.has(item.runId)),
    )
    .toSorted((left, right) => left.ordinal - right.ordinal)
    .flatMap((item) => {
      const message = messages.get(item.messageId);
      return message && isComposerInput(message) ? [message] : [];
    });
}

/**
 * The delivered messages, then pending steers, then those still queued in queue order. This lets
 * a self-contained send find every setup it may need to detach after reordering. Cancelled and
 * rolled-back runs have left the queue.
 */
export function sddQueuedHistory(projection: Projection): readonly Message[] {
  const delivered = [...sddDeliveredHistory(projection), ...sddPendingSteers(projection)];
  const seen = new Set(delivered.map((message) => message.id));
  const messages = new Map(projection.messages.map((message) => [message.id, message]));
  const waiting = projection.runs
    .filter((run) => run.status === "queued" || run.status === "preparing")
    .toSorted(
      (left, right) =>
        (left.queuePosition ?? Number.MAX_SAFE_INTEGER) -
          (right.queuePosition ?? Number.MAX_SAFE_INTEGER) || left.ordinal - right.ordinal,
    )
    .flatMap((run) => {
      const message = messages.get(run.userMessageId);
      return message && isComposerInput(message) && !seen.has(message.id) ? [message] : [];
    });
  return [...delivered, ...waiting];
}

/**
 * What a send passes to `withSigmaContext`. Queued sends carry their whole setup unless the current
 * provider conversation already holds a setup and has no competing input. The composer checks it
 * for an exact match and checks for compaction before omitting it.
 */
export function sddSendHistory(
  projection: Projection,
  queues: boolean,
  reuse?: { providerInstanceId: Run["providerInstanceId"]; previousRun?: Run },
) {
  if (queues && reuse !== undefined) {
    const delivered = deliveries(projection);
    const setupIndex = delivered.findLastIndex(
      ({ message }) => splitSigmaContext(message.text).context !== null,
    );
    const setup = delivered[setupIndex];
    const active = projection.runs.filter(
      (run) => liveRuns.has(run.status) && run.status !== "queued" && run.status !== "preparing",
    );
    const previous = reuse.previousRun;
    const completed =
      active.length === 0 && previous?.providerThreadId != null
        ? projection.runs.find(
            (run) =>
              run.id === previous.id &&
              run.status === "completed" &&
              run.providerThreadId === previous.providerThreadId,
          )
        : undefined;
    const conversationRun =
      active.length === 1 && active[0]?.status === "running" ? active[0] : completed;
    if (
      conversationRun !== undefined &&
      conversationRun.providerInstanceId === reuse.providerInstanceId &&
      (previous === undefined ||
        (conversationRun.id === previous.id &&
          (previous.providerThreadId === null ||
            conversationRun.providerThreadId === previous.providerThreadId))) &&
      (completed === undefined ||
        !projection.runs.some(
          (run) =>
            run.ordinal > completed.ordinal &&
            run.status !== "rolled_back" &&
            run.startedAt != null,
        )) &&
      setup !== undefined &&
      canReuseSetup(projection, conversationRun, setup) &&
      !delivered.slice(setupIndex + 1).some(({ message }) => isProviderCommand(message)) &&
      !hasCompetingInput(projection, conversationRun, setup)
    ) {
      return {
        messages: delivered.map(({ message }) => message),
        selfContained: false,
        reuseRun: conversationRun,
      };
    }
  }
  const selfContained = queues || sddPendingSteers(projection).length > 0;
  return {
    messages: selfContained ? sddQueuedHistory(projection) : sddDeliveredHistory(projection),
    selfContained,
  };
}

const liveRuns = new Set<OrchestrationV2RunStatus>([
  "preparing",
  "queued",
  "starting",
  "running",
  "waiting",
]);

function canReuseSetup(projection: Projection, active: Run, setup: Delivery) {
  const setupRun = projection.runs.find((run) => run.id === setup.item.runId);
  if (!setupRun || (setupRun.id !== active.id && setupRun.ordinal >= active.ordinal)) return false;
  if (
    setupRun.id !== active.id &&
    (active.providerThreadId == null ||
      setupRun.providerThreadId !== active.providerThreadId ||
      setupRun.providerInstanceId !== active.providerInstanceId)
  ) {
    return false;
  }
  const messages = new Map(projection.messages.map((message) => [message.id, message]));
  const confirmedContext = splitSigmaContext(setup.message.text).context;
  return !projection.runs.some((run) => {
    if (run.ordinal <= setupRun.ordinal || run.status === "rolled_back") return false;
    const started = run.startedAt != null || run.status === "running" || run.status === "starting";
    return (
      started &&
      (run.freshContext === true ||
        conflictsWithSetup(messages.get(run.userMessageId), confirmedContext))
    );
  });
}

function isProviderCommand(message: Message) {
  return isSlashCommand({ text: message.text, attachments: message.attachments ?? [] });
}

function conflictsWithSetup(message: Message | undefined, confirmedContext: string | null) {
  if (message === undefined) return true;
  if (!isComposerInput(message)) return false;
  const { context } = splitSigmaContext(message.text);
  return isProviderCommand(message) || (context !== null && context !== confirmedContext);
}

function hasCompetingInput(projection: Projection, active: Run, setup: Delivery) {
  const runs = new Map(projection.runs.map((run) => [run.id, run]));
  const messages = new Map(projection.messages.map((message) => [message.id, message]));
  const setupRun = setup.item.runId === null ? undefined : runs.get(setup.item.runId);
  const confirmedContext = splitSigmaContext(setup.message.text).context;
  const unsafe = (message: Message | undefined) => conflictsWithSetup(message, confirmedContext);
  // A queued run can be projected before its input item. Missing input is uncertain, while
  // a typed notification/completion or a known plain follow-up cannot replace the setup.
  for (const run of projection.runs) {
    if (
      (run.status === "queued" || run.status === "preparing") &&
      (run.providerInstanceId !== active.providerInstanceId ||
        run.freshContext === true ||
        unsafe(messages.get(run.userMessageId)))
    ) {
      return true;
    }
  }
  const items = new Set<string>();
  for (const item of projection.turnItems) {
    const unsettled =
      item.status === "idle" ||
      item.status === "pending" ||
      item.status === "running" ||
      item.status === "waiting";
    const run = item.runId === null ? undefined : runs.get(item.runId);
    if (item.type === "user_message") items.add(item.messageId);
    if (run?.status === "rolled_back") continue;
    if (
      item.type === "compaction" &&
      unsettled &&
      (run === undefined || liveRuns.has(run.status))
    ) {
      return true;
    }
    if (item.type !== "user_message") continue;
    const message = messages.get(item.messageId);
    if (message && !isComposerInput(message)) continue;
    // A provider can act on a steer before the client receives confirmation.
    const droppedSteer =
      (item.inputIntent === "steer" || item.inputIntent === "promoted_queued_to_steer") &&
      (item.status === "cancelled" || item.status === "failed" || item.status === "interrupted") &&
      run?.startedAt != null &&
      DateTime.Order(item.completedAt ?? item.updatedAt, setup.at) >= 0;
    if (
      (unsettled &&
        (run === undefined || liveRuns.has(run.status)) &&
        (item.freshContext === true || unsafe(message))) ||
      (droppedSteer && (item.freshContext === true || unsafe(message))) ||
      (item.status === "completed" && (item.completedAt === null || message === undefined))
    ) {
      return true;
    }
  }
  return projection.messages.some((message) => {
    if (items.has(message.id)) return false;
    const run = message.runId == null ? undefined : runs.get(message.runId);
    if (run?.status === "rolled_back") return false;
    if (run !== undefined && !liveRuns.has(run.status) && run.startedAt === null) return false;
    // A bounded snapshot may retain the opening prompt without its turn item.
    if (
      setupRun !== undefined &&
      run?.userMessageId === message.id &&
      run.ordinal < setupRun.ordinal &&
      run.completedAt != null &&
      DateTime.Order(run.completedAt, setup.at) < 0
    ) {
      return false;
    }
    return unsafe(message);
  });
}

/** Whether the provider context was compacted or history could hide changes since the brief. */
export function sddCompactedSinceBrief(
  projection: Projection,
  gaps?: readonly { readonly afterOrdinal: number; readonly ordinal: number }[],
): boolean {
  const brief = deliveries(projection).findLast(
    ({ message }) =>
      splitSigmaContext(message.text).context?.endsWith(SDD_CONTEXT_REMINDER) === true,
  );
  if (!brief) return false;
  // Both ends are visible. Only an omitted ordinal after the brief can hide a later change.
  if (gaps?.some((gap) => gap.ordinal > Math.max(gap.afterOrdinal, brief.item.ordinal) + 1)) {
    return true;
  }
  const rolledBack = new Set(
    projection.runs.filter((run) => run.status === "rolled_back").map((run) => run.id),
  );
  // A prompt queued behind /compact is read after it, so a preceding /compact does not invalidate
  // the brief queued after it. A steer sent during compaction is read only when the provider takes
  // it up, so what matters is that time and not the one at which it was typed.
  return projection.turnItems.some((item) => {
    if (item.type !== "compaction" || (item.status !== "completed" && item.status !== "running")) {
      return false;
    }
    if (item.runId !== null && rolledBack.has(item.runId)) return false;
    const compactedAt = item.completedAt ?? item.updatedAt;
    const order = DateTime.Order(compactedAt, brief.at);
    if (order !== 0) return order > 0;
    return item.runId === brief.item.runId || item.ordinal >= brief.item.ordinal;
  });
}
