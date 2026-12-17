import type { ThreadStructure } from "@t3tools/client-runtime/state/models";
import {
  selectLatestSubagentsByChildThread,
  type ThreadRelationshipGraph,
  type ThreadRelationshipKind,
} from "@t3tools/client-runtime/state/thread-relationships";
import type {
  OrchestrationV2RuntimeRequest,
  OrchestrationV2Subagent,
  OrchestrationV2ThreadShell,
  OrchestratorMcpTaskRole,
  ProviderApprovalDecision,
  ThreadId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

export type AgentGraphNodeKind =
  | "current"
  | "parent"
  | "fork"
  | "subagent"
  | "transfer"
  /** A provider-native task with no thread of its own. */
  | "task"
  /** A task delegated to a linked environment. */
  | "remote";

export interface AgentGraphNode {
  readonly id: string;
  readonly kind: AgentGraphNodeKind;
  /** The local thread a click can open; null for tasks without one. */
  readonly threadId: ThreadId | null;
  readonly title: string | null;
  readonly status: string | null;
  readonly model: string | null;
  readonly providerInstanceId: string | null;
  readonly shell: OrchestrationV2ThreadShell | null;
  /** The current thread's record of this agent, with its prompt and result. */
  readonly subagent: OrchestrationV2Subagent | null;
  readonly sideChat: boolean;
  readonly pendingApproval: boolean;
  readonly missing: boolean;
}

export interface AgentGraphLink {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly kind: ThreadRelationshipKind;
  /** Tree links draw the hierarchy; the rest (transfers) route beside it. */
  readonly tree: boolean;
}

export interface AgentGraph {
  readonly nodes: ReadonlyArray<AgentGraphNode>;
  readonly links: ReadonlyArray<AgentGraphLink>;
  /** Nodes left out to keep the canvas light. */
  readonly omitted: number;
}

const MAX_NODES = 80;

const shellStatus = (shell: OrchestrationV2ThreadShell | null) =>
  shell === null ? null : (shell.activityRunStatus ?? shell.status);

/**
 * The role delegate_task gave a child. T3 records it only as this first line of the prompt,
 * followed by a blank line; a settled record may carry a one-line preview instead, where the
 * blank line became a space, or no prompt at all, which leaves the role unknown until the full
 * record is fetched (see `subagentPromptFetch`).
 */
const ROLE_LINE = "Act as the (implementation|research|review|design|test) sub-agent for this task\\.";
const ROLE_PREFIX = new RegExp(`^${ROLE_LINE}\\n\\n`);
const ROLE_PREFIX_PREVIEW = new RegExp(`^${ROLE_LINE}(?:\\s|$)`);

/**
 * SDD roles the T3 role cannot tell apart (Analyst, Architect and Planner all run as "general").
 * The SDD lead starts each task with `SDD role: <id>`; older degraded tasks only name the role in
 * their `DEGRADED: <id> is not configured` line.
 */
const SDD_ROLE_NAMES = "analyst|architect|planner|research|workers|ui|qa|review";
const SDD_ROLE_LINE = new RegExp(`^SDD role: (${SDD_ROLE_NAMES})\\b`);
const SDD_DEGRADED_LINE = new RegExp(`(?:^|\\s)DEGRADED: (${SDD_ROLE_NAMES}) is not configured`);

export type AgentRole =
  | Exclude<OrchestratorMcpTaskRole, "general">
  | "analyst"
  | "architect"
  | "planner";

const SDD_TO_AGENT_ROLE: Record<string, AgentRole> = {
  analyst: "analyst",
  architect: "architect",
  planner: "planner",
  research: "research",
  workers: "implementation",
  ui: "design",
  qa: "test",
  review: "review",
};

export interface SubagentRoleInfo {
  readonly role: AgentRole;
  /** An SDD role that had no usable model and ran as a fresh general delegate. */
  readonly degraded: boolean;
}

export function subagentRole(
  subagent: Pick<OrchestrationV2Subagent, "prompt" | "promptOmitted"> | null,
): SubagentRoleInfo | null {
  if (!subagent) return null;
  const pattern = subagent.promptOmitted === true ? ROLE_PREFIX_PREVIEW : ROLE_PREFIX;
  const t3 = pattern.exec(subagent.prompt);
  const head = (t3 ? subagent.prompt.slice(t3[0].length) : subagent.prompt)
    .trimStart()
    .slice(0, 400);
  const degraded = SDD_DEGRADED_LINE.exec(head);
  const sdd = SDD_ROLE_LINE.exec(head)?.[1] ?? degraded?.[1];
  if (sdd !== undefined) return { role: SDD_TO_AGENT_ROLE[sdd]!, degraded: degraded !== null };
  return t3 ? { role: t3[1] as AgentRole, degraded: false } : null;
}

const DELEGATED_TASK_NODE = "node:delegated-task:";

/**
 * Where to fetch the full record of a settled delegate_task child whose prompt the server left
 * out, so its role can be read: T3 derives its turn item id from the same command id as its node.
 * Null when the record already shows a role, is still running, or is not a delegated task (a
 * provider-native subagent never carries a T3 role).
 */
export function subagentPromptFetch(
  subagent: OrchestrationV2Subagent,
): { readonly threadId: ThreadId; readonly itemId: string; readonly revision: string } | null {
  if (subagent.promptOmitted !== true || !subagent.id.startsWith(DELEGATED_TASK_NODE)) return null;
  if (subagentRole(subagent) !== null) return null;
  return {
    threadId: subagent.threadId,
    itemId: `turn-item:delegated-task:${subagent.id.slice(DELEGATED_TASK_NODE.length)}`,
    revision: DateTime.formatIso(subagent.updatedAt),
  };
}

/** The records with any fetched full prompts put back in place of the omitted ones. */
export function withFetchedPrompts(
  subagents: ReadonlyArray<OrchestrationV2Subagent>,
  prompts: ReadonlyMap<string, string>,
): ReadonlyArray<OrchestrationV2Subagent> {
  if (prompts.size === 0) return subagents;
  return subagents.map((agent) => {
    const prompt = prompts.get(agent.id);
    if (!prompt || agent.promptOmitted !== true) return agent;
    const { promptOmitted: _omitted, ...rest } = agent;
    return { ...rest, prompt };
  });
}

/** The task as the lead wrote it, without the role line the server prepends. */
export function subagentTask(prompt: string): string {
  return prompt.replace(ROLE_PREFIX, "");
}

/**
 * The agents around one thread, from data the client already holds: the relationship graph the
 * lineage panel derives and the thread's own subagent records. Nothing here loads more history.
 */
export function deriveAgentGraph(input: {
  readonly graph: ThreadRelationshipGraph;
  readonly currentThreadId: ThreadId;
  readonly current: {
    readonly title: string;
    readonly status: string | null;
    readonly model: string | null;
    readonly providerInstanceId: string | null;
  };
  readonly subagents: ReadonlyArray<OrchestrationV2Subagent>;
  readonly titles?: Readonly<Record<string, string>>;
  readonly isHidden?: (threadId: ThreadId) => boolean;
  readonly maxNodes?: number;
}): AgentGraph {
  const maxNodes = input.maxNodes ?? MAX_NODES;
  const latestByChild = selectLatestSubagentsByChildThread(input.subagents);
  const nodes: AgentGraphNode[] = [];
  const kinds = new Map<ThreadId, AgentGraphNodeKind>([[input.currentThreadId, "current"]]);
  const queue: ThreadId[] = [input.currentThreadId];
  const skipped = new Set<string>();

  while (queue.length > 0) {
    const from = queue.shift()!;
    for (const edge of input.graph.edges) {
      const other =
        edge.sourceThreadId === from
          ? edge.targetThreadId
          : edge.targetThreadId === from
            ? edge.sourceThreadId
            : null;
      if (other === null || kinds.has(other) || input.isHidden?.(other) === true) continue;
      if (kinds.size >= maxNodes) {
        skipped.add(other);
        continue;
      }
      const kind: AgentGraphNodeKind =
        edge.kind === "transfer"
          ? "transfer"
          : edge.targetThreadId === from
            ? "parent"
            : edge.kind === "subagent"
              ? "subagent"
              : "fork";
      kinds.set(other, kind);
      queue.push(other);
    }
  }

  const included = new Set<string>();
  for (const [threadId, kind] of kinds) {
    const graphNode = input.graph.nodes.get(threadId);
    const shell = graphNode?.thread ?? null;
    if (kind === "current") {
      nodes.push({
        id: threadId,
        kind,
        threadId,
        title: input.current.title,
        status: input.current.status ?? shellStatus(shell),
        model: input.current.model,
        providerInstanceId: input.current.providerInstanceId,
        shell,
        subagent: null,
        sideChat: shell?.lineage.sideChat === true,
        pendingApproval: isApprovalPending(shell),
        missing: false,
      });
      included.add(threadId);
      continue;
    }
    const subagent = kind === "subagent" ? (latestByChild.get(threadId) ?? null) : null;
    const edgeStatus = input.graph.edges.find(
      (edge) =>
        (edge.sourceThreadId === threadId || edge.targetThreadId === threadId) &&
        (edge.sourceThreadId === input.currentThreadId ||
          edge.targetThreadId === input.currentThreadId),
    )?.status;
    nodes.push({
      id: threadId,
      kind,
      threadId,
      title: shell?.title ?? input.titles?.[threadId] ?? subagent?.title ?? null,
      // A subagent's edge already reconciles its record with its thread, as the Lineage list shows.
      status:
        kind === "subagent"
          ? (edgeStatus ?? shellStatus(shell) ?? subagent?.status ?? null)
          : (shellStatus(shell) ?? subagent?.status ?? edgeStatus ?? null),
      model: shell?.modelSelection.model ?? subagent?.model ?? null,
      providerInstanceId: shell?.providerInstanceId ?? subagent?.providerInstanceId ?? null,
      shell,
      subagent,
      sideChat: shell?.lineage.sideChat === true,
      pendingApproval: isApprovalPending(shell),
      missing: graphNode?.missing === true && subagent === null,
    });
    included.add(threadId);
  }

  // Tasks that never got a thread here still ran; they hang off the thread that started them.
  for (const agent of input.subagents) {
    if (agent.childThreadId !== null || !included.has(agent.threadId)) continue;
    if (included.size >= maxNodes) {
      skipped.add(agent.id);
      continue;
    }
    nodes.push({
      id: agent.id,
      kind: agent.remoteChild ? "remote" : "task",
      threadId: null,
      title: agent.title ?? agent.remoteChild?.title ?? null,
      status: agent.status,
      model: agent.executedModel ?? agent.model,
      providerInstanceId: agent.providerInstanceId,
      shell: null,
      subagent: agent,
      sideChat: false,
      pendingApproval: false,
      missing: false,
    });
    included.add(agent.id);
  }

  const links: AgentGraphLink[] = [];
  for (const edge of input.graph.edges) {
    if (!included.has(edge.sourceThreadId) || !included.has(edge.targetThreadId)) continue;
    links.push({
      id: `${edge.kind}:${edge.sourceThreadId}:${edge.targetThreadId}`,
      source: edge.sourceThreadId,
      target: edge.targetThreadId,
      kind: edge.kind,
      tree: edge.kind !== "transfer",
    });
  }
  for (const node of nodes) {
    if (node.threadId !== null || node.subagent === null) continue;
    links.push({
      id: `subagent:${node.subagent.threadId}:${node.id}`,
      source: node.subagent.threadId,
      target: node.id,
      kind: "subagent",
      tree: true,
    });
  }
  return { nodes, links, omitted: skipped.size };
}

function isApprovalPending(shell: OrchestrationV2ThreadShell | null) {
  return shell?.pendingRuntimeRequest != null && shell.pendingRuntimeRequest.kind !== "user_input";
}

export type AgentLogEntry =
  | {
      readonly kind: "run";
      readonly id: string;
      readonly at: string;
      readonly status: string;
      readonly ordinal: number;
      readonly startedAt: string | null;
      readonly completedAt: string | null;
      readonly model: string;
      readonly prompt: string | null;
      readonly reply: string | null;
    }
  | {
      readonly kind: "subagent";
      readonly id: string;
      readonly at: string;
      readonly status: string;
      readonly title: string | null;
      readonly role: SubagentRoleInfo | null;
      readonly startedAt: string | null;
      readonly completedAt: string | null;
      readonly childThreadId: ThreadId | null;
      readonly result: string | null;
    }
  | {
      readonly kind: "request";
      readonly id: string;
      readonly at: string;
      readonly status: string;
      readonly requestKind: OrchestrationV2RuntimeRequest["kind"];
      readonly resolvedAt: string | null;
      readonly decision: ProviderApprovalDecision | null;
    }
  | {
      readonly kind: "checkpoint";
      readonly id: string;
      readonly at: string;
      readonly status: string;
      readonly files: number;
    }
  | {
      readonly kind: "transfer";
      readonly id: string;
      readonly at: string;
      readonly status: string;
      readonly outgoing: boolean;
      readonly otherThreadId: ThreadId;
      readonly error: string | null;
    };

const iso = (value: DateTime.Utc | null | undefined) =>
  value == null ? null : DateTime.formatIso(value);

const EXCERPT = 600;
const excerpt = (text: string | null | undefined) => {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  return trimmed.length > EXCERPT ? `${trimmed.slice(0, EXCERPT).trimEnd()}…` : trimmed;
};

const LOG_LIMIT = 120;

/**
 * A thread's execution as the events its projection already records, newest first: each run with
 * its prompt and final reply, the subagents it started, approvals and questions, checkpoints and
 * context transfers.
 */
export function buildAgentLog(
  structure: Pick<
    ThreadStructure,
    "thread" | "runs" | "messages" | "subagents" | "runtimeRequests" | "checkpoints"
  > & { readonly contextTransfers: ThreadStructure["contextTransfers"] },
  limit = LOG_LIMIT,
): { readonly entries: ReadonlyArray<AgentLogEntry>; readonly total: number } {
  const threadId = structure.thread.id;
  const prompts = new Map<string, string>();
  const replies = new Map<string, string>();
  for (const message of structure.messages) {
    if (message.role === "user") prompts.set(message.id, message.text);
    else if (message.role === "assistant" && message.runId !== null && message.text.trim())
      replies.set(message.runId, message.text);
  }
  const entries: AgentLogEntry[] = [];
  for (const run of structure.runs) {
    entries.push({
      kind: "run",
      id: run.id,
      at: DateTime.formatIso(run.requestedAt),
      status: run.status,
      ordinal: run.ordinal,
      startedAt: iso(run.workStartedAt ?? run.startedAt),
      completedAt: iso(run.completedAt),
      model: run.modelSelection.model,
      prompt: excerpt(prompts.get(run.userMessageId)),
      reply: excerpt(replies.get(run.id)),
    });
  }
  for (const agent of structure.subagents) {
    if (agent.threadId !== threadId) continue;
    entries.push({
      kind: "subagent",
      id: agent.id,
      at: DateTime.formatIso(agent.startedAt ?? agent.updatedAt),
      status: agent.status,
      title: agent.title,
      role: subagentRole(agent),
      startedAt: iso(agent.startedAt),
      completedAt: iso(agent.completedAt),
      childThreadId: agent.childThreadId,
      result: excerpt(agent.result ?? agent.progress),
    });
  }
  for (const request of structure.runtimeRequests) {
    entries.push({
      kind: "request",
      id: request.id,
      at: DateTime.formatIso(request.createdAt),
      status: request.status,
      requestKind: request.kind,
      resolvedAt: iso(request.resolvedAt),
      decision: request.decision ?? null,
    });
  }
  for (const checkpoint of structure.checkpoints) {
    if (checkpoint.conversationOnly === true || checkpoint.appRunOrdinal === null) continue;
    entries.push({
      kind: "checkpoint",
      id: checkpoint.id,
      at: DateTime.formatIso(checkpoint.capturedAt),
      status: checkpoint.status,
      files: checkpoint.files.length,
    });
  }
  for (const transfer of structure.contextTransfers) {
    if (transfer.sourceThreadId === transfer.targetThreadId) continue;
    const outgoing = transfer.sourceThreadId === threadId;
    entries.push({
      kind: "transfer",
      id: transfer.id,
      at: DateTime.formatIso(transfer.createdAt),
      status: transfer.status,
      outgoing,
      otherThreadId: outgoing ? transfer.targetThreadId : transfer.sourceThreadId,
      error: transfer.error,
    });
  }
  // ISO strings in UTC sort as time.
  entries.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return { entries: entries.slice(0, limit), total: entries.length };
}

/** A run status as the subagent-shaped status the elapsed clock reads. */
export function elapsedStatusOf(status: string) {
  switch (status) {
    case "preparing":
    case "queued":
    case "starting":
      return "pending" as const;
    case "running":
    case "waiting":
    case "completed":
    case "failed":
    case "cancelled":
    case "interrupted":
    case "idle":
    case "pending":
      return status;
    default:
      return "interrupted" as const;
  }
}
