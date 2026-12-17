import { isSlashCommand } from "@t3tools/shared/composerTrigger";

import { SDD_CONTEXT_REMINDER } from "./sdd/profile";
import { SDD_WORKSPACE_INSTRUCTIONS } from "./sdd/workspace";

const start = "\n\n<sigma_context>\n";
const end = "\n</sigma_context>";
const cleared = "Stop using the previous Sigma team and capsule for this thread.";
const sddSetup =
  "This replaces the previous Sigma setup. Only the SDD setup and task below apply.\n";
const sddEnded = "The previous SDD setup, its reminder and its task no longer apply.";

function isSddContext(context: string) {
  return context.startsWith(sddSetup) || context.endsWith(SDD_CONTEXT_REMINDER);
}

export function splitSigmaContext(text: string) {
  const index = text.endsWith(end) ? text.lastIndexOf(start) : -1;
  return index < 0
    ? { text, context: null }
    : { text: text.slice(0, index), context: text.slice(index + start.length, -end.length) };
}

/**
 * Appends the Sigma setup to a normal send as one removable `<sigma_context>` block. `sdd` marks
 * `team` as an SDD brief, sent whole with the reminder after a setup change or compaction; workspace
 * SDD adds the v1 cross-repo override. Only sends that set up or end SDD use T3's `isSlashCommand`
 * to tell paths and attachments from commands. Callers pass `sddDeliveredHistory`, in read order.
 * A message that queues can be moved ahead of the others, so its caller sets `selfContained` and
 * passes `sddQueuedHistory`: it carries its whole setup, or the clear if any message there held
 * one. A chat that never held a setup gets no clear.
 */
export function withSigmaContext(
  text: string,
  history: readonly { role: string; text: string; attachments?: readonly unknown[] }[],
  team: string,
  capsule: string | undefined,
  sdd = false,
  attachments = 0,
  workspaceProject = false,
  forceSddRefresh = false,
  selfContained = false,
) {
  const context = [team, capsule]
    .filter(Boolean)
    .join("\n\n")
    .replaceAll(/<(\/?sigma_context)>/gi, "&lt;$1&gt;");
  // The newest setup in `history`; a self-contained send also looks for any SDD one before it.
  let previousContext: string | null = null;
  let compacted = false;
  let anySdd = false;
  for (let index = history.length - 1; index >= 0; index--) {
    const message = history[index];
    if (message?.role !== "user") continue;
    const found = splitSigmaContext(message.text).context;
    if (found !== null) {
      previousContext ??= found;
      anySdd ||= isSddContext(found);
      if (!selfContained) break;
      continue;
    }
    if (
      previousContext === null &&
      sdd &&
      !message.attachments?.length &&
      /^\s*\/compact(?:\s|$)/i.test(message.text)
    ) {
      compacted = true;
    }
  }
  const previousSdd = previousContext !== null && isSddContext(previousContext);
  // Provider commands must reach the server with their exact arguments.
  const command =
    (context && sdd) || previousSdd
      ? isSlashCommand({ text, attachments: Array.from({ length: attachments }) })
      : /^\s*\/\S/.test(text);
  if (command || splitSigmaContext(text).context !== null) return text;
  if (!context && previousContext === null) return text;
  if (context && sdd) {
    const workspace = workspaceProject ? "\n\n" + SDD_WORKSPACE_INSTRUCTIONS : "";
    const setup = sddSetup + context + workspace + "\n\n" + SDD_CONTEXT_REMINDER;
    return !selfContained && !forceSddRefresh && !compacted && previousContext === setup
      ? text
      : text + start + setup + end;
  }
  // Ending SDD is spelled out, since the lead still holds the brief and its reminder.
  const replacement = (endsSdd: boolean) =>
    context
      ? "This replaces the previous Sigma setup. " +
        (endsSdd ? sddEnded : "") +
        "Only the team and task below apply.\n" +
        context
      : endsSdd
        ? cleared + " " + sddEnded
        : cleared;
  // Reordered, a self-contained send can run while an SDD setup is still in force, so it names it.
  return !selfContained &&
    (previousContext === replacement(false) || previousContext === replacement(true))
    ? text
    : text + start + replacement(selfContained ? anySdd : previousSdd) + end;
}
