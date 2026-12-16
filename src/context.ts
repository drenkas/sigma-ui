import { isSlashCommand } from "@t3tools/shared/composerTrigger";

import { SDD_CONTEXT_REMINDER } from "./sdd/profile";

const start = "\n\n<sigma_context>\n";
const end = "\n</sigma_context>";
const cleared = "Stop using the previous Sigma team and capsule for this thread.";
const sddSetup =
  "This replaces the previous Sigma setup. Only the SDD setup and task below apply.\n";

export function splitSigmaContext(text: string) {
  const index = text.endsWith(end) ? text.lastIndexOf(start) : -1;
  return index < 0
    ? { text, context: null }
    : { text: text.slice(0, index), context: text.slice(index + start.length, -end.length) };
}

/**
 * Appends the Sigma setup to a normal send as one removable `<sigma_context>` block.
 *
 * `sdd` marks `team` as an SDD lead brief (`buildSddBrief`). An SDD send always carries the whole
 * brief plus the recovery reminder, never a deduplicated or reminder-only block. The client cannot
 * see whether the model's context was compacted, and the roles, targets and settings exist only in
 * the brief, so any shortcut could leave the lead running without them. That costs the brief's size
 * on every normal send; capsule edits, a changed brief, a switch to or from Team and a detach all
 * need no special casing because there is no earlier-setup state to track. Without a context
 * (detach), `sdd` has no effect and the usual clear-and-dedup rules apply.
 *
 * What counts as a provider command depends on who asks. An SDD send asks T3 itself
 * (`isSlashCommand`): a message with `attachments` is never a command, and `/src/a.ts needs review`
 * is a path, so both carry the brief. Team sends and detaches keep the older, wider rule that any
 * leading `/word` is left untouched.
 */
export function withSigmaContext(
  text: string,
  history: readonly { role: string; text: string }[],
  team: string,
  capsule: string | undefined,
  sdd = false,
  attachments = 0,
) {
  const context = [team, capsule]
    .filter(Boolean)
    .join("\n\n")
    .replaceAll(/<(\/?sigma_context)>/gi, "&lt;$1&gt;");
  // Provider commands must reach the server with their exact arguments.
  const command =
    context && sdd
      ? isSlashCommand({ text, attachments: Array.from({ length: attachments }) })
      : /^\s*\/\S/.test(text);
  if (command || splitSigmaContext(text).context !== null) return text;
  const previous = history.findLast(
    (message) => message.role === "user" && message.text.endsWith(end),
  );
  if (!context && !previous) return text;
  if (context && sdd) {
    return text + start + sddSetup + context + "\n\n" + SDD_CONTEXT_REMINDER + end;
  }
  const next = context
    ? "This replaces the previous Sigma setup. Only the team and task below apply.\n" + context
    : cleared;
  return previous && splitSigmaContext(previous.text).context === next
    ? text
    : text + start + next + end;
}
