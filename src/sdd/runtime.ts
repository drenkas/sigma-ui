import { SECURITY_TARGET, V2_STAGES } from "./route";

// Installed verbatim. Keep this independent of browser, host RPCs and workspace dependencies.
export const SDD_RUNTIME = String.raw`import * as fs from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, relative, resolve, isAbsolute, sep } from "node:path";

function snapshot(checkout) {
  const cwd = fs.realpathSync(resolve(checkout));
  const path = relative(process.cwd(), cwd);
  requireThat(path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path), "Outside workspace");
  const git = (...args) => execFileSync("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...args],
    { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  requireThat(git("rev-parse", "--show-toplevel").trim() === cwd, "Expected checkout root");
  return { cwd, head: git("rev-parse", "--verify", "HEAD").trim(), branch: git("branch", "--show-current").trim(),
    changes: git("status", "--porcelain=v1", "--no-renames", "-z", "-uall").split("\0").filter(Boolean) };
}

const stages = ${JSON.stringify([...V2_STAGES, "done"])};
const slug = process.argv[2];
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
function line(value) {
  requireThat(typeof value === "string" && value.trim() && !/[\r\n\0]/.test(value), "Expected a nonempty single line");
  requireThat(!/(?:bearer\s+|(?:password|token|secret|api[_-]?key)\s*[:=]|:\/\/[^/\s]+@)/i.test(value), "Remove credentials");
  return value.trim();
}
function atomic(name, value) {
  const temp = name + "." + randomUUID();
  fs.writeFileSync(temp, value, { flag: "wx", mode: 0o600 });
  fs.renameSync(temp, name);
}
function exists(path) {
  const stat = fs.lstatSync(path, { throwIfNoEntry: false });
  requireThat(!stat || stat.isFile(), "Unsafe feature file");
  return !!stat;
}
function decisions() {
  requireThat(exists("decisions.md"), "Missing decisions.md");
  return fs.readFileSync("decisions.md", "utf8");
}
function fingerprint() {
  return createHash("sha256").update(decisions()).digest("hex");
}
function render(state) {
  const uk = state.language === "uk";
  const rows = [uk ? "# План" : "# Plan", "", state.stage, ""];
  if (state.jira) rows.push("Jira " + state.jira.issue + " · " + state.jira.status, "");
  for (const task of state.tasks) {
    const deps = task.depends.length ? " ← " + task.depends.join(", ") : "";
    rows.push("- [" + (task.status === "done" ? "x" : " ") + "] " + task.id + " " + task.title +
      " (" + task.decision + deps + ") — " + task.status, "  - " + task.check);
  }
  atomic("plan.md", rows.join("\n") + "\n");
  const history = exists("timeline.md") ? fs.readFileSync("timeline.md", "utf8") : (uk ? "# Хронологія\n\n" : "# Timeline\n\n");
  if (!history.endsWith(state.last)) atomic("timeline.md", history + state.last);
}
function transition(s, input) {
  const { op, stage, id, status } = input;
  const current = stages.indexOf(s.stage);
  if (op === "plan") {
    requireThat(s.stage === "planning" && Array.isArray(input.tasks) && input.tasks.length, "Plan tasks in planning");
    const refs = new Set(decisions().match(/[\w-]+/g));
    const seen = new Set(), retained = new Set();
    const hash = fingerprint();
    s.tasks = input.tasks.map(task => {
      const { id, decision, depends = [] } = task;
      requireThat(typeof id === "string" && /^T[0-9]+$/.test(id) && !seen.has(id), "Invalid or duplicate task id");
      requireThat(refs.has(decision) && /^D[0-9]+$/.test(decision), "Unknown decision");
      requireThat(Array.isArray(depends) && depends.every(dep => seen.has(dep)), "Dependencies must precede task");
      seen.add(id);
      const next = { id, decision, depends, title: line(task.title), check: line(task.check), status: "todo" };
      const old = s.tasks.find(t => t.id === id);
      if (s.decisionsHash === hash && old && old.title === next.title && old.check === next.check &&
          old.decision === decision && JSON.stringify(old.depends) === JSON.stringify(depends) &&
          depends.every(dep => retained.has(dep))) {
        retained.add(id);
        return old;
      }
      return next;
    });
    s.decisionsHash = hash;
    if (s.jira && s.jira.hash !== hash) s.jira = { issue: s.jira.issue, status: "pending" };
    delete s.needsPlan;
    return "planning · " + s.tasks.map(t => t.id).join(", ");
  }
  const evidence = line(input.evidence);
  if (op === "publication") {
    requireThat(s.jira && input.issue === s.jira.issue, "No matching Jira destination");
    requireThat(s.decisionsHash && s.decisionsHash === fingerprint(), "Plan the current decisions first");
    requireThat(s.jira.status !== "attached", "Revision already attached");
    requireThat(["pending", "attached"].includes(status), "Invalid publication status");
    s.jira = { issue: input.issue, status, hash: s.decisionsHash, evidence };
    if (status === "attached") s.jira.receipt = line(input.receipt);
    return "Jira " + input.issue + " " + status + " · " + evidence + (s.jira.receipt ? " · " + s.jira.receipt : "");
  }
  if (op === "event") return s.stage + " · " + evidence;
  if (op === "reopen") {
    const index = stages.indexOf(stage);
    requireThat(index >= 0 && index < current, "Expected an earlier stage");
    s.stage = stage;
    for (const key of stages.slice(index)) delete s.passed[key];
    if (index <= stages.indexOf("planning")) s.needsPlan = true;
    return "↩ " + stage + " · " + evidence;
  }
  if (current >= stages.indexOf("implementation") || s.stage === "planning") {
    requireThat(s.decisionsHash === fingerprint(), "Decisions changed. Refresh plan first");
  }
  if (op === "task") {
    const task = s.tasks.find(t => t.id === id);
    requireThat(s.stage === "implementation" && task && ["doing","blocked","done","todo"].includes(status), "Invalid task update");
    const affected = new Set([id]);
    for (const t of s.tasks) {
      if (t.depends.some(dep => affected.has(dep))) affected.add(t.id);
    }
    if (status !== "done") {
      for (const t of s.tasks) if (affected.has(t.id)) {
        t.status = "todo";
        delete t.evidence;
      }
    }
    requireThat(status === "todo" || status === "blocked" || task.depends.every(dep =>
      s.tasks.some(t => t.id === dep && t.status === "done")), "Unfinished dependency");
    task.status = status;
    task.evidence = evidence;
    return id + " " + status + " · " + evidence;
  }
  requireThat(op === "advance" && stage === s.stage && stage !== "done", "Unexpected stage");
  if (stage === "planning") {
    requireThat(!s.needsPlan && s.tasks.length, "Plan required");
    requireThat(!s.jira || s.jira.hash === s.decisionsHash, "Record Jira receipt or publication blocker");
  }
  if (stage === "implementation") requireThat(s.tasks.length && s.tasks.every(t => t.status === "done"), "Tasks unfinished");
  const pass = { evidence };
  if (["review", "security", "live-qa"].includes(stage)) {
    requireThat(input.verdict === "PASS", "PASS verdict required");
    pass.verdict = input.verdict;
    pass.revision = line(input.revision);
    requireThat(stage === "review" || pass.revision === s.passed.review.revision, "Revision changed. Reopen review");
  }
  if (stage === "security") {
    requireThat(input.model === ${JSON.stringify(SECURITY_TARGET.model)}, "Mythos required");
    pass.model = input.model;
    pass.delegate = line(input.delegate);
  }
  if (stage === "live-qa") {
    requireThat(!s.jira || s.jira.status === "attached", "Jira attachment pending");
    requireThat(["local", "dynamic", "stage"].includes(input.environment), "Live environment required");
    requireThat(!s.ui || input.browser === true, "Live browser required");
    if (input.browser === true) pass.browser = true;
    pass.environment = input.environment;
    pass.build = line(input.build);
  }
  s.passed[stage] = pass;
  s.stage = stages[current + 1];
  return stage + " ✓ " + Object.values(pass).join(" · ") + " → " + s.stage;
}
function run(input) {
  requireThat(/^[a-z0-9][a-z0-9_-]*$/.test(slug ?? ""), "Invalid slug");
  if (input.op === "git") return snapshot(input.checkout);
  let dir = ".";
  for (const part of ["docs", "features", slug]) {
    dir = join(dir, part);
    if (input.op === "init" && !fs.existsSync(dir)) fs.mkdirSync(dir);
    requireThat(fs.lstatSync(dir).isDirectory(), "Unsafe feature directory");
  }
  process.chdir(dir);
  const lock = ".sdd.lock";
  fs.mkdirSync(lock);
  try {
    const file = ".sdd.json";
    let state, summary;
    if (input.op === "init") {
      requireThat(![file, "plan.md", "timeline.md"].some(exists), "Feature exists");
      requireThat(typeof input.ui === "boolean" && ["en", "uk"].includes(input.language), "Expected ui and language");
      state = { version: 2, language: input.language, ui: input.ui, stage: stages[0], tasks: [], passed: {} };
      if (input.issue !== undefined) {
        requireThat(typeof input.issue === "string" && /^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(input.issue), "Expected Jira issue key");
        state.jira = { issue: input.issue, status: "pending" };
      }
      summary = state.stage;
    } else {
      requireThat(exists(file), "Missing feature state");
      state = JSON.parse(fs.readFileSync(file, "utf8"));
      requireThat(state.version === 2 && stages.includes(state.stage), "Unsupported state");
      if (input.op === "status") {
        if (state.decisionsHash && state.decisionsHash !== fingerprint()) {
          return { stage: "stale", previousStage: state.stage, reason: "Decisions changed. Refresh plan first" };
        }
        return state;
      }
      if (input.op === "sync") {
        render(state);
        return state;
      }
      summary = transition(state, input);
      const history = exists("timeline.md") ? fs.readFileSync("timeline.md", "utf8") : "";
      requireThat(history.endsWith(state.last), "Unsynchronized timeline. Inspect then sync");
    }
    state.last = "- " + new Date().toISOString() + " " + summary + "\n";
    atomic(file, JSON.stringify(state) + "\n");
    render(state);
    return { stage: state.stage, last: state.last };
  } finally {
    fs.rmdirSync(lock);
  }
}
try {
  console.log(JSON.stringify(run(JSON.parse(fs.readFileSync(0, "utf8")))));
} catch (error) {
  console.error(error instanceof SyntaxError ? "Invalid JSON" : error.message);
  process.exitCode = 1;
}
`;
