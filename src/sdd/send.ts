/**
 * What the composer must settle before it dispatches a normal SDD message: which checkout the
 * thread runs in, and that the bundled SDD protocol is installed there. The composer calls
 * `planSddSend` right after it knows the message text and the team setup, and
 * `installSddProtocolForSend` after every other validation, just before anything is uploaded,
 * declined or cleared. Both resolve to a value; neither throws, so a failure can only stop the send
 * with the draft intact.
 *
 * Only a send that will carry the SDD brief is touched. Team and Off sends, provider commands such
 * as `/compact`, and text that already holds a `<sigma_context>` block get `{ kind: "none" }`.
 *
 * The cwd is never guessed. It is the thread's own worktree when it has one, otherwise the project
 * root of the thread's own environment; a case where neither is the checkout the turn will run in
 * is refused instead of falling back to the wrong folder:
 *
 * - several models: each would get its own worktree, and the lead is a single thread;
 * - a multi-folder task capsule: there is no single checkout to install into;
 * - a thread that is about to get a worktree (or waits for one to finish setting up): the folder
 *   does not exist yet, and the project root is not where the turn will run;
 * - a project, thread and send on different environments.
 *
 * Queued sends need nothing extra. A message queued behind a running turn, a steer or a restart
 * is installed for here, at send time, because the server runs it later in the same checkout; the
 * install is idempotent and never rewrites a differing file, so it is safe beside the running turn.
 *
 * This module imports nothing heavy at load time. The installer and the bundled protocol files are
 * imported on first use, so an app that never sends SDD never loads them.
 */

import { withSigmaContext } from "../context";

/** What `readTeamSetup` returns: the brief to send and whether it is an SDD lead brief. */
export interface SddSendSetup {
  readonly brief: string;
  readonly sdd: boolean;
}

/**
 * True when `withSigmaContext` will attach the SDD brief to this text. It asks `withSigmaContext`
 * itself, so provider commands and already-contextual text are excluded by the same rules that
 * decide what is sent, and the two can never disagree.
 */
export function carriesSddContext(
  text: string,
  setup: SddSendSetup,
  capsuleBrief: string | undefined,
): boolean {
  return (
    setup.sdd &&
    setup.brief !== "" &&
    withSigmaContext(text, [], setup.brief, capsuleBrief, true) !== text
  );
}

export interface SddSendInput {
  /** The exact text `withSigmaContext` will receive. */
  readonly text: string;
  readonly setup: SddSendSetup;
  readonly capsuleBrief: string | undefined;
  /** The environment the turn is started on. */
  readonly environmentId: string;
  readonly projectEnvironmentId: string;
  readonly threadEnvironmentId: string;
  readonly workspaceRoot: string;
  /** The thread's own checkout, when it has one. */
  readonly worktreePath: string | null | undefined;
  /** A task capsule that spans several project folders. */
  readonly workspaceProject: boolean;
  /** The send runs in a worktree mode: a new one, or one still being prepared. */
  readonly worktreeMode: boolean;
  readonly multipleModels: boolean;
}

export type SddSendPlan =
  | { readonly kind: "none" }
  | { readonly kind: "install"; readonly cwd: string }
  | { readonly kind: "blocked"; readonly error: string };

function blocked(error: string): SddSendPlan {
  return { kind: "blocked", error };
}

export function planSddSend(input: SddSendInput): SddSendPlan {
  if (!carriesSddContext(input.text, input.setup, input.capsuleBrief)) return { kind: "none" };
  if (input.multipleModels)
    return blocked(
      "SDD runs as one lead thread, so it cannot start several models at once. " +
        "Choose a single model or switch orchestration to Team or Off, then send again. " +
        "Your draft was kept.",
    );
  if (input.workspaceProject)
    return blocked(
      "SDD needs one project checkout, and this task capsule spans several folders. " +
        "Open a thread in a single project or switch orchestration to Team or Off. " +
        "Your draft was kept.",
    );
  if (
    input.projectEnvironmentId !== input.environmentId ||
    input.threadEnvironmentId !== input.environmentId
  )
    return blocked(
      "The thread, its project and this send are on different environments, so Sigma cannot tell " +
        "where to install the SDD protocol. Reopen the thread from its own project and send " +
        "again. Your draft was kept.",
    );
  const worktree = input.worktreePath?.trim() ?? "";
  if (input.worktreeMode && worktree === "")
    return blocked(
      "SDD installs its protocol into the folder the thread runs in, and this thread's worktree " +
        "does not exist yet. Send the first message in Local mode, or open a thread that already " +
        "has its worktree, then use SDD. Your draft was kept.",
    );
  // A thread that has a worktree always runs there, whatever the mode picker says.
  const cwd = worktree !== "" ? input.worktreePath! : input.workspaceRoot;
  if (cwd.trim() === "")
    return blocked(
      "This thread has no checkout folder, so the SDD protocol cannot be installed. " +
        "Open it in a project or worktree and send again. Your draft was kept.",
    );
  return { kind: "install", cwd };
}

/** The installer and the bundle behind one function, so tests can stand in for both. */
export interface SddInstaller {
  readonly ensure: (input: {
    readonly environmentId: string;
    readonly cwd: string;
    readonly files: Readonly<Record<string, string>>;
  }) => Promise<unknown>;
  readonly files: Readonly<Record<string, string>>;
}

export async function loadSddInstaller(): Promise<SddInstaller> {
  const [install, protocol] = await Promise.all([import("./install"), import("./protocol")]);
  return { ensure: install.ensureSddProtocol, files: protocol.SDD_PROTOCOL_FILES };
}

function reasonOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Unknown error.";
}

/**
 * Makes `cwd` hold the bundled protocol. Resolves `null` when it does, or the message to show when
 * it does not; the caller then stops before anything is uploaded, declined or cleared.
 */
export async function installSddProtocolForSend(
  input: { readonly environmentId: string; readonly cwd: string },
  load: () => Promise<SddInstaller> = loadSddInstaller,
): Promise<string | null> {
  try {
    const installer = await load();
    await installer.ensure({
      environmentId: input.environmentId,
      cwd: input.cwd,
      files: installer.files,
    });
    return null;
  } catch (error) {
    return (
      `Could not prepare the SDD protocol in ${input.cwd}, so the message was not sent. ` +
      `Your draft was kept. ${reasonOf(error)}`
    );
  }
}
