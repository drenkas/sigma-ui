import { describe, expect, it } from "vite-plus/test";

import { SDD_PROTOCOL_FILES } from "./protocol";

const text = (key: string): string => {
  const value = SDD_PROTOCOL_FILES[key];
  if (value === undefined) throw new Error(`missing protocol file ${key}`);
  return value;
};

describe("SDD delivery stages", () => {
  it("keeps the task template to nine sections with no test package of its own", () => {
    const headings = [...text("templates/tasks/task.md").matchAll(/^## (.+)$/gm)].map(
      (match) => match[1],
    );
    expect(headings).toEqual([
      "Place in the sequence",
      "Why (user story)",
      "Inlined context",
      "Data delta",
      "API contract",
      "Acceptance criteria",
      "Checklist",
      "Edge cases",
      "Definition of Done",
    ]);
    expect(text("stages/tasks.md")).toContain("carries **no test package**");
  });

  it("requires a passed adr gate, not a number of ADR files", () => {
    const tasks = text("stages/tasks.md");
    expect(tasks).toContain("passed `adr` gate");
    expect(tasks).toContain("CONCUR");
    expect(tasks).not.toMatch(/≥1 Accepted ADR/);
  });

  it("inlines the test plan only at quick depth", () => {
    const plan = text("stages/test-plan.md");
    expect(plan).toContain("only at `depth: quick`");
    expect(plan).toContain("even for XS and S features");
    expect(plan).not.toContain("Quick (or XS/S)");
    expect(text("templates/test-plan.md")).toContain("Quick depth ONLY");
  });

  it("defines a red strategy per layer and never accepts a fake red", () => {
    const red = text("stages/red.md");
    for (const layer of ["domain, app", "ports", "infra", "ui", "migration", "wiring"]) {
      expect(red).toContain(`| ${layer} |`);
    }
    expect(red).toContain("Never fake it");
    expect(red).toContain("no-red");
    expect(red).toContain("dependency-missing");
  });

  it("has an independent qa verify GREEN while the lead only records", () => {
    const green = text("stages/green.md");
    expect(green).toContain("Independent verification by a fresh qa delegate");
    expect(green).toContain("The lead records.");
    expect(text("stages/red.md")).toContain("acTrace");
    expect(text("commands.md")).toContain("acTrace");
  });

  it("commits only accounted paths against foreignDirty and ownedWrites", () => {
    const gate = text("stages/refactor-gate.md");
    for (const token of [
      "ownedWrites",
      "foreignDirty",
      "never commit it partially",
      "actual changed files",
    ]) {
      expect(`${token}:${gate.includes(token)}`).toBe(`${token}:true`);
    }
    expect(gate).not.toContain("clean at baseline");
    expect(text("stages/red.md")).toContain("Writer baseline and delta");
  });

  it("reviews the whole diff from the recorded branch.base and never ships without it", () => {
    const review = text("stages/review.md");
    expect(review).toContain("git diff <branch.base>");
    expect(review).toContain("untracked");
    expect(review).not.toContain("git merge-base");
    expect(review).toContain("cannot dismiss, defer or accept a stage-1 finding");
    const ship = text("stages/ship.md");
    expect(ship).toContain("The user cannot waive");
    expect(ship).not.toMatch(/accept shipping without it/);
    expect(text("templates/review.md")).toContain("diff_fingerprint");
  });

  it("aligns the state template with the ledger and role shapes", () => {
    const state = JSON.parse(text("templates/sdd-state.json")) as {
      version: number;
      settings: { autoCommit: boolean };
      branch: Record<string, unknown>;
      foreignDirty: unknown;
      ownedWrites: unknown;
      roles: Record<string, unknown>;
    };
    expect(state.version).toBe(1);
    expect(state.settings.autoCommit).toBe(true);
    expect(Object.keys(state.branch)).toEqual(["name", "base", "consent"]);
    expect(state.branch.base).toBeNull();
    expect(state.branch.consent).toBeNull();
    expect(state.foreignDirty).toEqual({});
    expect(state.ownedWrites).toEqual({});
    for (const role of Object.values(state.roles)) expect(role).toEqual([]);
  });
});
