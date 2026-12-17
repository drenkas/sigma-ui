import { isReasoningControl } from "@t3tools/client-runtime/model-traits";
import type {
  EnvironmentId,
  ModelSelection,
  OrchestratorMcpTaskRole,
  ProjectId,
  ProviderOptionDescriptor,
  ServerProvider,
  ServerProviderModel,
  ThreadId,
} from "@t3tools/contracts";
import { getProviderOptionDescriptors } from "@t3tools/shared/model";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { readLocalStorageValue } from "~/hooks/useLocalStorage";

import { buildSddBrief, DEFAULT_SDD_SETTINGS, type SddRoleId } from "../sdd/profile";

/** The Team roles. SDD adds three more; `SddRoleId` lists all eight. */
export const TEAM_ROLE_IDS = ["research", "workers", "review", "ui", "qa"] as const;
export type TeamRoleId = (typeof TEAM_ROLE_IDS)[number];

/** What a preset does when it is active. Presets saved before SDD existed read as Team. */
export const TEAM_MODES = ["team", "sdd"] as const;
export type TeamMode = (typeof TEAM_MODES)[number];
export type ThreadMode = TeamMode | "off";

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

/** Roles added after the first presets were saved; those read them as off. */
const OptionalRoleSchema = TeamRoleSchema.pipe(
  Schema.withDecodingDefault(Effect.succeed(EMPTY_ROLE)),
);

/** Each field falls back on its own, so a preset saved with fewer settings keeps the rest. */
const SddSettingsSchema = Schema.Struct({
  depth: Schema.Literals(["quick", "standard", "full"]).pipe(
    Schema.withDecodingDefault(Effect.succeed(DEFAULT_SDD_SETTINGS.depth)),
  ),
  artifactLanguage: Schema.Literals(["en", "uk"]).pipe(
    Schema.withDecodingDefault(Effect.succeed(DEFAULT_SDD_SETTINGS.artifactLanguage)),
  ),
  autoCommit: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(DEFAULT_SDD_SETTINGS.autoCommit)),
  ),
});

const TeamProfileSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** Added with SDD; presets saved before it are Team. */
  mode: Schema.Literals(TEAM_MODES).pipe(Schema.withDecodingDefault(Effect.succeed("team"))),
  /** Used in SDD mode only, and kept while the preset is in Team mode. */
  sdd: SddSettingsSchema.pipe(Schema.withDecodingDefault(Effect.succeed(DEFAULT_SDD_SETTINGS))),
  roles: Schema.Struct({
    /** SDD-only roles. A Team never reads them, and they keep their content when the mode flips. */
    analyst: OptionalRoleSchema,
    architect: OptionalRoleSchema,
    planner: OptionalRoleSchema,
    research: OptionalRoleSchema,
    workers: TeamRoleSchema,
    review: TeamRoleSchema,
    ui: TeamRoleSchema,
    qa: TeamRoleSchema,
  }),
});
export type TeamProfile = typeof TeamProfileSchema.Type;

const ThreadOverrideSchema = Schema.Struct({
  threadId: Schema.String,
  mode: Schema.optional(Schema.Literals(TEAM_MODES)),
  off: Schema.optional(Schema.Boolean),
});

export const TeamsStoreSchema = Schema.Struct({
  profiles: Schema.Array(TeamProfileSchema),
  threads: Schema.Record(Schema.String, Schema.NullOr(Schema.String)),
  projects: Schema.Record(Schema.String, Schema.NullOr(Schema.String)),
  threadOverrides: Schema.Array(ThreadOverrideSchema).pipe(
    Schema.withDecodingDefault(Effect.succeed([])),
  ),
});
export type TeamsStore = typeof TeamsStoreSchema.Type;

export const EMPTY_TEAMS_STORE: TeamsStore = {
  profiles: [],
  threads: {},
  projects: {},
  threadOverrides: [],
};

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
  mode?: TeamMode;
}): TeamProfile {
  return {
    id: input.id,
    name: input.name,
    mode: input.mode ?? "team",
    sdd: DEFAULT_SDD_SETTINGS,
    roles: {
      analyst: EMPTY_ROLE,
      architect: EMPTY_ROLE,
      planner: EMPTY_ROLE,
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
  return findThreadOverride(store, threadId)?.off
    ? null
    : resolveThreadProfileId(store, projectId, threadId, capsuleProfileId);
}

/** The selected or inherited preset, also available while the thread is explicitly off. */
export function resolveThreadProfileId(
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

function findThreadOverride(store: TeamsStore, threadId: ThreadId) {
  return store.threadOverrides.find((entry) => entry.threadId === threadId);
}

export function resolveThreadMode(
  store: TeamsStore,
  threadId: ThreadId,
  profile: TeamProfile | null | undefined,
): ThreadMode {
  const override = findThreadOverride(store, threadId);
  if (
    !profile ||
    override?.off ||
    (Object.hasOwn(store.threads, threadId) && store.threads[threadId] === null)
  ) {
    return "off";
  }
  return override?.mode ?? profile.mode;
}

function updateThreadOverride(
  store: TeamsStore,
  override: typeof ThreadOverrideSchema.Type,
  threads: TeamsStore["threads"],
): TeamsStore {
  return {
    ...store,
    threads,
    threadOverrides: [
      ...store.threadOverrides.filter((entry) => entry.threadId !== override.threadId),
      override,
    ],
  };
}

export function withActiveProfile(
  store: TeamsStore,
  threadId: ThreadId,
  profileId: string | null,
): TeamsStore {
  if (profileId === null) return withThreadMode(store, threadId, "off");
  return updateThreadOverride(
    store,
    { threadId, mode: findThreadOverride(store, threadId)?.mode },
    { ...store.threads, [threadId]: profileId },
  );
}

export function withThreadMode(
  store: TeamsStore,
  threadId: ThreadId,
  mode: ThreadMode,
): TeamsStore {
  if (mode === "off") {
    return updateThreadOverride(
      store,
      { threadId, mode: findThreadOverride(store, threadId)?.mode, off: true },
      store.threads,
    );
  }
  return updateThreadOverride(store, { threadId, mode }, withoutLegacyOff(store, threadId));
}

function withoutLegacyOff(store: TeamsStore, threadId: ThreadId): TeamsStore["threads"] {
  if (!Object.hasOwn(store.threads, threadId) || store.threads[threadId] !== null) {
    return store.threads;
  }
  const { [threadId]: _off, ...threads } = store.threads;
  return threads;
}

/** Inherit the selected preset's mode and release explicit Off. */
export function withoutThreadMode(store: TeamsStore, threadId: ThreadId): TeamsStore {
  const threads = withoutLegacyOff(store, threadId);
  return Object.hasOwn(threads, threadId)
    ? updateThreadOverride(store, { threadId }, threads)
    : withoutThreadOverrides(store, threadId);
}

/** Inherit both the preset selection and its mode from the capsule or project. */
export function withoutThreadOverrides(store: TeamsStore, threadId: ThreadId): TeamsStore {
  const { [threadId]: _previous, ...threads } = store.threads;
  return {
    ...store,
    threads,
    threadOverrides: store.threadOverrides.filter((entry) => entry.threadId !== threadId),
  };
}

/** Whether the chat itself chose Off, with the Off flag or a legacy `null` selection. */
export function threadIsExplicitlyOff(store: TeamsStore, threadId: ThreadId): boolean {
  return (
    findThreadOverride(store, threadId)?.off === true ||
    (Object.hasOwn(store.threads, threadId) && store.threads[threadId] === null)
  );
}

/**
 * A mode picked for one chat. The pick is the chat's own and stays across preset switches, even
 * when it matches the current preset's default. A chat that chose Off, legacy `null` included,
 * stays off and keeps the pick for later. A chat that no preset reaches yet stays inactive and
 * runs in the picked mode once a project or capsule default gives it one.
 */
export function withChosenThreadMode(
  store: TeamsStore,
  threadId: ThreadId,
  mode: TeamMode,
): TeamsStore {
  const chosen = withThreadMode(store, threadId, mode);
  return threadIsExplicitlyOff(store, threadId) ? withThreadMode(chosen, threadId, "off") : chosen;
}

/**
 * Points a running chat at `target` without changing the mode it runs in. A chat that follows its
 * preset's default keeps that mode as its own when the target's default differs.
 */
export function withSwitchedProfile(
  store: TeamsStore,
  threadId: ThreadId,
  target: TeamProfile,
  mode: TeamMode,
): TeamsStore {
  const switched = withActiveProfile(store, threadId, target.id);
  return resolveThreadMode(switched, threadId, target) === mode
    ? switched
    : withThreadMode(switched, threadId, mode);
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
    ...store,
    profiles: store.profiles.filter((profile) => profile.id !== profileId),
    threads: clear(store.threads),
    projects: clear(store.projects),
  };
}

export function withRole(profile: TeamProfile, roleId: SddRoleId, role: TeamRole): TeamProfile {
  return { ...profile, roles: { ...profile.roles, [roleId]: role } };
}

/** Switches the mode only: roles, members, instructions and SDD settings are all kept. */
export function withMode(profile: TeamProfile, mode: TeamMode): TeamProfile {
  return { ...profile, mode };
}

/**
 * Whether a Team preset can delegate now: it has an enabled Team role with a model. An SDD preset is
 * never a team, even if it still holds Team roles, so nothing that asks for a team (the brief, the
 * generated workflow) can pick one up. SDD needs no model and has its own brief.
 */
export function profileIsActive(profile: TeamProfile): boolean {
  return (
    profile.mode === "team" &&
    TEAM_ROLE_IDS.some(
      (roleId) => profile.roles[roleId].enabled && profile.roles[roleId].members.length > 0,
    )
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

/**
 * The one control the editor offers per model: its reasoning effort, when the provider has one.
 * Pass the chosen options to read the effort actually selected instead of the provider default.
 */
export function reasoningDescriptor(
  model: ServerProviderModel | null | undefined,
  selections?: ModelSelection["options"] | null,
): ProviderOptionDescriptor | null {
  if (!model?.capabilities) return null;
  return (
    getProviderOptionDescriptors({ caps: model.capabilities, selections }).find(
      isReasoningControl,
    ) ?? null
  );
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

/** The Team instruction for a preset; empty in SDD mode or when no enabled role has a model. */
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

/** What to send with a message: the lead brief, and whether it is an SDD brief or a Team one. */
export interface TeamSetup {
  readonly brief: string;
  readonly sdd: boolean;
}

const NO_SETUP: TeamSetup = { brief: "", sdd: false };

/** An SDD preset sends its own brief, whether or not it has any model; a Team never sends SDD. */
export function buildTeamSetup(profile: TeamProfile): TeamSetup {
  return profile.mode === "sdd"
    ? { brief: buildSddBrief(profile), sdd: true }
    : { brief: buildTeamBrief(profile), sdd: false };
}

/**
 * The setup to send with the next message of a thread: empty when orchestration is off. A capsule
 * can suggest a default until the user chooses or disables a preset here.
 */
export function readTeamSetup(
  environmentId: EnvironmentId,
  projectId: ProjectId | null,
  threadId: ThreadId,
  profileId?: string | null,
): TeamSetup {
  const store = readTeamsStore(environmentId);
  const id = resolveActiveProfileId(store, projectId, threadId, profileId);
  const profile = id ? store.profiles.find((candidate) => candidate.id === id) : undefined;
  const mode = resolveThreadMode(store, threadId, profile);
  return profile && mode !== "off" ? buildTeamSetup(withMode(profile, mode)) : NO_SETUP;
}

/** The Team instruction of a thread, or "" when it is off or its preset is in SDD mode. */
export function readTeamBrief(
  environmentId: EnvironmentId,
  projectId: ProjectId | null,
  threadId: ThreadId,
  profileId?: string | null,
): string {
  const setup = readTeamSetup(environmentId, projectId, threadId, profileId);
  return setup.sdd ? "" : setup.brief;
}

export function listTeamProfiles(
  environmentId: EnvironmentId,
): ReadonlyArray<{ id: string; name: string }> {
  return readTeamsStore(environmentId).profiles.map(({ id, name }) => ({ id, name }));
}
