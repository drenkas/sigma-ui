import { selectableProviderOptionChoices } from "@t3tools/client-runtime/model-traits";
import type {
  EnvironmentId,
  ModelSelection,
  ProjectId,
  ServerProvider,
  ThreadId,
} from "@t3tools/contracts";
import { getProviderOptionCurrentLabel } from "@t3tools/shared/model";
import { msg, T, useGT, useMessages } from "gt-react";
import {
  NetworkIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
  PencilIcon,
  CodeXmlIcon,
  ScanEyeIcon,
  PanelsTopLeftIcon,
  ListChecksIcon,
  CheckIcon,
  SearchIcon,
  FileTextIcon,
  LockIcon,
} from "lucide-react";
import { useState } from "react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { requestConfirmDialog } from "~/confirmDialog";
import { randomUUID } from "~/lib/utils";
import { formatProviderDriverKindLabel } from "~/providerModels";

import { ComposerControl, ComposerControlIcon } from "../../chat/ComposerControl";
import { ProviderInstanceIcon } from "../../chat/ProviderInstanceIcon";
import { composerFloatingLayerProps } from "../../chat/composerEventScope";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../../ui/popover";
import {
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../ui/select";
import { Switch } from "../../ui/switch";
import { Textarea } from "../../ui/textarea";
import { Toggle, ToggleGroup } from "../../ui/toggle-group";
import { selectActiveCapsule } from "../capsules/capsuleFormat";
import { useProjectCapsules } from "../capsules/capsules";
import { SDD_V2_ROLE_IDS } from "../sdd/profile";
import { OrchestrationModeControl, SddSettingsControl } from "../sdd/SddControls";
import { useWorkspaceTeam } from "../workspace/workspaceContext";
import {
  createTeamProfile,
  delegatableProviders,
  EMPTY_TEAMS_STORE,
  findProviderModel,
  profileIsActive,
  reasoningDescriptor,
  resolveActiveProfileId,
  resolveThreadMode,
  resolveThreadProfileId,
  TEAM_ROLE_IDS,
  type TeamRoleId,
  type TeamMember,
  type TeamMode,
  type TeamProfile,
  type TeamRole,
  type TeamsStore,
  TeamsStoreSchema,
  teamsStorageKey,
  withActiveProfile,
  withChosenThreadMode,
  withMode,
  withoutProfile,
  withoutThreadMode,
  withoutThreadOverrides,
  withProfile,
  withRole,
  withSwitchedProfile,
  withThreadMode,
} from "./teams";

const ROLE_ICONS: Record<TeamRoleId, typeof SearchIcon> = {
  research: SearchIcon,
  workers: CodeXmlIcon,
  review: ScanEyeIcon,
  ui: PanelsTopLeftIcon,
  qa: ListChecksIcon,
};
const ROLE_LABELS = {
  research: msg({ context: "team role that searches files and the web, read-only" })`Research`,
  workers: msg({ context: "team role that implements the work" })`Workers`,
  review: msg({ context: "team role that reviews the work" })`Review`,
  ui: msg({ context: "team role for user interface work" })`UI`,
  qa: msg({ context: "team role for quality assurance" })`QA`,
} as const;

/** The effort select's value for "send no effort", distinct from any provider's level id. */
const DEFAULT_EFFORT = "sigma:default";

function providerName(provider: ServerProvider): string {
  return provider.displayName ?? formatProviderDriverKindLabel(provider.driver);
}

function modelKey(instanceId: string, model: string): string {
  return JSON.stringify([instanceId, model]);
}

function memberFor(
  providers: ReadonlyArray<ServerProvider>,
  instanceId: string,
  model: string,
): TeamMember | null {
  const found = findProviderModel(providers, instanceId, model);
  if (!found?.model) return null;
  return {
    id: randomUUID(),
    instanceId,
    model: found.model.slug,
    label: `${found.model.name} (${providerName(found.provider)})`,
    options: [],
  };
}

function leadMember(
  providers: ReadonlyArray<ServerProvider>,
  lead: ModelSelection | null,
): TeamMember | null {
  if (!lead) return null;
  const member = memberFor(providers, lead.instanceId, lead.model);
  if (!member) return null;
  const descriptor = reasoningDescriptor(
    findProviderModel(providers, lead.instanceId, lead.model)?.model,
  );
  const effort = descriptor && lead.options?.find((option) => option.id === descriptor.id);
  return effort ? { ...member, options: [{ id: effort.id, value: effort.value }] } : member;
}

export function TeamsControl(props: {
  environmentId: EnvironmentId;
  projectId: ProjectId | null;
  threadId: ThreadId;
  groupId: string | null;
  providers: readonly ServerProvider[];
  lead: ModelSelection | null;
}) {
  const gt = useGT();
  const [store, setStore] = useLocalStorage(
    teamsStorageKey(props.environmentId),
    EMPTY_TEAMS_STORE,
    TeamsStoreSchema,
  );
  const [roleId, setRoleId] = useState<TeamRoleId>("workers");
  const [renaming, setRenaming] = useState(false);
  // A preset browsed while orchestration is off, tied to its chat so it never shows in another.
  const [browsed, setBrowsed] = useState<{ threadId: ThreadId; id: string } | null>(null);
  const project = useProjectCapsules(props.environmentId, props.projectId);
  const capsule = project && selectActiveCapsule(project.capsules, props.threadId, props.groupId);
  const teamId = useWorkspaceTeam(props.environmentId, props.projectId) ?? capsule?.teamId;
  const capsuleTeam = store.profiles.find((candidate) => candidate.id === teamId);
  const { threadId } = props;
  const findProfile = (id: string | null | undefined) =>
    id ? (store.profiles.find((candidate) => candidate.id === id) ?? null) : null;

  // The preset this chat selected or inherits, kept while it is off, and the mode it runs in.
  const threadProfile = findProfile(
    resolveThreadProfileId(store, props.projectId, threadId, teamId),
  );
  const mode = resolveThreadMode(store, threadId, threadProfile);
  const on = mode !== "off";
  const override = store.threadOverrides.find((entry) => entry.threadId === threadId);
  const localChoice = Object.hasOwn(store.threads, threadId) || override !== undefined;
  // Off, the panel shows what turning it on would use: a browsed preset, the remembered one,
  // what the capsule or project would give, or else the first preset.
  const profile = on
    ? threadProfile
    : (findProfile(browsed?.threadId === threadId ? browsed.id : null) ??
      threadProfile ??
      findProfile(
        resolveThreadProfileId(
          withoutThreadOverrides(store, threadId),
          props.projectId,
          threadId,
          teamId,
        ),
      ) ??
      store.profiles[0] ??
      null);
  // The mode the panel edits: the chat's own, or the one it would resume with when off.
  const shownMode: TeamMode = on ? mode : (override?.mode ?? profile?.mode ?? "team");
  const sdd = shownMode === "sdd";
  const providers = delegatableProviders(props.providers);

  const browse = (id: string | null) => setBrowsed(id ? { threadId, id } : null);

  /** Turns the chat on with `target`, keeping its inheritance and its own mode where possible. */
  const enable = (current: TeamsStore, target: string): TeamsStore => {
    const ownMode = current.threadOverrides.find((entry) => entry.threadId === threadId)?.mode;
    const release = (base: TeamsStore) =>
      ownMode ? withThreadMode(base, threadId, ownMode) : withoutThreadMode(base, threadId);
    const candidates = [release(current), release(withoutThreadOverrides(current, threadId))];
    return (
      candidates.find(
        (candidate) =>
          resolveActiveProfileId(candidate, props.projectId, threadId, teamId) === target,
      ) ?? withActiveProfile(current, threadId, target)
    );
  };

  const addProfile = () => {
    const next = createTeamProfile({
      id: randomUUID(),
      name: gt`Team ${{ count: store.profiles.length + 1 }}`,
      firstWorker: leadMember(props.providers, props.lead),
    });
    // A running chat moves to the new preset in the mode it already runs in.
    setStore((current) => {
      const withNext = withProfile(current, next);
      return on ? withSwitchedProfile(withNext, threadId, next, shownMode) : withNext;
    });
    browse(on ? null : next.id);
    setRenaming(true);
  };

  const toggleOrchestration = (enabled: boolean) => {
    browse(null);
    if (!enabled) {
      setStore((current) => withThreadMode(current, threadId, "off"));
      return;
    }
    if (profile) {
      const target = profile.id;
      setStore((current) => enable(current, target));
      return;
    }
    const next = createTeamProfile({
      id: randomUUID(),
      name: gt`Team ${{ count: 1 }}`,
      firstWorker: leadMember(props.providers, props.lead),
    });
    setStore((current) => withActiveProfile(withProfile(current, next), threadId, next.id));
  };

  const pickProfile = (profileId: string) => {
    const target = findProfile(profileId);
    if (!on) browse(profileId);
    else if (target)
      setStore((current) => withSwitchedProfile(current, threadId, target, shownMode));
  };

  // Mode belongs to this chat and stays across presets until "Use capsule team" resets it. While
  // off the pick is kept for later without turning the chat on.
  const changeMode = (next: TeamMode) => {
    setStore((current) => withChosenThreadMode(current, threadId, next));
  };

  const deleteProfile = async (target: TeamProfile) => {
    if (
      !(await requestConfirmDialog(
        gt`Delete team ${{ name: target.name }} from all chats on this device?`,
        { variant: "destructive" },
      ))
    )
      return;
    setStore((current) => withoutProfile(current, target.id));
    browse(null);
    setRenaming(false);
  };

  const updateProfile = (next: TeamProfile) => setStore((current) => withProfile(current, next));

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) setRenaming(false);
      }}
    >
      <PopoverTrigger
        render={
          <ComposerControl
            aria-label={
              on && profile
                ? sdd
                  ? gt`SDD: ${{ name: profile.name }}`
                  : gt`Team: ${{ name: profile.name }}`
                : gt`Team delegation off`
            }
            aria-pressed={on}
          />
        }
      >
        <ComposerControlIcon icon={on && sdd ? FileTextIcon : NetworkIcon} />
        {on && profile ? (
          <span data-composer-control-label className="hidden max-w-24 truncate sm:inline">
            {profile.name}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverPopup
        side="top"
        align="start"
        width="lg"
        padding="compact"
        {...composerFloatingLayerProps}
      >
        {/* The header stays put and the rest scrolls, so the switch stays reachable in long panels. */}
        <div className="flex max-h-[min(72dvh,calc(var(--available-height)-1.5rem))] flex-col py-1">
          <div className="flex shrink-0 items-center gap-2 border-b pb-2.5">
            <NetworkIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            <span className="font-medium text-sm">
              <T>Orchestration</T>
            </span>
            <span className="ms-auto text-muted-foreground text-xs">
              {on
                ? gt({ context: "orchestration state of the current chat" })`On in this chat`
                : gt({ context: "orchestration state of the current chat" })`Off in this chat`}
            </span>
            <Switch
              size="sm"
              checked={on}
              onCheckedChange={toggleOrchestration}
              aria-label={gt`Use a team for this thread`}
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain pt-3">
            <div className="flex items-center gap-1.5">
              {profile ? (
                <>
                  <div className="min-w-0 flex-1">
                    {renaming ? (
                      <Input
                        autoFocus
                        size="compact"
                        maxLength={60}
                        value={profile.name}
                        aria-label={gt`Preset name`}
                        onChange={(event) =>
                          updateProfile({ ...profile, name: event.target.value })
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            event.stopPropagation();
                            setRenaming(false);
                          }
                        }}
                      />
                    ) : (
                      <Select
                        value={profile.id}
                        onValueChange={(value) => {
                          if (typeof value === "string") pickProfile(value);
                        }}
                      >
                        <SelectTrigger size="xs" aria-label={gt`Switch preset`}>
                          <SelectValue>{profile.name}</SelectValue>
                        </SelectTrigger>
                        <SelectPopup alignItemWithTrigger={false} {...composerFloatingLayerProps}>
                          {store.profiles.map((candidate) => (
                            <SelectItem key={candidate.id} hideIndicator value={candidate.id}>
                              {candidate.name}
                            </SelectItem>
                          ))}
                        </SelectPopup>
                      </Select>
                    )}
                  </div>
                  <Button
                    size="icon-xs"
                    variant="ghost-muted"
                    aria-label={renaming ? gt`Finish renaming` : gt`Rename preset`}
                    onClick={() => setRenaming(!renaming)}
                  >
                    {renaming ? <CheckIcon /> : <PencilIcon />}
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost-destructive"
                    aria-label={gt`Delete preset ${{ name: profile.name }}`}
                    onClick={() => void deleteProfile(profile)}
                  >
                    <Trash2Icon />
                  </Button>
                </>
              ) : (
                <span className="flex-1 text-muted-foreground text-xs">
                  <T>No presets yet.</T>
                </span>
              )}
              <Button size="xs" variant="outline" onClick={addProfile}>
                <PlusIcon />
                <T>New preset</T>
              </Button>
            </div>

            {capsuleTeam &&
            localChoice &&
            !(on && threadProfile?.id === capsuleTeam.id && override?.mode === undefined) ? (
              // Drops this chat's own preset, mode and Off, so it follows the capsule again.
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  browse(null);
                  setStore((current) => withoutThreadOverrides(current, threadId));
                }}
              >{gt`Use capsule team · ${{ name: capsuleTeam.name }}`}</Button>
            ) : null}
            {profile ? (
              <OrchestrationModeControl
                mode={shownMode}
                presetDefault={profile.mode}
                onChange={changeMode}
              />
            ) : null}
            {profile ? (
              <p className="border-t pt-2 text-muted-foreground text-xs">
                <T>Roles, models and settings below are shared by every chat using this preset.</T>
              </p>
            ) : null}
            {profile && sdd ? (
              <div className="space-y-2 rounded-xl border p-3 text-xs">
                <LeadRow providers={props.providers} lead={props.lead} />
                <p className="text-muted-foreground">
                  <T>The lead handles interviews, architecture and planning. Workers write code and tests.</T>
                </p>
                <div className="flex items-center gap-2 border-t pt-2">
                  <LockIcon aria-hidden className="size-3.5 text-muted-foreground" />
                  <T>Security</T>
                  <span className="ms-auto font-medium">Claude Mythos 5.2</span>
                </div>
              </div>
            ) : null}
            {profile && sdd ? (
              <SddSettingsControl
                settings={profile.sdd}
                onChange={(settings) => updateProfile({ ...profile, sdd: settings })}
              />
            ) : null}
            {profile ? (
              <TeamProfileEditor
                profile={profile}
                mode={shownMode}
                providers={providers}
                allProviders={props.providers}
                lead={props.lead}
                roleId={roleId}
                onRoleIdChange={setRoleId}
                onChange={updateProfile}
              />
            ) : null}

            {profile && props.projectId ? (
              <label className="flex items-center justify-between gap-2 border-t pt-2 text-xs">
                <T>Default preset for this project</T>
                <Switch
                  size="sm"
                  checked={store.projects[props.projectId] === profile.id}
                  onCheckedChange={(checked) => {
                    const projectId = props.projectId;
                    if (projectId)
                      setStore((current) => ({
                        ...current,
                        projects: { ...current.projects, [projectId]: checked ? profile.id : null },
                      }));
                  }}
                />
              </label>
            ) : null}
            <p className="text-muted-foreground text-xs">
              {on && sdd ? (
                <T>
                  Follow-ups skip unchanged SDD instructions. Queued messages may keep them, since
                  they can be reordered. Sigma resends them when the setup changes or after a
                  reported compaction.
                </T>
              ) : on && profile && !profileIsActive(withMode(profile, "team")) ? (
                <T>Enable a role with a model to start delegating.</T>
              ) : on ? (
                <T>The lead receives the team setup when it changes.</T>
              ) : (
                <T>Off: messages are sent without team or SDD instructions.</T>
              )}
            </p>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

function TeamProfileEditor(props: {
  profile: TeamProfile;
  /** The chat's mode, which may differ from the preset's saved default. */
  mode: TeamMode;
  providers: ReadonlyArray<ServerProvider>;
  allProviders: ReadonlyArray<ServerProvider>;
  lead: ModelSelection | null;
  roleId: TeamRoleId;
  onRoleIdChange: (roleId: TeamRoleId) => void;
  onChange: (profile: TeamProfile) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { profile } = props;
  const sdd = props.mode === "sdd";
  const roleIds = sdd ? SDD_V2_ROLE_IDS : TEAM_ROLE_IDS;
  const roleId = props.roleId;
  const role = profile.roles[roleId];
  const labelFor = (id: TeamRoleId) =>
    sdd && id === "qa" ? gt`Live QA` : messages(ROLE_LABELS[id]);
  const roleLabel = labelFor(roleId);
  const updateRole = (next: TeamRole) => props.onChange(withRole(profile, roleId, next));

  const addMember = () => {
    const member =
      leadMember(props.allProviders, props.lead) ??
      props.providers
        .flatMap((provider) =>
          provider.models.map((model) =>
            memberFor(props.providers, provider.instanceId, model.slug),
          ),
        )
        .find((candidate) => candidate !== null) ??
      null;
    if (!member) return;
    updateRole({ ...role, enabled: true, members: [...role.members, member] });
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={sdd ? gt`SDD roles` : gt`Team roles`}
        className="grid grid-cols-5 gap-1 rounded-xl bg-muted/60 p-1"
      >
        {roleIds.map((id) => {
          const active = profile.roles[id].enabled && profile.roles[id].members.length > 0;
          const Icon = ROLE_ICONS[id];
          return (
            <button
              type="button"
              key={id}
              aria-pressed={id === roleId}
              onClick={() => props.onRoleIdChange(id)}
              className="relative flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-2 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-accent"
            >
              <Icon aria-hidden className="size-4" />
              <span className="max-w-full truncate">{labelFor(id)}</span>
              {active ? (
                <span className="absolute end-1.5 top-1 rounded-full text-2xs tabular-nums text-primary">
                  {profile.roles[id].members.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="flex-1">{gt`Use ${{ role: roleLabel }}`}</span>
          <Switch
            size="sm"
            checked={role.enabled}
            onCheckedChange={(enabled) => updateRole({ ...role, enabled })}
          />
        </label>
        {sdd && !(role.enabled && role.members.length > 0) ? (
          <p className="text-muted-foreground text-xs">
            <T>
              Without a model, a fresh delegate with no model preference does this role, marked as
              degraded.
            </T>
          </p>
        ) : null}

        <div
          className={role.enabled ? "flex flex-col gap-1.5" : "flex flex-col gap-1.5 opacity-64"}
        >
          {role.members.map((member, index) => (
            <MemberRow
              key={member.id}
              member={member}
              providers={props.providers}
              allProviders={props.allProviders}
              onChange={(next) =>
                updateRole({
                  ...role,
                  members: role.members.map((candidate, position) =>
                    position === index ? next : candidate,
                  ),
                })
              }
              onRemove={() =>
                updateRole({
                  ...role,
                  members: role.members.filter((_, position) => position !== index),
                })
              }
            />
          ))}
          {props.providers.length > 0 ? (
            <div>
              <Button size="xs" variant="ghost-muted" onClick={addMember}>
                <PlusIcon />
                <T>Add model</T>
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              <T>No ready providers to delegate to.</T>
            </p>
          )}
        </div>

        <Textarea
          size="sm"
          rows={2}
          value={role.instructions}
          aria-label={gt`Instructions for ${{ role: roleLabel }}`}
          placeholder={gt`Instructions for ${{ role: roleLabel }} (optional)`}
          onChange={(event) => updateRole({ ...role, instructions: event.target.value })}
        />
      </div>
      {!sdd ? (
        <div className="border-t pt-3">
          <LeadRow providers={props.allProviders} lead={props.lead} />
        </div>
      ) : null}
    </div>
  );
}

function LeadRow(props: { providers: ReadonlyArray<ServerProvider>; lead: ModelSelection | null }) {
  const found = props.lead
    ? findProviderModel(props.providers, props.lead.instanceId, props.lead.model)
    : null;
  // The composer's chosen effort, not the provider default.
  const effort = getProviderOptionCurrentLabel(
    reasoningDescriptor(found?.model, props.lead?.options),
    props.lead,
  );
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground">
        <T context="team role that coordinates the work">Lead</T>
      </span>
      {found ? (
        <ProviderInstanceIcon
          driverKind={found.provider.driver}
          displayName={providerName(found.provider)}
        />
      ) : null}
      <span className="min-w-0 flex-1 truncate">
        {found?.model ? (
          `${found.model.name} (${providerName(found.provider)})`
        ) : props.lead ? (
          props.lead.model
        ) : (
          <T>Current model</T>
        )}
      </span>
      {effort ? <span className="shrink-0 text-muted-foreground">{effort}</span> : null}
    </div>
  );
}

function MemberRow(props: {
  member: TeamMember;
  providers: ReadonlyArray<ServerProvider>;
  allProviders: ReadonlyArray<ServerProvider>;
  onChange: (member: TeamMember) => void;
  onRemove: () => void;
}) {
  const gt = useGT();
  const { member } = props;
  const provider = props.allProviders.find(
    (candidate) => candidate.instanceId === member.instanceId,
  );
  return (
    <div className="flex flex-col gap-1.5 border-b border-border/60 pb-2">
      <div className="flex items-center gap-1.5">
        {provider ? (
          <ProviderInstanceIcon driverKind={provider.driver} displayName={providerName(provider)} />
        ) : null}
        <div className="min-w-0 flex-1">
          <Select
            value={modelKey(member.instanceId, member.model)}
            onValueChange={(value) => {
              if (typeof value !== "string") return;
              const [instanceId, model] = JSON.parse(value) as [string, string];
              const next = memberFor(props.providers, instanceId, model);
              if (next) props.onChange({ ...next, id: member.id });
            }}
          >
            <SelectTrigger size="xs" aria-label={gt`Model`}>
              <SelectValue>{member.label}</SelectValue>
            </SelectTrigger>
            <SelectPopup alignItemWithTrigger={false} {...composerFloatingLayerProps}>
              {props.providers.map((provider) => (
                <SelectGroup key={provider.instanceId}>
                  <SelectGroupLabel>{providerName(provider)}</SelectGroupLabel>
                  {provider.models
                    .filter((model) => !model.isLegacy)
                    .map((model) => (
                      <SelectItem
                        key={model.slug}
                        hideIndicator
                        value={modelKey(provider.instanceId, model.slug)}
                      >
                        {model.name}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
            </SelectPopup>
          </Select>
        </div>
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={gt`Remove ${{ model: member.label }}`}
          onClick={props.onRemove}
        >
          <XIcon />
        </Button>
      </div>
      <EffortControl member={member} providers={props.allProviders} onChange={props.onChange} />
    </div>
  );
}

function EffortControl(props: {
  member: TeamMember;
  providers: ReadonlyArray<ServerProvider>;
  onChange: (member: TeamMember) => void;
}) {
  const gt = useGT();
  const { member } = props;
  const descriptor = reasoningDescriptor(
    findProviderModel(props.providers, member.instanceId, member.model)?.model,
  );
  if (!descriptor) return null;
  const chosen = member.options.find((option) => option.id === descriptor.id)?.value;
  const others = member.options.filter((option) => option.id !== descriptor.id);
  const setValue = (value: string | boolean | null) =>
    props.onChange({
      ...member,
      options: value === null ? others : [...others, { id: descriptor.id, value }],
    });

  if (descriptor.type === "boolean") {
    return (
      <Switch
        size="sm"
        checked={typeof chosen === "boolean" ? chosen : descriptor.currentValue === true}
        onCheckedChange={(checked) => setValue(checked)}
        aria-label={descriptor.label}
      />
    );
  }

  const choices = selectableProviderOptionChoices(descriptor);
  const value =
    typeof chosen === "string" && choices.some((choice) => choice.id === chosen)
      ? chosen
      : DEFAULT_EFFORT;
  const defaultLabel = gt({ context: "keeps the model's default effort level" })`Default`;
  if (choices.length === 0) return null;
  if (choices.length <= 6 && choices.every((choice) => choice.label.length <= 9)) {
    return (
      <div className="overflow-x-auto">
        <ToggleGroup
          size="xs"
          variant="segmented"
          aria-label={descriptor.label}
          value={[value]}
          onValueChange={(next) => {
            const selected = next[0];
            if (selected) setValue(selected === DEFAULT_EFFORT ? null : selected);
          }}
        >
          <Toggle value={DEFAULT_EFFORT}>{defaultLabel}</Toggle>
          {choices.map((choice) => (
            <Toggle key={choice.id} value={choice.id}>
              {choice.label}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
    );
  }
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") setValue(next === DEFAULT_EFFORT ? null : next);
      }}
    >
      <SelectTrigger size="xs" variant="ghost" aria-label={descriptor.label}>
        <SelectValue>
          {choices.find((choice) => choice.id === value)?.label ?? defaultLabel}
        </SelectValue>
      </SelectTrigger>
      <SelectPopup alignItemWithTrigger={false} {...composerFloatingLayerProps}>
        <SelectItem hideIndicator value={DEFAULT_EFFORT}>
          {defaultLabel}
        </SelectItem>
        {choices.map((choice) => (
          <SelectItem key={choice.id} hideIndicator value={choice.id}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
