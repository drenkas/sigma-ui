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

  it("carries integration and load evidence in the two Quick plan blocks", () => {
    const inline = text("templates/test-plan.md")
      .split("## AC coverage\n")[1]
      ?.split("## Test data\n")[0];
    expect(inline).toContain("dependency, seed and cleanup");
    expect(inline).toContain("rate, duration, metric and threshold");
    expect(inline).toContain("<!-- N/A: no numeric NFR to load-test. -->");
    const checks = text("stages/test-plan.md").split("## Self-check")[1]?.split("## Evidence")[0];
    expect(checks).toContain("seed and cleanup");
    expect(checks).toContain("inline evidence at Quick depth");
  });

  it("reconciles an interrupted required commit before accepting done or opening review", () => {
    const state = text("state.md").replace(/\s+/g, " ");
    const gate = text("stages/refactor-gate.md").replace(/\s+/g, " ");
    const review = text("stages/review.md").replace(/\s+/g, " ");
    expect(gate).toContain("persist `commitRequired: true` before staging or committing");
    expect(gate).toContain("persist `commitRequired: false`");
    expect(state).toContain("Record one exact candidate without committing again");
    expect(state).toContain("Zero candidates");
    expect(state).toContain(
      "resume at `COMMIT` after revalidating consent, ownership and the gate",
    );
    expect(state).toContain("never auto-retry an uncertain write");
    expect(state).toContain("Conflicting candidates, multiple matches or uncertain Git state");
    expect(state).toContain("keep the requirement pending and stop without staging or committing");
    expect(state).toContain("Settings changes never clear a recorded commit requirement");
    expect(review).toContain("a valid recorded commit for every task that requires one");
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
    expect(green).toContain("`Verification: GREEN`");
    expect(green).toContain("`Verification: NOT GREEN — <failing line>`");
    expect(green).not.toContain("`STATUS: DONE`");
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

  it("uses one deterministic review scope that survives writing the review and changelog", () => {
    const review = text("stages/review.md");
    const scope = review
      .split("## Scope — reviewed scope from the recorded base")[1]
      ?.split("## Brief")[0];
    expect(scope).toContain("git diff <branch.base>");
    expect(scope).toContain("actual gate-evidence paths");
    expect(scope).toContain("Any overlap blocks review and ship");
    expect(scope).toContain(
      "Exclude this feature's `.sdd.json`, `_review/` and `CHANGELOG-entry.md`",
    );
    expect(scope).toContain("`.sigma/sdd/`");
    expect(scope).toContain("sorted by");
    expect(review).toContain("recompute the reviewed-scope fingerprint");
    expect(text("stages/ship.md")).toContain("Recompute it at entry and again");
    expect(text("templates/review.md")).toContain("canonical reviewed-scope hash");
  });

  it("refreshes both Quick citations for a RED correction or review deferral", () => {
    const red = text("stages/red.md").replace(/\s+/g, " ");
    const review = text("stages/review.md").replace(/\s+/g, " ");
    const state = text("state.md").replace(/\s+/g, " ");
    expect(state).toContain("every gate citing the path");
    expect(state).toContain("replace every affected evidence id together");
    expect(red).toContain("same atomic state write (Quick: both `spec` and `test-plan`)");
    expect(review).toContain(
      "every citing gate together, including Quick's `spec` and `test-plan`",
    );
    expect(review).toContain("reviewed scope after any spec deferrals");
  });

  it("accounts for the state file without fingerprinting it or committing bookkeeping alone", () => {
    const gate = text("stages/refactor-gate.md").replace(/\s+/g, " ");
    const git = text("git.md").replace(/\s+/g, " ");
    const state = text("state.md").replace(/\s+/g, " ");
    expect(gate).toContain("Check the lead's external checkpoint for `.sdd.json`");
    expect(gate).toContain("immutable gate-time changed-file and test hashes");
    expect(git).toContain("reset its `commit` to `null`");
    expect(git).toContain("including when a previous task committed the same path");
    expect(git).toContain("never put its own hash in its evidence or maps");
    expect(git).toContain("without attributing a commit or blob to `.sdd.json` itself");
    expect(git).toContain("never make a bookkeeping-only commit");
    expect(state).toContain(
      "before replacing `.sdd.json`, compare its bytes and any staged version",
    );
    expect(state).toContain("latest gate evidence's changed-file and `testFiles` hashes");
  });

  it("passes over a justified skip even if its gate is open", () => {
    const state = text("state.md").replace(/\s+/g, " ");
    expect(state).toContain("while its N/A condition holds, even if its gate is open");
    expect(state).toContain("If the skip no longer applies, set it to `pending`");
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
