/* oxlint-disable t3code/no-em-dash-copy -- agent-facing protocol text, upstream punctuation kept */
import { md } from "./util";

// prettier-ignore
export const SAD_TEMPLATE = md`
---
status: Draft
owner: "<Architect / Tech Lead>"
reviewers: ["<Tech Lead>", "<Security Lead>"]
updated_at: "<today YYYY-MM-DD>"
feature_size: "<from the state file: XS/S/M/L/XL>"
target_surfaces: []  # filled in §4 — subset of: backend-service | web-frontend | mobile-app | desktop-app | cli | worker | library-sdk. Read (never re-derived) by sequences/contracts/screens/tasks/test-plan/review
---

# Software Architecture Document — <slug>

<!-- 12 Arc42 sections. Empty section → <!-- N/A: <one-line reason> -->. -->
<!-- C4 Context (L1) lives inline in §3. C4 Container (L2) lives inline in §5. -->
<!-- Numbers in §10 come VERBATIM from spec.md §6 NFR — no inventing, no rounding. -->

## 1. Introduction and goals

<!-- 🎯 Why: durable memory of «what + the three dominant qualities + who cares». A year from
     now nobody recalls which three qualities were critical for this system.
     📋 Write: 1 ¶ intent + 3 lines of top-3 quality goals + a stakeholders table.
     ¶4 is the override slot — document-review ¦Override¦ resolutions emit «Decision override: <headline>
     — rationale: <reason>» bullets here so downstream stages see the deliberate choice. -->

**Intent.** <One paragraph from spec §2 Goals — what we're building and for whom.>

**Top-3 quality goals (1-liners; full scenarios in §10):**

1. <e.g. "Availability under partial failure of a downstream module">
2. <e.g. "Read performance for the dashboard under data-scale growth">
3. <e.g. "Recoverability with <30 min RTO">

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| <author role from glossary> | <feature usage> | No |
| <consumer role from glossary> | <read usage> | No |
| Tech Lead | SAD approval | Yes |

<!-- Decision overrides (¶4) — populated by the document-review resolution loop, empty otherwise. -->

## 2. Constraints

<!-- 🎯 Why: §4 strategy only works when §2 has fixed WHAT IS ALREADY FIXED — stack, versions,
     deadline, regulatory. This is an input, not an output.
     📋 Write: four blocks — Technical / Organisational / Conventions / Regulatory.
     📌 Pin versions («<datastore> 18», not «<datastore>»); «Q3 deadline — hard», not «ideally».
     Never N/A — every feature inherits at least Conventions + Technical. -->

**Technical.**
- <Language + version>
- <Framework(s) + version>
- <Datastore(s) + version>
- <Architecture convention — e.g. the layering style from the project convention file>

**Organisational.**
- <Effort budget — e.g. 3 person-weeks>
- <Deadline — e.g. 2026-Q3 hard>
- <Team composition>

**Conventions.**
- <Link to the project's convention file>
- <Naming, ID strategy, error-handling pattern>

**Regulatory / external.**
- <e.g. data-retention / deletion behaviour per ADR-NNNN>
- <e.g. applicable compliance controls, or N/A with a reason>

## 3. Context and scope

<!-- 🎯 Why: draws the SYSTEM BOUNDARY — who talks to it from outside, where the trust zone ends.
     Without §3, §5 and §8 (authorization) blur — unclear what's «inside» vs «outside».
     📋 Write: 2–3 sentences of business context + an external-systems table + a C4Context block.
     📌 «External: none (deliberate, no third-party in v1)» is itself a decision worth stating.
     Trust boundary — the line past which you don't trust data without checking it.
     Never N/A — greenfield still draws the planned actors + external systems. -->

<Business context in 2–3 sentences. What the system does for whom.>

<!-- brownfield: <one-line scan summary> (or «N/A — greenfield repo» if no source existed) -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| <author role> | Person | <what they do> |
| <external service> | System (internal/external) | <interaction> |
| <identity provider> | System (external) | <provides auth tokens> |

**C4 Context (L1):** <!-- syntax → self-check.md §Mermaid. Real names, no <placeholder> stubs. -->

¦¦¦mermaid
C4Context
    title <feature> — System Context

    Person(actor, "<Actor role>", "<intent>")
    System(app, "<Our system>", "<one-sentence description>")
    System_Ext(ext, "<External system>", "<one-sentence description>")

    Rel(actor, app, "<interaction>", "<protocol>")
    Rel(app, ext, "<interaction>", "<protocol>")
¦¦¦

## 4. Solution strategy

<!-- 🎯 Why: the 3–4 STRATEGIC PILLARS every ADR grows from. Without §4 each ADR looks random —
     there's no umbrella. ⭐ The densest section — the blast-radius gate fires almost always here
     (decisions are irreversible + multi-module).
     📋 Write: 3–4 choices; each a heading + 2–3 sentences of rationale.
     📌 «Store content as a table of typed blocks» is a pillar — ADR-0001 grows from it.
     📌 The FIRST decision is the target-surface selection → frontmatter target_surfaces, then the
     UI-architecture decision per UI surface (SSR/SPA/hybrid; native/cross-platform). -->

**Top strategic choices (the seeds for ADRs):**

1. **<e.g. Module isolation through events>** — <2–3 sentences citing quality goals + constraints>.
2. **<e.g. Single-store persistence>** — <2–3 sentences>.
3. **<e.g. Server-rendered read side>** — <2–3 sentences>.

Each tactical decision in later sections should trace to one of these seeds. Tactical decisions that *contradict* a strategic choice are red flags — surface them in §11.

## 5. Building block view

<!-- 🎯 Why: INTERNAL DECOMPOSITION — modules, containers, datastores. The static topology: who
     may talk to whom. Without §5, §6 (the flows) has no vocabulary of participants.
     📋 Write: 1 ¶ on the style (layered / hexagonal / clean / event-driven) + a folder tree + a
     C4Container block.
     📌 Draw ONE Container per declared ¦target_surface¦ (frontmatter): a fullstack
     [backend-service, web-frontend] = a backend-API container + a web/SPA container; a
     [backend-service, mobile-app] = the API + the mobile app. The Container(web, …) line below is
     just one surface's container — swap/add per what was declared in §4.
     📌 e.g. «web app, content API, media worker, datastore, object store, CDN». -->

<One paragraph: layered / hexagonal / clean / event-driven, and why.>

**Internal decomposition:**

¦¦¦
<e.g. modules/<feature>/>
├── domain/       <entities + sentinel errors>
├── app/          <use cases / services>
├── infra/        <repository + integration impl>
├── ports/        <handlers, DTOs, error mapping>
└── wiring        <self-wiring entry point>
¦¦¦

**C4 Container (L2):** <!-- syntax → self-check.md §Mermaid. Real names, no <placeholder> stubs. ONE Container per declared target_surface; the web container below is one example surface. -->

¦¦¦mermaid
C4Container
    title <feature> — Containers

    Person(actor, "<Actor>")

    Container_Boundary(app, "<Our system>") {
        Container(web, "<Web/UI>", "<technology>", "<purpose>")
        Container(api, "<API/handler>", "<technology>", "<purpose>")
        ContainerDb(db, "<Datastore>", "<technology>", "<purpose>")
    }

    System_Ext(ext, "<External>", "<purpose>")

    Rel(actor, web, "<interaction>", "<protocol>")
    Rel(web, api, "<calls>")
    Rel(api, db, "<reads/writes>", "<driver>")
    Rel(api, ext, "<emits>", "<protocol>")
¦¦¦

## 6. Runtime view

<!-- 🎯 Why: the RUNTIME FLOW of 1–2 critical scenarios — who talks to whom, when, in what order.
     Without §6, §5 is just boxes with no life.
     📋 Write: a Mermaid sequenceDiagram. Participants use the GENERIC ROLE vocabulary shared with the
     sequences stage — user (actor), client, ui, service, data-store, external-system, message-bus —
     never a §5 container name and never a technology. A legend line under each flow maps every role
     used to its §5 container NAME (the name, not its technology). A role no §5 container backs is
     still drawn, flagged «not in §5 — for design».
     Messages are semantic («saves a draft»), NO HTTP verbs / paths / status codes — endpoint-level
     detail arrives at the contracts stage.
     📌 e.g. «user → ui: composes draft → ui → service: save». Seed the primary flow(s) here;
     the sequences stage then covers every §5 AC (no cap) in the same vocabulary and never rewrites
     this block. Never N/A for M+; XS/S keeps ≥1 happy-path flow. Use client instead of ui/user when
     no UI surface is declared. -->

**Critical flow 1: <flow name>**

¦¦¦mermaid
sequenceDiagram
    actor U as user
    participant UI as ui
    participant S as service
    participant D as data-store
    U->>UI: <action>
    UI->>S: <call>
    S->>D: <write>
    D-->>S: ok
    S-->>UI: result
    UI-->>U: confirmation
¦¦¦

Participants: ui = <§5 container name>, service = <§5 container name>, data-store = <§5 container name>

**Critical flow 2: <e.g. async event propagation>** — <if applicable, otherwise N/A>.

## 7. Deployment view

<!-- 🎯 Why: the TOPOLOGY DevOps must know without reading the deploy charts — how many replicas,
     where the background worker lives, AT WHAT NUMBERS we scale.
     📋 Write: 2–3 sentences on topology + monitoring + concrete threshold numbers.
     📌 e.g. «500 authors → partition by quarter» (not «we'll think about scale later»).
     🎯 N/A allowed for XS/S that reuses an existing deployment unit with no change.
     Deployment-diagram scaffold → templates/deployment.md. -->

<Topology in 2–3 sentences. Where it runs, replicas, scaling thresholds.>

**Monitoring:**
- <Metrics — e.g. ¦<metric_name>¦>
- <Alerts — e.g. «worker lag > 10 min → page on-call»>
- <Tracing — e.g. spans on the request boundary>

**Scaling thresholds:**
- <e.g. comfortable in one table up to N rows/year>
- <e.g. partition by quarter above N rows/year>

<!-- For XS/S with no deployment change: <!-- N/A: reuses existing deployment unit, no infra change --> -->

## 8. Crosscutting concepts

<!-- 🎯 Why: CROSS-CUTTING PATTERNS spanning several modules: logging, errors, authorization, ID
     strategy, events, caching. ⭐ The second-densest section. A pattern inside one module is NOT
     here; a project-wide convention belongs in the convention file.
     📋 Write: a table — concept / convention / where defined. One row per concept.
     📌 e.g. «sortable time-based IDs generated in the app layer» as a default from the convention file. -->

| Concept | Convention | Where defined |
|---|---|---|
| Logging | <e.g. structured, fields ¦module=<name>¦> | <convention file §X or here> |
| Authentication | <e.g. token-based via middleware> | <convention file §X> |
| Error handling | <e.g. domain sentinel → ports error mapping → JSON> | <convention file §X> |
| ID strategy | <e.g. sortable time-based ID in the app layer> | <convention file §X> |
| Internationalisation | <e.g. N/A, single language> | — |
| Observability | <e.g. tracing on the request boundary> | — |
| Events | <module-specific patterns, if any> | <here> |

## 9. Architecture decisions

<!-- 🎯 Why: the SCORED INDEX of every considered decision and the reverse index onto the adr/
     folder. ¦ls adr/¦ gives the files; §9 gives the semantics — the blast-radius scores, why a
     decision has (or has no) ADR, which SAD section it attaches to.
     📋 Write: one row per considered decision — every ADR file, every inline decision, every waived
     one. The three criteria are yes/no; Score is n/3. Outcome is exactly one of «ADR Accepted»,
     «Inline», «Proposed waiver (P<n>)» (only while the fresh review runs) or «Waived (W<n>)».
     📌 Score 2/3 or 3/3 ⇒ an Accepted ADR. The only alternative is a reviewed waiver (reviewer
     CONCUR in the saved report, or the user's verbatim words) — proposed first, closed after the
     review and the user's go-ahead. No quota: zero ADRs is legal; then keep the table and add the
     line «No ADR: <why>» plus an adr-zero waiver (reviewer CONCUR or the user's words), required
     even when no decision scored 2+. The gates still pass — never «waived».
     📌 e.g. «0001 | Store content as a table of typed blocks | yes | yes | yes | 3/3 | ADR Accepted | §4». -->

| # | Decision | Irreversible | Multi-module | Alternatives | Score | Outcome | Section |
|---|---|---|---|---|---|---|---|
| <NNNN> | <imperative — e.g. "Use a sliding-window counter for rate limiting"> | yes | yes | no | 2/3 | ADR Accepted | §<N> |
| — | <decision kept inline> | no | no | no | 0/3 | Inline | §<N> |
| — | <decision that scored 2+ without an ADR> | yes | no | yes | 2/3 | Waived (W<n>) | §<N> |

ADR files live under ¦docs/features/<slug>/adr/NNNN-<title>.md¦.

<!-- Waiver reasons, one line each, written when §9 is closed:
     W<n> — <decision>: reviewer CONCUR in <report path + hash> | user: "<verbatim words>" — <why an ADR adds nothing>
     No ADR: <why> (zero-ADR waiver W<n>: reviewer CONCUR in <report path + hash> | user: "<verbatim words>") -->

## 10. Quality requirements

<!-- 🎯 Why: the QUALITY TREE — take a goal from §1 and break it into concrete leaves: tests,
     metrics, configs, drills. ⭐ Without §10, §1 is a manifesto. With §10 each declaration maps
     to something PROVABLE.
     📋 Write: per §1 goal — When / Then / How-verify. Numbers from spec §6 NFR VERBATIM (don't
     round ≤250ms to ≤300ms — that's a document-review F6 hit).
     📌 e.g. «p95 ≤ 500 ms on a block update, verified by a 100 req/s load test». -->

Each top-3 goal from §1 expanded into a full scenario:

**QG-1. <quality attribute>**
- **When:** <trigger condition>
- **Then:** <expected behaviour with numbers from spec §6 NFR>
- **How verify:** <test / chaos drill / load test / metric>

**QG-2. <quality attribute>**
- **When:** <trigger>
- **Then:** <expected>
- **How verify:** <how>

**QG-3. <quality attribute>**
- **When:** <trigger>
- **Then:** <expected>
- **How verify:** <how>

## 11. Risks and technical debt

<!-- 🎯 Why: ⭐ collects EVERYTHING that can break — not only the technical. Without §11 risks get
     discussed at standups and lost; debt lives only in the head of whoever accepted it.
     📋 Write: a risk/debt table — severity — mitigation — owner. Accepted debt in its own block.
     📌 The first risk is often a product risk, not a technical one. That's normal. -->

<!-- Severity literals: Low / Medium / High for regular risks; "Open question" for rows created by
     a Save-as-OQ resolution during the walk. -->

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| <e.g. Worker lag may reach hours during a downstream outage> | Medium | <alert >10 min, on-call playbook, retry backoff> | <DevOps> |
| <e.g. No event-schema versioning in v1> | Medium | <ADR-NNNN planned for v2, tolerate unknown fields> | <Backend> |
| Open architectural decision: <decision-headline> | Open question | Resolve before <stage trigger or YYYY-MM-DD>; <inline rationale from the Save-as-OQ> | <owner> |

**Accepted debt (acceptable in v1, plan to fix later):**
- <e.g. the entity is immutable / unversioned — OK for v1, may need audit versioning in v2>

## 12. Glossary

<!-- 🎯 Why: ⭐ the DOMAIN GLOSSARY that ends arguments a year later («checkpoint — weekly or
     biweekly? quarter — calendar or fiscal?»).
     📋 Write: a term / meaning table. Business + technical terms mixed.
     📌 e.g. «Lesson | a unit inside a course made of blocks (text, video)». -->

| Term | Meaning |
|---|---|
| <e.g. domain object A> | <its meaning in this domain> |
| <e.g. domain object B> | <its meaning> |
| <e.g. domain invariant name> | <the rule, in plain language> |
`;

// prettier-ignore
export const ADR_TEMPLATE = md`
<!-- Format: MADR (Markdown Any Decision Record). -->
<!-- Written by the adr stage when a decision crosses the blast-radius gate (2 of 3 criteria:
     irreversible / multi-module / legitimate alternatives). -->

---
status: Accepted                                # Proposed → Accepted → Superseded by NNNN. The adr stage writes Accepted directly.
owner: "<decision owner — usually Architect>"   # who is accountable for the decision
reviewers: []                                   # who reviewed (usually Tech Lead, + Security if relevant)
updated_at: "<YYYY-MM-DD>"                       # last update (for Superseded — the date of replacement)
feature_size: "<from the state file: XS/S/M/L/XL>"
ticket: "<tracker ticket that triggered the feature>"
---

# NNNN — <title in imperative: e.g. "Use a sliding-window counter for rate limiting">

<!-- IMPORTANT: the title describes the DECISION, not the problem. -->
<!-- ✓ "Store content as a table of typed blocks"  -->
<!-- ✗ "Content storage strategy"                  -->

- **Status:** Accepted
- **Date:** <YYYY-MM-DD>
- **Deciders:** <names — usually the Architect + the user during the walk>

## Context

<2–4 sentences: what is happening, why this decision must be made now. Pull from sad.md §3 (Context)
+ the section that triggered this ADR.>

## Decision drivers

<bullets — the quality goals / constraints that pushed the choice. Each bullet comes from spec §6 NFR,
or §2 SAD Constraints, or a §1 top-3 quality goal. Don't invent drivers — this filters out pet decisions.>

- <e.g. latency target from spec §6 NFR>
- <e.g. multi-tenant isolation requirement from spec §6.1>
- <e.g. an existing capability already in the stack — no new infra cost>

## Considered options

<List ALL options presented to the user, including the rejected ones. One line each.
Do NOT add a strawman — an option an existing constraint already excludes (a document-review F6 hit).>

1. **<Option A>** — <one sentence>.
2. **<Option B>** — <one sentence>.
3. **<Option C>** — <one sentence>.

## Decision outcome

**Chosen:** Option <letter or name>. <1–2 sentences — why this won over the alternatives, citing the
decision drivers above.>

## Consequences

**Positive**
- <e.g. the dominant quality goal is met naturally>
- <e.g. reuses an existing capability — no new infra>

**Negative**
- <e.g. more memory/space per item than the simpler option>
- <e.g. the logic is a little harder to reason about>

**Neutral**
- <e.g. switching to the alternative later is possible but needs a data backfill>

<!-- An honest consequence log fills Negative and Neutral too, not only Positive. -->

## Links

<!-- Without this section an ADR is an orphan. An ADR lives in three links:
       1) up to the spec (which user story triggered it)
       2) up to a §N of the SAD (which section it attaches to)
       3) sideways to a sibling ADR (if together they form one contract) -->

- Spec: [[../spec.md]]
- SAD: [[../sad.md]] §<N>
- Related ADR: <[[NNNN-other]] if any>
`;

// prettier-ignore
export const DEPLOYMENT_TEMPLATE = md`
---
status: Draft
owner: "<Tech Lead>"
reviewers: ["<SRE>"]
updated_at: "<YYYY-MM-DD>"
feature_size: "<from the state file: XS/S/M/L/XL>"
---

# Deployment

<!-- The runtime topology for sad.md §7 (Deployment view): where it runs, how many replicas, where the
     background worker lives, AT WHAT NUMBERS it scales. N/A allowed for XS/S that reuses an existing
     deployment unit with no change. Replace the generic node labels with your real infrastructure. -->

¦¦¦mermaid
flowchart TB
    subgraph prod[Production]
        subgraph runtime[Runtime environment]
            app1[App instance 1]
            app2[App instance 2]
            appN[App instance N]
        end
        store[(Primary datastore)]
        storeR[(Datastore replica)]
        worker[Background worker]
    end

    LB[Load balancer] --> app1
    LB --> app2
    LB --> appN
    app1 --> store
    app2 --> store
    appN --> store
    app1 -.reads.-> storeR
    worker --> store
¦¦¦

## Resources / scaling

| Component | Replicas | CPU / mem | Scale trigger |
|---|---|---|---|
| App | <N> | <CPU / mem> | <e.g. CPU > 70%> |
| Background worker | <N> | <CPU / mem> | <manual / queue depth> |
| Datastore | 1 primary + <N> replicas | <CPU / mem> | manual |

## Networking
- <Network policy / transport security / secrets management>
`;

// prettier-ignore
export const SEQUENCE_TEMPLATE = md`
<!-- Template for the sequences stage — embedded INLINE in docs/features/<slug>/sad.md §6 (Runtime view). -->
<!-- One ### <flow name> block per critical flow. Participants are GENERIC placeholders — -->
<!-- replace the <…> message/note text with this flow's specifics, NOT the participant names. -->
<!-- The same vocabulary seeds SAD §6 in the design stage; one vocabulary for the whole section. -->
<!-- Under each flow add one legend line: «Participants: service = <§5 container name>, ...» — the -->
<!-- container's NAME from §5, never its technology. A role no §5 container backs is drawn anyway -->
<!-- and flagged «not in §5 — for design». -->
<!-- Generic vocabulary (the only allowed participants): -->
<!--   <user>            — the human actor (drawn as «actor U as user») -->
<!--   <client>          — whatever initiates the flow (UI, CLI, another service, a scheduler) -->
<!--   <ui>              — the user-facing surface (only when a UI surface is declared) -->
<!--   <service>         — the building block that owns this flow (from §5) -->
<!--   <data-store>      — the persistent store the service reads/writes -->
<!--   <external-system> — a third party the service calls out to -->
<!--   <message-bus>     — async transport (queue / event stream) for non-sync flows -->
<!-- Naming the concrete technology is design/data-model's job, not the runtime view's. -->

### <flow name>

<!-- SYNC flow: request → response, with the error branches the spec's acceptance criteria demand. -->
<!-- Every write becomes a persist note so the data stage knows what to index downstream. -->

¦¦¦mermaid
sequenceDiagram
    autonumber
    participant C as <client>
    participant S as <service>
    participant D as <data-store>

    Note over C,S: Precondition: <state required before this flow, from spec>
    C->>S: <action>
    S->>D: <read / lookup>
    D-->>S: <result>
    S->>D: <write>
    Note over S,D: persists <entity> (see §6 / informs data-model indexes)
    D-->>S: <ack>
    S-->>C: <success outcome>
    alt <error condition from acceptance criteria>
        S-->>C: <error outcome — name it, no status numbers>
    else <second error condition>
        D-->>S: <store failure>
        S-->>C: <error outcome>
    end
    Note over C,S: Postcondition: <state guaranteed after this flow, from spec>
¦¦¦

Participants: client = <§5 container name or «user»>, service = <§5 container name>, data-store = <§5 container name>

### <async flow name>

<!-- ASYNC flow (webhook in / scheduled job / queued or event-driven step / third-party callback). -->
<!-- MUST include: idempotency-key check as the first handler step, a retry note, a dead-letter branch. -->

¦¦¦mermaid
sequenceDiagram
    autonumber
    participant C as <client>
    participant B as <message-bus>
    participant S as <service>
    participant X as <external-system>
    participant D as <data-store>

    Note over C,B: Trigger: <event / schedule / callback that starts this flow>
    C->>B: <enqueue event>
    B->>S: <deliver event>
    S->>S: check idempotency key (skip if already processed)
    S->>X: <outbound call>
    X-->>S: <response>
    S->>D: <write result>
    Note over S,D: persists <entity> (informs data-model indexes)
    D-->>S: <ack>
    Note over S,X: retry <N> times with exponential backoff on failure
    alt exhausted retries
        S->>B: <route to dead-letter>
        Note over S,B: dead-letter after <N> failed attempts
    end
¦¦¦

Participants: client = <§5 container name>, message-bus = <§5 container name>, service = <§5 container name>, external-system = <§5 external system name>, data-store = <§5 container name>
`;

// prettier-ignore
export const DATA_MODEL_TEMPLATE = md`
---
status: Draft
owner: "<Backend Lead>"
reviewers: []
updated_at: "<YYYY-MM-DD>"
feature_size: "<from the state file>"
---

# Data model — <slug>

## ER diagram

<!-- instruction: a clean, manually-ordered erDiagram. One block, no auto-layout. -->

¦¦¦mermaid
erDiagram
    <PARENT> ||--o{ <ENTITY> : has
    <ENTITY> {
        uuid id PK
        varchar name
        timestamptz created_at
    }
¦¦¦

## Entities

<!-- instruction: one subsection per entity, grouped by aggregate root. Types are written in
your target database's vocabulary (the examples below use Postgres-style names; substitute your
DB's equivalent). The examples are ILLUSTRATIVE, not mandates — PK type, audit columns
(created_at / updated_at / none), and constraint usage all follow the REPO's conventions. -->

### ¦<entity>¦

| Column | Type | Constraints | Notes |
|---|---|---|---|
| ¦id¦ | UUID | PK, app-generated (UUID v7) | <...> |
| ¦<col>¦ | VARCHAR(N) | NOT NULL | bound N from a spec §5 validation limit |
| ¦<fk>_id¦ | UUID | NOT NULL, FK → ¦<other>(id)¦ | indexed below |
| ¦created_at¦ | timestamptz | NOT NULL DEFAULT now() | |

**Aggregate root:** <which entity owns this one, or "root">.
**Access patterns:** <pattern> → index ¦<idx_name>¦ on ¦<columns>¦.
**Constraints:** UNIQUE on ¦<...>¦; FK → ¦<other>(id)¦.

<!-- The constraint set (UNIQUE / NOT NULL / FK / DEFAULT / CHECK / triggers) follows the REPO's
conventions — match what the codebase already does; the data stage neither imposes nor forbids a style. -->

## Indexes

<!-- instruction: one row per index, each justified by a concrete query from a sequence diagram.
No "just in case" indexes. -->

| Index | Columns | Query it serves |
|---|---|---|
| ¦<idx_1>¦ | ¦<cols>¦ | <the sequence/AC query that needs it> |

## Test fixtures

<!-- instruction: list the fixture factories/builders generated for tests, in the form your repo
uses (factory functions, fixtures, builders). NOT in migrations/. PII guard: example.test only. -->

- ¦<NewEntity>(...)¦ — <what it builds>.
`;

// prettier-ignore
export const OPENAPI_TEMPLATE = md`
# Template for the contracts stage — copied to docs/features/<slug>/contracts/openapi.yaml, then DERIVED:
#   fields + constraints  ← data-model.md (every field traces to a column; copy maxLength/pattern/enum)
#   error responses       ← sad.md §6 sequence alt-branches (one response per branch)
#   endpoint list + shape ← spec.md §4 user stories / §5 acceptance criteria
# Replace every <...>. Keep the conventions baked in below (3.1, BearerAuth, cursor page,
# {code,message,details?} envelope). Schema NAMES use the domain language from data-model.md —
# never a Go/TS/Python idiom, never a driver's error type.
openapi: 3.1.0

info:
  title: <Feature> API
  version: 0.1.0
  # One paragraph from spec.md §1 — WHY this API exists, so a consumer (another team, an AI) reads
  # purpose, not just shape. Bump version only with an explicit CHANGELOG line — never silently.
  description: |
    <why this API exists — one paragraph from spec.md §1>

servers:
  - url: https://api.example.com
    description: Production
  - url: http://localhost
    description: Local

# Global default — every operation requires a bearer token unless it overrides with security: [].
security:
  - BearerAuth: []

paths:
  # One block per endpoint, one (or more) endpoint per spec §4 user story. Cursor pagination on lists.
  /api/v1/<resources>:
    get:
      summary: <list ...>
      operationId: list<Resources>
      parameters:
        - in: query
          name: after
          description: cursor — id of the last item seen; the page starts after it
          schema: { type: string, format: uuid }
        - in: query
          name: before
          schema: { type: string, format: uuid }
        - in: query
          name: limit
          schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema: { $ref: "#/components/schemas/<Resource>Page" }
        # One response per error branch in this flow's sad.md §6 alt-block (e.g. 401 from BearerAuth).
        "401":
          $ref: "#/components/responses/Error"

    post:
      summary: <create ...>
      operationId: create<Resource>
      parameters:
        # Mutating + retriable (a §6 flow shows a retry note / async actor) ⇒ Idempotency-Key required.
        - in: header
          name: Idempotency-Key
          required: true
          description: client-generated key; the server returns the first result on retry (TTL <N>h)
          schema: { type: string, format: uuid }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: "#/components/schemas/<Resource>Create" }
            example:
              # placeholder data only — never real PII
              title: "Test <Resource>"
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema: { $ref: "#/components/schemas/<Resource>" }
        # Each remaining response = one alt-branch from sad.md §6 (validation / authorization / conflict).
        "409":
          description: <conflict — name the invariant, e.g. duplicate slug>
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Error" }
              example:
                code: "<module>.<error_name>"   # neutral snake_case convention
                message: "<human-readable reason>"

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

  responses:
    Error:
      description: Error — unified envelope
      content:
        application/json:
          schema: { $ref: "#/components/schemas/Error" }

  schemas:
    # Unified error envelope. code is the neutral module.error_name convention (a naming rule,
    # not a language artifact) — it must exist in the repo's error definitions (drift point 2).
    Error:
      type: object
      required: [code, message]
      additionalProperties: false
      properties:
        code:
          type: string
          pattern: "^[a-z_]+\\.[a-z_]+$"
          example: "<module>.<error_name>"
        message: { type: string }
        details:
          type: object
          description: optional structured context (field errors, conflicting id, …)

    # One schema per data-model.md entity. Every property traces to a column; copy its constraints.
    <Resource>:
      type: object
      required: [id]
      additionalProperties: false
      properties:
        id: { type: string, format: uuid }
        # Bounded text → maxLength from the model's varchar(N); nullable → type: [string, null].
        title: { type: string, maxLength: 200 }
        # Closed set → enum from the model's enumerated type.
        status: { type: string, enum: [<value_a>, <value_b>] }
        # Nullable column — 3.1 style, NOT nullable: true.
        description: { type: [string, "null"] }
        created_at: { type: string, format: date-time }

    <Resource>Create:
      type: object
      required: [title]
      additionalProperties: false
      properties:
        title: { type: string, maxLength: 200 }

    # Cursor page wrapper for every list response — never offset.
    <Resource>Page:
      type: object
      required: [items, has_next, has_prev]
      properties:
        items:
          type: array
          items: { $ref: "#/components/schemas/<Resource>" }
        has_next: { type: boolean }
        has_prev: { type: boolean }
        next_cursor: { type: [string, "null"], format: uuid }
`;

// prettier-ignore
export const EVENTS_TEMPLATE = md`
<!-- Template for the contracts stage — copied to docs/features/<slug>/contracts/events.md ONLY when the -->
<!-- feature has async flows (a sad.md §6 sequence with a <message-bus> / <external-system> -->
<!-- participant, an enqueue/deliver message, or a retry note). One ## Event block per async -->
<!-- message in the sequences. Event names use the domain language from data-model.md, not a -->
<!-- broker/library idiom. Delete this file if the feature is fully synchronous. -->
---
status: Draft
owner: "<Backend Lead>"
reviewers: []
updated_at: "<YYYY-MM-DD>"
feature_size: "<from the state file: XS/S/M/L/XL>"
---

# Events — <feature>

Async contract for the flows drawn in ¦sad.md¦ §6. Each event is a published fact; subscribers
read it. Like the OpenAPI contract, this is **derived** from the sequences — every event here
maps to an enqueue/deliver message in a §6 diagram.

## Channel: ¦<channel-name>¦

- **Producer:** ¦<service>¦ — the building block that owns the flow.
- **Consumers:** ¦<list of services / jobs that subscribe>¦.
- **Delivery:** at-least-once | exactly-once.
- **Ordering:** key-based (by ¦<field>¦) | none.

## Event: ¦<module>.<action>.v<N>¦

<!-- Name = the neutral module.action.vN convention. The envelope mirrors the HTTP error model's -->
<!-- spirit: a small, stable, machine-readable head + a typed data body. -->

¦¦¦json
{
  "event_id": "<uuid>",
  "event_type": "<module>.<action>",
  "version": <N>,
  "occurred_at": "<iso8601>",
  "data": {
    "<field>": "<type — traces to a data-model.md column where one exists>"
  }
}
¦¦¦

- **Required fields:** ¦<event_id, event_type, version, occurred_at, ...>¦.
- **Origin:** sad.md §6 ¦<flow name>¦ → message ¦<enqueue ...>¦.
- **Backwards-compat policy:** additive-only — a new optional field is fine; removing or renaming
  a field is a new version (¦v<N+1>¦). Subscribers must ignore unknown fields.

## Idempotency & retry

<!-- Pull these numbers from the §6 retry note and dead-letter branch — do not invent them. -->

- **Idempotency:** consumers dedupe on ¦event_id¦ (a redelivery carries the same id).
- **Retry:** ¦<N>¦ attempts with exponential backoff.
- **Dead-letter:** route to ¦<channel-name>.dlq¦ after ¦<N>¦ failed attempts; on-call drains it.

## Schema registry

- Registry: ¦<url / repo path>¦ — where the canonical schema for each event version lives.
- Validator: ¦<tool the repo already uses>¦ — detect it; do not assume one.
`;

// prettier-ignore
export const API_SYNC_REPORT_TEMPLATE = md`
# API sync report — <slug>

> Written next to the contract (¦contracts/api-sync-report.md¦). The contract is a **derived**
> artifact: data-model (typed shape) + sad.md §6 sequences (error branches, async actors) +
> spec §4/§5 (endpoint list, observable outcomes). This report proves it.

## Section A — field origins

One row per ¦(operation, schema_field)¦ pair. Confidence: **high** (maps to a column with a
matching type/constraint — on a legal no-schema-change skip the origin reads
¦existing schema — <migration/DDL anchor>¦), **medium** (from a spec field name, no column yet),
**low** (inferred from a sequence message only — flag for confirmation; declared incompleteness).

| schema_path | origin | confidence |
|---|---|---|
| <operation>.<field> | data-model.md → <entity>.<column> (<constraint>) | high |

## Section B — drift findings (4-point checklist)

| # | Point | Kind | Result | Diagnostic |
|---|---|---|---|---|
| 1 | Endpoint ↔ data-model (or existing schema) | core | ✓ / ✗ | <one line on ✗> |
| 2 | Error code ↔ repo error definition (in the form the repo uses) | core | ✓ / ✗ | <…> |
| 3 | Validation ↔ constraint (take the stricter, flag both) | core | ✓ / ✗ | <…> |
| 4 | OpenAPI ↔ sequence (by flow and alt-branch) | supporting | ✓ / ✗ | <…> |

## Section C — back-feed coverage

| Spec AC | Operation / response | Notes |
|---|---|---|
| AC-01 | <operationId → response> | <or N/A: reason> |

- Every operation maps to a §4 user story and ≥1 AC: <✓ / gaps>.
- Every §6 alt-branch has a response: <✓ / gaps>.
- Sequence gaps (an error the contract needs that no flow shows): <none / saved as open question owned by the producing stage>.

## Resolutions and deviations

- <finding → Accept / Fix the contract / Save as OQ (owner, due) / Fix the source first>
- Deviation by ADR: <ADR-NNNN — which default>, or none.
`;

// prettier-ignore
export const SCREENS_TEMPLATE = md`
---
status: draft            # draft | approved
feature_size: "<XS|S|M|L|XL — mirror of the state file>"
tool: "<figma | pencil | code — the repo's design tool; code = inline wireframes>"
updated_at: "<YYYY-MM-DD>"
---

# Screens — <feature>

> The canonical **screen manifest** — every screen in every state — produced by the screens
> stage (between contracts and tasks) and read by tasks (each ¦ui¦ task cites SCR ids + states),
> the workers (build the screen to the declared states) and review (the built screen must match
> this). Downstream stages reference **only this manifest** — never the raw design file.

## Source

<!-- instruction: where the visuals live, per the design tool: figma → the file URL;
     pencil → docs/features/<slug>/screens.pen; code → the wireframes are inline below. Note a
     degradation here if the chosen tool was unavailable and the run fell back to code. -->

- **Tool:** <figma | pencil | code>
- **File:** <Figma file URL / ¦screens.pen¦ / «inline wireframes below»>

## Screens

<!-- instruction: one ### SCR-NN section per inventory row from ux-flows.md. The states table is
     DERIVED, not invented: default + every state the §5 ACs, the sad.md §6 alt/else branches and
     the contract error responses imply (loading / empty / error / success / validation / …). A
     state class that genuinely doesn't apply → one explicit ¦N/A: <reason>¦ row, never silence.
     Components: names from the design-system inventory, or ¦NEW: <name> — <why no existing
     primitive fits>¦. Source-ref per state: figma → node-id; pencil → node id in screens.pen;
     code → the wireframe block below the table. -->

### SCR-01 — <screen name>

| State | Trigger / condition | Components (from the inventory) | Source-ref |
|---|---|---|---|
| default | <…> | <Button, Card, …> | <node-id / «wireframe below»> |
| loading | <…> | <Skeleton> | <…> |
| empty | <…> | <EmptyState> | <…> |
| error | <contract error / AC it shows> | <ErrorBanner> | <…> |

¦¦¦text
+--------------------------------------+
| <wireframe: SCR-01 default — only in |
|  tool: code mode; one per state that |
|  needs a distinct layout>            |
+--------------------------------------+
¦¦¦

## New components

<!-- instruction: every ¦NEW:¦ component named above — one row each; the workers register each back
     into the repo's component inventory. If none: «None — all screens compose the
     existing inventory.» -->

| Component | Why no existing primitive fits | Registered in design-system |
|---|---|---|
| <name> | <one line> | <pending / done> |

## UI AC coverage

<!-- instruction: every UI-touching §5 AC → the SCR state that shows it, or N/A with a reason. -->

| AC | Screen · state | Notes |
|---|---|---|
| AC-01 | SCR-01 · default | <…> |
`;
