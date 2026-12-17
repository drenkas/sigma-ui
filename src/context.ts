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
 * Appends the Sigma setup to a normal send as one removable `<sigma_context>` block; `sdd` marks
 * `team` as an SDD brief. Callers pass `sddSendHistory`: what the provider read, or for a
 * `selfContained` send every message that may hold a setup, so it carries its whole setup or the
 * clear. Only an SDD setup there makes T3's `isSlashCommand` tell paths from commands.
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
  // The newest setup in `history`. A send that is not self-contained stops there, so `anySdd` is
  // then that setup's own; a self-contained one also looks for any SDD setup before it.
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
  // Provider commands must reach the server with their exact arguments. Any SDD setup in what was
  // read decides, not only the newest setup, since a Team queued after SDD does not end it.
  const command =
    (context && sdd) || anySdd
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
    : text + start + replacement(anySdd) + end;
}
