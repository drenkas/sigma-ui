import { describe, expect, it } from "vite-plus/test";

import { SDD_PROTOCOL_FILES } from "../protocol";

const text = (key: string): string => {
  const value = SDD_PROTOCOL_FILES[key];
  if (value === undefined) throw new Error(`missing protocol file ${key}`);
  return value.replace(/\s+/g, " ");
};

describe("SDD design stages: ADR gate and SAD §9", () => {
  it("scores every decision on the three criteria and ties 2+ to an Accepted ADR", () => {
    const sad = text("templates/sad.md");
    expect(sad).toContain(
      "| # | Decision | Irreversible | Multi-module | Alternatives | Score | Outcome | Section |",
    );
    expect(sad).toContain("ADR Accepted");
    expect(sad).toContain("Proposed waiver (P<n>)");
    expect(sad).toContain("Waived (W<n>)");
    const adr = text("stages/adr.md");
    expect(adr).toContain("an Accepted ADR is required");
    expect(adr).toContain("**No quota.**");
    expect(adr).not.toMatch(/typical counts/i);
  });

  it("documents the lack of an ADR with a reviewed zero-ADR waiver", () => {
    const adr = text("stages/adr.md");
    expect(adr).toContain("adr-zero");
    expect(adr).toContain("No ADR: <why>");
    expect(adr).toContain("CONCUR");
    expect(adr).toContain("mandatory at every depth, also for a feature with no ADR file");
    expect(adr).toContain("also when nothing scored 2+");
    expect(text("templates/sad.md")).toContain("No ADR: <why>");
  });

  it("proposes waivers for review, then closes §9, and never marks the gates waived", () => {
    const adr = text("stages/adr.md");
    expect(adr).toContain("propose, review, then close");
    expect(adr).toContain("are **never** set to `waived`");
    expect(adr).toContain("Gates `adr` and `sad` → `passed` — never `waived`");
    expect(adr).not.toMatch(/→ `passed` \(or `waived`/);
    expect(adr).toContain("`waivers[]`");
  });

  it("lets sequences, data, contracts and screens proceed on a passed sad and adr", () => {
    for (const key of ["stages/sequences.md", "stages/data-model.md", "stages/contracts.md"]) {
      expect(`${key}:${/`adr` (both )?passed/.test(text(key))}`).toBe(`${key}:true`);
    }
    expect(text("stages/screens.md")).toMatch(/`sad` and `adr` passed/);
    expect(text("stages/sequences.md")).toContain("sanctioned later update");
  });
});

describe("SDD design stages: runtime view vocabulary", () => {
  it("uses one generic participant vocabulary in the SAD seed flow and the sequences stage", () => {
    const sad = text("templates/sad.md");
    expect(sad).toContain("actor U as user");
    expect(sad).toContain("participant S as service");
    expect(sad).toContain("participant D as data-store");
    expect(sad).not.toContain("participant Web");
    expect(sad).not.toContain("Participants are names from §5");
    expect(text("templates/sequence.md")).toContain("Participants: service = <§5 container name>");
    expect(text("stages/sequences.md")).toContain("only one in §6");
    expect(text("stages/design.md")).toContain("generic role vocabulary");
  });
});

describe("SDD discovery stages: depth, outcomes and freshness", () => {
  it("uses quick, standard and full in the idea brief and drops the roadmap outcome", () => {
    const brief = text("templates/idea-brief.md");
    expect(brief).toContain('depth: "<quick | standard | full');
    expect(brief).not.toMatch(/easy|medium|hard/);
    for (const key of ["templates/idea-brief.md", "stages/interview.md"]) {
      expect(`${key}:${/ready-for-roadmap/.test(text(key))}`).toBe(`${key}:false`);
    }
    expect(text("stages/interview.md")).toContain("there is no roadmap outcome");
  });

  it("allows zero open questions and skips clarify when none exist", () => {
    const spec = text("templates/spec.md");
    expect(spec).toContain("None — no open questions.");
    expect(spec).not.toMatch(/2–4 open questions/);
    const specify = text("stages/specify.md");
    expect(specify).toContain("zero is valid");
    expect(specify).not.toMatch(/two to four open questions/);
    expect(text("stages/clarify.md")).toContain("**Skip when the spec's §8 has no open question**");
  });

  it("runs the spec review at every depth and keeps the inline test plan to quick", () => {
    const specify = text("stages/specify.md");
    expect(specify).toContain("at every depth, quick included");
    expect(specify).toContain("Only on `quick` is the test plan inline");
  });

  it("defines one freshness test for the architecture map", () => {
    const discovery = text("stages/discovery.md");
    expect(discovery).toContain("Freshness test");
    expect(discovery).not.toContain("close to HEAD");
    expect(discovery).not.toContain("equals the current short HEAD");
    expect(discovery).toContain("re-point the gate");
    expect(text("templates/architecture-map.md")).toContain("freshness test");
  });
});
