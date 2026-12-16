/**
 * What the composer must settle before it dispatches a normal SDD message: which checkout the
 * thread runs in, and that the bundled SDD protocol is installed there. The composer calls
 * `planSddSend` right after it knows the message text and the team setup, and
 * `installSddProtocolForSend` after every other validation, just before anything is uploaded,
 * declined or cleared. Both resolve to a value; neither throws, so a failure can only stop the send
 * with the draft intact.
 *
 * Only a send that will carry the SDD brief is touched. Team and Off sends, provider commands such
 * as `/compact`, text that already holds a `<sigma_context>` block, and approval feedback (which
 * goes to the pending approval as bare text, never as a turn with a brief) get `{ kind: "none" }`.
 * What counts as a provider command is T3's own rule: a message with attachments, or one that
 * starts with a path such as `/src/a.ts needs review`, is a normal message.
 *
 * The cwd is never guessed. It is the thread's own worktree when it has one, otherwise the project
 * root of the thread's own environment; a case where neither is the checkout the turn will run in
 * is refused instead of falling back to the wrong folder:
 *
 * - several models: each would get its own worktree, and the lead is a single thread;
 * - a multi-folder task capsule: there is no single checkout to install into;
 * - a thread that is about to get a worktree (or waits for one to finish setting up): the folder
 *   does not exist yet, and the project root is not where the turn will run;
 * - a "No project" scratch draft: the server gives the thread its own folder when the first
 *   message is sent, so the scratch root is not where the turn will run either;
 * - a project, thread and send on different environments.
 *
 * Queued sends need nothing extra. A message queued behind a running turn, a steer or a restart
 * is installed for here, at send time, because the server runs it later in the same checkout; the
 * install is idempotent and never rewrites a differing file, so it is safe beside the running turn.
 *
 * The install is a wait, and the composer can change under it: the model, runtime or permissions
 * picked, the draft, the SDD setup (auto-commit included). `installSddProtocolWatched` reports
 * any of that as `changed`, and the composer then stops with the draft intact instead of sending
 * what it built before the wait.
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
  attachments = 0,
): boolean {
  return (
    setup.sdd &&
    setup.brief !== "" &&
    withSigmaContext(text, [], setup.brief, capsuleBrief, true, attachments) !== text
  );
}

/** True when the SDD setup a send was built from is still the one the composer would build now. */
export function sddSetupUnchanged(before: SddSendSetup, after: SddSendSetup): boolean {
  return before.sdd === after.sdd && before.brief === after.brief;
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
  /** The project is the "No project" scratch project, whose threads get a folder at first send. */
  readonly projectIsScratch: boolean;
  /** Images and files sent with the message. */
  readonly attachments: number;
  /** The text answers a pending approval as feedback instead of starting a turn. */
  readonly approvalFeedback: boolean;
}

export type SddSendPlan =
  | { readonly kind: "none" }
  | { readonly kind: "install"; readonly cwd: string }
  | { readonly kind: "blocked"; readonly error: string };

function blocked(error: string): SddSendPlan {
  return { kind: "blocked", error };
}

export function planSddSend(input: SddSendInput): SddSendPlan {
  if (input.approvalFeedback) return { kind: "none" };
  if (!carriesSddContext(input.text, input.setup, input.capsuleBrief, input.attachments))
    return { kind: "none" };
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
  if (input.projectIsScratch && worktree === "")
    return blocked(
      "SDD installs its protocol into the folder the thread runs in, and a No project chat only " +
        "gets its own folder when the first message is sent, so there is nowhere to install it " +
        "yet. Open a thread in a project, then use SDD. Your draft was kept.",
    );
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

/** What T3's `watchComposerSendEdits` reports when the wait it watched is over. */
export type SddComposerEdits = "ready" | "edited" | "attachments-cancelled";

export type SddInstallOutcome =
  /** The protocol is in place and nothing the send was built from changed during the wait. */
  | { readonly kind: "ready" }
  /** The install failed; `error` is the message to show. */
  | { readonly kind: "failed"; readonly error: string }
  /** The install may have worked, but the send is stale and must not be dispatched. */
  | { readonly kind: "changed" };

/**
 * `installSddProtocolForSend` under a watch that covers the whole wait, loading the installer
 * included. `watch` starts it and returns the function that stops it and reports what happened;
 * it is always stopped, even if the install throws. `changed` is asked once the install is back
 * and covers what the watch cannot see: the draft's content and pending attachments, and the SDD
 * setup read again (`sddSetupUnchanged`), whose auto-commit setting is part of the brief.
 *
 * An install error wins over `changed`: the draft is intact either way, and the person should
 * learn that the protocol is not in place.
 */
export async function installSddProtocolWatched(
  input: {
    readonly environmentId: string;
    readonly cwd: string;
    readonly watch: () => () => SddComposerEdits;
    readonly changed: () => boolean;
  },
  load: () => Promise<SddInstaller> = loadSddInstaller,
): Promise<SddInstallOutcome> {
  const stopWatching = input.watch();
  let error: string | null;
  let edits: SddComposerEdits;
  try {
    error = await installSddProtocolForSend(
      { environmentId: input.environmentId, cwd: input.cwd },
      load,
    );
  } finally {
    edits = stopWatching();
  }
  if (error !== null) return { kind: "failed", error };
  return edits !== "ready" || input.changed() ? { kind: "changed" } : { kind: "ready" };
}
