import { isReasoningControl } from "@t3tools/client-runtime/model-traits";
import type {
  EnvironmentId,
  OrchestratorMcpTaskRole,
  ProjectId,
  ProviderOptionDescriptor,
  ServerProvider,
  ServerProviderModel,
  ThreadId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { readLocalStorageValue } from "~/hooks/useLocalStorage";

export const TEAM_ROLE_IDS = ["research", "workers", "review", "ui", "qa"] as const;
export type TeamRoleId = (typeof TEAM_ROLE_IDS)[number];

const TeamOptionSchema = Schema.Struct({
  id: Schema.String,
  value: Schema.Union([Schema.String, Schema.Boolean]),
});

const TeamMemberSchema = Schema.Struct({
  /** One role can hold the same model twice, for parallel workers. */
  id: Schema.String,
  instanceId: Schema.String,
  model: Schema.String,
  /** Display name when picked, so the brief and editor still read well while a provider is offline. */
  label: Schema.String,
  options: Schema.Array(TeamOptionSchema),
});
export type TeamMember = typeof TeamMemberSchema.Type;

const TeamRoleSchema = Schema.Struct({
  enabled: Schema.Boolean,
  members: Schema.Array(TeamMemberSchema),
  instructions: Schema.String,
});
export type TeamRole = typeof TeamRoleSchema.Type;

export const EMPTY_ROLE: TeamRole = { enabled: false, members: [], instructions: "" };

const TeamProfileSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  roles: Schema.Struct({
    /** Added after the first presets were saved; those read it as off. */
    research: TeamRoleSchema.pipe(Schema.withDecodingDefault(Effect.succeed(EMPTY_ROLE))),
    workers: TeamRoleSchema,
    review: TeamRoleSchema,
    ui: TeamRoleSchema,
    qa: TeamRoleSchema,
  }),
});
export type TeamProfile = typeof TeamProfileSchema.Type;

/** A thread's explicit choice, including off, takes precedence over shared defaults. */
export const TeamsStoreSchema = Schema.Struct({
  profiles: Schema.Array(TeamProfileSchema),
  threads: Schema.Record(Schema.String, Schema.NullOr(Schema.String)),
  projects: Schema.Record(Schema.String, Schema.NullOr(Schema.String)),
});
export type TeamsStore = typeof TeamsStoreSchema.Type;

export const EMPTY_TEAMS_STORE: TeamsStore = { profiles: [], threads: {}, projects: {} };

const MAX_REMEMBERED_THREADS = 300;

export function teamsStorageKey(environmentId: EnvironmentId): string {
  return `sigma:teams:v1:${environmentId}`;
}

export function readTeamsStore(environmentId: EnvironmentId): TeamsStore {
  return readLocalStorageValue(teamsStorageKey(environmentId), EMPTY_TEAMS_STORE, TeamsStoreSchema);
}

export function createTeamProfile(input: {
  id: string;
  name: string;
  firstWorker?: TeamMember | null;
}): TeamProfile {
  return {
    id: input.id,
    name: input.name,
    roles: {
      research: EMPTY_ROLE,
      workers: input.firstWorker
        ? { enabled: true, members: [input.firstWorker], instructions: "" }
        : EMPTY_ROLE,
      review: EMPTY_ROLE,
      ui: EMPTY_ROLE,
      qa: EMPTY_ROLE,
    },
  };
}

export function resolveActiveProfileId(
  store: TeamsStore,
  projectId: ProjectId | null,
  threadId: ThreadId,
  capsuleProfileId?: string | null,
): string | null {
  const id = Object.hasOwn(store.threads, threadId)
    ? (store.threads[threadId] ?? null)
    : (capsuleProfileId ??
      (projectId && Object.hasOwn(store.projects, projectId)
        ? (store.projects[projectId] ?? null)
        : null));
  return id && store.profiles.some((profile) => profile.id === id) ? id : null;
}

export function withActiveProfile(
  store: TeamsStore,
  threadId: ThreadId,
  profileId: string | null,
): TeamsStore {
  const { [threadId]: _previous, ...rest } = store.threads;
  const entries = Object.entries(rest);
  const kept = entries.slice(Math.max(0, entries.length - (MAX_REMEMBERED_THREADS - 1)));
  return {
    ...store,
    threads: { ...Object.fromEntries(kept), [threadId]: profileId },
  };
}

export function withProfile(store: TeamsStore, profile: TeamProfile): TeamsStore {
  const exists = store.profiles.some((candidate) => candidate.id === profile.id);
  return {
    ...store,
    profiles: exists
      ? store.profiles.map((candidate) => (candidate.id === profile.id ? profile : candidate))
      : [...store.profiles, profile],
  };
}

/** Removes the preset and turns the team off wherever it was active. */
export function withoutProfile(store: TeamsStore, profileId: string): TeamsStore {
  const clear = (record: TeamsStore["threads"]) =>
    Object.fromEntries(
      Object.entries(record).map(([key, value]) => [key, value === profileId ? null : value]),
    );
  return {
    profiles: store.profiles.filter((profile) => profile.id !== profileId),
    threads: clear(store.threads),
    projects: clear(store.projects),
  };
}

export function withRole(profile: TeamProfile, roleId: TeamRoleId, role: TeamRole): TeamProfile {
  return { ...profile, roles: { ...profile.roles, [roleId]: role } };
}

export function profileIsActive(profile: TeamProfile): boolean {
  return TEAM_ROLE_IDS.some(
    (roleId) => profile.roles[roleId].enabled && profile.roles[roleId].members.length > 0,
  );
}

/** Providers the user can delegate to now. */
export function delegatableProviders(
  providers: ReadonlyArray<ServerProvider>,
): ReadonlyArray<ServerProvider> {
  return providers.filter(
    (provider) =>
      provider.enabled &&
      provider.installed &&
      provider.availability !== "unavailable" &&
      provider.models.length > 0,
  );
}

export function findProviderModel(
  providers: ReadonlyArray<ServerProvider>,
  instanceId: string,
  model: string,
): { provider: ServerProvider; model: ServerProviderModel | null } | null {
  const provider = providers.find((candidate) => candidate.instanceId === instanceId);
  if (!provider) return null;
  return {
    provider,
    model:
      provider.models.find(
        (candidate) => candidate.slug === model || candidate.aliases?.includes(model),
      ) ?? null,
  };
}

/** The one control the editor offers per model: its reasoning effort, when the provider has one. */
export function reasoningDescriptor(
  model: ServerProviderModel | null | undefined,
): ProviderOptionDescriptor | null {
  return model?.capabilities?.optionDescriptors?.find(isReasoningControl) ?? null;
}

// Agent prompt text stays English (docs/internals/14_i18n.md).
/* oxlint-disable t3code/no-untranslated-copy */
const ROLE_BRIEF: Record<
  TeamRoleId,
  { title: string; taskRole: OrchestratorMcpTaskRole; duty: string }
> = {
  research: {
    title: "Research",
    taskRole: "research",
    duty: "Gather facts before and during the work: search the code and files, read docs, and search the web. Read-only: tell each child not to edit files, change state or commit. Ask for findings with sources: file paths with line numbers, URLs. Research before planning when the answer depends on facts you do not have.",
  },
  workers: {
    title: "Workers",
    taskRole: "implementation",
    duty: "Implement the work. Split it into independent parts and give each part its own child, running them in parallel. Reuse the same target for several children when there are more parts than listed models.",
  },
  review: {
    title: "Review",
    taskRole: "review",
    duty: "Review the integrated result for correctness bugs before you report back. Give the reviewer the diff or the files, not your conclusions.",
  },
  ui: {
    title: "UI",
    taskRole: "design",
    duty: "Own user-facing UI: layout, states, accessibility, and visual polish.",
  },
  qa: {
    title: "QA",
    taskRole: "test",
    duty: "Verify behavior end to end, run the relevant tests, and report what passed and what failed with evidence.",
  },
};

const LEAD_ONLY_ORCHESTRATES = [
  "Lead rules, set by the user: you only orchestrate and plan. They override any default instruction to do small work yourself, including fixing small review findings. Do not do the work yourself:",
  "- If delegate_task seems missing, look for it before you give up: Claude loads it with ToolSearch `select:mcp__t3-code__delegate_task`; Codex has it on the `t3-code-direct` server. Then call orchestrator_capabilities. If it still fails, quote the exact error, suggest starting a new chat, and stop; do not do the work yourself.",
  "- Do not edit code or files, not even small changes or small review findings. Delegate every change, to Workers when they are on.",
  "- Do not read, search or browse files, docs or the web yourself. Delegate it, to Research when it is on, and ask for a short summary of only what you need to decide or plan.",
  "- Check results through Review and QA when they are on, not by reading the code yourself. Each re-check is a new delegate_task.",
  "- Run independent tasks in parallel: start every independent delegate_task before you wait for any of them. This holds within one role too: split a role's work into independent parts, one child per part, and reuse a target for several children when there are more parts than models. Run work in order only when a part needs another part's result.",
  `- Use isolation "worktree" for every child that edits files while another child edits files or runs builds and tests in the same project, so they cannot overwrite each other. Read-only children stay on "shared". A worktree starts from the last commit, so uncommitted changes are not in it; when the children need them, ask the user to commit them first.`,
  "- Tell every worktree child to finish its own worktree before it reports done: (1) commit its changes on its branch; (2) merge your current branch into its branch, resolve conflicts and rerun the relevant tests; (3) from your checkout, fast-forward your branch to its branch (`git merge --ff-only <its branch>`), and if that fails because another child merged first, repeat step 2; (4) remove its worktree (`git worktree remove <its path>`) and delete its branch (`git branch -d <its branch>`). Give it your checkout path and branch name in the task. It reports the merged commit, or stops and reports when the merge cannot be finished safely and leaves the worktree in place.",
  `- If no listed role fits a task, delegate it with role "general" and no target.`,
  "- Give tasks to delegate_task children. Only when a separate line of work should continue in its own chat, the user allows you to start a new top-level thread for it with t3_thread_launch; say why when you do.",
].join("\n");
/* oxlint-enable t3code/no-untranslated-copy */

function memberTarget(member: TeamMember): string {
  const options = Object.fromEntries(member.options.map((option) => [option.id, option.value]));
  return JSON.stringify({
    providerInstanceId: member.instanceId,
    model: member.model,
    ...(member.options.length > 0 ? { options } : {}),
  });
}

/** The user-visible instruction for one preset; empty when no enabled role has a model. */
export function buildTeamBrief(profile: TeamProfile): string {
  if (!profileIsActive(profile)) return "";
  const sections = TEAM_ROLE_IDS.flatMap((roleId) => {
    const role = profile.roles[roleId];
    if (!role.enabled || role.members.length === 0) return [];
    const brief = ROLE_BRIEF[roleId];
    const lines = [
      `${brief.title} (delegate_task role "${brief.taskRole}"): ${brief.duty}`,
      ...role.members.map((member) => `- ${member.label}: target ${memberTarget(member)}`),
    ];
    const instructions = role.instructions.trim();
    if (instructions) lines.push(`Instructions: ${instructions}`);
    return [lines.join("\n")];
  });
  return [
    `Team "${profile.name.trim() || "Team"}": you are the lead. Plan the work, delegate it with delegate_task to the roles below using each target exactly as written, then integrate the results and report. Each child sees only its task, so make every task self-contained. Roles not listed are off.`,
    LEAD_ONLY_ORCHESTRATES,
    ...sections,
  ].join("\n\n");
}

/**
 * The team instruction to send with the next message of a thread, or "" when the team is off.
 * A capsule can suggest a default until the user chooses or disables a team here.
 */
export function readTeamBrief(
  environmentId: EnvironmentId,
  projectId: ProjectId | null,
  threadId: ThreadId,
  profileId?: string | null,
): string {
  const store = readTeamsStore(environmentId);
  const id = resolveActiveProfileId(store, projectId, threadId, profileId);
  const profile = id ? store.profiles.find((candidate) => candidate.id === id) : undefined;
  return profile ? buildTeamBrief(profile) : "";
}

export function listTeamProfiles(
  environmentId: EnvironmentId,
): ReadonlyArray<{ id: string; name: string }> {
  return readTeamsStore(environmentId).profiles.map(({ id, name }) => ({ id, name }));
}
