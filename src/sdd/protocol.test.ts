import { describe, expect, it } from "vite-plus/test";

import {
  SDD_ARTIFACT_LANGUAGES,
  SDD_DEFAULT_SETTINGS,
  SDD_DEPTHS,
  SDD_GATE_IDS,
  SDD_ENTRY_FILE,
  SDD_PROTOCOL_FILES,
  SDD_ROLES,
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
    expect(notice).toContain("THE SOFTWARE IS PROVIDED \"AS IS\"");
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
    expect(SDD_ROLES).toEqual([
      "analyst",
      "architect",
      "planner",
      "research",
      "workers",
      "ui",
      "qa",
      "review",
    ]);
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
    for (const key of ["state.md", "depth.md", "roles.md", "git.md", "dialogue.md", "self-check.md"]) {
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
    expect(text("templates/tasks/task.md").toLowerCase()).toContain("test package");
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
    expect(SDD_DEPTHS).toEqual(["quick", "standard", "full"]);
    expect(SDD_ARTIFACT_LANGUAGES).toEqual(["en", "uk"]);
    expect(SDD_DEFAULT_SETTINGS).toEqual({ depth: "standard", artifactLanguage: "en", autoCommit: false });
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
    for (const role of SDD_ROLES) expect(`${role}:${roles.includes(role)}`).toBe(`${role}:true`);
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
    expect(state.settings).toEqual({ ...SDD_DEFAULT_SETTINGS });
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
    for (const token of ["git add -A", "reset", "clean", "stash", "rebase", "push", "--no-verify"]) {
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
