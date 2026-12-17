/**
 * Settles where a normal SDD send runs and installs the bundled protocol there; neither step throws.
 * The cwd is the capsule root for workspace sends and the thread's checkout for ordinary sends.
 * The installer is imported on first use so apps that never send SDD never load it.
 */

import type { EnvironmentId } from "@t3tools/contracts";
import { msg } from "gt-react";

import { m } from "~/i18n/messages";

import { withSigmaContext } from "../context";

/** What `readTeamSetup` returns: the brief to send and whether it is an SDD lead brief. */
export interface SddSendSetup {
  readonly brief: string;
  readonly sdd: boolean;
}

/**
 * True when this text is a regular SDD send, which verifies the protocol even if the block is later
 * omitted as unchanged. It asks `withSigmaContext` with no history, so every send looks like the
 * first. Provider commands and already-contextual text are excluded by the same rules that decide
 * what is sent, and the two can never disagree.
 */
export function carriesSddContext(
  text: string,
  setup: SddSendSetup,
  capsuleBrief: string | undefined,
  attachments = 0,
  workspace = false,
): boolean {
  return (
    setup.sdd &&
    setup.brief !== "" &&
    withSigmaContext(text, [], setup.brief, capsuleBrief, true, attachments, workspace) !== text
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
  if (
    !carriesSddContext(
      input.text,
      input.setup,
      input.capsuleBrief,
      input.attachments,
      input.workspaceProject,
    )
  )
    return { kind: "none" };
  if (input.multipleModels)
    return blocked(
      "SDD runs as one lead thread, so it cannot start several models at once. " +
        "Choose a single model or switch orchestration to Team or Off, then send again. " +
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
  // T3 grants access to the capsule's tracked folders only when worktreePath is null.
  if (input.workspaceProject && (input.worktreePath !== null || input.worktreeMode))
    return blocked(
      "Workspace capsule SDD needs Local mode and a thread without an attached worktree. " +
        "Switch to Local mode, or open a new Local thread in this capsule if this one already " +
        "has a worktree. Your draft was kept.",
    );
  if (input.worktreeMode && worktree === "")
    return blocked(
      "SDD installs its protocol into the folder the thread runs in, and this thread's worktree " +
        "does not exist yet. Send the first message in Local mode, or open a thread that already " +
        "has its worktree, then use SDD. Your draft was kept.",
    );
  // A thread that has a worktree always runs there, whatever the mode picker says.
  const cwd = input.workspaceProject || worktree === "" ? input.workspaceRoot : input.worktreePath!;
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
    readonly assertCurrent?: (() => void) | undefined;
  }) => Promise<unknown>;
  readonly files: Readonly<Record<string, string>>;
}

export async function loadSddInstaller(): Promise<SddInstaller> {
  const [install, protocol] = await Promise.all([import("./install"), import("./protocol")]);
  return {
    files: protocol.SDD_PROTOCOL_FILES,
    ensure: ({ assertCurrent, ...input }) => {
      if (!assertCurrent) return install.ensureSddProtocol(input);
      const rpc = install.createEnvironmentSddFileRpc(input.environmentId as EnvironmentId);
      return install.ensureSddProtocol({
        ...input,
        rpc: {
          ...rpc,
          writeFile(cwd, path, contents) {
            assertCurrent();
            return rpc.writeFile(cwd, path, contents);
          },
        },
      });
    },
  };
}

function reasonOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : m(msg("Unknown error."));
}

/**
 * Makes `cwd` hold the bundled protocol. Resolves `null` when it does, or the message to show when
 * it does not; the caller then stops before anything is uploaded, declined or cleared.
 */
export async function installSddProtocolForSend(
  input: {
    readonly environmentId: string;
    readonly cwd: string;
    readonly assertCurrent?: (() => void) | undefined;
  },
  load: () => Promise<SddInstaller> = loadSddInstaller,
): Promise<string | null> {
  try {
    const installer = await load();
    input.assertCurrent?.();
    await installer.ensure({
      environmentId: input.environmentId,
      cwd: input.cwd,
      files: installer.files,
      assertCurrent: input.assertCurrent,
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
 * `installSddProtocolForSend` under a watch that is always stopped, loading included. `changed`
 * is asked after the install for what the watch cannot see: the draft, attachments and the SDD
 * setup. An install error wins over `changed`, so the protocol's absence is always reported.
 */
export async function installSddProtocolWatched(
  input: {
    readonly environmentId: string;
    readonly cwd: string;
    readonly watch: () => () => SddComposerEdits;
    readonly changed: () => boolean;
    readonly readWriteError?: (() => string | null) | undefined;
  },
  load: () => Promise<SddInstaller> = loadSddInstaller,
): Promise<SddInstallOutcome> {
  const stopWatching = input.watch();
  const { readWriteError } = input;
  let error: string | null;
  let edits: SddComposerEdits;
  try {
    error = await installSddProtocolForSend(
      {
        environmentId: input.environmentId,
        cwd: input.cwd,
        assertCurrent: readWriteError
          ? () => {
              const error = readWriteError();
              if (error !== null) throw new Error(error);
            }
          : undefined,
      },
      load,
    );
  } finally {
    edits = stopWatching();
  }
  if (error !== null) return { kind: "failed", error };
  return edits !== "ready" || input.changed() ? { kind: "changed" } : { kind: "ready" };
}
