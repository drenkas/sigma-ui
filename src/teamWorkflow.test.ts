import { describe, expect, it } from "vite-plus/test";

import { teamWorkflowSteps } from "./teamWorkflow";
import { createTeamProfile, withRole } from "./teams/teams";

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
});
