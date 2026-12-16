import { md } from "./util";

export const TASKS_MD = md`
# Stage 11 — tasks (breakdown, task documents, tracker)

**Role:** planner (writes), review (fresh check), lead (statuses afterwards).
**Gate id:** ¦tasks¦. **Output:** ¦docs/features/<slug>/tasks.json¦,
¦tasks/_epic.md¦, ¦tasks/tracker.md¦, one ¦tasks/<task-slug>.md¦ per task, from
[epic](../templates/tasks/_epic.md), [tracker](../templates/tasks/tracker.md),
[task](../templates/tasks/task.md) and [tasks.json](../templates/tasks.json).

Atomic tasks of at most one working day, each a separately reviewable change
(≤~500 lines preferred), with a visible dependency graph and a Definition of
Done. One task = one focused session = one commit. "Build the feature" is not a
task.

## Gate

¦spec.md¦, ¦sad.md¦ and ≥1 Accepted ADR (or a recorded ADR waiver per
[adr](adr.md)) exist and their gates are passed. Missing → stop and point at the
producing stage. Read directly: spec §5 and §6, SAD §5, §6, §9 and §11, each ADR,
and when present ¦data-model.md¦, ¦contracts/¦, ¦screens.md¦. ¦target_surfaces¦
absent or empty → warn and treat as ¦[backend-service]¦; never emit ¦ui¦ tasks for
an undeclared surface.

## The rule for every task body

**Inline the slice the task actually needs, name where it came from, keep the link
as a fallback.** A task that only says "see spec §5" makes the worker rebuild
context and still miss. Every inlined chunk ends with a provenance signature
¦<file> §<section>, <identifier>, verbatim|abridged¦ — never "see the spec" — plus
a link. An inline is a snapshot; the source always wins. Prose follows
¦artifactLanguage¦; machine fields and ids stay English; quotes stay in their
source language. Read the **template from disk** before writing any task — a
remembered shape silently reverts to link-only tasks (symptom: ¦## Why¦ / ¦## What¦
/ ¦## Notes¦ instead of the nine sections).

## Steps

1. **Identify work items by layer:** ¦migration¦ · ¦domain¦ · ¦infra¦ · ¦app¦ ·
   ¦ports¦ · ¦ui¦ · ¦tests¦ · ¦wiring¦ · ¦docs¦. ¦target_surfaces¦ gates which layers
   appear (backend: domain, infra, app, ports; web, mobile or desktop adds ¦ui¦;
   cli: app, ports; worker: domain, infra). A ¦ui¦ task names the existing
   components, tokens and styling it reuses, and cites the ¦SCR-NN¦ ids and states
   it builds from ¦screens.md¦. List 8–20 items for M, fewer for XS/S.
2. **Atomic check, in work and in context.** ≤1 day each. Count the non-empty
   lines from ¦## Why (user story)¦ through ¦## Acceptance criteria¦ against
   ¦context_budget¦: **S** ≤40 lines and ≤1 extra file; **M** ≤120 lines, 2–4
   files; **L** beyond — split, or keep with ¦# justified: <one line>¦ on the
   frontmatter line (an unjustified L fails the self-check).
   **Contract-task rule:** changing a shared interface that existing
   implementations must satisfy in a statically checked language is never emitted
   standalone — fold it into the first implementing task; if several implementers
   force a split, mark a **compile-coupled lane** (both tasks list the contract file
   in ¦files_hint¦) that closes with one gate and one commit.
3. **Dependency graph.** ¦deps¦ and its exact inverse ¦blocks¦ (markdown only).
   Identify parallel branches; this DAG is what the gate stage orders. Execution is
   still sequential in one checkout ([roles.md](../roles.md)); ¦layer: migration¦
   tasks and tasks with overlapping ¦files_hint¦ are always serialized.
4. **Per-task Definition of Done**, each testable and naming its test ("unit tests
   for the new validation pass", "migration applies and reverts cleanly"). No
   "done when I say so".
5. **ACs and files.** ¦acs¦: the spec §5 ids it satisfies; ¦files_hint¦: files or
   directories it touches. A migration task's hint is the **staged** pair
   ¦docs/features/<slug>/migrations/<NN>_*¦, not a live path.
6. **Fill the body** from named sources: *Place in the sequence* ← DAG; *Why* ← spec
   §4 story verbatim; *Inlined context* ← spec §1 approach, §6 NFR, SAD §11 hard
   rules, SAD §5 building block, SAD §6 steps with error branches, ADR decision
   lines, ¦screens.md¦; *Data delta* ← only the touched entity and columns, or the
   literal "No DB changes."; *API contract* ← only touched operations, or "Internal
   — no API surface."; *Acceptance criteria* ← Given/When/Then of every id in
   ¦acs¦ **verbatim** (tests assert these); *Edge cases* ← negative branches of
   those ACs and SAD §6 error paths. Cut long chunks, mark ¦abridged¦, keep the link.
   Record the file written as the task's ¦file¦ (repo-relative).
7. **Estimate, owner, context budget** per task.
8. **Emit ¦tasks.json¦** — the exact schema below, nothing added, nothing renamed.
9. **Tracker and epic.** ¦_epic.md¦ with the DAG as a ¦flowchart¦ (validate it);
   ¦tracker.md¦ with one row per task, all ¦todo¦ / ¦—¦. The lead owns both from
   now on.
10. **Optional export.** If an issue-tracker tool is connected, offer to create
    tickets from the epic and task files; otherwise give copy-ready bodies. Never
    bind to one tracker.
11. **Fresh review** of the breakdown (review role): atomicity, acyclic DAG,
    ¦blocks¦ = inverse of ¦deps¦, AC coverage, hard rules respected, inlined slices
    match their sources.

## ¦tasks.json¦ contract (read by the gate stage)

¦¦¦json
{
  "slug": "<slug>",
  "tasks": [
    {
      "id": "T1",
      "title": "imperative, specific",
      "layer": "migration|domain|infra|app|ports|ui|tests|wiring|docs",
      "deps": ["T0"],
      "acs": ["AC-01", "AC-02"],
      "dod": "one testable sentence",
      "files_hint": ["path/or/dir/the/task/touches"],
      "file": "docs/features/<slug>/tasks/<task-slug>.md",
      "status": "todo"
    }
  ]
}
¦¦¦

- ¦file¦ is a **repo-relative** path to the task markdown; without it the body is
  unreachable. Emit it for every task; a ¦file¦ that does not exist is a hard error.
- ¦blocks¦ and ¦context_budget¦ live in markdown frontmatter only; ¦step¦ lives in the
  markdown and ¦.sdd.json¦ only. Do not add them to the JSON.
- ¦status¦ ∈ ¦todo¦ ¦in_progress¦ ¦blocked¦ ¦review¦ ¦done¦. The planner emits
  ¦"todo"¦; from then on **only the lead** edits it.
- ¦deps¦ forms a DAG and references ids present in the file; markdown and JSON use
  the same field names from one model.

## Exit

- epic, tracker and one task file per task exist; every task is self-contained
  (non-empty Inlined context and Acceptance criteria; Data delta and API contract
  carry a slice or the explicit "none"; signatures on every chunk);
- ¦tasks.json¦ validates; every ¦acs¦ entry is a real spec §5 id; every task has
  ¦dod¦, ¦files_hint¦ and an existing ¦file¦;
- every spec §5 AC is in some task's ¦acs¦; every task ≤1 day with an owner.

## Self-check (11 items)

1. every task ≤1 day; 2. DAG acyclic, ≥1 parallel branch where the work allows;
3. ¦blocks¦ is the exact inverse of ¦deps¦; 4. every task has ¦dod¦; 5. every
Inlined context and Acceptance criteria non-empty; 6. no upstream reference
without a signature; 7. inlined-line count inside the ¦context_budget¦ band, each
L justified; 8. every ¦file¦ exists; 9. ¦acs¦ cover every spec §5 AC; 10.
¦tasks.json¦ matches the contract exactly (key set, enums); 11. the ¦flowchart¦
validates. The reviewer's report is added evidence.

## Evidence and gate

¦document¦ evidence for ¦tasks.json¦, ¦tasks/¦ (every file hash), ¦review¦ evidence.
Gate ¦tasks¦ → ¦passed¦. The lead creates ¦.sdd.json¦ ¦tasks.<id>¦ entries (step
¦—¦).

## Commit

One commit for the whole model — ¦tasks.json¦ plus the entire ¦tasks/¦ directory:
¦tasks: <slug> breakdown + tasks.json¦.

## Links

Next: [test-plan](test-plan.md). Templates: [task](../templates/tasks/task.md),
[tracker](../templates/tasks/tracker.md), [epic](../templates/tasks/_epic.md),
[tasks.json](../templates/tasks.json). Size and layers: [depth](../depth.md).
`;

export const TEST_PLAN_MD = md`
# Stage 12 — test-plan (AC → test → test package)

**Role:** qa (with the user confirming levels). **Gate id:** ¦test-plan¦.
**Output:** ¦docs/features/<slug>/test-plan.md¦ from
[template](../templates/test-plan.md), or on ¦quick¦ an inline ¦## Test plan¦
section in ¦spec.md¦ (coverage and edge-case tables only).

The plan is written **before any test exists**. RED reads this map and writes the
failing tests against it. It names test **levels** and **test packages**
(repo-relative paths), never runners or tools; ¦commands.md¦ detects real
commands.

## Gate

¦spec.md¦ exists (§5 ACs are the rows; §6 NFRs drive load). Read ¦data-model.md¦,
SAD §6, ¦ux-flows.md¦ and ¦screens.md¦ when present.

## Levels (fixed vocabulary)

¦unit¦ (pure logic, no I/O) · ¦integration¦ (module against a real dependency it
owns) · ¦e2e¦ (one full flow, one per critical story) · ¦contract¦ (boundary between
two participants) · ¦load¦ (only when an NFR carries a number). With a UI surface
add ¦component¦ (states from ¦screens.md¦), ¦visual-regression¦ (web), and
¦e2e-through-UI¦ (script from ¦ux-flows.md¦). No tool names — the only allowance is
"the load tool already in the repo, or e.g. k6 or Locust".

## Steps

1. **Target.** Quick (or XS/S) → inline ¦## Test plan¦ in the spec; otherwise
   ¦test-plan.md¦. Bootstrap it and write rows as they are decided.
2. **Core mapping — the user chooses the level per AC.** For each §5 AC propose
   default levels (pure rule → unit; behaviour against an owned dependency →
   integration; full story flow → e2e; boundary shape → contract; UI piece →
   component; user-facing flow → e2e-through-UI) and confirm with the user; an AC
   may fan out to several levels. The user's choice is authoritative and is what
   RED implements. Name each test from the AC's intent ("over-quota request is
   rejected"), not a framework idiom. **Zero uncovered ACs.**
3. **Test package column.** For every row write the **planned test package**: the
   repo-relative file or directory where those tests will live, derived from the
   conventions in ¦architecture-map.md¦ and sibling tests ("next to the code" or
   the repo's tests directory). RED confirms or corrects it and records the final
   paths; review traces AC → package → commit.
4. **Edge cases and error paths.** Every error and authorization AC gets its own
   dedicated row, never folded into a happy path. List the boundary and failure
   cases the spec implies with outcomes in plain words (no status numbers, no
   error-code strings, no SQL).
5. **Integration strategy.** Default: an ephemeral real dependency (throwaway
   container), not a mocked store. State seed strategy (factories or fixtures
   matching ¦data-model.md¦) and cleanup boundary (per test or per suite); no
   cleanup means flaky suites.
6. **NFR → load.** One scenario per **numeric** NFR (rate, duration, metric,
   threshold). No numeric NFR → ¦<!-- N/A: no numeric NFR to load-test. -->¦ — never
   invent one.
7. **CI placement** as advice: fast suites on every change, heavier ones scheduled.
8. **Walk the table** with the four resolutions; write each resolved row at once.

## Exit

- the plan sits at its depth-correct target;
- every spec §5 AC id appears in the coverage table with ≥1 named test, a level
  from the vocabulary, and a test package;
- every error and authorization AC has its own row; load section has numbers or
  the N/A literal; integration strategy states seed and cleanup.

## Self-check (7 items)

1. every §5 AC id appears in the coverage table; 2. every error and authorization
AC has its own row; 3. every Level ∈ the vocabulary; 4. zero tool names;
5. every row has a test package path; 6. load section carries rate + duration +
metric + threshold or the N/A literal; 7. target placement matches depth.

## Evidence and gate

¦document¦ evidence for ¦test-plan.md¦ (or the spec when inline). Gate
¦test-plan¦ → ¦passed¦.

## Commit

¦plan-tests: <slug> test-plan.md¦ (or ¦plan-tests: <slug> spec.md¦ for inline).

## Links

Next: [red](red.md). Template: [test plan](../templates/test-plan.md). Command
detection: [commands](../commands.md). Trace consumer: [review](review.md).
`;

export const RED_MD = md`
# Stage 13 — red (independent QA writes the failing test first)

**Role:** qa — a **fresh delegate that will not write the task's GREEN**.
**Per task**, in dependency order. **Output:** failing test(s) in the test package
named by [test-plan](test-plan.md), a classified first run, and lead-recorded RED
evidence. No production code, ever.

## Gate

¦test-plan¦ gate passed; the task's ¦deps¦ are ¦done¦ **as recorded on disk**
(¦tasks.json¦ and ¦.sdd.json¦), never as remembered. Detect the commands first
([commands](../commands.md)).

## Steps

1. **SELECT.** Pick the next task whose deps are done; set the task ¦in_progress¦,
   step ¦SELECT¦ (three status files in one write: ¦tasks.json¦, tracker row, task
   frontmatter; plus ¦.sdd.json¦ step). Take the git baseline.
2. **Brief the qa delegate** ([roles.md](../roles.md)): the task file path (its
   brief — ACs verbatim, data delta, API slice, edge cases), the test-plan rows for
   its ACs with the chosen levels and packages, the detected test command, the
   sibling test to imitate, and the allowed write paths (test files only). If the
   task has no ¦file¦ (older breakdown), say so and work from spec §5 and the plan.
3. **Write tests first** at the level the plan chose, in the repo's test
   conventions (detected from a sibling test, never assumed). Assert the
   **business-observable outcome** the AC names, not implementation detail (no
   private internals, no exact SQL). If a stub is needed to compile, it goes in the
   test scaffold, not the production package.
4. **Run and classify the first run**, stating it on its own line before the quoted
   failure:
   - **GOOD red** — compiles, runs, fails on an assertion or "not implemented".
   - **BAD red** — the test itself won't compile or references a wrong symbol: fix
     the test, re-run, re-classify.
   - **false-pass** — green before any production code: the test is too weak; strengthen it.
   - **NON-red** — skipped because a dependency is unavailable: record it; still write
     the unit-level RED so the task is drivable locally.
5. **Report** ¦Classification: GOOD red¦ (exact strings), test paths, run command,
   the quoted failing line (assertion with expected vs actual, or the undefined
   symbol).
6. **Lead verifies independently:** read the test files from disk, check each AC
   of the task is asserted, **run the test command yourself**, and see the same
   failure. A test that fails for the wrong reason, or asserts nothing, goes back.
7. **Accept and pin.** Record ¦test-run¦ evidence (command, exit code, quoted line,
   hashes of the test files) → ¦.sdd.json¦ ¦tasks.<id>.red¦, ¦testFiles¦,
   ¦testPackages¦; update the test-plan row's package if QA corrected it. Set step
   ¦GREEN¦. From now on the tests are **frozen**: GREEN may not edit them.

A task whose only RED is NON-red and which has no unit coverage cannot be driven by
TDD locally: add the unit-level RED, and let the integration RED land where the
dependency exists (say so in the report).

## When the test seems wrong

If QA or a worker believes the AC itself is wrong, **stop**. Surface the failing
line, the AC text and the conflict to the user. Never weaken a test to make a
doubtful AC pass; fixing an AC is a spec change with the user, and it makes
downstream gates stale ([state.md](../state.md)).

## Exit

- GOOD red reproduced by the lead; every AC in the task's ¦acs¦ is asserted by ≥1
  test; tests live in the planned (or recorded corrected) package;
- ¦red¦ evidence with command, exit, quoted failure and test file hashes.

## Self-check (5 items)

1. classification line present and ¦GOOD red¦; 2. lead re-run shows the same
failure; 3. every ¦acs¦ id is asserted (grep AC id or intent name in the tests);
4. no production file changed (git status vs baseline); 5. hashes recorded.

## Evidence and gate

¦test-run¦ evidence as above; task step ¦GREEN¦. There is no document commit here;
the RED tests ride in the task's commit after the gate ([refactor-gate](refactor-gate.md)).

## Commit

None at this stage. The failing tests stay uncommitted until the task is verified;
a commit of red tests alone is never made.

## Links

Next: [green](green.md). Plan: [test-plan](test-plan.md). Commands:
[commands](../commands.md).
`;

export const GREEN_MD = md`
# Stage 14 — green (minimal code, tests frozen)

**Role:** workers (or ui for ¦ui¦ tasks) — a delegate **other than the RED author**.
**Per task.** **Output:** the least production code that turns the quoted failing
test green. The tests are frozen.

## Gate

RED evidence accepted for the task; step ¦GREEN¦; no other writer active.

## Steps

1. **Migration tasks first promote** the staged files: copy
   ¦docs/features/<slug>/migrations/<NN>_*¦ into the live migrations tree, assigning
   the real sequence number or timestamp per the repo's convention (¦architecture-map.md¦
   §Migrations), in ordinal order; then apply and revert them to prove
   reversibility. Staged originals stay in place.
2. **Brief the worker:** task file path (read first — ACs verbatim, data delta, API
   slice, edge cases, hard rules), the RED handover (test paths, run command, quoted
   failing line), the allowed paths (¦files_hint¦ only), the frozen test paths and
   hashes, sibling code to imitate. A ¦ui¦ task also gets its ¦screens.md¦ sections and
   the design-system inventory (reuse; a ¦NEW¦ component is registered back).
3. **GREEN:** write the **least** code that makes the quoted failure pass. No
   speculative generality, no unrelated edits, nothing outside ¦files_hint¦, no
   renumbering of migrations. Re-run the test; confirm the quoted failure is green
   and nothing else broke.
4. **Report** files changed, commands run with exits, and the final line
   ¦Status: GREEN¦ or ¦Status: ESCALATED — <reason>¦.
5. **Lead verifies:** re-hash the frozen tests (any change is a violation —
   report to the user, do not accept), compare ¦git status¦ with the baseline (only
   allowed paths changed), and **run the test command yourself**. Set step
   ¦REFACTOR¦ then; record ¦test-run¦ evidence in ¦.sdd.json¦ ¦tasks.<id>.green¦.

## Escalation ladder (when GREEN stays red)

1. Re-attempt up to three times: re-read the failing line, the task ACs, and the
   data-model, contract and ADR behind them.
2. **A more capable model or higher effort — only with the user's approval**
   (or if the role's configuration already lists an escalation); never switch
   silently ([core.md](../core.md) rule 4).
3. Split the task into two with a dependency edge, each with its own RED; update
   ¦tasks.json¦, the task files and the tracker so the DAG stays the source of truth.
   Splitting changes the plan: tell the user and re-run the tasks self-check.
4. If the code is right and the **test encodes a wrong AC**: stop and ask. Never
   weaken the test.
5. Otherwise set the task ¦blocked¦ with step and reason and stop the run (default).
   Do **not** roll back with git; leave the working tree as is and ask the user
   ([git.md](../git.md)).

## Exit

- the previously failing tests pass; frozen test hashes unchanged; only allowed
  paths changed; ¦green¦ evidence recorded.

## Self-check (4 items)

1. quoted failure now passes (lead re-run, exit 0); 2. frozen tests unchanged;
3. changed paths ⊆ ¦files_hint¦ (plus the promoted migrations); 4. no skipped or
disabled test added.

## Evidence and gate

¦test-run¦ evidence with the command, exit code, pass summary and the hashes of the
frozen tests, stored in ¦.sdd.json¦ ¦tasks.<id>.green¦. Task step ¦REFACTOR¦ then
¦GATE¦ ([refactor-gate](refactor-gate.md)).

## Commit

None at this stage; the green code rides in the task's single commit after the gate.

## Links

Next: [refactor-gate](refactor-gate.md). Previous: [red](red.md). Rules for who may
write: [roles](../roles.md).
`;

export const REFACTOR_GATE_MD = md`
# Stage 15 — refactor, gate, commit (per task)

**Role:** workers (refactor), lead (gate, status, commit). **Output:** a clean gate
and, when allowed, one commit per task.

## Refactor

Optional and small: names, extraction, de-duplication, re-running the tests after
each change. A refactor that goes red and is not trivially fixable is **undone by
hand** (editing the delegate's own change back), not by git; the task's job is
GREEN. Tests stay frozen.

## Gate (the task is not done until this is clean)

Run with the detected commands ([commands](../commands.md)); record each result:

| Gate | Rule |
|---|---|
| unit | must be green |
| integration | green where available; ¦NON-red¦ (dependency absent) is **labelled**, never reported as passed |
| lint | clean when a linter is configured |
| vet / typecheck | clean when configured |

Any hard-gate failure means the task is not done: fix (a new GREEN or REFACTOR
delegate) or escalate per [green](green.md). Record ¦test-run¦ evidence with
commands, exits, hashes of the changed files and test files →
¦.sdd.json¦ ¦tasks.<id>.gate¦.

## Status protocol (the lead writes three files and ¦.sdd.json¦ at each transition)

| Event | status / step |
|---|---|
| task picked | ¦in_progress¦ / ¦SELECT¦ |
| qa dispatched | ¦in_progress¦ / ¦RED¦ |
| RED accepted | ¦in_progress¦ / ¦GREEN¦ |
| worker green and verified | ¦in_progress¦ / ¦REFACTOR¦, then ¦GATE¦ |
| independent per-task check dispatched (optional) | ¦review¦ / ¦REVIEW¦ |
| gate clean, commit about to run | ¦done¦ / ¦COMMIT¦ — set **before** the commit so it rides in it |
| commit fails | ¦blocked¦ / ¦COMMIT — <first line>¦ — never leave ¦done¦ with commits on and no commit |
| escalation exhausted | ¦blocked¦ / ¦<step> — <reason>¦ |
| dependents of a blocked task | ¦blocked¦ / ¦dep T<n> blocked¦ (when the run continues) |

The three status files are ¦tasks.json¦ ¦status¦, the ¦tasks/tracker.md¦ row (Status
and Step columns), and the task file frontmatter (¦status¦ and ¦step¦). Only the
lead edits them. ¦step¦ never goes into ¦tasks.json¦.

## Commit (lead alone, serial, in dependency order)

If [git.md](../git.md) allows (autoCommit true and consent valid): after the gate,
with the task ¦done¦ in the status files, stage and commit **only this task's exact
paths** — production files, tests, its task document, the tracker, ¦tasks.json¦ and
¦.sdd.json¦ — each clean at baseline:

¦¦¦text
<type>(<slug>): <task title>

<one line: what and why>

SDD-Task: T3
SDD-AC: AC-02
SDD-AC: AC-04
¦¦¦

One ¦SDD-AC¦ per AC the task satisfied; one ¦SDD-Task¦ per task. A compile-coupled
lane gets one gate and one commit with every task's trailers. Verify with
¦git show --stat¦ and store the sha in ¦.sdd.json¦ ¦tasks.<id>.commit¦ and a ¦commit¦
evidence entry. If the hook fails, show its output, set ¦blocked¦, stop.

When commits are off or consent is missing: no staging. Leave the task ¦done¦ on
the strength of the gate evidence, set ¦commit: null¦, and list the task's exact
paths and a ready-to-run commit command in the handoff. Resume re-validates such a
¦done¦ ([state.md](../state.md) §Resume).

## Exit

- unit green, integration green or labelled NON-red with the reason, lint and vet
  clean per the detected commands;
- status files, tracker and ¦.sdd.json¦ agree; evidence recorded;
- commit made (or its absence explained).

## Self-check (5 items)

1. gate evidence has unit exit 0 and a recorded integration result or NON-red;
2. status in ¦tasks.json¦, tracker and task file are identical;
3. commit message carries ¦SDD-Task¦ and one ¦SDD-AC¦ per ¦acs¦ id (when committed);
4. committed paths ⊆ the task's exact paths; baseline-dirty paths excluded;
5. no ¦in_progress¦ left behind.

## Evidence and gate

Each task's gate evidence (¦tasks.<id>.gate¦) holds the unit, integration, lint and
vet runs; the task passes only when the Exit conditions above hold. There is no
feature-level gate id here: the document gates are closed, and the whole change is
judged by the ¦review¦ gate.

## After the last task

Report covered ACs, commits with ¦SDD-Task¦ trailers (or the pending commit plan),
gate results, tasks left blocked with reasons. Then go to [review](review.md). The
gate does not certify the whole change; review does.

## Links

Next task: [red](red.md); when all tasks are done: [review](review.md).
Commands: [commands](../commands.md). Tracker: [template](../templates/tasks/tracker.md).
`;

export const REVIEW_MD = md`
# Stage 16 — review (fresh, read-only, whole feature)

**Role:** review — a fresh context that did not write the feature's code or tests;
the lead records. **Gate id:** ¦review¦. **Output:**
¦docs/features/<slug>/_review/review-<date>.md¦ from
[template](../templates/review.md). Never skipped at any depth.

Distinct from the per-task gate: this is the cross-cutting pass a human reviewer
would do on the whole change, with fresh eyes.

## Gate

An implemented change exists: tasks ¦done¦ with commits, or (commits off) a
non-empty working-tree change and green gate evidence for every task. Nothing to
review → run the delivery loop first.

## Scope

- Commits on: the feature's commits, ¦git diff <base>..HEAD¦ where base is the
  branch point (¦git merge-base HEAD <default-branch>¦), plus the ¦SDD-AC¦ trailers.
- Commits off: the exact path lists recorded in the gate evidence of every task and
  the diff against HEAD for them; the trace uses evidence instead of commit shas.

The reviewer reads only; the lead may hand it the command outputs, but the reviewer
re-reads files itself.

## Brief for the reviewer

Read from disk: ¦spec.md¦ (§4, §5 — the **whole** AC set, not just the diff's
trailers), ¦sad.md¦ §6, ¦data-model.md¦, ¦contracts/¦, ¦ux-flows.md¦, ¦screens.md¦,
Accepted ADRs, the test plan, ¦tasks.json¦, ¦.sdd.json¦ evidence, and the diff.
Report cited findings only: ¦- **[stage-N] headline** — file:line; AC: id|n/a;
problem; suggested¦, or ¦REVIEW_CLEAN: <scope>¦. Judge against the artifacts, not
taste (if the spec says hide existence, a not-found style response is correct).

**Stage 1 — does it do what the spec says (blocks ship).**
- *AC compliance*: for each claimed AC, does the code produce the observable
  outcome and does a test assert **that outcome** (not a tautology)?
- *End-to-end trace — the backstop.* For **every** §4 story and **every** §5 AC:
  story → ≥1 AC → §6 flow; AC → §6 flow or branch → data model → contract →
  task (¦acs¦) → **test package and test** → **commit** (trailer) or recorded gate
  evidence → code. Cover every declared surface; a UI AC traces ux flow → screens
  state → ¦ui¦ task → component or e2e-through-UI test. An AC with a marker
  "added-by-fix" is traced at least as strictly as the rest. Report each AC whose
  chain breaks anywhere, even if the diff never mentions it.
- *Contract fidelity*: the change honours the data model, the contracts and the
  Accepted ADRs.

**Stage 2 — quality (usually non-blocking).** Conventions per layer, UI reuse of the
design system (and the built screens match ¦screens.md¦ states), error and edge
handling, security (identity from the session not input, no new injection or leak,
no secrets logged), module boundaries and untouched tests, test adequacy beyond the
happy path.

For a large diff fan out one reviewer per dimension, sequentially or together (all
read-only), then merge.

## Steps

1. **Scope** the diff and write the AC claim list from trailers/evidence.
2. **Dispatch** the reviewer(s). An idle signal without a report is not a verdict;
   pull the report before continuing.
3. **Drop uncited findings.** Keep findings with ¦file:line¦ and a concrete reason.
4. **Create the review record** before the first question, then resolve each
   finding with the user, appending it with its verdict immediately:
   **Fix now** (the lead adds or reopens a task, goes back through
   [red](red.md) and [green](green.md), and the review is re-run on the changed
   surface), **Defer** (spec §8 row with owner and due; the spec change makes
   upstream gates stale only if an AC changed), **Not an issue** (record why).
   Never ship with an unresolved stage-1 finding.
5. **Fill the trace table** in the record: one row per AC — story, flow, task, test
   package, test name, commit (or evidence id), result.
6. **Set the verdict** ¦PASS¦ or ¦CHANGES REQUESTED¦.

## Exit

- the reviewer ran over the whole feature, not per task;
- every AC and every user story is traced or explicitly deferred with owner and due;
- every finding is fixed, deferred or dismissed with a reason; no open stage-1
  finding;
- the record exists with a verdict.

## Self-check (4 items)

1. every spec §5 AC id appears in the trace table; 2. every row has a test package,
a test and a commit or evidence id (or a recorded deferral); 3. every finding has a
resolution; 4. the verdict literal is ¦PASS¦ or ¦CHANGES REQUESTED¦.

## Evidence and gate

¦review¦ evidence (the report and the record, hashed). Gate ¦review¦ → ¦passed¦ only
on ¦PASS¦. ¦CHANGES REQUESTED¦ keeps it ¦open¦ and sends the lead back to the loop.

## Commit

¦review: <slug> review-<date>.md¦; ¦review: <slug> spec.md deferred findings¦ only if
a deferral changed the spec.

## Links

Next: [ship](ship.md) — only when the user asks. Previous:
[refactor-gate](refactor-gate.md). Template: [review](../templates/review.md).
`;

export const SHIP_MD = md`
# Stage 17 — ship (explicit request only)

**Role:** lead. **Gate id:** ¦ship¦. Never starts on its own: wait until the user
says to ship (or to prepare a changelog or PR text). **Output:** a verification
result, ¦docs/features/<slug>/CHANGELOG-entry.md¦ from
[template](../templates/changelog.md), and a PR body from
[template](../templates/pr-body.md).

"Tests pass" is not "it works": this stage runs the feature for real and packages
it. It never merges, and never pushes or opens a PR unless the user asks for that.

## Gate

¦review¦ gate ¦passed¦ (verdict ¦PASS¦). Otherwise: run [review](review.md) first,
or the user may explicitly accept shipping without it — record their words as a
¦user-decision¦ (a recorded waiver of this gate only; the review floor in
[depth.md](../depth.md) still means you recommend against it).

## Steps

1. **Final verification.** Re-run the detected gate (unit, integration where
   available, lint, vet). Then **run the feature against its ACs**: start the app,
   call the endpoint or drive the flow, and observe the outcomes. Spot-check at
   least three of the most critical §5 ACs (more for a broad feature), naming the AC
   id and the behaviour observed ("AC-03: applied the same code twice → one discount
   row"). If it cannot be run here (no runtime, dependency absent), say exactly what
   was verified and what was deferred; never claim verified when only the tests
   compiled.
2. **Changelog entry.** What changed and why (link the spec and key ADRs), how to
   use it (from the contract), operational notes (migration to run, flags,
   rollback), ACs delivered. Partner-facing if the change is.
3. **PR body.** Summary, ACs satisfied, links to spec, SAD, ADRs, data model,
   contracts, the ¦SDD-Task¦ commit list (¦git log --grep SDD-Task¦), verification
   evidence, operational notes.
4. **Branch state.** Report the current branch. If work sits on the default branch,
   say so and offer a branch name; do not switch or create one unasked.
5. **Propose the forge command** (¦gh pr create¦, ¦glab mr create¦, or the branch and
   body for manual creation) based on the remote. **Propose, do not run.** Push and
   PR creation need the user's explicit request; merging to the default branch is
   the user's call and never automatic.

## Exit

- gate re-run and feature exercised against ACs (or the deferral stated);
- changelog and PR body written;
- the PR command proposed, nothing pushed, merged or opened unasked.

## Self-check (4 items)

1. at least three AC outcomes are named with observed behaviour (or fewer only if
the spec has fewer, or the deferral is stated); 2. changelog links spec and ADRs;
3. migration and rollback note present when migrations exist; 4. no push, PR or
merge was run.

## Evidence and gate

¦command¦ evidence for the verification runs, ¦document¦ for the changelog. Gate
¦ship¦ → ¦passed¦.

## Commit

If allowed: ¦ship: <slug> changelog¦. The PR body is output for the user, not a
repo file, unless they ask.

## Links

Previous: [review](review.md). Templates: [changelog](../templates/changelog.md),
[PR body](../templates/pr-body.md).
`;

export const COMMANDS_MD = md`
# Command detection (stack-agnostic)

Real commands are **detected**, never assumed. Run this once at the first RED and
cache the result in ¦.sdd.json¦ ¦commands¦ (¦unit¦, ¦integration¦, ¦lint¦, ¦vet¦,
¦build¦) with how each was found; say what you detected to the user.

## Cascade (first hit per command wins)

1. an explicit command the user gave in the kickoff or chat;
2. ¦docs/architecture-map.md¦ frontmatter (¦test_cmd¦, ¦lint_cmd¦, ¦build_cmd¦);
3. a ¦Makefile¦ or task runner target (¦test¦, ¦lint¦, ¦check¦);
4. package scripts (¦test¦, ¦lint¦, ¦typecheck¦);
5. language manifests (standard test, vet or lint command for the language);
6. a dependency probe for the integration tier (is a container runtime or the
   needed service available?).

Nothing found for a command → record "none" and tell the user; do not invent one.
A command that needs a network, a secret, or something destructive: ask first.

## Integration policy

Integration tests use an ephemeral real dependency. When it is unavailable the
run is **NON-red**: it counts as neither red nor green, is labelled in the
evidence, and is surfaced in handoffs and the review record. Ask the user whether a
missing dependency blocks the task or is acceptable for now; never report it as
passed.

## Test packages

A **test package** is the repo-relative file or directory that holds the automated
tests for a task or AC. It is planned in [stages/test-plan.md](stages/test-plan.md),
confirmed at RED ([stages/red.md](stages/red.md)), recorded per task in
¦.sdd.json¦ ¦tasks.<id>.testPackages¦, and traced by review
([stages/review.md](stages/review.md)). Test commands run **a package** when the
runner supports it (to keep RED and GREEN checks fast) and the whole unit suite at
the gate.

## Evidence discipline

Every command evidence entry records the exact command, the working directory,
exit code, the relevant output lines (the assertion for RED, the summary for
GREEN), and the hashes of the test files involved. Re-run commands yourself; a
delegate's claim alone is never evidence.
`;
