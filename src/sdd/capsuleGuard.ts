/**
 * Guards a Sigma send across its waits (capsule load, SDD install): a message built before a wait
 * is not sent if the capsule, team setup, draft, model, runtime or permissions moved during it.
 * Pure and import-free at run time, so the composer's patch stays thin.
 */

import type { SddComposerEdits } from "./send";

/** `readCapsuleContext`'s result, or a task capsule's CAPSULE.md brief; its path (id) is in the brief. */
export type CapsuleSendContext =
  | { readonly brief: string; readonly teamId?: string | null | undefined }
  | { readonly error: string }
  | null
  | undefined;

/** What a send is built from where the capsule is concerned. */
export interface CapsuleSendState {
  /** The project is a task capsule with its own folders: its brief comes from CAPSULE.md. */
  readonly workspace: boolean;
  readonly capsule: CapsuleSendContext;
}

/** The team id a capsule suggests, for reading the team setup; none for an error or no capsule. */
export function capsuleTeamId(capsule: CapsuleSendContext): string | undefined {
  if (!capsule || "error" in capsule) return undefined;
  return capsule.teamId ?? undefined;
}

/**
 * True only when the latest capsule is the one the send was built from: same project kind, brief
 * (its path holds the id) and suggested team. An error or a reload in flight is never unchanged.
 */
export function capsuleSendUnchanged(
  before: CapsuleSendState,
  after: CapsuleSendState,
  reloading: boolean,
): boolean {
  if (reloading) return false;
  if (before.workspace !== after.workspace) return false;
  const a = before.capsule;
  const b = after.capsule;
  if ((a && "error" in a) || (b && "error" in b)) return false;
  if (!a || !b) return !a && !b;
  return a.brief === b.brief && (a.teamId ?? null) === (b.teamId ?? null);
}

/**
 * Where a send lands, as the thread and project stores report it: the project it belongs to, the
 * folder it runs in and the group it inherits a capsule from. Read by thread identity, never from
 * the props a send was started with.
 */
export interface CapsuleSendTarget {
  readonly environmentId: string;
  readonly projectId: string;
  readonly workspaceRoot: string;
  readonly worktreePath: string | null;
  readonly groupId: string | null;
  readonly draftGroupId: string | null;
  readonly draftWorkspaceMode: string | null;
  readonly workspaceProject?: {
    readonly title: string;
    readonly trackedFolders?: readonly {
      readonly name: string;
      readonly path: string;
      readonly discovered?: boolean | undefined;
    }[] | undefined;
  } | undefined;
}

function sameWorkspaceProject(
  before: CapsuleSendTarget["workspaceProject"],
  after: CapsuleSendTarget["workspaceProject"],
): boolean {
  if (!before || !after) return before === after;
  const beforeFolders = before.trackedFolders ?? [];
  const afterFolders = after.trackedFolders ?? [];
  return (
    before.title === after.title &&
    beforeFolders.length === afterFolders.length &&
    beforeFolders.every((folder, index) => {
      const live = afterFolders[index]!;
      return (
        folder.path === live.path &&
        folder.name === live.name &&
        Boolean(folder.discovered) === Boolean(live.discovered)
      );
    })
  );
}

/** Detail can arrive first. Once a shell has existed, its removal must not revive cached detail. */
export function capsuleServerThread<
  Shell extends { deletedAt: unknown; archivedAt: unknown },
  Detail extends { deletedAt: unknown; archivedAt: unknown },
>(
  shell: Shell | null,
  detail: Detail | null,
  detailStatus: string | null,
  hadShell: boolean,
): Shell | Detail | null {
  if (detailStatus === "deleted") return null;
  const thread = shell ?? (!hadShell && detailStatus === "live" ? detail : null);
  return thread?.deletedAt === null && thread.archivedAt === null ? thread : null;
}

/** What differs between the target a send was built for and the live one. */
export type CapsuleTargetChange =
  | "same"
  /** The thread, draft or its project no longer exists. */
  | "gone"
  /** Another project, project folder or worktree: the capsule, team and protocol are not its own. */
  | "place"
  /** Another group, or none: the capsule the chat inherits is not the one the send carries. */
  | "group";

/** `undefined` and `null` both mean there is nothing to compare, which is never unchanged. */
export function capsuleTargetChange(
  sent: CapsuleSendTarget,
  live: CapsuleSendTarget | null | undefined,
): CapsuleTargetChange {
  if (!live) return "gone";
  if (
    sent.environmentId !== live.environmentId ||
    sent.projectId !== live.projectId ||
    sent.workspaceRoot !== live.workspaceRoot ||
    sent.worktreePath !== live.worktreePath ||
    sent.draftWorkspaceMode !== live.draftWorkspaceMode ||
    !sameWorkspaceProject(sent.workspaceProject, live.workspaceProject)
  ) {
    return "place";
  }
  return sent.groupId === live.groupId && sent.draftGroupId === live.draftGroupId
    ? "same"
    : "group";
}

export type CapsuleWaitOutcome<T> =
  /** The wait is over, nothing the send was built from changed, and `value` is what it gave. */
  | { readonly kind: "ready"; readonly value: T }
  /** The wait threw; the draft is intact either way. */
  | { readonly kind: "failed"; readonly error: unknown }
  /** The wait may have worked, but the send is stale and must not be dispatched. */
  | { readonly kind: "changed" };

/**
 * Runs `wait` between `watch` (started first) and its stop function (always called). `changed`
 * covers what the watch cannot see. A failure wins over `changed`; this never throws for `wait`.
 */
export async function waitForCapsuleWatched<T>(input: {
  readonly watch: () => () => SddComposerEdits;
  readonly wait: () => Promise<T>;
  readonly changed: () => boolean;
}): Promise<CapsuleWaitOutcome<T>> {
  const stopWatching = input.watch();
  let result:
    | { readonly ok: true; readonly value: T }
    | { readonly ok: false; readonly error: unknown };
  let edits: SddComposerEdits;
  try {
    try {
      result = { ok: true, value: await input.wait() };
    } catch (error) {
      result = { ok: false, error };
    }
  } finally {
    edits = stopWatching();
  }
  if (!result.ok) return { kind: "failed", error: result.error };
  return edits !== "ready" || input.changed()
    ? { kind: "changed" }
    : { kind: "ready", value: result.value };
}
