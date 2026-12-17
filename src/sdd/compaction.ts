import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

import { splitSigmaContext } from "../context";
import { SDD_CONTEXT_REMINDER } from "./profile";

/** Whether the projected provider context was compacted since the newest full SDD block. */
export function sddCompactedSinceBrief(
  messages: OrchestrationV2ThreadProjection["messages"],
  turnItems: OrchestrationV2ThreadProjection["turnItems"],
): boolean {
  const brief = messages.findLast(
    (message) =>
      message.role === "user" &&
      splitSigmaContext(message.text).context?.endsWith(SDD_CONTEXT_REMINDER) === true,
  );
  if (!brief) return false;
  const briefItem = turnItems.find(
    (item) => item.type === "user_message" && item.messageId === brief.id,
  );
  // Queued messages are persisted before they run. The user turn item is timestamped when
  // the queue drains, so a preceding /compact does not invalidate the brief queued after it.
  const briefAt = briefItem?.startedAt ?? brief.createdAt;
  return turnItems.some((item) => {
    if (item.type !== "compaction" || (item.status !== "completed" && item.status !== "running")) {
      return false;
    }
    const compactedAt = item.completedAt ?? item.updatedAt;
    const order = DateTime.Order(compactedAt, briefAt);
    if (order !== 0) return order > 0;
    return !briefItem || item.runId === briefItem.runId || item.ordinal >= briefItem.ordinal;
  });
}
