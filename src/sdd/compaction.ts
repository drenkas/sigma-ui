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
 * its user turn item is completed: a queued message waits as a pending item, and one cancelled
 * before it ran keeps that item for good. A steer is read after it was sent, so its completion
 * time is the delivery time; its start time is when it was typed. Reordering the queue changes
 * delivery order but not the order messages were created in. A run that was rolled back no longer
 * reaches the provider. A message with no item cannot be shown to have been read. All of these are
 * left out, so the send that follows them carries the full SDD block instead of relying on them.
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
 * SDD, Team and Off all pass this to `withSigmaContext` in place of the projected messages so a
 * queued, cancelled or reordered message never decides what a later send leaves out or detaches.
 * Without it, a clear queued and then cancelled would count as sent, and the chat would keep the
 * setup it was meant to end.
 */
export function sddDeliveredHistory(projection: Projection): readonly Message[] {
  return deliveries(projection).map((delivery) => delivery.message);
}

/**
 * The delivered messages followed by those still waiting their turn, in queue order. A message
 * that queues now can be moved ahead of the others, so it never relies on this: it carries its
 * whole setup, and only asks whether any message here holds one that it has to detach. A queued
 * run whose message was cancelled, or that was rolled back, has left the queue and is not here.
 */
export function sddQueuedHistory(projection: Projection): readonly Message[] {
  const delivered = sddDeliveredHistory(projection);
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
