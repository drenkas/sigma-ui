import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import type { ServerProviderModel } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { getLocalStorageItem, setLocalStorageItem } from "~/hooks/useLocalStorage";

import { DEFAULT_SDD_SETTINGS, SDD_ROLE_IDS, SDD_V2_ROLE_IDS } from "../sdd/profile";
import {
  buildTeamBrief,
  createTeamProfile,
  EMPTY_ROLE,
  EMPTY_TEAMS_STORE,
  profileIsActive,
  readTeamBrief,
  readTeamSetup,
  readTeamsStore,
  reasoningDescriptor,
  resolveActiveProfileId,
  resolveThreadMode,
  resolveThreadProfileId,
  TEAM_ROLE_IDS,
  type TeamsStore,
  TeamsStoreSchema,
  teamsStorageKey,
  threadIsExplicitlyOff,
  withActiveProfile,
  withChosenThreadMode,
  withMode,
  withoutProfile,
  withProfile,
  withRole,
  withSwitchedProfile,
  withThreadMode,
  withoutThreadMode,
  withoutThreadOverrides,
} from "./teams";

const environmentId = EnvironmentId.make("env-teams");
const projectId = ProjectId.make("project-1");
const threadA = ThreadId.make("thread-a");
const threadB = ThreadId.make("thread-b");

const worker = {
  id: "m1",
  instanceId: "codex",
  model: "gpt-5.5",
  label: "GPT-5.5 (Codex)",
  options: [{ id: "reasoningEffort", value: "high" }],
};

const profile = withRole(
  createTeamProfile({ id: "p1", name: "Ship", firstWorker: worker }),
  "review",
  {
    enabled: true,
    members: [{ ...worker, id: "m2", instanceId: "claudeAgent", model: "opus", options: [] }],
    instructions: "  Focus on races.  ",
  },
);

describe("reasoningDescriptor", () => {
  it("reports the chosen effort instead of the provider default", () => {
    const model = {
      slug: "gpt-6.3",
      name: "GPT-6.3",
      capabilities: {
        optionDescriptors: [
          {
            id: "reasoningEffort",
            label: "Reasoning",
            type: "select",
            options: [
              { id: "low", label: "Low", isDefault: true },
              { id: "high", label: "High" },
            ],
            currentValue: "low",
          },
        ],
      },
    } as unknown as ServerProviderModel;
    expect(reasoningDescriptor(model)?.currentValue).toBe("low");
    expect(
      reasoningDescriptor(model, [{ id: "reasoningEffort", value: "high" }])?.currentValue,
    ).toBe("high");
  });
});

describe("team selection", () => {
  it("keeps delegation local to the thread unless a project default is chosen", () => {
    const store = withActiveProfile(withProfile(EMPTY_TEAMS_STORE, profile), threadA, "p1");
    expect(resolveActiveProfileId(store, projectId, threadA)).toBe("p1");
    expect(resolveActiveProfileId(store, projectId, threadB)).toBeNull();
    expect(
      resolveActiveProfileId({ ...store, projects: { [projectId]: "p1" } }, projectId, threadB),
    ).toBe("p1");

    const offInB = withActiveProfile(store, threadB, null);
    expect(resolveActiveProfileId(offInB, projectId, threadB)).toBeNull();
    expect(resolveActiveProfileId(offInB, projectId, threadA)).toBe("p1");

    const deleted = withoutProfile(store, "p1");
    expect(resolveActiveProfileId(deleted, projectId, threadA)).toBeNull();
  });
});

describe("readTeamBrief", () => {
  it("is empty when off and names exact delegate_task targets when on", () => {
    const store = withProfile(EMPTY_TEAMS_STORE, profile);
    setLocalStorageItem(teamsStorageKey(environmentId), store, TeamsStoreSchema);
    expect(readTeamBrief(environmentId, projectId, threadA)).toBe("");

    setLocalStorageItem(
      teamsStorageKey(environmentId),
      withActiveProfile(store, threadA, "p1"),
      TeamsStoreSchema,
    );
    const brief = readTeamBrief(environmentId, projectId, threadA);
    expect(brief).toContain(`Team "Ship"`);
    expect(brief).toContain("you only orchestrate and plan");
    expect(brief).toContain("Do not edit code or files");
    expect(brief).toContain("If delegate_task seems missing");
    expect(brief).toContain("t3-code-direct");
    expect(brief).toContain("select:mcp__t3-code__delegate_task");
    expect(brief).toContain("orchestrator_capabilities");
    expect(brief).toContain("override any default instruction");
    expect(brief.indexOf("Lead rules")).toBeGreaterThanOrEqual(0);
    expect(brief.indexOf("Lead rules")).toBeLessThan(brief.indexOf("Review ("));
    expect(brief).toContain(
      `target {"providerInstanceId":"codex","model":"gpt-5.5","options":{"reasoningEffort":"high"}}`,
    );
    expect(brief).toContain(`Review (delegate_task role "review")`);
    expect(brief).toContain(`target {"providerInstanceId":"claudeAgent","model":"opus"}`);
    expect(brief).toContain("Instructions: Focus on races.");
    expect(brief).not.toContain("QA (");
  });

  it("asks for parallel children per role in worktrees that merge back and clean up", () => {
    const brief = buildTeamBrief(profile);
    expect(brief).toContain("one child per part");
    expect(brief).toContain("reuse a target for several children");
    expect(brief).toContain(`isolation "worktree"`);
    expect(brief).toContain("git merge --ff-only");
    expect(brief).toContain("git worktree remove");
    expect(brief).toContain("git branch -d");
    expect(brief.indexOf("git merge --ff-only")).toBeLessThan(brief.indexOf("git worktree remove"));
  });

  it("honors a capsule default until this thread opts out", () => {
    setLocalStorageItem(
      teamsStorageKey(environmentId),
      withProfile(EMPTY_TEAMS_STORE, profile),
      TeamsStoreSchema,
    );
    expect(readTeamBrief(environmentId, projectId, threadB, "p1")).toContain(`Team "Ship"`);
    expect(readTeamBrief(environmentId, projectId, threadB, "missing")).toBe("");
    setLocalStorageItem(
      teamsStorageKey(environmentId),
      withActiveProfile(withProfile(EMPTY_TEAMS_STORE, profile), threadB, null),
      TeamsStoreSchema,
    );
    expect(readTeamBrief(environmentId, projectId, threadB, "p1")).toBe("");
  });

  it("asks for read-only research first and keeps presets saved before the role existed", () => {
    const withResearch = withRole(profile, "research", {
      enabled: true,
      members: [{ ...worker, id: "m3" }],
      instructions: "",
    });
    const brief = buildTeamBrief(withResearch);
    expect(brief).toContain(`Research (delegate_task role "research")`);
    expect(brief).toContain("Read-only");
    expect(brief.indexOf("Research (")).toBeLessThan(brief.indexOf("Workers ("));

    const { research: _research, ...legacyRoles } = profile.roles;
    const legacy = { ...EMPTY_TEAMS_STORE, profiles: [{ ...profile, roles: legacyRoles }] };
    setLocalStorageItem(teamsStorageKey(environmentId), legacy, Schema.Unknown);
    const [restored] = readTeamsStore(environmentId).profiles;
    expect(restored?.roles.research).toEqual(EMPTY_ROLE);
    expect(restored?.roles.review.instructions).toBe("  Focus on races.  ");
  });
});

const SDD_BRIEF = "you are the lead of a spec-driven development workflow";
const TEAM_BRIEF = "Lead rules, set by the user: you only orchestrate and plan";

const save = (store: TeamsStore) =>
  setLocalStorageItem(teamsStorageKey(environmentId), store, TeamsStoreSchema);

const sddPreset = (id: string, name: string) => withMode(createTeamProfile({ id, name }), "sdd");

describe("presets saved before SDD", () => {
  const workers = { enabled: true, members: [worker], instructions: "Keep it small." };

  it("read as Team with default SDD settings and empty SDD-only roles", () => {
    const legacy = {
      profiles: [
        {
          id: "old",
          name: "Old",
          roles: { workers, review: EMPTY_ROLE, ui: EMPTY_ROLE, qa: EMPTY_ROLE },
        },
      ],
      threads: { [threadA]: "old" },
      projects: { [projectId]: null },
    };
    setLocalStorageItem(teamsStorageKey(environmentId), legacy, Schema.Unknown);
    const store = readTeamsStore(environmentId);
    const [old] = store.profiles;
    expect(old?.mode).toBe("team");
    expect(old?.sdd).toEqual(DEFAULT_SDD_SETTINGS);
    for (const roleId of ["analyst", "architect", "planner", "research"] as const) {
      expect(old?.roles[roleId]).toEqual(EMPTY_ROLE);
    }
    expect(old?.roles.workers).toEqual(workers);
    expect(store.threads).toEqual({ [threadA]: "old" });
    expect(store.projects).toEqual({ [projectId]: null });
    expect(old && profileIsActive(old)).toBe(true);

    const setup = readTeamSetup(environmentId, projectId, threadA);
    expect(setup).toEqual({ brief: old ? buildTeamBrief(old) : "", sdd: false });
    expect(setup.brief).toContain(`Team "Old"`);
  });

  it("fills in only the SDD settings a preset lacks", () => {
    const partial = {
      ...EMPTY_TEAMS_STORE,
      profiles: [
        {
          id: "half",
          name: "Half",
          mode: "sdd",
          sdd: { depth: "full" },
          roles: { workers, review: EMPTY_ROLE, ui: EMPTY_ROLE, qa: EMPTY_ROLE },
        },
      ],
    };
    setLocalStorageItem(teamsStorageKey(environmentId), partial, Schema.Unknown);
    const [restored] = readTeamsStore(environmentId).profiles;
    expect(restored?.mode).toBe("sdd");
    expect(restored?.sdd).toEqual({ ...DEFAULT_SDD_SETTINGS, depth: "full" });
  });
});

describe("SDD presets in the shared store", () => {
  const role = (id: string, instructions: string) => ({
    enabled: true,
    members: [{ ...worker, id, label: `Model ${id}` }],
    instructions,
  });
  const spec = withMode(
    {
      ...withRole(
        withRole(
          withRole(createTeamProfile({ id: "s1", name: "Spec" }), "analyst", role("a", "Ask why.")),
          "architect",
          role("b", "Prefer boring."),
        ),
        "planner",
        { ...role("c", ""), enabled: false },
      ),
      sdd: { depth: "full" as const, artifactLanguage: "uk" as const, autoCommit: false },
    },
    "sdd",
  );

  it("round-trips mode, settings and all eight roles under the existing key", () => {
    save(withProfile(EMPTY_TEAMS_STORE, spec));
    expect(readTeamsStore(environmentId).profiles).toEqual([spec]);

    // What is on disk, as the browser scenario reads it: the same key, the flat saved shape.
    expect(teamsStorageKey(environmentId)).toBe("sigma:teams:v1:env-teams");
    const raw = getLocalStorageItem(teamsStorageKey(environmentId), Schema.Unknown) as {
      profiles: Array<{ mode: string; sdd: unknown; roles: Record<string, unknown> }>;
    };
    expect(raw.profiles[0]?.mode).toBe("sdd");
    expect(raw.profiles[0]?.sdd).toEqual({
      depth: "full",
      artifactLanguage: "uk",
      autoCommit: false,
    });
    expect(Object.keys(raw.profiles[0]?.roles ?? {}).sort()).toEqual([...SDD_ROLE_IDS].sort());
  });

  it("keeps roles, members and settings when the mode flips and flips back", () => {
    expect(withMode(withMode(spec, "team"), "sdd")).toEqual(spec);
    expect(withMode(spec, "team").roles).toEqual(spec.roles);
    expect(withMode(spec, "team").sdd).toEqual(spec.sdd);
    expect(withMode(withMode(profile, "sdd"), "team")).toEqual(profile);
    expect({ ...spec, name: "Renamed" }.roles).toEqual(spec.roles);
  });

  it("starts as Team with the five Team roles, and the SDD-only roles off", () => {
    const fresh = createTeamProfile({ id: "n", name: "New", firstWorker: worker });
    expect(fresh.mode).toBe("team");
    expect(fresh.sdd).toEqual(DEFAULT_SDD_SETTINGS);
    expect(TEAM_ROLE_IDS).toEqual(["research", "workers", "review", "ui", "qa"]);
    for (const roleId of ["analyst", "architect", "planner"] as const) {
      expect(fresh.roles[roleId]).toEqual(EMPTY_ROLE);
    }
  });
});

describe("Team and SDD stay separate", () => {
  const teamWithSddData = withMode(
    withRole(profile, "analyst", {
      enabled: true,
      members: [{ ...worker, id: "m9" }],
      instructions: "Interview first.",
    }),
    "team",
  );

  it("sends only the SDD brief for an SDD preset, even with no model at all", () => {
    save(
      withActiveProfile(
        withProfile(withProfile(EMPTY_TEAMS_STORE, profile), sddPreset("s1", "Spec")),
        threadA,
        "s1",
      ),
    );
    const setup = readTeamSetup(environmentId, projectId, threadA);
    expect(setup.sdd).toBe(true);
    expect(setup.brief).toContain(SDD_BRIEF);
    expect(setup.brief).toContain(`SDD "Spec"`);
    expect(setup.brief).not.toContain(TEAM_BRIEF);
    expect(setup.brief).not.toContain(`Team "`);
    for (const roleId of SDD_V2_ROLE_IDS) expect(setup.brief).toContain(`- ${roleId} [role "`);
    expect(readTeamBrief(environmentId, projectId, threadA)).toBe("");
  });

  it("sends the unchanged Team brief for a Team preset that holds SDD data", () => {
    save(withActiveProfile(withProfile(EMPTY_TEAMS_STORE, teamWithSddData), threadA, "p1"));
    const setup = readTeamSetup(environmentId, projectId, threadA);
    expect(setup).toEqual({ brief: buildTeamBrief(profile), sdd: false });
    expect(setup.brief).toContain(TEAM_BRIEF);
    expect(setup.brief).not.toContain(SDD_BRIEF);
    expect(setup.brief).not.toContain("Interview first.");
    expect(readTeamBrief(environmentId, projectId, threadA)).toBe(setup.brief);
  });

  it("never reads an SDD preset as a team", () => {
    const sddWithTeamRoles = withMode(profile, "sdd");
    expect(profileIsActive(profile)).toBe(true);
    expect(profileIsActive(sddWithTeamRoles)).toBe(false);
    expect(buildTeamBrief(sddWithTeamRoles)).toBe("");
    expect(readTeamSetup(environmentId, projectId, threadB).sdd).toBe(false);
  });
});

describe("which preset a thread uses", () => {
  const team = profile;
  const sdd = sddPreset("s1", "Spec");
  const both = { ...withProfile(withProfile(EMPTY_TEAMS_STORE, team), sdd) };
  const withProjectDefault = { ...both, projects: { [projectId]: "s1" } };
  const setup = (store: TeamsStore, capsule?: string | null) => {
    save(store);
    return readTeamSetup(environmentId, projectId, threadA, capsule);
  };

  it("is off when nothing chose a preset", () => {
    expect(setup(both)).toEqual({ brief: "", sdd: false });
  });

  it("follows the project default, then a capsule's, then this thread's own choice", () => {
    expect(setup(withProjectDefault).sdd).toBe(true);
    const capsule = setup(withProjectDefault, "p1");
    expect(capsule.sdd).toBe(false);
    expect(capsule.brief).toContain(`Team "Ship"`);
    expect(setup(withActiveProfile(withProjectDefault, threadA, "s1"), "p1").sdd).toBe(true);
    expect(setup(withActiveProfile(withProjectDefault, threadA, "p1"), "s1").sdd).toBe(false);
  });

  it("lets an explicit Off on the thread beat both defaults", () => {
    const off = withActiveProfile(withProjectDefault, threadA, null);
    expect(setup(off, "s1")).toEqual({ brief: "", sdd: false });
    expect(setup(off, "p1")).toEqual({ brief: "", sdd: false });
  });

  it("is off for an unknown or deleted preset instead of falling back", () => {
    expect(setup(withProjectDefault, "missing")).toEqual({ brief: "", sdd: false });
    expect(setup(withoutProfile(withProjectDefault, "s1"))).toEqual({ brief: "", sdd: false });
  });
});

describe("thread orchestration mode", () => {
  const legacySdd = withMode(profile, "sdd");
  const second = withMode(
    createTeamProfile({ id: "s2", name: "Second", firstWorker: worker }),
    "sdd",
  );
  const shared = {
    ...withProfile(withProfile(EMPTY_TEAMS_STORE, legacySdd), second),
    projects: { [projectId]: legacySdd.id },
  };
  const noSetup = { brief: "", sdd: false };

  it("uses the same inherited preset with different modes and leaves the raw preset intact", () => {
    save(withThreadMode(shared, threadA, "team"));
    expect(readTeamSetup(environmentId, projectId, threadA, legacySdd.id)).toEqual({
      brief: buildTeamBrief(profile),
      sdd: false,
    });
    expect(readTeamSetup(environmentId, projectId, threadB).sdd).toBe(true);
    expect(readTeamsStore(environmentId).profiles[0]).toEqual(legacySdd);
    expect(profileIsActive(legacySdd)).toBe(false);
  });

  it("keeps the mode on preset switches and restores the last preset after Off and reload", () => {
    const team = withThreadMode(shared, threadA, "team");
    const switched = withActiveProfile(team, threadA, "s2");
    expect(resolveThreadMode(switched, threadA, second)).toBe("team");
    save(withThreadMode(switched, threadA, "off"));
    expect(readTeamSetup(environmentId, projectId, threadA, legacySdd.id)).toEqual(noSetup);
    expect(readTeamSetup(environmentId, projectId, threadB).sdd).toBe(true);

    const reloaded = readTeamsStore(environmentId);
    expect(resolveThreadMode(reloaded, threadA, second)).toBe("off");
    expect(resolveThreadProfileId(reloaded, projectId, threadA, legacySdd.id)).toBe("s2");
    expect(resolveThreadMode(withActiveProfile(reloaded, threadA, "s2"), threadA, second)).toBe(
      "team",
    );
    save(withThreadMode(reloaded, threadA, "sdd"));
    expect(readTeamSetup(environmentId, projectId, threadA).brief).toContain('SDD "Second"');
  });

  it("resets mode to the selected preset default and can reset the whole thread choice", () => {
    const selected = withActiveProfile(shared, threadA, "s2");
    const off = withThreadMode(withThreadMode(selected, threadA, "team"), threadA, "off");
    const resetMode = withoutThreadMode(off, threadA);
    expect(resolveActiveProfileId(resetMode, projectId, threadA)).toBe("s2");
    expect(resolveThreadMode(resetMode, threadA, second)).toBe("sdd");
    const inherited = withoutThreadOverrides(off, threadA);
    expect(resolveActiveProfileId(inherited, projectId, threadA)).toBe(legacySdd.id);
    expect(resolveThreadMode(inherited, threadA, legacySdd)).toBe("sdd");
  });

  it("honors legacy explicit Off and can re-enable an inherited preset", () => {
    setLocalStorageItem(
      teamsStorageKey(environmentId),
      { profiles: shared.profiles, projects: shared.projects, threads: { [threadA]: null } },
      Schema.Unknown,
    );
    expect(readTeamSetup(environmentId, projectId, threadA, "s2")).toEqual(noSetup);
    save(withThreadMode(readTeamsStore(environmentId), threadA, "sdd"));
    expect(readTeamSetup(environmentId, projectId, threadA, "s2").brief).toContain('SDD "Second"');
  });

  it("clears deleted preset references even while the thread is off", () => {
    const selected = withActiveProfile(withThreadMode(shared, threadA, "team"), threadA, "s2");
    const off = withThreadMode(selected, threadA, "off");
    const deleted = withoutProfile(off, "s2");
    const restoredPreset = withProfile(deleted, second);
    expect(resolveThreadProfileId(restoredPreset, projectId, threadA)).toBeNull();
    expect(resolveActiveProfileId(restoredPreset, projectId, threadA)).toBeNull();
  });

  it("keeps thread choices after changes in 300 other chats and a storage round trip", () => {
    const legacyOff = ThreadId.make("legacy-off");
    const selected = ThreadId.make("selected");
    const teamMode = ThreadId.make("team-mode");
    const sddMode = ThreadId.make("sdd-mode");
    const teamPreset = { ...profile, id: "team-preset" };
    let crowded = withProfile({ ...shared, threads: { [legacyOff]: null } }, teamPreset);
    crowded = withThreadMode(crowded, threadA, "off");
    crowded = withActiveProfile(crowded, selected, second.id);
    crowded = withThreadMode(crowded, teamMode, "team");
    crowded = withThreadMode(withActiveProfile(crowded, sddMode, teamPreset.id), sddMode, "sdd");
    for (let index = 0; index < 300; index++) {
      const thread = ThreadId.make(`updated-${index}`);
      crowded = withThreadMode(withActiveProfile(crowded, thread, second.id), thread, "team");
    }
    save(crowded);

    expect(readTeamSetup(environmentId, projectId, threadB).sdd).toBe(true);
    expect(readTeamSetup(environmentId, projectId, threadA)).toEqual(noSetup);
    expect(readTeamSetup(environmentId, projectId, legacyOff)).toEqual(noSetup);
    expect(readTeamSetup(environmentId, projectId, selected).brief).toContain('SDD "Second"');
    expect(readTeamSetup(environmentId, projectId, teamMode)).toEqual({
      brief: buildTeamBrief(profile),
      sdd: false,
    });
    expect(readTeamSetup(environmentId, projectId, sddMode).sdd).toBe(true);
  });

  it("keeps an explicit mode pick, the preset default included, across presets", () => {
    const teamDefault = { ...profile, id: "team-default" };
    const store = withProfile(shared, teamDefault);
    const picked = withChosenThreadMode(
      withChosenThreadMode(store, threadA, "team"),
      threadA,
      "sdd",
    );
    expect(resolveThreadMode(picked, threadA, legacySdd)).toBe("sdd");
    const switched = withSwitchedProfile(picked, threadA, teamDefault, "sdd");
    expect(resolveActiveProfileId(switched, projectId, threadA)).toBe(teamDefault.id);
    expect(resolveThreadMode(switched, threadA, teamDefault)).toBe("sdd");
    expect(switched.profiles).toEqual(store.profiles);
    const reset = withoutThreadOverrides(switched, threadA);
    expect(resolveThreadMode(reset, threadA, legacySdd)).toBe("sdd");
    expect(resolveActiveProfileId(reset, projectId, threadA)).toBe(legacySdd.id);
  });

  it("keeps the running mode when switching to or creating a preset from a legacy SDD preset", () => {
    expect(resolveThreadMode(shared, threadA, legacySdd)).toBe("sdd");
    const teamDefault = { ...profile, id: "team-default" };
    const switched = withSwitchedProfile(
      withProfile(shared, teamDefault),
      threadA,
      teamDefault,
      "sdd",
    );
    expect(resolveThreadMode(switched, threadA, teamDefault)).toBe("sdd");
    const created = createTeamProfile({ id: "new", name: "New" });
    const withCreated = withSwitchedProfile(withProfile(shared, created), threadA, created, "sdd");
    expect(resolveActiveProfileId(withCreated, projectId, threadA)).toBe("new");
    expect(resolveThreadMode(withCreated, threadA, created)).toBe("sdd");
    expect(created.mode).toBe("team");
    // The same default leaves the chat following its preset.
    const same = withSwitchedProfile(shared, threadA, second, "sdd");
    expect(same.threadOverrides).toEqual([{ threadId: threadA, mode: undefined }]);
  });

  it("keeps explicit Off, legacy null included, when a mode is picked while off", () => {
    const off = withChosenThreadMode(withThreadMode(shared, threadA, "off"), threadA, "team");
    expect(resolveActiveProfileId(off, projectId, threadA)).toBeNull();
    expect(resolveThreadMode(withActiveProfile(off, threadA, "s2"), threadA, second)).toBe("team");
    const legacy = withChosenThreadMode(
      { ...shared, threads: { [threadA]: null } },
      threadA,
      "team",
    );
    expect(threadIsExplicitlyOff(legacy, threadA)).toBe(true);
    expect(resolveActiveProfileId(legacy, projectId, threadA)).toBeNull();
  });

  it("leaves an unconfigured chat inactive and without Off after a mode pick", () => {
    const unconfigured = withProfile(EMPTY_TEAMS_STORE, legacySdd);
    const picked = withChosenThreadMode(unconfigured, threadA, "team");
    expect(threadIsExplicitlyOff(picked, threadA)).toBe(false);
    expect(resolveActiveProfileId(picked, projectId, threadA)).toBeNull();
    const withDefault = { ...picked, projects: { [projectId]: legacySdd.id } };
    expect(resolveActiveProfileId(withDefault, projectId, threadA)).toBe(legacySdd.id);
    expect(resolveThreadMode(withDefault, threadA, legacySdd)).toBe("team");
    expect(resolveActiveProfileId(picked, projectId, threadA, legacySdd.id)).toBe(legacySdd.id);
    expect(picked.profiles).toEqual(unconfigured.profiles);
  });

  it("handles thread IDs that overlap with object prototype keys", () => {
    const thread = ThreadId.make("__proto__");
    expect(resolveThreadMode(shared, thread, legacySdd)).toBe("sdd");
    save(withThreadMode(withActiveProfile(shared, thread, "s2"), thread, "team"));
    expect(resolveActiveProfileId(readTeamsStore(environmentId), projectId, thread)).toBe("s2");
    expect(readTeamSetup(environmentId, projectId, thread)).toEqual({
      brief: buildTeamBrief(withMode(second, "team")),
      sdd: false,
    });
    const reset = withoutThreadOverrides(readTeamsStore(environmentId), thread);
    expect(resolveThreadMode(reset, thread, legacySdd)).toBe("sdd");
  });
});
