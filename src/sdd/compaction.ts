import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

import { splitSigmaContext } from "../context";
import { SDD_CONTEXT_REMINDER } from "./profile";

type Projection = Pick<OrchestrationV2ThreadProjection, "messages" | "turnItems" | "runs">;
type UserItem = Extract<Projection["turnItems"][number], { type: "user_message" }>;
type Message = Projection["messages"][number];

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
    if (message.role !== "user") continue;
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
      return message?.role === "user" ? [message] : [];
    });
}

/**
 * The delivered messages, then pending steers, then those still queued in queue order. A message
 * that queues can be moved ahead of the others, so it carries its whole setup and only asks whether
 * any message here holds one to detach. Cancelled and rolled-back runs have left the queue.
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
      return message?.role === "user" && !seen.has(message.id) ? [message] : [];
    });
  return [...delivered, ...waiting];
}

/**
 * What a send passes to `withSigmaContext`. A send that queues, or that follows a steer the provider
 * has not read, carries its whole setup and looks at every message that may hold one; any other send
 * relies on what was read alone, so a pending steer can never leave a setup out.
 */
export function sddSendHistory(projection: Projection, queues: boolean) {
  const selfContained = queues || sddPendingSteers(projection).length > 0;
  return {
    messages: selfContained ? sddQueuedHistory(projection) : sddDeliveredHistory(projection),
    selfContained,
  };
}

/** Whether the projected provider context was compacted since the newest full SDD block. */
export function sddCompactedSinceBrief(projection: Projection): boolean {
  const brief = deliveries(projection).findLast(
    ({ message }) =>
      splitSigmaContext(message.text).context?.endsWith(SDD_CONTEXT_REMINDER) === true,
  );
  if (!brief) return false;
  // A prompt queued behind /compact is read after it, so a preceding /compact does not invalidate
  // the brief queued after it. A steer sent during compaction is read only when the provider takes
  // it up, so what matters is that time and not the one at which it was typed.
  return projection.turnItems.some((item) => {
    if (item.type !== "compaction" || (item.status !== "completed" && item.status !== "running")) {
      return false;
    }
    const compactedAt = item.completedAt ?? item.updatedAt;
    const order = DateTime.Order(compactedAt, brief.at);
    if (order !== 0) return order > 0;
    return item.runId === brief.item.runId || item.ordinal >= brief.item.ordinal;
  });
}
