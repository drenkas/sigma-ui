import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vite-plus/test";

import { SDD_RUNTIME } from "./runtime";

const scratch = ".scratch";
mkdirSync(scratch, { recursive: true });
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { force: true, recursive: true });
});

const first = { id: "T01", title: "Test", decision: "D01", check: "RED" };
const second = { id: "T02", title: "Code", decision: "D01", check: "GREEN", depends: ["T01"] };
const plan = { op: "plan", tasks: [first, second] };
const init = { op: "init", ui: true, language: "uk" };
function fixture(issue?: string) {
  const cwd = mkdtempSync(join(scratch, "sdd-"));
  roots.push(cwd);
  writeFileSync(join(cwd, "runtime.mjs"), SDD_RUNTIME);
  const path = (name: string) => join(cwd, "docs/features/demo", name);
  function run(input: object, ok = true) {
    const result = spawnSync(process.execPath, ["runtime.mjs", "demo"], {
      cwd,
      input: JSON.stringify({ evidence: "verified", ...input }),
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(ok ? 0 : 1);
    return result.stdout;
  }
  const advance = (stage: string) => run({ op: "advance", stage });
  const read = (name: string) => readFileSync(path(name), "utf8");
  run({ ...init, issue });
  writeFileSync(path("decisions.md"), "# D01");
  advance("discovery");
  advance("architecture");
  return { run, advance, read, path };
}

it("tracks only the linked issue and invalidates publication on a new revision", () => {
  const { run, path, advance } = fixture("ABC-123");
  run(plan);
  const publication = { op: "publication", issue: "ABC-123", status: "attached", receipt: "1" };
  run({ op: "advance", stage: "planning" }, false);
  run({ ...publication, issue: "OTHER-1" }, false);
  run(publication);
  run(publication, false);
  writeFileSync(path("decisions.md"), "# D01 revised");
  run(plan);
  expect(run({ op: "status" })).toContain('"status":"pending"');
  run({ ...publication, status: "pending", evidence: "Waiting for access" });
  advance("planning");
  run({ ...publication, receipt: "2" });
});

it("keeps local work local and repairs an interrupted projection exactly once", () => {
  const { run, read, path } = fixture();
  const history = read("timeline.md");
  run(plan);
  run({ op: "publication", issue: "ABC-123", status: "attached", receipt: "1" }, false);
  expect(run({ op: "status" })).not.toContain('"jira"');
  const timeline = read("timeline.md");
  const planned = read("plan.md");
  writeFileSync(path("timeline.md"), history);
  writeFileSync(path("plan.md"), "");
  run({ op: "advance", stage: "planning" }, false);
  run({ op: "sync" });
  run({ op: "sync" });
  expect(read("timeline.md")).toBe(timeline);
  expect(read("plan.md")).toBe(planned);
});

it("executes the ordered route and requires Mythos and live build evidence", () => {
  const { run, advance, read, path } = fixture();
  run(init, false);
  run({ op: "plan", tasks: [second, first] }, false);
  run({ op: "plan", tasks: [{ ...first, decision: "D02" }] }, false);
  run(plan);
  advance("planning");
  const done = { op: "task", status: "done" };
  run({ ...done, id: "T02" }, false);
  run({ ...done, id: "T01" });
  run({ op: "advance", stage: "implementation" }, false);
  run({ ...done, id: "T02" });
  advance("implementation");
  const pass = { op: "advance", verdict: "PASS", revision: "head-1" };
  run({ ...pass, stage: "review", verdict: "FAIL" }, false);
  run({ ...pass, stage: "review" });
  const security = { ...pass, stage: "security" };
  run({ ...security, model: "other" }, false);
  run({ ...security, model: "claude-mythos-5-2" }, false);
  run({ ...security, model: "claude-mythos-5-2", delegate: "review-1" });
  const live = { ...pass, stage: "live-qa", environment: "stage", browser: true };
  run(live, false);
  run({ ...live, build: "build-1", browser: false }, false);
  run({ ...live, build: "build-1", revision: "head-2" }, false);
  run({ ...live, build: "build-1" });
  expect(read("plan.md")).toContain("[x] T02");
  expect(read("timeline.md")).toContain("build-1");
  expect(run({ op: "status" })).toContain('"stage":"done"');
  writeFileSync(path("decisions.md"), "# D01 changed");
  expect(run({ op: "status" })).toContain('"stage":"stale"');
  writeFileSync(path("decisions.md"), "# D01");
  run({ op: "reopen", stage: "implementation" });
  run({ op: "task", id: "T01", status: "doing" });
  expect(read("plan.md")).toContain("[ ] T02");
  expect(run({ op: "status" })).not.toContain("claude-mythos-5-2");
});

it("retains unchanged work and invalidates decisions and dependent tasks on replan", () => {
  const { run, advance, read, path } = fixture();
  run(plan);
  advance("planning");
  run({ op: "task", id: "T01", status: "done" });
  run({ op: "reopen", stage: "planning" });
  run({ op: "advance", stage: "planning" }, false);
  run(plan);
  expect(read("plan.md")).toContain("[x] T01");
  writeFileSync(path("decisions.md"), "# D01 changed");
  run({ op: "advance", stage: "planning" }, false);
  run(plan);
  expect(read("plan.md")).toContain("[ ] T01");
  const before = read("timeline.md");
  run({ op: "sync" });
  expect(read("timeline.md")).toBe(before);
  const state = read(".sdd.json");
  writeFileSync(path(".sdd.json"), '{"version":1}');
  run({ op: "event" }, false);
  expect(read(".sdd.json")).toBe('{"version":1}');
  expect(state).toContain('"version":2');
});
