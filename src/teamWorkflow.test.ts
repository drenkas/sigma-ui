import { describe, expect, it } from "vite-plus/test";

import { teamWorkflowProfiles, teamWorkflowSteps } from "./teamWorkflow";
import { createTeamProfile, withMode, withRole } from "./teams/teams";

const member = { id: "m1", instanceId: "codex", model: "gpt-5.5", label: "GPT", options: [] };

describe("team workflow", () => {
  it("runs research first and keeps it read-only when the preset adds instructions", () => {
    const profile = withRole(
      createTeamProfile({ id: "p1", name: "Ship", firstWorker: member }),
      "research",
      { enabled: true, members: [member], instructions: " Find retry paths. " },
    );
    const [research, worker] = teamWorkflowSteps(profile);
    expect(research?.name).toBe("research-1");
    expect(research?.instruction).toContain("Do not edit files");
    expect(research?.instruction).toContain("Find retry paths.");
    expect(worker?.name).toBe("workers-1");
  });

  it("offers no workflow for an SDD preset, however it is selected", () => {
    const team = withRole(
      createTeamProfile({ id: "p1", name: "Ship", firstWorker: member }),
      "analyst",
      { enabled: true, members: [member], instructions: "Interview first." },
    );
    const sdd = withMode(team, "sdd");
    const idle = withMode(createTeamProfile({ id: "p2", name: "Spec" }), "sdd");

    expect(teamWorkflowProfiles([sdd, idle, team])).toEqual([team]);
    expect(teamWorkflowProfiles([sdd, idle])).toEqual([]);
    // Switching the selection to an SDD preset cannot produce steps, even with Team roles in it.
    expect(teamWorkflowSteps(sdd)).toEqual([]);
    expect(teamWorkflowSteps(idle)).toEqual([]);
  });

  it("uses the five Team roles only and returns once the preset is a Team again", () => {
    const team = withRole(
      createTeamProfile({ id: "p1", name: "Ship", firstWorker: member }),
      "planner",
      { enabled: true, members: [member], instructions: "Plan." },
    );
    expect(teamWorkflowSteps(team).map((step) => step.name)).toEqual(["workers-1"]);
    expect(teamWorkflowSteps(withMode(team, "sdd"))).toEqual([]);
    expect(teamWorkflowSteps(withMode(withMode(team, "sdd"), "team"))).toEqual(
      teamWorkflowSteps(team),
    );
  });
});
