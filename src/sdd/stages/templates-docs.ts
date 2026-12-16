/* oxlint-disable t3code/no-em-dash-copy -- agent-facing protocol text, upstream punctuation kept */
import { md } from "./util";

// prettier-ignore
export const IDEA_BRIEF_TEMPLATE = md`
---
status: Draft
owner: "<idea owner>"
updated_at: "<today YYYY-MM-DD>"
depth: "<quick | standard | full — the depth setting>"
---

# Idea brief — <slug>

<!-- instruction: Eight short sections; keep these headings verbatim for later stages.
Preserve the four frontmatter keys. Readiness belongs in §7, not in a new status/schema.
Use artifact language for prose. Evidence labels and readiness tokens stay as written.
Material assertions distinguish owner-reported / source-verified / assumption / unknown.
Preserve technical names in raw words, evidence, and existing/owner-required constraints;
do not turn an interview into architecture design, a specification, or an implementation plan.
Explicit None identified / Not established is valid; never pad a section with invented facts. -->

## 1. Raw idea

<!-- instruction: The owner's actual initial words, verbatim. Preserve the baseline when the
direction changes; later accepted changes belong in §7. Never replace it with a polished rewrite. -->

## 2. Problem

<!-- instruction: Concrete observed/reported problem, impact and observable desired outcome.
Label the origin of material claims; numbers only if supplied or verified. Source references
can point to the compact evidence entries in §6. Separate a proposed solution from the problem. -->

## 3. Users

<!-- instruction: Affected actors and situations, including operators for technical changes.
Do not invent segments or speak for an absent stakeholder without labeling the assumption. -->

## 4. Why now

<!-- instruction: Real trigger or urgency and its origin; if none, say no trigger established.
Do not infer a deadline from enthusiasm. -->

## 5. Out of scope

<!-- instruction: Agreed exclusions with reasons and existing/owner-required constraints to
preserve. Constraints may name technologies. Distinguish confirmed constraints from proposals. -->

## 6. Risks

<!-- instruction: Weakest consequential assumption first; include reversibility/ownership where
relevant. Keep a compact evidence ledger: claim/question | class | source/origin | finding/limit.
Source-verified entries cite an inspected URL+date or file+section/line (+ revision if known).
Label research limitations, contradictions, and whether critique was independent or inline.
Do not turn a predicted failure or an owner's confirmation into independent factual evidence. -->

## 7. Recommendation

<!-- instruction: Chosen direction, observable intended result, major tradeoff, rejected
credible alternatives and reasons. Distinguish owner-accepted decisions from proposals.
Write Outcome: ready-for-specify | needs-evidence | reframe | stop. (No roadmap outcome: a
too-large idea is a reframe to its first deliverable slice.)
Ready requires confirmed consequential choices and no blocking unknowns. No new scope by inference.
Name the next action; a learning experiment may be the right result instead of implementation. -->

## 8. Open questions

<!-- instruction: Each material unknown: consequence | blocking/nonblocking | verification
action | owner (or explicitly unassigned). Include unsupported facts and unconfirmed decisions.
None identified is valid. Budget exhaustion or request for summary does not resolve anything. -->
`;

// prettier-ignore
export const CONTEXT_TEMPLATE = md`
---
status: Living
updated_at: "<today YYYY-MM-DD>"
---

# Domain Context — <slug or repo>

<!--
CONTEXT.md is the domain glossary — not a spec and not a scratch pad. NO implementation
detail here (no datastore/broker/framework names, no API contracts) — only domain words
and the boundaries between them. Implementation choices live in the SAD and ADRs; behaviour
lives in spec.md.

Terms get fixed inline, the moment they surface in an interview / spec / review — never
batched «I'll consolidate later». Empty H2 → prune before commit; keep only the sections
that carry real content. ## Glossary is mandatory; the other two are optional.
Repo-root CONTEXT.md is project-wide; docs/features/<slug>/CONTEXT.md is feature-scoped and
wins on conflict.
-->

## Glossary

<!-- One line per term: name · one-sentence canonical definition · one-sentence boundary
     (what it is NOT / the concept it gets confused with). Alphabetical once there are a few. -->
- <term> — <one-sentence definition>. NOT <concept it's confused with + how it differs>.

## Invariants

<!-- Domain rules that hold across the whole feature/codebase — phrased «X always must / can
     never». These are rules ABOVE any single acceptance criterion, not spec AC. Prune the
     section if there are none. -->
- <invariant in the form «X always must / can never …»>

## Out of scope

<!-- Concepts the author explicitly placed outside this domain, with a one-line reason — so
     nobody re-litigates them in six months. Prune the section if there are none. -->
- <out-of-scope concept · reason it's excluded>
`;

// prettier-ignore
export const ARCHITECTURE_MAP_TEMPLATE = md`
---
status: current
mode: current            # current (brownfield scan) | greenfield-bootstrap (target foundation)
updated_at: "<YYYY-MM-DD>"
reflects_commit: "<short HEAD at the scan or last refresh; freshness test in the discovery stage>"
# machine-readable keys — filled from findings; "" = unknown, NEVER guessed.
# The gate stage's command detection reads test_cmd/lint_cmd right after an explicit user command.
language: ""             # primary language/runtime, e.g. "go 1.22"
build_cmd: ""            # the command that builds the repo
test_cmd: ""             # unit-test command the repo actually uses
lint_cmd: ""             # lint command the repo actually uses
migration_tool: ""       # e.g. "golang-migrate", "alembic", "prisma migrate"
frontend: ""             # "" = no frontend; else the framework/kit, e.g. "react + tailwind"
---

# Architecture map — <repo name>

> The **current** architecture (what exists today), produced by discovery and read by
> specify / design / data / red / green. Refresh when the freshness test of the discovery
> stage fails (a non-SDD path changed since ¦reflects_commit¦). This is generated; a
> hand-maintained architecture document, if present, is authoritative and reconciled below —
> not replaced.

## Stack

<!-- instruction: primary language(s) + frameworks + versions, build/test tooling. Cited. -->

- Language / runtime: <…> (¦file¦)
- Frameworks: <…>
- Build / test / lint: <commands the repo uses — feeds command detection>

## C4 — system as it is

<!-- instruction: a C4 Context + Container of WHAT EXISTS (not a target design). Real names. -->

¦¦¦mermaid
C4Container
    title Current containers — <repo>
    Person(user, "<actor>", "<role>")
    Container(mod_a, "<module>", "<tech>", "<responsibility>")
    ContainerDb(store, "<datastore>", "<engine>", "<what it holds>")
    Rel(user, mod_a, "<how>")
    Rel(mod_a, store, "<how>")
¦¦¦

## Module inventory

<!-- instruction: one row per top-level module/package, with its layers + where it's wired. -->

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| <name> | ¦<path>¦ | domain/app/infra/ports | ¦<file:line>¦ | <one line> |

## Conventions (cited — the rules a new feature must match)

<!-- instruction: the cross-cutting patterns, each with ONE cited example. These are what design/
implement must conform to. -->

- **Module wiring / registration:** <pattern> — e.g. ¦<file:line>¦
- **Error handling:** <pattern> — ¦<file:line>¦
- **IDs:** <pattern> — ¦<file:line>¦
- **Persistence / DB access:** <pattern> — ¦<file:line>¦
- **Migrations:** <naming + tool> — ¦<file>¦ (the convention the data stage detects and follows)
- **Tests:** <unit/integration style + harness + where test packages live> — ¦<file:line>¦
- **Inter-module communication:** <direct call / events / HTTP> — ¦<file:line>¦
- **UI / styling (if a frontend exists):** <component library + styling approach> — ¦<file:line>¦ (the ¦ui¦-layer work composes these — detail in §Frontend below)

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|

## Frontend / UI foundation

<!-- instruction: fill ONLY if the repo has a frontend (web / mobile / desktop). This is the UI to
REUSE — the design system + components the new ¦ui¦-layer work must COMPOSE / EXTEND, never reinvent.
Skip with <!-- N/A: no frontend --> for a backend-only repo. Cite a file for each. -->

- **Component library / design system:** <in-repo shared UI and/or a 3rd-party kit> — ¦<path>¦
- **Design tokens:** <colors / spacing / typography source — theme config / CSS vars / token file> — ¦<file>¦
- **Styling approach:** <the one this repo uses> — ¦<file>¦
- **Shared primitives:** <the existing building blocks: Button, Input, Card, Modal, …> — ¦<path>¦
- **State / data-fetching:** <store + server-cache lib, if any> — ¦<file>¦
- **Closest UI precedent:** a new screen/component looks like ¦<existing screen/component>¦ (¦<file:line>¦)

## Where things live / closest precedents

<!-- instruction: a short guide — "a feature like X lives here and looks like <precedent>". Helps
design slot the new feature in and helps the workers copy the right pattern. -->

- A new <kind> feature → ¦<path>¦, modelled on ¦<existing feature>¦ (¦<file:line>¦).
- A new screen / UI component → composed from the existing design system (§Frontend), modelled on ¦<existing screen/component>¦ (¦<file:line>¦).

## Constraints & known tech-debt

<!-- instruction: things a new feature must respect or work around — version pins, a module that
forbids edits, an in-flight migration, a deprecated pattern. Feeds spec §2 / SAD §2 + §11. -->

- <constraint / debt> — <impact on new work>

## Reconciliation with the authored architecture doc

<!-- instruction: if an authored architecture document exists, note alignment + any drift found.
If none, say "no authored architecture doc; this map is the current reference." -->
`;

// prettier-ignore
export const SPEC_TEMPLATE = md`
---
status: Draft
owner: "<feature owner>"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "<today YYYY-MM-DD>"
feature_size: "<XS/S/M/L/XL from the state file>"
---

# Spec — <slug>

<!-- instruction: one-line links to inputs used.
> **Glossary:** [CONTEXT](./CONTEXT.md) (if present)
> **Reference module / docs / channels used:** name the specific paths/queries read, or «None — only the interview + CONTEXT».
Do not mention competitive-research or ideation scratch work here — those inform §1, they are not inputs to cite. -->

## 1. Context

<!-- instruction: 3–4 paragraphs.
¶1 What we're solving — the concrete problem from the interview, for whom (cite a user segment).
¶2 Why now — the trigger (incident, contract, deadline, strategic shift).
¶3 The committed approach — 1–2 sentences. For M+/L this is the recommendation from the ideation pass; for XS/S it's the obvious direction from the deep-dive.
¶4 (optional) Traceability context — reference-module patterns or quoted sources, AND the slot where document-review Override resolutions emit «Decision override: <headline> — rationale: <reason>» bullets.
This section is WHAT + WHY, not HOW. Do NOT name a concrete datastore / broker / framework / library here — that belongs to design. -->

## 2. Goals

<!-- instruction: 2–3 measurable strategic outcomes as a bullet list. Each is a manifestation of the committed approach (§1 ¶3). No raw numbers here — numbers live in §7 KPIs. -->

## 3. Non-goals

<!-- instruction: 3–4 explicit non-goals, each one sentence + a reason. Keeps scope honest. -->

## 4. User stories

<!-- instruction: ≥5 user stories, no upper cap. Enough to cover every role in the CONTEXT glossary + every goal in §2. Format:

### US-NN: <3–6 word action title>
**As a** <role from CONTEXT glossary>
**I want** <action>
**So that** <observable benefit>

Roles ONLY from the glossary (no invented ¦user¦/¦admin¦). Each US is covered by ≥1 AC in §5. -->

### US-01: <title>

**As a** <role>
**I want** <action>
**So that** <benefit>

## 5. Acceptance criteria

<!-- instruction: ≥1 AC of EACH of the 5 coverage types, no upper cap. Format:

### AC-NN (US-XX) — <coverage type>
**Given** <business preconditions: actor role, state of their domain objects, prior events>
**When** <business action from the actor's perspective>
**Then** <observable business outcome: actor sees X / system blocks Y and explains Z / system records W>

AC = business-observable outcome from the actor's perspective. NOT how the system does it.

FORBIDDEN in AC text (zero tolerance — document review F6 + pre-write regex):
- HTTP verbs (GET/POST/PUT/PATCH/DELETE)
- URL paths (/things, /things/{id}, /api/v1/...)
- status-code numerics in the body (200/201/400/401/403/404/409/5xx)
- error-code strings matching ¦[a-z_]+\.[a-z_]+¦ (e.g. order.not_owner)
- JSON fragments / payload bodies ({field: "value"})
- SQL / DB constructs (UNIQUE, FK, raw INSERT/SELECT/UPDATE, constraint names)
The technical mapping for these lives in the contracts and data stages. Here: only what the actor observes.

Allowed: glossary roles, domain-invariant NAMES as natural-language phrases («no published lessons», «unique sequence per course»), glossary domain objects.

The 5 mandatory coverage types (≥1 each):
1. happy — actor does the main flow → system records the outcome and confirms.
2. error — actor submits invalid input → system blocks it and explains the reason in plain language.
3. authorization — actor lacks permission → system denies access OR hides existence (rationale in business terms).
4. domain invariant — actor violates a named invariant → system blocks and names the invariant plainly.
5. cross-context — actor's action depends on state in another bounded context → system enforces the cross-context rule.

Tag each AC with its US-NN. Concurrent edge → add as AC-NNb, still in business language. -->

### AC-01 (US-01) — happy path

**Given** an authorized <role> owns a draft <domain-object>
**When** the <role> attempts to publish the <domain-object>
**Then** the system records it as published and confirms to the <role>

### AC-02 (US-01) — domain invariant violation

**Given** an authorized <role> owns a draft <domain-object> with no child <sub-objects>
**When** the <role> attempts to publish it
**Then** the system blocks the publication and tells the <role> that at least one <sub-object> is required first

## 6. Non-functional requirements

<!-- instruction: table, recommended floor (not a cap). Targets are NUMERIC (≤250ms, ≥30 req/s, 99.9%) — no adjectives («fast», «high»). Measurement = a concrete production metric. Unknown number → TBD with owner+due in §8, never «fast». -->

| Aspect | Target | Measurement |
|---|---|---|
| Latency p95 <write operation> | ≤ <N ms> | <metric source> |
| Latency p95 <read/list operation> | ≤ <N ms> | <metric source> |
| Throughput | ≥ <N req/s> per instance | smoke test in CI |
| Availability | 99.X% | monthly SLO window |
| <Concurrency / Accuracy> | <safety guarantee> | <how enforced> |

## 6.1 Security / privacy

<!-- instruction:
- Data classification: public / internal / confidential / regulated (one word + 1-sentence rationale).
- Personal data touched: none, OR list new fields with type + sensitivity.
- AuthZ/AuthN impact: which capabilities / permission checks are added, which checks run (e.g. «repo always filters by the caller's org»). Stay surface-neutral — no endpoint/route language here; design derives the surfaces and contracts the endpoints.
- Abuse cases (3–5): cross-tenant access, draft/data leak, injection through URL/text fields, spam-create with a rate limit, optional token misuse — each with the business response (deny vs hide-existence; rationale, not status codes).
- Security review verdict: Required (M+ / new authz boundary / new PII) or N/A with a concrete reason. -->

- **Data classification:** <...>
- **Personal data touched:** <...>
- **AuthZ/AuthN impact:** <...>
- **Abuse cases:**
  - <cross-tenant>: <business response>
  - <data-leak>: <how hidden>
  - <spam>: rate limit <N per minute per user>
- **Security review:** <Required / N/A with reason>

## 7. Metrics / KPIs

<!-- instruction: ≥3 KPIs, no upper cap, each baseline → target with a timeframe. baseline=0 OK for a new feature; baseline=TBD requires a measurement plan inline. -->

- **<metric 1>** — baseline: <...>, target: <... within ... days>.
- **<metric 2>** — baseline: <...>, target: <...>.
- **<metric 3>** — baseline: <...>, target: <...>.

## 8. Open questions

<!-- instruction: ZERO or more open questions — list only what is really unresolved, never invent a question to fill the section. Format: ¦- [ ] <question>? Default now: <X>. — owner: <name/role>, due: <date or stage trigger like "before tasks">¦. Every question (including each TBD number from §6 and each Save-as-OQ) has an owner + due — a lone «TBD» is an anti-pattern. With none, delete the rows below and write exactly: None — no open questions. -->

- [ ] <question>? Default now: <...>. — owner: <name/role>, due: <date or stage>
`;

// prettier-ignore
export const UX_FLOWS_TEMPLATE = md`
---
status: draft            # draft | approved
feature_size: "<XS|S|M|L|XL — mirror of the state file>"
updated_at: "<YYYY-MM-DD>"
---

# UX flows — <feature>

> User flows for every UI-touching §4 user story, produced by the ux stage (after clarify,
> before design) and read by design (evidence for the target-surface + UI-architecture
> decisions), sequences (UI-driven flows align on SCR ids), screens (details every inventory
> row) and the test plan (the e2e-through-UI paths). **Always markdown + mermaid ¦flowchart¦**,
> whatever the design tool — this artifact is flow-altitude, not visual design.

## Platform decisions

<!-- instruction: the posture these flows assume — default from the repo's design-system posture
     (architecture map §Frontend); a deviation is named + justified. Plus per-feature interaction
     decisions at flow altitude (navigation shape, modality — dialog vs page, wizard vs single
     form). NO visual design, no component choices — that's screens. -->

- **Posture:** <mobile-first | desktop-first | responsive-both> — <«per design-system» or the deviation + why>
- <other platform-level decisions, one per line>

## Screen inventory

<!-- instruction: every distinct screen the flows visit — the SCR-NN ids are the downstream
     contract (screens details each; sequences may reference them). entry = how the user lands
     there; exit = where they leave to. -->

| ID | Screen | Purpose | Entry | Exit |
|---|---|---|---|---|
| SCR-01 | <name> | <one line> | <from where> | <to where> |

## Flows

<!-- instruction: ONE flow per UI-touching §4 user story — the happy path + the alt/error branches
     its §5 ACs demand. Nodes reference SCR-NN ids from the inventory. Labels may translate per
     artifact language; mermaid keywords and SCR ids never do. Each flow is followed by its prose
     account (the confirmation channel). -->

### Flow: <US-n — name>

¦¦¦mermaid
flowchart TD
    A[SCR-01 <screen>] -->|<action>| B{<decision>}
    B -->|<ok>| C[SCR-02 <screen>]
    B -->|<error>| D[SCR-01 <error state>]
¦¦¦

<one-paragraph prose account: the happy path + every branch, in plain words>

## AC coverage

<!-- instruction: every UI-touching §5 AC → the flow / node / branch that shows it, or an explicit
     N/A with a one-line reason. The structural self-check counts this table. -->

| AC | Shown by | Notes |
|---|---|---|
| AC-01 | Flow US-1 → <branch/node> | <…> |
`;
