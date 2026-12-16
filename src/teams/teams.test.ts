import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import { setLocalStorageItem } from "~/hooks/useLocalStorage";

import {
  buildTeamBrief,
  createTeamProfile,
  EMPTY_ROLE,
  EMPTY_TEAMS_STORE,
  readTeamBrief,
  readTeamsStore,
  resolveActiveProfileId,
  TeamsStoreSchema,
  teamsStorageKey,
  withActiveProfile,
  withoutProfile,
  withProfile,
  withRole,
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
