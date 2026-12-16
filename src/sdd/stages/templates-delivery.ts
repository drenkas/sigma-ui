/* oxlint-disable t3code/no-em-dash-copy -- agent-facing protocol text, upstream punctuation kept */
import { md } from "./util";

// prettier-ignore
export const EPIC_TEMPLATE = md`
# Epic — <slug>

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **API:** [openapi.yaml](../contracts/openapi.yaml) · **ADRs:** [adr/](../adr/)

## Goal

<!-- instruction: 2–3 sentences — what shipping this epic delivers, tied to spec §2 Goals. -->

## Scope

- **In:** <the layers/modules this epic touches>.
- **Out:** <explicit non-scope, from spec §3>.

## Task map

<!-- instruction: the dependency graph as a Mermaid flowchart. This is the same DAG as tasks.json. -->

¦¦¦mermaid
flowchart LR
    T1[T1 migration] --> T3
    T2[T2 domain] --> T3[T3 infra]
    T3 --> T4[T4 app] --> T5[T5 ports]
    T5 --> T6[T6 tests]
¦¦¦

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| T1 | <title> | migration | — | <one line> |
| T2 | <title> | domain | — | <one line> |

## Risks / Hard rules

<!-- instruction: any spec §6 NFR / sad §11 constraint a task must not violate. -->
`;

// prettier-ignore
export const TRACKER_TEMPLATE = md`
# Tracker — <slug>

> Status of every task in the epic. The **lead** updates **Status** and **Step** after every
> delegate report (refreshing the tasks gate evidence in the same write, and committing them with the
> task), so this table shows where the run is right now.
> Status: ¦todo¦ · ¦in_progress¦ · ¦blocked¦ · ¦review¦ · ¦done¦.
> Step: ¦SELECT¦ · ¦RED¦ · ¦GREEN¦ · ¦REFACTOR¦ · ¦GATE¦ · ¦REVIEW¦ · ¦COMMIT¦ (¦—¦ before the task starts).
> A ¦blocked¦ row carries its reason in Step, e.g. ¦GATE — lint red after 3 retries¦.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| T1 | <title> | migration | <owner / TBD> | S | — | todo | — |
| T2 | <title> | domain | <owner / TBD> | M | — | todo | — |
| T3 | <title> | infra | <owner / TBD> | M | T1, T2 | todo | — |
| T4 | <title> | app | <owner / TBD> | M | T3 | todo | — |
| T5 | <title> | ports | <owner / TBD> | M | T4 | todo | — |
| T6 | <title> | tests | <owner / TBD> | S | T5 | todo | — |

**Total:** <N> tasks, ~<P> person-days.
`;

// prettier-ignore
export const TASK_TEMPLATE = md`
---
id: T1
title: "<imperative, specific title>"
layer: "migration|domain|infra|app|ports|ui|tests|wiring|docs"
deps: []                # task ids that must finish first
blocks: []              # task ids waiting on this one — the inverse of ¦deps¦ (markdown only)
acs: ["AC-01"]          # spec §5 acceptance criteria this task satisfies
files_hint: ["path/or/dir/the/task/touches"]   # planning hint + writer fence; evidence records the files that actually changed
owner: "<owner / TBD lead>"
estimate: "S"           # S/M/L or hours — how long the work takes
context_budget: "S"     # what the task costs the executing agent to hold (markdown only).
                        # Measured, not guessed: the non-empty lines from ¦## Why (user story)¦
                        # through ¦## Acceptance criteria¦.
                        # S = ≤40 inlined lines, ≤1 extra file to open
                        # M = ≤120 inlined lines, 2–4 files in play
                        # L = beyond that — split the task, or keep it and say why right here:
                        #     context_budget: "L"   # justified: <one line>
status: "todo"          # todo | in_progress | blocked | review | done — the lead keeps it live
step: ""                # SELECT | RED | GREEN | REFACTOR | GATE | REVIEW | COMMIT — markdown only;
                        # for ¦blocked¦, the reason: step: "GATE — lint red after 3 retries"
---

<!-- The governing rule of this file: **inline the slice the task actually needs, name where it came
from, and keep the link as the fallback for when the slice turns out not to be enough.** A task is
self-contained: it carries its own context instead of sending the executing agent off to reconstruct it.

Every inlined chunk ends with a one-line **provenance signature**:
¦<file> §<section>, <identifier>, verbatim|abridged¦ — e.g. ¦spec.md §5, AC-02, verbatim¦,
¦data-model.md §Entities, table order, abridged¦. Never «see the spec».

**Inline budget.** Exactly what THIS task needs: only its own acceptance criteria, only the
data-model fields and endpoints it touches. Cut a long chunk to the essential, mark it ¦abridged¦,
and link the full text. ¦context_budget¦ in the frontmatter carries the measured number, and an ¦L¦
either gets split or gets its ¦# justified:¦ reason on that line — the tasks stage checks both.

**Divergence risk.** An inline is a snapshot taken at breakdown time; upstream can move after it.
The source always wins — which is exactly why every chunk carries a signature pointing at where the
truth lives.

**To the executing agent:** work from what is inlined here. If a slice is insufficient, ambiguous,
or contradicts the code in front of you, open the named file for the full text and follow that.
Do not invent the missing part. -->

# T1 — <title>

## Place in the sequence

<!-- instruction: 2–4 lines. What must finish first (¦deps¦, by id + title), what is waiting on this
one (¦blocks¦, by id + title), and why it sits in this wave. Name the lane it shares if any — an
overlapping ¦files_hint¦ with another task, or a compile-coupled pair — so the executing agent knows
it is serialized rather than parallel. -->

- **Blocked by:** <T0 — title> · **Blocks:** <T4 — title, T5 — title> · **Wave:** <n, and why>.
- **Lane:** <shares ¦path/x¦ with T3 — serialized>, or «own lane».

## Why (user story)

<!-- instruction: the user story from spec §4 **verbatim** in its As a / I want / So that form, then
one sentence on what THIS task contributes to it. Signature under the quote. -->

> **As a** <role>
> **I want** <action>
> **So that** <observable benefit>
>
> — ¦spec.md §4, US-01, verbatim¦ · full text: [spec.md](../spec.md)

<one sentence: the part of that story this task delivers>

## Inlined context

<!-- instruction: the upstream slices the task actually needs, each as a quote + signature. Draw from:
spec §1 committed approach · spec §6 NFR and sad §11 Hard Rules the task must not violate ·
sad §5 the building block it lives in (its boundary + collaborators) · sad §6 the runtime steps it
implements · the decision line of any Accepted ADR that constrains it · ¦screens.md¦ SCR-NN + the
states, for ¦ui¦ tasks. Cut to the essential, mark ¦abridged¦, keep the link. This section replaces
the old list of links — it is never empty. -->

> <the quoted slice, cut to what this task needs>
>
> — ¦sad.md §6, «<flow name>» steps 3–5, abridged¦ · full text: [sad.md](../sad.md)

> **Hard rule:** <the constraint, verbatim>
>
> — ¦sad.md §11, RISK-02, verbatim¦ · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[openapi.yaml](../contracts/openapi.yaml) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

<!-- instruction: only the schema this task touches — the entity/columns/constraints/indexes, as a
slice of the data-model table, with the signature. A migration task also names its **staged** pair
¦docs/features/<slug>/migrations/<NN>_*.up.sql¦ / ¦*.down.sql¦ (which the green stage promotes into the
live migrations tree). A task that changes nothing in the DB writes the sentence explicitly — an empty
section is a defect, «No DB changes.» is an answer. -->

| Column | Type | Constraints | Change |
|---|---|---|---|
| ¦<col>¦ | ¦<type>¦ | ¦<NOT NULL / FK / UNIQUE>¦ | added / altered / read-only |

— ¦data-model.md §Entities, table <entity>, abridged¦ · full text: [data-model.md](../data-model.md)

<!-- or, when the task touches no schema, the whole section is this one line: -->
No DB changes.

## API contract

<!-- instruction: only the endpoints/schemas this task touches — method + path, the request and
response fields it reads or writes, the error codes it must return, sliced out of
¦contracts/openapi.yaml¦ with the signature. A task with no external surface writes the sentence
explicitly. -->

- ¦POST /<path>¦ → ¦201¦ ¦<SchemaName>¦ · errors: ¦400 <code>¦, ¦409 <code>¦.
- Request fields this task handles: ¦<field>¦, ¦<field>¦.

— ¦contracts/openapi.yaml, operationId <op>, abridged¦ · full text: [openapi.yaml](../contracts/openapi.yaml)

<!-- or, when the task exposes nothing, the whole section is this one line: -->
Internal — no API surface.

## Acceptance criteria

<!-- instruction: one block per id in the ¦acs¦ frontmatter, Given-When-Then **verbatim** from
spec §5, each carrying its AC id and signature. These are what the test asserts — never paraphrase
them here. -->

### AC-01 — <coverage type>

> **Given** <preconditions>
> **When** <action>
> **Then** <observable outcome>
>
> — ¦spec.md §5, AC-01, verbatim¦ · full text: [spec.md](../spec.md)

## Checklist

<!-- instruction: atomic, ordered steps for the executing agent — the concrete change, scoped to
≤1 day / one reviewable commit. Each step names the file or dir it touches (consistent with
¦files_hint¦). Migration task: promote the staged up + down pair, then apply and revert. Ports task:
handler + its dto + errors. Keep it within one layer where possible. The tests are not a step here:
QA writes them first, and the test package is assigned by the test plan (stage 12, after the tasks)
and recorded at RED in ¦.sdd.json¦ — a task document carries no test package. -->

- [ ] <step — ¦path/to/file¦>
- [ ] <step — ¦path/to/file¦>

## Edge cases

<!-- instruction: the cases the happy path does not cover, drawn from the §5 ACs and the sad §6
error branches. Behaviour is observable, not «handle gracefully». -->

| Case | Behaviour |
|---|---|
| <empty input> | <the specified outcome> |
| <concurrent write> | <the specified outcome> |

## Definition of Done

<!-- instruction: testable bullets, then the gate. e.g.: -->
- [ ] <unit/integration test for this task passes> (in the test package the plan assigns, written first by QA)
- [ ] <staged migration is promoted to the live migrations tree, then applies and reverts cleanly> (migration tasks)
- [ ] <handler returns the spec'd outcome for AC-01> (ports tasks)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + vet clean
`;

// prettier-ignore
export const TASKS_JSON_TEMPLATE = md`
{
  "slug": "<slug>",
  "tasks": [
    {
      "id": "T1",
      "title": "imperative, specific",
      "layer": "domain",
      "deps": [],
      "acs": ["AC-01"],
      "dod": "one testable sentence",
      "files_hint": ["path/or/dir/the/task/touches"],
      "file": "docs/features/<slug>/tasks/<task-slug>.md",
      "status": "todo"
    }
  ]
}
`;

// prettier-ignore
export const TEST_PLAN_TEMPLATE = md`
<!-- Template for the test-plan stage. -->
<!-- Standard / full depth: write to docs/features/<slug>/test-plan.md (this whole file). -->
<!-- Quick depth ONLY (¦depth: quick¦, any size): paste only the "## AC coverage" + "## Edge cases / error paths" blocks -->
<!-- Inline them as level-three headings under ¦## Test plan¦ in spec.md and fill the Quick evidence prompts. -->
<!-- Quick uses no frontmatter or separate plan file. -->
<!-- XS/S features at standard or full depth still get this whole file. -->
<!-- The plan is written BEFORE tests exist; the red stage reads the AC→test map and writes the -->
<!-- failing tests against it. Stay STACK-AGNOSTIC: name test LEVELS and test PACKAGES (paths), never a -->
<!-- runner / broker / load tool. The real commands are detected against the repo, not fixed here. -->

---
status: Draft
owner: "<QA owner>"
reviewers: ["<implementing engineer>", "<Tech Lead>"]
updated_at: "<YYYY-MM-DD>"
feature_size: "<XS|S|M|L|XL>"
---

# Test plan — <feature>

<!-- One-line restatement of what this feature must do, so the coverage below has a frame. -->

## Levels

<!-- The only allowed levels — generic, no tool names. Drop a row that doesn't apply to this -->
<!-- feature; mark it <!-- N/A: reason -->  rather than padding it. The red stage picks the actual -->
<!-- runner/tool for each level from what the repo already uses. -->
<!-- The Component / Visual-regression / E2E-through-UI rows apply ONLY when sad.md frontmatter -->
<!-- target_surfaces declares a UI surface (web-frontend / mobile-app / desktop-app) — the -->
<!-- "testing trophy" vocabulary. Drop them for a backend-only feature. -->

| Level | Scope | Strategy (generic — no tool names) |
|---|---|---|
| Unit | Pure logic: a rule, a calculation, a validator — no I/O. | In-memory, no external dependency. |
| Integration | The module against a real dependency it owns (store / cache / queue). | An ephemeral real dependency, e.g. a throwaway DB container spun up per suite. |
| Contract | A boundary between two participants — an API shape or event schema both sides agree on. | Validate the real shape against the agreed contract; no hand-rolled stubs. |
| E2E | One full flow end to end (one per critical user story). | The flow exercised through its real entry point against ephemeral dependencies. |
| Load | NFR validation — only when an NFR carries a number. | The load tool already in your repo, or e.g. k6 or Locust. |
| Component *(UI surface only)* | A UI component exercised in isolation — props/state → rendered output + interactions. | Render in a component harness; assert output + behaviour, no full app boot. |
| Visual-regression *(web UI only)* | The rendered UI diffed against an approved baseline image. | Snapshot the render; fail on an unintended visual diff; update the baseline deliberately. |
| E2E-through-UI *(UI surface only)* | A user-story flow driven through the real UI, not just the API. | The flow exercised through the rendered UI against ephemeral dependencies. |

## AC coverage

<!-- THE CORE OF THIS PLAN: every acceptance criterion in spec.md §5 → at least one test row. -->
<!-- One AC may fan out to several rows (a unit test for the rule + an e2e test for the flow). -->
<!-- Zero uncovered ACs allowed. Name the test from the AC's intent, not a framework convention. -->
<!-- Expected outcome in plain words — NO status numbers, NO error-code strings, NO SQL. -->
<!-- Test package = the repo-relative file or directory where those tests live (planned from the -->
<!-- repo's conventions; the red stage confirms or corrects it and records the final path). -->

| AC (spec.md §5) | Test name (intent-based) | Level | Test package | Expected outcome |
|---|---|---|---|---|
| AC-01 <happy path> | <e.g. request within limit is served> | unit + e2e | ¦<path/to/tests>¦ | <served normally> |
| AC-02 <error path> | <e.g. request over limit is rejected> | unit + e2e | ¦<path/to/tests>¦ | <rejected, caller told the limit was hit> |
| AC-03 <authorization> | <e.g. caller without rights is refused> | integration | ¦<path/to/tests>¦ | <refused, action not performed> |
| AC-04 <domain invariant> | <e.g. invariant holds after the operation> | integration | ¦<path/to/tests>¦ | <invariant still true> |

<!-- Quick: below the table record the real dependency, seed and cleanup for each integration row. -->
- Quick integration evidence: <AC and test name → real dependency, seed strategy, per-test or per-suite cleanup>.

## Edge cases / error paths

<!-- Each error / authorization AC gets its OWN dedicated row — never folded into a happy path. -->
<!-- Add the boundary & failure cases the spec implies. Outcome named in plain words. -->

- <missing required identifier> → expected: <named outcome>
- <malformed input> → expected: <named outcome>
- <dependency unavailable> → expected: <the spec's fallback behaviour, e.g. fail-open / fail-closed>

<!-- Quick: fill one scenario per numeric NFR, with rate, duration, metric and threshold. -->
- Quick load evidence: <numeric NFR → rate, duration, metric and threshold>.
<!-- Quick with no numeric NFR: replace the load bullet with the following literal. -->
<!-- N/A: no numeric NFR to load-test. -->
<!-- Standard / full: omit the Quick prompts and bullets here; fill Test data and NFR validation below. -->

## Test data

<!-- How test data is built and torn down. Seed = factories/fixtures for the entity shape -->
<!-- (read data-model.md if present). Cleanup boundary matters: no cleanup → flaky suite → CI block. -->

- Seed strategy: <factories / fixtures matching data-model.md entities>.
- Integration dependency: an ephemeral real dependency (throwaway container), NOT a mocked store.
- Cleanup boundary: <per-test | per-suite> — reset state so runs are independent.

## NFR validation (load)

<!-- One scenario per NUMERIC NFR from spec.md §6. If no NFR carries a number → N/A, do NOT invent one. -->
<!-- Tool stays generic: the load tool already in your repo, or e.g. k6 / Locust. -->

- <NFR: p95 latency ≤ N ms> → scenario: <target rate> for <duration>, assert <metric> ≤ <threshold>.
- <NFR: throughput ≥ N req/s> → scenario: sustain <rate> for <duration>, assert no error-rate regression.

<!-- If spec.md §6 has no numeric NFR: -->
<!-- N/A: no numeric NFR to load-test. -->

## CI placement

<!-- Advice, not pipeline config — the gate stage and the repo's CI own the real wiring. -->

- On every change: <unit, contract — the fast suites>.
- On schedule / pre-release: <e2e, load — the heavier suites>.
`;

// prettier-ignore
export const REVIEW_TEMPLATE = md`
---
verdict: pending          # PASS | CHANGES REQUESTED | pending
reviewed_at: "<YYYY-MM-DD>"
base: "<branch.base sha from .sdd.json — the whole diff is taken from here, also on the default branch>"
head: "<HEAD sha>"
diff_fingerprint: "<canonical reviewed-scope hash from stages/review.md §Scope>"
reviewer: { providerInstanceId: "<id>", model: "<model>", options: {} }   # fresh context: yes
stage1_open: 0            # must be 0 for PASS
---

# Review — <slug> — <YYYY-MM-DD>

## Scope

<!-- instruction: written BEFORE the first question. Use stages/review.md §Scope for the
path set from ¦branch.base¦ and its fingerprint at every check. Give the scope stat, commit
list and actual changed paths from gate evidence. List excluded administrative files and
unrelated foreignDirty paths. Any foreign overlap with SDD blocks the review. Reviewer
role, model as configured, fresh context: yes, did not write any of the code or tests. -->

- Diff: <files changed, insertions, deletions, untracked files>
- Commits / evidence: <short shas with SDD-Task trailers, or evidence ids E<n>>
- Out of scope (foreignDirty, not SDD's): <paths, or none>

## Findings

<!-- instruction: appended one by one as each is resolved. Cited only (file:line). Format:
- **[stage-N] headline** — file:line; AC: id|n/a; problem; suggested.
  Resolution, stage-1: Fix now (task T<n>) → closed only when a fresh re-review no longer reports it
  (or the reviewer withdraws it in writing). Stage-1 findings are never deferred, accepted or dismissed.
  Resolution, stage-2: Fix now (task T<n>) | Defer (spec §8 row: owner, due) | Accept (user-decision, why). -->

- <none yet>

## AC trace (end to end)

<!-- instruction: ONE ROW PER spec §5 AC — not only the ACs the diff claims. Story → ≥1 AC → §6 flow →
data model → contract → task → test package + test (the evidence acTrace names the AC id) → commit
(SDD-AC trailer) or gate evidence → result. UI ACs add ux flow → screens state. A chain that cannot
be ✓ is a stage-1 finding. -->

| AC | Story | Flow (§6 / ux) | Contract / data | Task | Test package · test | Commit / evidence | Result |
|---|---|---|---|---|---|---|---|
| AC-01 | US-01 | <flow> | <op / table> | T3 | ¦<path>¦ · <test name> | ¦<sha>¦ / E<n> | ✓ / ✗ |

## Gate evidence summary

- Unit: <result>. Integration: <result or NON-red + reason>. Lint / vet: <result>.

## Verdict

**<PASS | CHANGES REQUESTED>** — <one line why>. Open stage-1 findings: <0 for PASS>. Stage-2
findings fixed / deferred / accepted: <n / n / n>.
`;

// prettier-ignore
export const CHANGELOG_TEMPLATE = md`
# Changelog — <slug>

<!-- instruction: what changed + why, not a file list. Link the spec and the load-bearing ADRs.
Include the operational note (migrations, feature flags) the deployer needs. Keep it readable by
someone who didn't write the feature. -->

## <slug> — <one-line summary>

**What:** <the user-facing capability that now exists, in plain language>.

**Why:** <the problem it solves — link [spec](../spec.md) §1/§2; cite the key decision(s) — [ADR-NNNN](../adr/NNNN-...md)>.

**How to use:** <the endpoint/flow + an example, from [openapi.yaml](../contracts/openapi.yaml)>.

**Operational notes:**
- Migration: <e.g. "adds 000023_create_notification_preferences — applied on deploy; reverts cleanly">, or ¦<!-- none -->¦.
- Feature flag / config: <any>, or ¦<!-- none -->¦.
- Rollback: <how to back out — usually migrate down + revert the deploy>.

**Acceptance criteria delivered:** <AC-01 … AC-NN — the business outcomes now guaranteed>.
`;

// prettier-ignore
export const PR_BODY_TEMPLATE = md`
<!-- PR body scaffold. Forge-agnostic — same body for ¦gh pr create --body-file¦ or ¦glab mr create --description¦.
     Output for the user; only create the PR when the user explicitly asks. -->

## Summary

<1–3 sentences: what this PR ships and why. Link [spec](docs/features/<slug>/spec.md).>

## Acceptance criteria

<the AC this PR satisfies, each one line — the reviewer checks these against the diff>

- AC-01 — <business outcome> ✓
- AC-0N — <business outcome> ✓

## Design

- Spec: ¦docs/features/<slug>/spec.md¦
- Architecture: ¦docs/features/<slug>/sad.md¦
- Decisions: ¦docs/features/<slug>/adr/¦
- Data model + migration: ¦docs/features/<slug>/data-model.md¦ (migration ¦<NNNN>¦)
- API: ¦docs/features/<slug>/contracts/openapi.yaml¦
- Review: ¦docs/features/<slug>/_review/review-<date>.md¦

## Tasks (SDD-Task trailers)

<the per-task commits — ¦git log --grep SDD-Task¦>

## Verification

- Unit: <result>
- Integration: <result, or "CI — dependency-backed">
- Lint + vet: <result>
- Ran the feature: <what was exercised against the AC, with observed behaviour, or what was deferred and why>

## Operational notes

- Migration: <run-on-deploy + rollback>, or none.
- Feature flag / config: <any>, or none.
`;

// prettier-ignore
export const STATE_TEMPLATE = md`
{
  "version": 1,
  "protocol": "sigma-sdd/1",
  "slug": "<slug>",
  "title": "<feature title>",
  "createdAt": "<ISO-8601 timestamp>",
  "updatedAt": "<ISO-8601 timestamp>",
  "settings": { "depth": "standard", "artifactLanguage": "en", "autoCommit": true },
  "size": null,
  "surfaces": [],
  "stage": "discovery",
  "stages": {
    "discovery": { "status": "pending", "skipReason": null },
    "interview": { "status": "pending", "skipReason": null },
    "specify": { "status": "pending", "skipReason": null },
    "clarify": { "status": "pending", "skipReason": null },
    "ux": { "status": "pending", "skipReason": null },
    "design": { "status": "pending", "skipReason": null },
    "adr": { "status": "pending", "skipReason": null },
    "sequences": { "status": "pending", "skipReason": null },
    "data": { "status": "pending", "skipReason": null },
    "contracts": { "status": "pending", "skipReason": null },
    "screens": { "status": "pending", "skipReason": null },
    "tasks": { "status": "pending", "skipReason": null },
    "test-plan": { "status": "pending", "skipReason": null },
    "red": { "status": "pending", "skipReason": null },
    "green": { "status": "pending", "skipReason": null },
    "gate": { "status": "pending", "skipReason": null },
    "review": { "status": "pending", "skipReason": null },
    "ship": { "status": "pending", "skipReason": null }
  },
  "gates": {
    "discovery": { "status": "open", "selfCheck": null, "evidence": [] },
    "interview": { "status": "open", "selfCheck": null, "evidence": [] },
    "spec": { "status": "open", "selfCheck": null, "evidence": [] },
    "clarify": { "status": "open", "selfCheck": null, "evidence": [] },
    "ux": { "status": "open", "selfCheck": null, "evidence": [] },
    "sad": { "status": "open", "selfCheck": null, "evidence": [] },
    "adr": { "status": "open", "selfCheck": null, "evidence": [] },
    "sequences": { "status": "open", "selfCheck": null, "evidence": [] },
    "data": { "status": "open", "selfCheck": null, "evidence": [] },
    "contracts": { "status": "open", "selfCheck": null, "evidence": [] },
    "screens": { "status": "open", "selfCheck": null, "evidence": [] },
    "tasks": { "status": "open", "selfCheck": null, "evidence": [] },
    "test-plan": { "status": "open", "selfCheck": null, "evidence": [] },
    "review": { "status": "open", "selfCheck": null, "evidence": [] },
    "ship": { "status": "open", "selfCheck": null, "evidence": [] }
  },
  "evidence": [],
  "waivers": [],
  "branch": { "name": null, "base": null, "consent": null },
  "foreignDirty": {},
  "ownedWrites": {},
  "roles": {
    "analyst": [],
    "architect": [],
    "planner": [],
    "research": [],
    "workers": [],
    "ui": [],
    "qa": [],
    "review": []
  },
  "commands": { "unit": null, "integration": null, "lint": null, "vet": null, "build": null },
  "tasks": {}
}
`;
