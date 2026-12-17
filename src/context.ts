import { isSlashCommand } from "@t3tools/shared/composerTrigger";

import { SDD_CONTEXT_REMINDER } from "./sdd/profile";
import { SDD_WORKSPACE_INSTRUCTIONS } from "./sdd/workspace";

const start = "\n\n<sigma_context>\n";
const end = "\n</sigma_context>";
const cleared = "Stop using the previous Sigma team and capsule for this thread.";
const sddSetup =
  "This replaces the previous Sigma setup. Only the SDD setup and task below apply.\n";
const sddEnded = "The previous SDD setup, its reminder and its task no longer apply.";

export function splitSigmaContext(text: string) {
  const index = text.endsWith(end) ? text.lastIndexOf(start) : -1;
  return index < 0
    ? { text, context: null }
    : { text: text.slice(0, index), context: text.slice(index + start.length, -end.length) };
}

/**
 * Appends the Sigma setup to a normal send as one removable `<sigma_context>` block. `sdd` marks
 * `team` as an SDD brief, always sent whole with the reminder. Sends that set up or end SDD ask
 * T3's `isSlashCommand`, so paths and `attachments` carry the block; other Team sends keep any `/word`.
 * Workspace SDD also receives the override for running the v1 guides across repositories.
 */
export function withSigmaContext(
  text: string,
  history: readonly { role: string; text: string }[],
  team: string,
  capsule: string | undefined,
  sdd = false,
  attachments = 0,
  workspaceProject = false,
) {
  const context = [team, capsule]
    .filter(Boolean)
    .join("\n\n")
    .replaceAll(/<(\/?sigma_context)>/gi, "&lt;$1&gt;");
  const previous = history.findLast(
    (message) => message.role === "user" && message.text.endsWith(end),
  );
  const previousContext = previous ? splitSigmaContext(previous.text).context : null;
  const previousSdd =
    previousContext !== null &&
    (previousContext.startsWith(sddSetup) || previousContext.endsWith(SDD_CONTEXT_REMINDER));
  // Provider commands must reach the server with their exact arguments.
  const command =
    (context && sdd) || previousSdd
      ? isSlashCommand({ text, attachments: Array.from({ length: attachments }) })
      : /^\s*\/\S/.test(text);
  if (command || splitSigmaContext(text).context !== null) return text;
  if (!context && !previous) return text;
  if (context && sdd) {
    const workspace = workspaceProject ? "\n\n" + SDD_WORKSPACE_INSTRUCTIONS : "";
    return text + start + sddSetup + context + workspace + "\n\n" + SDD_CONTEXT_REMINDER + end;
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
  return previousContext === replacement(false) || previousContext === replacement(true)
    ? text
    : text + start + replacement(previousSdd) + end;
}
