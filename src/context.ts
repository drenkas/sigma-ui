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
 * `sdd` marks `team` as an SDD lead brief: it is always sent whole with the reminder, because the
 * client cannot see whether the model compacted its context. SDD sends ask T3's `isSlashCommand`,
 * so a path or a message with `attachments` carries the brief; Team sends keep any `/word`.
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
