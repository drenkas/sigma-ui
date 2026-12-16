import { describe, expect, it } from "vite-plus/test";

import type { TeamRole } from "../teams/teams";
import {
  buildSddBrief,
  DEFAULT_SDD_SETTINGS,
  SDD_CONTEXT_REMINDER,
  SDD_ROLE_IDS,
  type SddProfile,
} from "./profile";
import {
  SDD_GATE_IDS,
  SDD_ENTRY_FILE,
  SDD_PROTOCOL_FILES,
  SDD_STAGE_IDS,
  SDD_STATE_VERSION,
  sddStatePath,
} from "./protocol";

const MAX_BYTES = 20 * 1024;
const files = SDD_PROTOCOL_FILES;
const keys = Object.keys(files);
const stageKeys = keys.filter((key) => key.startsWith("stages/"));
const templateKeys = keys.filter((key) => key.startsWith("templates/"));
const text = (key: string): string => {
  const value = files[key];
  if (value === undefined) throw new Error(`missing protocol file ${key}`);
  return value;
};
const byteLength = (value: string): number => new TextEncoder().encode(value).length;

describe("SDD protocol bundle", () => {
  it("is versioned and names its entry file and state path", () => {
    expect(SDD_STATE_VERSION).toBe(1);
    expect(keys).toContain(SDD_ENTRY_FILE);
    expect(sddStatePath("checkout")).toBe("docs/features/checkout/.sdd.json");
  });

  it("satisfies the installer's file name rules", () => {
    const segment = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
    expect(keys.length).toBeLessThanOrEqual(200);
    const folded = new Set<string>();
    for (const key of keys) {
      expect(key.length).toBeLessThanOrEqual(200);
      for (const part of key.split("/")) {
        expect(`${key}:${segment.test(part) && !part.endsWith(".")}`).toBe(`${key}:true`);
      }
      expect(key.toLowerCase()).not.toBe("manifest.json");
      expect(folded.has(key.toLowerCase())).toBe(false);
      folded.add(key.toLowerCase());
      expect(text(key).includes("\0")).toBe(false);
      expect(text(key).startsWith("﻿")).toBe(false);
    }
    for (const key of keys) {
      expect(`${key}:${folded.has(key.toLowerCase() + "/x")}`).toBe(`${key}:false`);
    }
  });

  it("is frozen and only holds strings", () => {
    expect(Object.isFrozen(files)).toBe(true);
    for (const key of keys) {
      expect(typeof files[key]).toBe("string");
      expect(text(key).trim().length).toBeGreaterThan(50);
    }
  });

  it("uses relative keys with no root prefix", () => {
    for (const key of keys) {
      expect(key.startsWith("/")).toBe(false);
      expect(key.startsWith(".")).toBe(false);
      expect(key.includes("..")).toBe(false);
      expect(key.includes("\\")).toBe(false);
      expect(key.startsWith(".sigma")).toBe(false);
      expect(key.startsWith("sdd/")).toBe(false);
    }
  });

  it("contains every required file", () => {
    const required = [
      "core.md",
      "depth.md",
      "roles.md",
      "state.md",
      "git.md",
      "dialogue.md",
      "self-check.md",
      "commands.md",
      "NOTICE.md",
      "stages/discovery.md",
      "stages/interview.md",
      "stages/specify.md",
      "stages/clarify.md",
      "stages/ux.md",
      "stages/design.md",
      "stages/adr.md",
      "stages/sequences.md",
      "stages/data-model.md",
      "stages/contracts.md",
      "stages/screens.md",
      "stages/tasks.md",
      "stages/test-plan.md",
      "stages/red.md",
      "stages/green.md",
      "stages/refactor-gate.md",
      "stages/review.md",
      "stages/ship.md",
      "templates/spec.md",
      "templates/sad.md",
      "templates/adr.md",
      "templates/tasks.json",
      "templates/test-plan.md",
      "templates/review.md",
      "templates/sdd-state.json",
      "templates/tasks/task.md",
      "templates/tasks/tracker.md",
      "templates/tasks/_epic.md",
    ];
    for (const key of required) expect(keys).toContain(key);
  });

  it("keeps every instruction file within 20 KB", () => {
    for (const key of keys) {
      expect(byteLength(text(key))).toBeLessThanOrEqual(MAX_BYTES);
    }
  });

  it("is substantive: stage files are real instructions, not stubs", () => {
    for (const key of stageKeys) {
      expect(byteLength(text(key))).toBeGreaterThan(1500);
    }
    expect(byteLength(text("core.md"))).toBeGreaterThan(4000);
  });

  it("never leaks backtick stand-ins, interpolations or host-specific tooling", () => {
    const forbidden = [
      "¦",
      "${",
      "/sdd:",
      "AskUserQuestion",
      ".claude/",
      "sdd.local.md",
      "TeamCreate",
      "subagent_type",
      "CLAUDE.md",
      "Co-Authored-By",
    ];
    for (const key of keys) {
      for (const token of forbidden) {
        expect(`${key}:${text(key).includes(token)}`).toBe(`${key}:false`);
      }
    }
  });

  it("carries the upstream MIT notice", () => {
    const notice = text("NOTICE.md");
    expect(notice).toContain("MIT License");
    expect(notice).toContain("Kyrylo Genkov");
    expect(notice).toContain("genkovich/sdd");
    expect(notice).toContain("b7e1e6e");
    expect(notice).toContain("Permission is hereby granted, free of charge");
    expect(notice).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
    expect(text("core.md")).toContain("NOTICE.md");
  });
});

describe("SDD routing and stage files", () => {
  it("lists every stage id and gate id in the declared route", () => {
    expect(SDD_STAGE_IDS).toEqual([
      "discovery",
      "interview",
      "specify",
      "clarify",
      "ux",
      "design",
      "adr",
      "sequences",
      "data",
      "contracts",
      "screens",
      "tasks",
      "test-plan",
      "red",
      "green",
      "gate",
      "review",
      "ship",
    ]);
    expect(SDD_GATE_IDS).toContain("sad");
    expect(SDD_GATE_IDS).toContain("adr");
  });

  it("core.md routes the lead to every stage file in order", () => {
    const core = text("core.md");
    let last = -1;
    for (const key of [
      "stages/discovery.md",
      "stages/interview.md",
      "stages/specify.md",
      "stages/clarify.md",
      "stages/ux.md",
      "stages/design.md",
      "stages/adr.md",
      "stages/sequences.md",
      "stages/data-model.md",
      "stages/contracts.md",
      "stages/screens.md",
      "stages/tasks.md",
      "stages/test-plan.md",
      "stages/red.md",
      "stages/green.md",
      "stages/refactor-gate.md",
      "stages/review.md",
      "stages/ship.md",
    ]) {
      const at = core.indexOf(key);
      expect(`${key}:${at > last}`).toBe(`${key}:true`);
      last = at;
    }
    for (const key of [
      "state.md",
      "depth.md",
      "roles.md",
      "git.md",
      "dialogue.md",
      "self-check.md",
    ]) {
      expect(core).toContain(key);
    }
    expect(core.toLowerCase()).toContain("lead");
    expect(core.toLowerCase()).toContain("explicit");
  });

  it("gives every stage file exits, self-checks, evidence, commit rules and links", () => {
    for (const key of stageKeys) {
      const body = text(key);
      for (const heading of ["Exit", "Self-check", "Evidence and gate", "Commit", "Links"]) {
        const present = new RegExp(`^## ${heading}`, "m").test(body);
        expect(`${key} ${heading}:${present}`).toBe(`${key} ${heading}:true`);
      }
    }
  });

  it("resolves every relative markdown link in non-template files to a bundled file", () => {
    const linkPattern = /\]\(([^)\s]+)\)/g;
    for (const key of keys) {
      if (templateKeys.includes(key)) continue;
      const dir = key.includes("/") ? key.slice(0, key.lastIndexOf("/")) : "";
      for (const match of text(key).matchAll(linkPattern)) {
        const raw = match[1] ?? "";
        if (/^[a-z]+:/i.test(raw) || raw.startsWith("#") || raw.endsWith("/")) continue;
        const target = raw.split("#")[0] ?? "";
        const parts: string[] = dir ? dir.split("/") : [];
        for (const part of target.split("/")) {
          if (part === "" || part === ".") continue;
          if (part === "..") parts.pop();
          else parts.push(part);
        }
        const resolved = parts.join("/");
        expect(`${key} -> ${raw}:${resolved in files}`).toBe(`${key} -> ${raw}:true`);
      }
    }
  });

  it("links every stage that needs a template to a bundled template", () => {
    const pairs: ReadonlyArray<readonly [string, string]> = [
      ["stages/discovery.md", "templates/architecture-map.md"],
      ["stages/interview.md", "templates/idea-brief.md"],
      ["stages/specify.md", "templates/spec.md"],
      ["stages/ux.md", "templates/ux-flows.md"],
      ["stages/design.md", "templates/sad.md"],
      ["stages/adr.md", "templates/adr.md"],
      ["stages/sequences.md", "templates/sequence.md"],
      ["stages/data-model.md", "templates/data-model.md"],
      ["stages/contracts.md", "templates/openapi.yaml"],
      ["stages/screens.md", "templates/screens.md"],
      ["stages/tasks.md", "templates/tasks.json"],
      ["stages/test-plan.md", "templates/test-plan.md"],
      ["stages/review.md", "templates/review.md"],
      ["stages/ship.md", "templates/changelog.md"],
    ];
    for (const [stage, template] of pairs) {
      expect(`${stage}:${text(stage).includes(template)}`).toBe(`${stage}:true`);
      expect(keys).toContain(template);
    }
  });

  it("requires the interview to be a dialogue between the lead and the user", () => {
    const interview = text("stages/interview.md").toLowerCase();
    expect(interview).toContain("lead");
    expect(interview).toContain("user");
    expect(interview).toContain("delegate");
  });
});

describe("SDD design stages", () => {
  it("requires Arc42 with all 12 numbered sections and C4 in the SAD template", () => {
    const sad = text("templates/sad.md");
    for (let index = 1; index <= 12; index += 1) {
      expect(`${index}:${new RegExp(`^## ${index}\\. `, "m").test(sad)}`).toBe(`${index}:true`);
    }
    expect(sad).toContain("C4Context");
    expect(sad).toContain("C4Container");
    const design = text("stages/design.md");
    expect(design).toContain("12");
    expect(design).toContain("C4");
    expect(design).toContain("Arc42");
  });

  it("states the ADR 2-of-3 rule and the waiver path", () => {
    const adr = text("stages/adr.md");
    expect(adr).toMatch(/irreversible/i);
    expect(adr).toMatch(/multi-module/i);
    expect(adr).toMatch(/alternatives/i);
    expect(adr).toMatch(/2 of 3|two of three|2-of-3/i);
    expect(adr.toLowerCase()).toContain("waiver");
    expect(adr).toContain("§9");
    expect(adr.toLowerCase()).toContain("reviewer");
    expect(text("templates/sad.md")).toContain("waiver");
  });

  it("covers sequences, data, contracts and screens as applicable stages", () => {
    const depth = text("depth.md");
    for (const key of [
      "stages/sequences.md",
      "stages/data-model.md",
      "stages/contracts.md",
      "stages/screens.md",
    ]) {
      expect(`${key}:${/skip|n\/a/i.test(text(key))}`).toBe(`${key}:true`);
    }
    for (const stage of ["sequences", "data", "contracts", "screens"]) {
      expect(`${stage}:${depth.includes(`| ${stage} |`)}`).toBe(`${stage}:true`);
    }
    expect(depth).toContain("N/A");
  });
});

describe("SDD task and test stages", () => {
  it("keeps the exact original tasks.json schema", () => {
    const parsed = JSON.parse(text("templates/tasks.json")) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(["slug", "tasks"]);
    const tasks = parsed.tasks as Array<Record<string, unknown>>;
    expect(tasks.length).toBeGreaterThan(0);
    for (const task of tasks) {
      expect(Object.keys(task)).toEqual([
        "id",
        "title",
        "layer",
        "deps",
        "acs",
        "dod",
        "files_hint",
        "file",
        "status",
      ]);
    }
    const stage = text("stages/tasks.md");
    for (const layer of [
      "migration",
      "domain",
      "infra",
      "app",
      "ports",
      "ui",
      "tests",
      "wiring",
      "docs",
    ]) {
      expect(stage).toContain(layer);
    }
    for (const status of ["todo", "in_progress", "blocked", "review", "done"]) {
      expect(stage).toContain(status);
    }
  });

  it("ships linked task documents and a tracker", () => {
    expect(text("templates/tasks/task.md")).toContain("## Acceptance criteria");
    expect(text("templates/tasks/tracker.md")).toContain("| # | Task |");
    expect(text("stages/tasks.md")).toContain("tracker");
  });

  it("test plan maps ACs to test packages", () => {
    const plan = text("templates/test-plan.md");
    expect(plan).toContain("Test package");
    expect(plan).toContain("## AC coverage");
    expect(text("stages/test-plan.md").toLowerCase()).toContain("test package");
    expect(text("commands.md").toLowerCase()).toContain("test package");
  });

  it("requires independent RED QA before GREEN workers", () => {
    const red = text("stages/red.md").toLowerCase();
    expect(red).toContain("independent");
    expect(red).toContain("qa");
    expect(red).toContain("fail");
    const green = text("stages/green.md").toLowerCase();
    expect(green).toContain("red");
    expect(green).toContain("frozen");
    expect(green).toContain("other than the red author");
    expect(text("core.md")).toContain("TDD");
  });

  it("requires a fresh review that traces AC to test to commit", () => {
    const review = text("stages/review.md").toLowerCase();
    expect(review).toContain("fresh");
    expect(review).toContain("read-only");
    expect(review).toContain("commit");
    expect(review).toContain("test");
    expect(text("templates/review.md")).toContain("AC trace");
  });

  it("ships only on explicit request", () => {
    const ship = text("stages/ship.md").toLowerCase();
    expect(ship).toContain("explicit");
    expect(ship).toContain("push");
  });
});

describe("SDD settings, roles and state", () => {
  it("documents depth, artifact language and autoCommit and never drops the floors", () => {
    const core = text("core.md");
    for (const token of ["depth", "quick", "standard", "full", "artifactLanguage", "autoCommit"]) {
      expect(`${token}:${core.includes(token)}`).toBe(`${token}:true`);
    }
    const depth = text("depth.md").toLowerCase();
    for (const floor of ["sad", "review", "red"]) expect(depth).toContain(floor);
    expect(depth).toContain("never");
    expect(text("core.md")).toContain("TDD");
  });

  it("defines roles, read-only reviewers and a lead that records", () => {
    const roles = text("roles.md");
    for (const role of SDD_ROLE_IDS) expect(`${role}:${roles.includes(role)}`).toBe(`${role}:true`);
    expect(roles.toLowerCase()).toContain("read-only");
    expect(roles.toLowerCase()).toContain("one writer at a time");
    expect(roles.toLowerCase()).toContain("data");
    expect(roles.toLowerCase()).toContain("model");
  });

  it("state template is valid version 1 JSON covering every stage and gate", () => {
    const state = JSON.parse(text("templates/sdd-state.json")) as {
      version: number;
      stages: Record<string, unknown>;
      gates: Record<string, unknown>;
      evidence: unknown[];
      waivers: unknown[];
      branch: { consent: unknown };
      settings: Record<string, unknown>;
      commands: Record<string, unknown>;
    };
    expect(state.version).toBe(SDD_STATE_VERSION);
    expect(Object.keys(state.stages)).toEqual([...SDD_STAGE_IDS]);
    expect(Object.keys(state.gates)).toEqual([...SDD_GATE_IDS]);
    expect(state.evidence).toEqual([]);
    expect(state.waivers).toEqual([]);
    expect(state.branch.consent).toBeNull();
    expect(state.settings).toEqual({ ...DEFAULT_SDD_SETTINGS });
    expect(Object.keys(state.commands)).toEqual(["unit", "integration", "lint", "vet", "build"]);
  });

  it("state.md covers the lead as sole writer, resume and invalidation", () => {
    const state = text("state.md");
    expect(state).toContain("docs/features/<slug>/.sdd.json");
    expect(state.toLowerCase()).toContain("sole writer");
    expect(state.toLowerCase()).toContain("resume");
    expect(state.toLowerCase()).toContain("stale");
    expect(state).toContain("hash");
    expect(state.toLowerCase()).toContain("waiver");
    expect(state.toLowerCase()).toContain("consent");
  });
});

describe("SDD git policy", () => {
  const git = (): string => text("git.md");

  it("commits only when enabled, with consent per feature and branch", () => {
    expect(git()).toContain("autoCommit");
    expect(git().toLowerCase()).toContain("consent");
    expect(git().toLowerCase()).toContain("feature");
    expect(git().toLowerCase()).toContain("branch");
    expect(git()).toContain("SDD-Task:");
    expect(git()).toContain("SDD-AC:");
    expect(git()).toContain("git add -- ");
  });

  it("forbids destructive Git actions and unrequested publishing", () => {
    const body = git();
    for (const token of [
      "git add -A",
      "reset",
      "clean",
      "stash",
      "rebase",
      "push",
      "--no-verify",
    ]) {
      expect(`${token}:${body.includes(token)}`).toBe(`${token}:true`);
    }
    expect(body.toLowerCase()).toContain("never");
    expect(body.toLowerCase()).toContain("explicit");
  });

  it("makes the lead the only committer", () => {
    expect(git().toLowerCase()).toContain("lead only");
    expect(text("roles.md")).toMatch(/git commands that change anything/);
    expect(text("git.md").toLowerCase()).toContain("delegates never");
  });
});

describe("SDD cross-file consistency", () => {
  const stageGuide = (stage: string): string =>
    `stages/${stage === "data" ? "data-model" : stage === "gate" ? "refactor-gate" : stage}.md`;
  const off: TeamRole = { enabled: false, members: [], instructions: "" };
  const profile: SddProfile = {
    name: "Spec flow",
    roles: Object.fromEntries(SDD_ROLE_IDS.map((roleId) => [roleId, off])) as SddProfile["roles"],
    sdd: DEFAULT_SDD_SETTINGS,
  };
  const brief = buildSddBrief(profile);
  const jsonBlocks = (key: string): string[] =>
    [...text(key).matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
  const flat = (key: string): string => text(key).replace(/\s+/g, " ");
  const taskEntry = (): Record<string, unknown> => {
    const source = jsonBlocks("state.md")[2] ?? "";
    const parsed = JSON.parse(`{${source}}`) as Record<string, Record<string, unknown>>;
    return parsed.T3 ?? {};
  };
  const section = (key: string, heading: string): string => {
    const body = text(key);
    const start = body.indexOf(`\n## ${heading}`);
    expect(`${key} ${heading}:${start > -1}`).toBe(`${key} ${heading}:true`);
    const next = body.indexOf("\n## ", start + 1);
    return body.slice(start, next === -1 ? undefined : next);
  };

  it("maps every stage id to its guide, with data and gate under their own names", () => {
    expect(stageGuide("data")).toBe("stages/data-model.md");
    expect(stageGuide("gate")).toBe("stages/refactor-gate.md");
    expect(new Set(SDD_STAGE_IDS.map(stageGuide))).toEqual(new Set(stageKeys));
    for (const stage of SDD_STAGE_IDS) {
      expect(`${stage}:${text("core.md").includes(`(${stageGuide(stage)})`)}`).toBe(
        `${stage}:true`,
      );
    }
    for (const source of [SDD_CONTEXT_REMINDER, brief]) {
      expect(source).toContain("data-model.md");
      expect(source).toContain("refactor-gate.md");
    }
  });

  it("only ever sets a gate to a status the vocabulary defines", () => {
    const statuses = new Set(["open", "passed", "failed", "waived", "stale"]);
    const pattern = /Gates? `([a-z-]+)`(?: and `([a-z-]+)`)? →\s+`([a-z]+)`/g;
    let seen = 0;
    for (const key of keys) {
      for (const match of text(key).matchAll(pattern)) {
        seen += 1;
        for (const id of [match[1], match[2]]) {
          if (id !== undefined)
            expect(`${key} ${id}:${SDD_GATE_IDS.includes(id)}`).toBe(`${key} ${id}:true`);
        }
        expect(`${key} ${match[3]}:${statuses.has(match[3] ?? "")}`).toBe(
          `${key} ${match[3]}:true`,
        );
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it("keeps state.md examples, the state template and the role list in step", () => {
    const [shapeSource = "", evidenceSource = "", taskSource = ""] = jsonBlocks("state.md");
    const shape = JSON.parse(shapeSource) as Record<string, Record<string, unknown>>;
    const template = JSON.parse(text("templates/sdd-state.json")) as Record<
      string,
      Record<string, unknown>
    >;
    expect(Object.keys(template).sort()).toEqual(Object.keys(shape).sort());
    expect(Object.keys(template.branch ?? {})).toEqual(["name", "base", "consent"]);
    expect(Object.keys(shape.branch ?? {})).toEqual(["name", "base", "consent"]);
    for (const ledger of ["foreignDirty", "ownedWrites"]) {
      expect(`${ledger}:${JSON.stringify(template[ledger])}`).toBe(`${ledger}:{}`);
      expect(`${ledger}:${JSON.stringify(shape[ledger])}`).toBe(`${ledger}:{}`);
    }
    expect(Object.keys(template.roles ?? {})).toEqual([...SDD_ROLE_IDS]);
    expect(Object.keys(shape.roles ?? {})).toEqual([...SDD_ROLE_IDS]);
    for (const roleId of SDD_ROLE_IDS) expect(template.roles?.[roleId]).toEqual([]);

    const evidence = JSON.parse(evidenceSource) as Record<string, unknown>;
    expect(Object.keys(evidence)).toContain("supersedes");

    const task = JSON.parse(`{${taskSource}}`) as Record<string, Record<string, unknown>>;
    const entry = task.T3 ?? {};
    expect(Object.keys(entry)).toEqual([
      "step",
      "red",
      "green",
      "gate",
      "testPackages",
      "testFiles",
      "commitRequired",
      "commit",
      "blockedReason",
    ]);
    const red = entry.red as { state: string; evidence: string[] };
    const gate = entry.gate as { state: string; evidence: string[] };
    expect(["pending", "accepted", "stale"]).toContain(red.state);
    expect(["pending", "passed", "failed", "stale"]).toContain(gate.state);
    expect(Array.isArray(gate.evidence)).toBe(true);
  });

  it("uses one base, ledger, role and task-entry vocabulary in state, template and guides", () => {
    const entry = taskEntry();
    const phases = new Set(Object.keys(entry));
    for (const key of keys) {
      for (const match of text(key).matchAll(/tasks\.<id>\.([A-Za-z]+)/g)) {
        const phase = match[1] ?? "";
        expect(`${key} ${phase}:${phases.has(phase)}`).toBe(`${key} ${phase}:true`);
      }
    }
    for (const phase of ["red", "green", "gate"]) {
      expect(Object.keys((entry[phase] ?? {}) as Record<string, unknown>)).toEqual([
        "state",
        "evidence",
      ]);
    }
    expect(flat("state.md")).toContain("or `null` before the task starts");
    expect(flat("state.md")).toContain("`red`, `green` and `gate` `pending` with empty `evidence`");
    expect(flat("stages/tasks.md")).toContain("`step` `null`");
    expect(text("templates/tasks/tracker.md")).toContain("`—` before the task starts");

    const base = section("state.md", "Branch, base and consent");
    expect(base).toContain("tasks and review then");
    expect(flat("stages/tasks.md")).toContain("A `null` base");
    expect(flat("stages/review.md")).toContain("No recorded base → stop and ask");
    const template = JSON.parse(text("templates/sdd-state.json")) as { branch: { base: unknown } };
    expect(template.branch.base).toBeNull();
    const [shapeSource = ""] = jsonBlocks("state.md");
    const shape = JSON.parse(shapeSource) as { branch: { base: string } };
    expect(shape.branch.base).toBe("<40-hex sha>");

    const ownership = section("git.md", "Ownership: foreign dirt, owned writes, deltas");
    for (const field of ["state", "fingerprint", "writer", "stage", "tasks", "at", "commit"]) {
      expect(`${field}:${ownership.includes(`"${field}"`)}`).toBe(`${field}:true`);
    }
    expect(flat("state.md")).toContain("an array of targets");
    expect(flat("roles.md")).toContain("**array of targets**");
  });

  it("names only evidence kinds that state.md defines", () => {
    const kinds = ["document", "test-run", "command", "review", "user-decision", "commit"];
    const [, evidenceSource = ""] = jsonBlocks("state.md");
    expect(kinds).toContain((JSON.parse(evidenceSource) as { kind: string }).kind);
    for (const kind of kinds) expect(text("state.md")).toContain(`\`${kind}\``);
    for (const key of keys) {
      for (const match of text(key).matchAll(/`([a-z-]+)` evidence/g)) {
        const word = match[1] ?? "";
        const known = [...kinds, "gate", "red", "green"].includes(word);
        expect(`${key} ${word}:${known}`).toBe(`${key} ${word}:true`);
      }
    }
    expect(flat("state.md")).toContain("`null` for task-phase evidence");
    expect(flat("state.md")).toContain("`tasks.<id>.<phase>.evidence`");
  });

  it("keeps the SAD and ADR gates passed under every waiver and waives only the two ADR rules", () => {
    for (const key of keys) {
      const body = flat(key);
      for (const match of body.matchAll(/`waived`/g)) {
        const at = match.index ?? 0;
        const around = body.slice(Math.max(0, at - 100), at + 100);
        if (/`(?:sad|adr)`/.test(around)) {
          expect(`${key}:${around}:${around.includes("never")}`).toBe(`${key}:${around}:true`);
        }
      }
    }
    const waivers = flat("state.md").slice(flat("state.md").indexOf("## Waivers"));
    for (const rule of ["adr-2-of-3", "adr-zero"]) expect(waivers).toContain(rule);
    expect(waivers).toContain("never changes a gate's status");
    expect(waivers).toContain("`adr-zero` is required for every feature with no ADR file");
    expect(waivers).toContain("including one where no decision scored 2 of 3");
    expect(flat("stages/tasks.md")).toContain("`sad` and `adr` are never `waived`");
  });

  it("requires a reviewed adr-zero waiver for every feature with no ADR file", () => {
    const quota = flat("depth.md").slice(flat("depth.md").indexOf("## ADR count has no quota"));
    expect(quota).toContain("only with an `adr-zero` waiver, even when no decision scored 2 of 3");
    expect(quota).toContain("reviewer's written `CONCUR` or an explicit user waiver");
    const adr = flat("stages/adr.md");
    expect(adr).toContain("It is **always** a reviewed waiver, also when nothing scored 2+");
    expect(adr).toContain("reviewer's `CONCUR` or the user's explicit words");
    expect(adr).toContain("No ADR (proposed P<n>): <why>");
    expect(adr).toContain("a feature with no ADR file and no proposed `adr-zero`");
    expect(adr).toContain("mandatory at every depth, also for a feature with no ADR file");
    expect(adr).not.toContain("zero ADRs and zero waivers");
    expect(flat("templates/sad.md")).toContain("required even when no decision scored 2+");
    expect(flat("stages/tasks.md")).toContain("even when no decision scored 2 of 3");
    expect(brief).toContain("zero accepted needs an adr-zero waiver");
    expect(brief).toContain("even when no decision scored 2 of 3");
  });

  it("keeps the inline test plan to quick and writes its spec evidence in one state write", () => {
    const plan = flat("stages/test-plan.md");
    expect(plan).toContain("**Inline plan (quick only).**");
    expect(plan).toContain("it is **one** `.sdd.json` write");
    expect(plan).toContain("§4 stories and §5 ACs byte-identical");
    expect(plan).toContain("supersedes the old `spec` one");
    expect(plan).toContain("the `test-plan` gate's own `document` entry with the same hash");
    expect(flat("stages/specify.md")).toContain("Only on `quick` is the test plan inline");
    expect(flat("stages/specify.md")).toContain("never write into the spec");
    const edits = section("state.md", "Evidence");
    expect(edits).toContain(
      "| inline `## Test plan` (quick only) | qa | new section of `spec.md` | spec, test-plan |",
    );
    expect(flat("state.md")).toContain("Never write the spec and refresh the evidence afterwards");
  });

  it("records role targets as providerInstanceId, model and options arrays", () => {
    for (const key of keys) {
      expect(`${key}:${/"provider"\s*:|"effort"\s*:/.test(text(key))}`).toBe(`${key}:false`);
    }
    const state = text("state.md");
    for (const token of ["providerInstanceId", "model", "options"]) expect(state).toContain(token);
    expect(text("roles.md")).toContain("providerInstanceId");
  });

  it("treats autoCommit as possible but never as permission, per feature and branch", () => {
    expect(DEFAULT_SDD_SETTINGS.autoCommit).toBe(true);
    expect(brief).toContain("once per feature and branch for explicit permission to commit");
    expect(SDD_CONTEXT_REMINDER).toContain("permission for this feature and branch");
    for (const key of ["git.md", "state.md"]) expect(text(key)).toContain("branch.consent");
    expect(text("core.md")).toContain("explicit permission for this feature and branch");
    expect(section("state.md", "Settings")).toContain("branch.consent");
  });

  it("records changed settings and reassesses scope in the file and in the brief", () => {
    expect(brief).toMatch(/record the change and reassess scope/);
    expect(SDD_CONTEXT_REMINDER).toContain("record the change");
    expect(section("state.md", "Settings")).toMatch(/Reassess scope/);
    expect(text("core.md")).toContain("§Settings");
  });

  it("keeps the lead away from production code and tests but lets it write the assigned records", () => {
    for (const source of [text("core.md"), text("roles.md"), brief]) {
      expect(source).toMatch(/no production code and no tests/);
    }
    const writes = section("roles.md", "The lead's writes");
    for (const path of [
      ".sdd.json",
      "idea-brief.md",
      "_review/",
      "_audit/",
      "_drift/",
      "api-sync-report.md",
      "CHANGELOG-entry.md",
    ]) {
      expect(`${path}:${writes.includes(path)}`).toBe(`${path}:true`);
    }
    expect(text("stages/interview.md")).toContain("idea-brief.md");
    expect(text("stages/data-model.md")).toContain("_audit/");
    expect(text("stages/data-model.md")).toContain("_drift/");
    expect(text("stages/contracts.md")).toContain("api-sync-report.md");
    expect(text("stages/review.md")).toContain("_review/");
    expect(text("stages/ship.md")).toContain("CHANGELOG-entry.md");
  });

  it("uses one ownership vocabulary across core, roles, state and git", () => {
    for (const key of ["core.md", "state.md", "git.md"]) {
      for (const token of ["foreignDirty", "ownedWrites"]) {
        expect(`${key} ${token}:${text(key).includes(token)}`).toBe(`${key} ${token}:true`);
      }
    }
    for (const key of ["core.md", "state.md"]) expect(text(key)).toContain("branch.base");
    expect(text("git.md")).toContain("fingerprint");
    expect(text("git.md")).toContain("-uall");
    expect(text("roles.md")).toContain("§Ownership");
    expect(text("state.md")).toMatch(/written \*\*once\*\*/);
  });

  it("applies the depth matrix as one rule set", () => {
    const depth = text("depth.md");
    const row = (label: string): string[] => {
      const line = depth.split("\n").find((entry) => entry.startsWith(`| ${label} |`));
      expect(`${label}:${line !== undefined}`).toBe(`${label}:true`);
      return (line ?? "")
        .split("|")
        .slice(2, 5)
        .map((cell) => cell.trim());
    };
    const reviews = row("Document reviews");
    for (const cell of reviews) expect(cell.startsWith("spec, SAD, tasks")).toBe(true);
    const plan = row("Test plan");
    expect(plan[0]).toContain("inline");
    expect(plan[1]).not.toContain("inline");
    expect(plan[2]).not.toContain("inline");
    for (const cell of row("ADRs")) expect(cell).not.toMatch(/\d\s*[–-]\s*\d/);
    expect(depth).not.toContain("ADR count (typical)");
    expect(row("Optional stages (clarify, ux, sequences, data, contracts, screens)")[2]).toContain(
      "applicable",
    );
    expect(depth).toContain("CONCUR");
    expect(text("stages/test-plan.md")).not.toMatch(/XS\/S/);
  });

  it("makes the report lines the roles table, the stage guides and the brief all quote", () => {
    const roles = text("roles.md");
    for (const line of ["Classification: GOOD red", "Status: GREEN", "Verification: GREEN"]) {
      expect(`${line}:${roles.includes(line)}`).toBe(`${line}:true`);
    }
    expect(text("stages/red.md")).toContain("Classification: GOOD red");
    expect(text("stages/green.md")).toContain("Status: GREEN");
    expect(brief).toContain("Classification: GOOD red");
    expect(brief).toContain("Status: GREEN");
  });

  it("resumes pending stages and per-task state without inventing gate statuses", () => {
    const resume = section("state.md", "Resume");
    expect(resume).toMatch(/\*\*Continue\*\*[\s\S]*`pending`/);
    expect(resume).toMatch(/Never send the task back\s+to RED/);
    expect(resume).toContain("superseding gate evidence");
    expect(resume).toContain("A gate is never set to `review`");
    expect(text("state.md")).toContain("## Task state");
    expect(text("core.md")).toContain("§Task state");
  });

  it("resumes GREEN for a RED-verified active task before selecting its dependent", () => {
    const resume = section("state.md", "Resume").replace(/\s+/g, " ");
    expect(resume).toContain("first unverified phase of the active task");
    expect(resume).toContain("T1 has accepted RED and T2 is pending with a dependency on T1");
    expect(resume).toContain("resume T1 at GREEN");
    expect(resume).toContain("Select a new task only after the active task completes");
    expect(resume).toContain("Aggregate statuses are for reporting");
  });

  it("names the sanctioned edits and the shapeHash that keeps status changes harmless", () => {
    const state = text("state.md");
    const edits = section("state.md", "Evidence");
    expect(edits).toContain("### Sanctioned edits");
    expect(edits).toContain("shapeHash");
    expect(text("stages/tasks.md")).toContain("shapeHash");
    expect(state).toContain("supersedes");
    for (const sanctioned of ["inline `## Test plan`", "review deferral", "ADR and waiver rows"]) {
      expect(`${sanctioned}:${edits.includes(sanctioned)}`).toBe(`${sanctioned}:true`);
    }
    expect(text("core.md")).toContain("§Sanctioned edits");
  });
});
