/* oxlint-disable t3code/no-em-dash-copy -- agent-facing protocol text, upstream punctuation kept */
import { md } from "./util";

// prettier-ignore
export const DESIGN_MD = md`
# Stage 5 — design (Software Architecture Document, Arc42, C4)

**Role:** architect drafts; the lead walks the decisions with the user. **Output:**
¦docs/features/<slug>/sad.md¦ from [template](../templates/sad.md) — **all 12
numbered Arc42 sections**, C4 Context (L1) inline in §3, C4 Container (L2) inline
in §5. The SAD is never skipped at any depth. The gate ¦sad¦ passes at the end of
[adr](adr.md), which closes §9; this stage ends with a complete draft. Writes only
¦sad.md¦ — never production code or tests.

L3 Component and L4 Code diagrams are out of scope.

## Inputs

¦spec.md¦ (§2 goals, §3 non-goals, §6 NFR numbers and measurement, §6.1 security,
§7 KPIs, §8 open questions if any, §1 overrides), ¦ux-flows.md¦ if present (evidence
for the surface decision), ¦CONTEXT.md¦ glossary, ¦docs/architecture-map.md¦ (read
it; re-scan only if absent or stale per the freshness test in
[discovery](discovery.md) — one read-only delegate scoped to what constrains this
feature), the size.

## Steps

1. **Gate.** ¦spec¦ gate passed, ¦spec.md¦ exists, and every earlier stage is done
   or skipped with a reason that still holds (fix a stale or open upstream gate
   first). Use the ¦depth¦ setting for the section walk:
   - **quick** — decide convention defaults yourself and keep an assumptions
     ledger; ask only the decisions that score 2 or more on the blast-radius gate
     ([adr](adr.md)) and anything the ledger veto turns into a question;
   - **standard** — one question per real decision, trivial defaults bundled;
   - **full** — every decision with its trade-off (gain, loss, hidden catch).
2. **Read upstream** as above; brownfield: note the one-line scan summary in §3;
   greenfield: ¦<!-- brownfield: N/A — greenfield repo -->¦.
3. **Bootstrap.** Copy the template to ¦sad.md¦; stamp frontmatter (¦updated_at¦,
   ¦feature_size¦ from state). Leave ¦target_surfaces: []¦ until §4 resolves it.
4. **Draft §1–§12 in memory** (architect delegate or you), bundling trivial
   convention defaults into one question. Each section follows the template's
   comment contract; the table below adds the rules.
5. **Walk each section** (§1 → §12): show the section and its numbered decisions,
   resolve decision by decision ([dialogue.md](../dialogue.md)), then write the
   section to disk — no commit. For each approved decision run the blast-radius
   gate of [adr](adr.md) and keep a decisions list: ¦DEC-<section>-<id>¦, headline,
   the three criteria (irreversible, multi-module, alternatives) each yes or no,
   and the score. Inline-only decisions are listed too — SAD §9 shows every
   scored decision, not only the ones that become ADRs. Never return to a written
   section.
6. **§4's first decision is the target surface** — what is being built
   (¦backend-service¦, ¦web-frontend¦, ¦mobile-app¦, ¦desktop-app¦, ¦cli¦,
   ¦worker¦, ¦library-sdk¦), derived from spec §1 "for whom" and §4 roles, with
   ¦ux-flows.md¦ as evidence. Write ¦target_surfaces: [...]¦ into the frontmatter
   and mirror it to ¦.sdd.json¦ ¦surfaces¦. §5 draws **one C4 container per
   surface**; a UI surface *consumes* the backend contract. For each UI surface
   follow with the **UI-architecture decision** (web: server-rendered, SPA or
   hybrid; mobile: native or cross-platform; plus state and routing only if
   complexity warrants). Multi-surface features are larger and usually an ADR.
7. **C4 in prose.** For §3 and §5 write the block, validate it, describe the
   context or containers in words, confirm by prose; quick: write and summarize.
   Use real names (glossary, spec, scan), never ¦<placeholder>¦ stubs.
8. **Edits-log and decisions list** are handed to the document review in
   [adr](adr.md).

## Section contract (what each Arc42 section must hold)

| § | Name | Must hold |
|---|---|---|
| 1 | Introduction and goals | intent paragraph from spec §2; top-3 quality goals (one line each); stakeholders table with sign-off owner; the override slot (¦Decision override: <headline> — rationale: <reason>¦ bullets) |
| 2 | Constraints | technical (pinned versions), organisational, conventions, regulatory — never N/A; must agree with the repo's conventions or carry an override note pointing at §11 |
| 3 | Context and scope | 2–3 sentences of business context, external systems table, **C4Context**; trust boundary; "external: none" is itself a decision |
| 4 | Solution strategy | 3–4 strategic pillars each with 2–3 sentences; surface decision first; each pillar is an ADR seed |
| 5 | Building block view | style paragraph, folder tree, **C4Container** with one container per target surface; datastores are ¦ContainerDb¦ |
| 6 | Runtime view | at least one ¦sequenceDiagram¦ for the primary flow, semantic messages, no HTTP verbs or paths. Participants use the **generic role vocabulary of [sequences](sequences.md)** (¦user¦, ¦client¦, ¦ui¦, ¦service¦, ¦data-store¦, ¦external-system¦, ¦message-bus¦), never §5 container names or technologies; a legend line under the flow maps each role used to its §5 container name; [sequences](sequences.md) covers every AC later |
| 7 | Deployment view | topology, monitoring, numeric scaling thresholds; N/A allowed only for a feature that reuses an existing deployment unit with no change (state it) |
| 8 | Crosscutting concepts | table concept / convention / where defined (logging, auth, errors, ids, i18n, observability, events) |
| 9 | Architecture decisions | one row per considered decision: # / decision / irreversible / multi-module / alternatives / score / outcome / section; **scored here from the decisions list, closed against ¦adr/¦ and any reviewed waiver by [adr](adr.md)** — draft the rows with ¦—¦ in the number column; ADR numbers are assigned in [adr](adr.md) |
| 10 | Quality requirements | per §1 goal: When / Then / How verify; numbers copied **verbatim** from spec §6 — never invented or rounded |
| 11 | Risks and technical debt | table risk / severity (Low, Medium, High, Open question) / mitigation / owner; every Save-as-OQ decision has owner **and** due; never N/A |
| 12 | Glossary | term / meaning, agreeing with ¦CONTEXT.md¦ |

Sections with nothing to say carry ¦<!-- N/A: <one-line reason> -->¦ — the
twelve headings stay. Quick/XS: §6 collapses to the fewest flows that still cover
every AC; §7 may be N/A; §11 keeps one accepted-debt row. Same template, smaller
content, same twelve sections.

## Exit

- ¦sad.md¦ has ¦## 1.¦ … ¦## 12.¦ in order, each filled or N/A with a reason;
- real ¦C4Context¦ in §3 and ¦C4Container¦ in §5 (one container per declared
  surface), ≥1 ¦sequenceDiagram¦ in §6;
- ¦target_surfaces¦ non-empty; each UI surface has a UI-architecture decision
  (an ADR candidate or an inline §4 note);
- §10 numbers match spec §6 exactly; §11 rows carry owner and due;
- the decisions list is complete and scored on all three criteria.

## Self-check (8 items)

1. twelve numbered headings present, in order;
2. no section is empty without an N/A reason; no ¦<placeholder>¦ remains;
3. ¦C4Context¦ in §3 and ¦C4Container¦ in §5 validate;
4. frontmatter ¦target_surfaces¦ is non-empty and §5 has one container per entry;
5. every number in §10 appears in spec §6;
6. every §11 row has owner and due;
7. §1 stakeholders and §3 actors use glossary roles;
8. the decisions list covers every strategic pillar of §4, each with the three
   criteria and a score.

## Evidence and gate

¦document¦ evidence for the draft ¦sad.md¦ (the evidence recorded at the end of
[adr](adr.md) supersedes it). Stage ¦design¦ → ¦done¦; gates ¦sad¦ and ¦adr¦ stay
¦open¦ until ADR closure and the fresh review.

## Commit

None yet: the SAD and ADRs are committed together by [adr](adr.md) after their
checks (one commit per ADR, one for ¦sad.md¦).

## Links

Next: [adr](adr.md). Template: [sad](../templates/sad.md),
[deployment](../templates/deployment.md). Surface table: [depth](../depth.md).
`;

// prettier-ignore
export const ADR_MD = md`
# Stage 6 — ADR gate, SAD review and closure

**Role:** architect writes ADRs; review (fresh, read-only) checks the SAD; the lead
decides with the user. **Gate ids:** ¦adr¦ and ¦sad¦. **Output:** ¦adr/NNNN-<decision>.md¦
from [template](../templates/adr.md), SAD §9 closed, ¦sad.md¦ final. Writes only
those documents and the saved review report — never production code or tests.

## The blast-radius gate

Run on every **approved** decision from [design](design.md) and record the result
in SAD §9. Score three criteria, yes or no each:

1. **Irreversible** — if we chose differently in three months, would the rework
   take ≥3 days? (storage shape, sync vs async coupling, id strategy, auth model,
   partition key — yes; library choice inside one language, a timeout value, a
   name — no.)
2. **Multi-module** — does it change a contract seen by ≥2 modules or surfaces?
   (event schema, shared error namespace, pagination convention, a column other
   modules read — yes; a private function name — no.)
3. **Legitimate alternatives** — would a reader in six months ask "why not X?" for
   a real, non-strawman X? (Excludes alternatives an existing constraint already
   rules out.)

| Score | Rule |
|---|---|
| **2 or 3 of 3** | **an Accepted ADR is required** for that decision. The only alternative is a reviewed waiver (below), never silence. |
| 1 of 3 | borderline: inline in the SAD by default; in §4 (strategy) the bar is lower. Ask: "Lock as ADR" (recommended if irreversible) or "Inline only". |
| 0 | inline only |

**No quota.** The number of ADRs is the result of the scores, never a target:
none, one or many are all legal. Do not add an ADR to reach a count and do not
lower a score to avoid one. A count that surprises you (all decisions at 0, or
everything at 3) is a reason to re-read the scores, not a rule.

## Recording scores in SAD §9

§9 holds **one row per considered decision**: every ADR file, every decision kept
inline, every waived decision, in the form ¦# | Decision | Irreversible |
Multi-module | Alternatives | Score | Outcome | Section¦. ¦#¦ is the ADR number
or ¦—¦; the three criteria cells are yes/no; ¦Score¦ is ¦n/3¦; ¦Outcome¦ is one of
¦ADR Accepted¦, ¦Inline¦, ¦Proposed waiver (P<n>)¦ (only while the review runs) or
¦Waived (W<n>)¦. A row scoring 2/3 or 3/3 must read ¦ADR Accepted¦ or a waiver.
Trivial convention defaults bundled in one ledger line share one row.

## Waivers (reviewed, SAD §9)

Two rules are waivable; nothing else in this stage is:

- ¦adr-2-of-3¦ — one decision scored 2+ and gets **no** ADR.
- ¦adr-zero¦ — the feature has **no ADR file at all**, whether because no decision
  scored 2+ or because every one that did is waived. It is **always** a reviewed
  waiver, also when nothing scored 2+: §9 carries the explicit line
  ¦No ADR: <why>¦ above the waiver reasons, and the reason stands only on the
  reviewer's ¦CONCUR¦ or the user's explicit words. A silent empty §9 is a failed
  gate.

A waiver is granted only by one of:

- **Reviewer concurrence:** the fresh SAD reviewer writes ¦CONCUR: <P-id> — <why an
  ADR adds nothing>¦ for that proposal in its report (for example "decided by the
  repo convention in architecture-map §Conventions"). The lead saves the report
  under ¦_review/¦ as ¦review¦ evidence; ¦grantedBy: "reviewer"¦.
- **User waiver:** the user explicitly says an ADR is not wanted for it; the lead
  records the verbatim words; ¦grantedBy: "user"¦.

Process — **propose, review, then close**:

1. The lead lists every **proposed** waiver (¦P1¦, ¦P2¦…) as a §9 row and in the
   review brief; a feature with no ADR file also proposes ¦adr-zero¦ as the line
   ¦No ADR (proposed P<n>): <why>¦. None is effective yet and no ¦waivers[]¦ entry
   exists.
2. The reviewer answers each with ¦CONCUR¦ or ¦OBJECT¦. ¦OBJECT¦ means write the
   ADR, or the user waives in their own words.
3. After every finding is resolved and the user is satisfied, the lead **closes
   §9**: each granted proposal becomes ¦Waived (W<n>)¦ (the zero-ADR line becomes
   ¦No ADR: <why>¦) with one reason line naming the report path and hash, or the
   user quote; ¦waivers[]¦ entries are written with ¦rule¦, ¦subject¦,
   ¦grantedBy¦, ¦basis¦.
4. The closing edit touches only §9 and ¦updated_at¦. Any other change after the
   review needs a fresh review.

The gates ¦sad¦ and ¦adr¦ are **never** set to ¦waived¦: a waiver relaxes one rule
inside a gate that still **passes** — after the review and the user's go-ahead,
carrying ¦waivers[]¦ and the §9 reason. The independent review is mandatory at
every depth, also for a feature with no ADR file, where it is what grants (or
refuses) ¦adr-zero¦. A reviewer cannot waive silently and the lead cannot grant its
own proposal.

## Steps

1. **List decisions** from the design stage with the three criteria and score;
   confirm the borderline ones (quick: lead decides, ledger line; standard and
   full: ask). List any proposed waivers with their reason.
2. **Write each ADR as it is decided.** Number from ¦0001¦ within the feature
   (foundational repo ADRs live in ¦docs/adr/¦ and are cited, not renumbered).
   File: ¦adr/NNNN-<decision-in-kebab-case>.md¦ — the title names the **decision**,
   not the problem (¦0003-sliding-window-counter¦ ✓, ¦0003-rate-limiting¦ ✗).
   Status is ¦Accepted¦ because the decision is made now with the user. Context
   2–4 sentences from SAD §3 and the triggering section; drivers only from spec §6,
   SAD §2 and the §1 goals; **all** real options listed (no strawman); chosen option
   with the driver that decided it; consequences with Positive **and** Negative
   and Neutral; links up to the spec, to the SAD §N, sideways to sibling ADRs.
3. **Draft §9** from the decisions list: one row per ADR file and per considered
   decision (scores filled in), proposed waivers as ¦Proposed waiver (P<n>)¦ rows,
   and ¦No ADR (proposed P<n>): <why>¦ when no ADR file exists. Every file has a
   row, every row a file, an inline decision or a waiver reference.
4. **Fresh SAD review** — mandatory at every depth. Brief a review delegate: read
   ¦spec.md¦, ¦CONTEXT.md¦, ¦adr/¦ and ¦sad.md¦ from disk; probe F1–F6
   ([self-check.md](../self-check.md)). Design specifics: F5 floor = twelve
   sections, both C4 blocks, ≥1 sequence, §9 scored and not yet closed, §11 rows
   complete; F6 = numbers in §10 absent from spec §6, strawman ADR options, a §2
   constraint contradicting the repo without an override note, a §6 participant
   outside the generic vocabulary, a §9 score the decision text contradicts, and
   **any 2-of-3 decision with neither an ADR nor a proposed waiver**, and a feature
   with no ADR file and no proposed ¦adr-zero¦. Ask for
   ¦CONCUR¦ or ¦OBJECT¦ on every proposed waiver. Provide the edits-log, decisions
   list and proposed waivers inline; the delegate reads everything else itself.
   Save the report as ¦_review/sad-<date>.md¦. Full also reviews each later design
   document ([depth.md](../depth.md)); that is not part of this stage.
5. **Resolve findings** with the user (Accept revert / Accept amendment /
   Override with rationale → §1 bullet). Patch ¦sad.md¦ and ADRs on disk as each
   resolves; a changed document needs the delta re-reviewed. An override of the
   ADR rule needs a user waiver.
6. **Close §9** once the review is resolved and the user is content: turn each
   granted proposal into ¦Waived (W<n>)¦ with its reason line, write ¦waivers[]¦,
   restamp ¦updated_at¦ (see Waivers above). Ungranted proposals become ADRs first.
7. **Backstops:** validate every mermaid block; ADR titles in decision form and
   ¦Status: Accepted¦; §9 closure; no ¦<placeholder>¦ text.

**Re-entry.** A decision scoring 2+ found later (sequences, data, contracts) comes
back here for that decision only: write its ADR, add the §9 row, have the fresh
reviewer re-check the delta, close, and record the new evidence as below. The
decision never ships in a later stage without it.

## Exit

- every 2-of-3 decision has an Accepted ADR **or** a granted, recorded waiver
  (reviewer concurrence or user words), each visible in §9;
- a feature with no ADR file has ¦No ADR: <why>¦ in §9 and an ¦adr-zero¦ waiver
  (reviewer ¦CONCUR¦ or the user's words), also when no decision scored 2+;
- ¦adr/¦ files and §9 rows correspond one to one (plus inline and waiver rows);
- the review report is saved, every finding resolved or overridden, no proposal
  left open;
- ¦sad.md¦ final, ¦updated_at¦ today.

## Self-check (8 items)

1. §9 closed against ¦adr/¦ and ¦waivers¦ (no orphan file, no orphan row, no
   ¦Proposed waiver¦ left);
2. every §9 row has three yes/no criteria and a score that matches them;
3. every ADR: status ¦Accepted¦, decision-form title, ≥2 real options, drivers cited,
   Positive and Negative consequences, three links;
4. every decision scored 2+ has an ADR or a waiver, and no ADR file means the
   ¦No ADR: <why>¦ line plus an ¦adr-zero¦ waiver;
5. every mermaid block in ¦sad.md¦ validates;
6. no ¦<placeholder>¦ stubs in ¦sad.md¦ or ADRs;
7. waiver ids in §9 equal ids in ¦.sdd.json¦ ¦waivers¦, each with a reason line;
8. §11 rows for every Save-as-OQ decision carry owner and due.

## Evidence and gate

Evidence: ¦document¦ for each ADR (hash, cited by gate ¦adr¦) and for the closed
¦sad.md¦ (hash after §9 closure, cited by gate ¦sad¦); ¦review¦ for the SAD report
(both gates); ¦user-decision¦ for each user waiver. Gates ¦adr¦ and ¦sad¦ →
¦passed¦ — never ¦waived¦, with or without ¦waivers[]¦ — only after the review and
the user's go-ahead. Stages ¦design¦ and ¦adr¦ → ¦done¦. Later sanctioned edits of
¦sad.md¦ ([sequences](sequences.md), re-entry above) append a new ¦document¦
entry and re-point gate ¦sad¦ in the same state write; the old hash is superseded,
never left behind.

## Commit

In this order, if allowed: one commit per ADR (¦design: <slug> ADR-NNNN <title>¦),
then ¦design: <slug> sad.md¦. An ADR is never in the same commit as the SAD.

## Links

Next: [sequences](sequences.md), or the next applicable stage per
[depth](../depth.md). Previous: [design](design.md). Templates:
[ADR](../templates/adr.md), [SAD](../templates/sad.md).
`;

// prettier-ignore
export const SEQUENCES_MD = md`
# Stage 7 — sequences (SAD §6 runtime view)

**Role:** architect. **Gate id:** ¦sequences¦. **Output:** ¦sequenceDiagram¦ blocks
in ¦sad.md¦ §6 from [template](../templates/sequence.md). Additive: never rewrite
an existing §6 block. Writes only §6 of ¦sad.md¦ (and ¦updated_at¦) — never
production code or tests. Skip when there is one actor and no multi-step runtime
flow ([depth.md](../depth.md)): a stage that is N/A is skipped at every depth with
the reason recorded (quick: auto-skip; standard: ask; full: state it); an
applicable one always runs.

Gate: ¦sad¦ and ¦adr¦ both passed (a pass carrying ¦waivers[]¦ counts); the stage
never starts on an open or stale one. ¦spec.md¦ is the coverage source: §4 stories
decide **which** flows exist, §5 ACs are the coverage floor.

## Steps

1. **Pick flows, no cap.** One flow per critical user story or distinct runtime
   path. Plan the **AC → flow map**: every AC is shown by a dedicated flow, an
   ¦alt¦/¦else¦ branch, or an explicit non-runtime ¦N/A: <reason>¦ (for example a
   middleware-enforced denial). Confirm the list and the map with the user at
   every depth (coverage is never an assumption). Size and depth may collapse
   detail inside a flow, never coverage.
2. **Participants — generic only:** ¦client¦, ¦ui¦, ¦service¦, ¦data-store¦,
   ¦external-system¦, ¦message-bus¦, plus ¦user¦ as actor. This vocabulary is the
   only one in §6, including the seed flow [design](design.md) drew; the concrete
   container names live in §5 and appear only in a legend line under each flow
   (¦Participants: service = <§5 container name>, …¦ — the name, never its
   technology). When a UI surface is declared, draw UI-driven flows (user → ui →
   service → data-store) and align screen paths with ¦ux-flows.md¦ (a divergence
   is surfaced, not drawn over). If a flow needs a role no §5 container backs,
   draw it and flag "not in §5 — for design". A pre-existing block that breaks
   this vocabulary is flagged to the user, not rewritten silently.
3. **Sync vs async.** Webhook, scheduled job, queued or event-driven step or
   third-party callback → async: idempotency-key check as the handler's first
   step, a retry note, a dead-letter branch after N failures.
4. **Draft each flow** from the template: precondition note, happy path, ¦alt¦ /
   ¦else¦ for the error branches the ACs demand, postcondition note. Every write
   gets a persist note (¦Note over service,data-store: persists <entity>¦) so the
   data stage sees what to index. Messages are verb-first, semantic, without HTTP
   verbs, paths, status numbers or SQL.
5. **Confirm each flow in prose** (write under ¦### <flow name>¦, validate, describe
   happy path and every branch, resolve). Quick: write plus one line. Standard and
   full: describe and confirm per flow; full also names the trade-off of each
   async choice.
6. **Coverage check before finalizing** — one table with two passes:
   use-case (every §4 story → ≥1 flow) and AC (every §5 AC → flow, branch or N/A).
   A story or AC left uncovered by a drop gets its flow drafted or an explicit N/A
   with the user. This holds at every depth.
7. **Finalize.** Order blocks to match §4; flag new participants and ADR-worthy
   decisions at the end of §6 (flag only — a decision scoring 2+ goes back
   through the re-entry rule of [adr](adr.md) before data or contracts rely on it).

## Exit

- every user story and every AC appears in the coverage table;
- every block uses only generic participants with a legend line; async flows have
  idempotency, retry and dead-letter; mutating steps carry persist notes;
- pre-existing §6 blocks untouched; every block validates;
- no other section of ¦sad.md¦ changed.

## Self-check (6 items)

1. every §4 story id appears in the use-case pass;
2. every §5 AC id appears in the AC pass with a flow, branch or N/A reason;
3. only generic participant names are used and each flow has its legend line;
4. every async flow shows idempotency, retry and dead-letter;
5. every mutating step has a persist note;
6. every block validates and ¦alt¦/¦else¦ are balanced.

## Evidence and gate

¦document¦ evidence for ¦sad.md¦. This is a **sanctioned later update** of a
document the ¦sad¦ gate already cites: append the new hash and re-point gate
¦sad¦ at it in the same state write, so resume does not read the old hash as
stale and invalidate every later gate. Gate ¦sequences¦ → ¦passed¦ or stage
¦skipped¦ with the reason.

## Commit

¦sequences: <slug> sad.md runtime flows¦.

## Links

Next: [data](data-model.md), or the next applicable stage per
[depth](../depth.md). Previous: [adr](adr.md). Template:
[sequence](../templates/sequence.md).
`;

// prettier-ignore
export const DATA_MODEL_MD = md`
# Stage 8 — data (data model and staged migrations)

**Role:** architect. **Gate id:** ¦data¦. **Output:** ¦data-model.md¦ from
[template](../templates/data-model.md), staged ¦migrations/¦ pairs, an audit
report. Skip when there is no schema change ([depth.md](../depth.md)) — at every
depth, with the reason recorded; an applicable stage always runs. A feature that
touches existing entities still gets a minimal ¦data-model.md¦ with zero
migrations. Writes only ¦data-model.md¦, ¦migrations/¦, ¦_audit/¦ and ¦_drift/¦
under the feature folder — never production code, tests or the live migration tree.

Gate: ¦spec¦, ¦sad¦ and ¦adr¦ passed (a pass carrying ¦waivers[]¦ counts);
¦sequences¦ passed or skipped. Convention source: ¦architecture-map.md¦
§Migrations and the SAD persistence decisions and ADRs — **follow** them. The
repo's live schema corroborates. Greenfield with no signal: confirm each choice
with the user. Never impose a database philosophy (PK type, audit columns, delete
strategy, CHECK constraints follow the repo).

Depth: **quick** — derive entities and columns from the sources, keep a ledger
of convention defaults, ask only about breaking changes, backfills and the
greenfield choices; **standard** — confirm each aggregate and each non-obvious
constraint; **full** — every entity with its trade-offs. Coverage (indexes per
query, a ¦.down¦ per ¦.up¦, the audit) never varies.

## Staging rule

Migrations are written to ¦docs/features/<slug>/migrations/<NN>_<verb>_<entity>.up.sql¦
and ¦.down.sql¦ with a feature-local ordinal, **never** into the live migrations
tree. The ¦layer: migration¦ task in [green](green.md) promotes them (real
sequence number or timestamp per the repo's convention, in ordinal order).
Reason: a stray migrate-up must not apply a half-designed schema.

## Steps

1. **Read in order:** spec §5 (entity candidates) → SAD §5 (which container owns
   which data) → §6 persist notes (entity and index candidates).
2. **Aggregate roots** first — ask or infer which entity owns which; without them
   the FK graph is a hairball. Bootstrap ¦data-model.md¦ before the first
   question and write each decision to it as it is made.
3. **Columns and constraints** per entity in the repo's vocabulary; bounded text
   sized from spec validation limits; ¦<!-- TBD -->¦ where honestly undecided.
4. **Indexes: one per real query** from the sequences, plus every foreign key; a
   "Query it serves" column justifies each; no "just in case" index.
5. **ER diagram** — a clean, manually ordered ¦erDiagram¦; validate it.
6. **Migrations**, each pair written as generated: idempotent DDL where the tool
   allows; a ¦.down¦ for every ¦.up¦; one create per entity or small aggregate;
   breaking change on an existing table → expand, backfill, contract as separate
   files, backfill SQL reviewed by the user; concurrent-index statements alone in
   their file where the tool wraps files in transactions.
7. **Seeds** in three buckets: bootstrap rows (deterministic ids) in the first
   migration; lookup data in its own migration with conflict-ignoring inserts;
   test fixtures **not** in migrations (factories or builders in the form the repo
   uses, listed under "Test fixtures"). No real-looking personal data anywhere
   (¦example.test¦, ¦Test User¦).
8. **Drift detection** when a domain layer exists: map fields to columns and
   report field-without-column, column-without-field, type and nullability
   mismatches; propose fixes under ¦_drift/¦ for review, never apply.
9. **Audit report** ¦_audit/data-model-<date>.md¦: staged paths, the promote-time
   numbering hint ("sequential, next ≈ 000024 — promotion assigns the real
   number"), convention deviations, drift, decompositions, every TBD, and the
   sentence "migrations are staged, not in the live tree".

## Exit

- ¦data-model.md¦ has ER, every entity, every index with its query;
- each entity or change has a matched ¦.up¦/¦.down¦ pair under the feature folder;
  nothing written to the live tree;
- audit written; drift report if drift found.

## Self-check (4 mandatory + 2)

1. naming matches the repo convention;
2. reversibility: every CREATE has a DROP, every ADD COLUMN a DROP COLUMN, every
   CREATE INDEX a DROP INDEX;
3. every foreign key has an index;
4. the schema follows the detected conventions (deviations flagged in the audit);
5. the ER diagram validates;
6. no personal-looking data in seeds. Failing items are fixed or surfaced.

## Evidence and gate

¦document¦ evidence for ¦data-model.md¦, each migration file, the audit. Gate
¦data¦ → ¦passed¦ (or stage ¦skipped¦: "no schema change").

## Commit

¦data-model: <slug> data-model.md¦; each migration pair together as
¦data-model: <slug> migration <NN>_<verb>_<entity>¦; the audit (and ¦_drift/¦) as
¦data-model: <slug> audit¦.

## Links

Next: [contracts](contracts.md), or the next applicable stage per
[depth](../depth.md). Template: [data model](../templates/data-model.md).
Promotion happens in [green](green.md); tasks cite the staged pair in
[tasks](tasks.md).
`;

// prettier-ignore
export const CONTRACTS_MD = md`
# Stage 9 — contracts (API, events, CLI, public API)

**Role:** architect. **Gate id:** ¦contracts¦. Skip when there is no contract
change ([depth.md](../depth.md)) — at every depth, with the reason recorded; an
applicable stage always runs. Writes only the files under ¦contracts/¦ — never
production code or tests. Gate: ¦spec¦, ¦sad¦ and ¦adr¦ passed (a pass carrying
¦waivers[]¦ counts); ¦sequences¦ and ¦data¦ passed or skipped. **Output** by declared
surface:

| Surface | File |
|---|---|
| backend-service (HTTP) | ¦contracts/openapi.yaml¦ ([template](../templates/openapi.yaml)) |
| async flows | ¦contracts/events.md¦ ([template](../templates/events.md)) |
| cli | ¦contracts/cli.md¦ (commands, flags, exit codes) |
| library-sdk | ¦contracts/public-api.md¦ (public signatures and types) |
| worker | ¦contracts/events.md¦ only |
| UI surfaces | consume the backend contract; do not author one |
| no external interface | skip, with a one-line note |

Plus ¦contracts/api-sync-report.md¦ ([template](../templates/api-sync-report.md)).

The contract is **derived**, never hand-typed: ¦data-model.md¦ (typed fields and
constraints) + SAD §6 (error branches, async actors) + spec §4/§5 (endpoint list
and outcomes) → contract. Read ¦target_surfaces¦ from ¦sad.md¦; fall back to the
architecture map only if it is absent.

## Gate (three-way)

¦data-model.md¦ present → derive from it. Absent and no schema change (SAD §5 names
no new entity, no staged migrations, no new entity in the spec) → proceed from the
existing schema and say so. Absent but a schema change exists → stop: run
[data](data-model.md) first.

## Steps

1. **Read** surfaces, data model (or existing schema), SAD §6, spec §4/§5, Accepted
   ADRs (they override defaults), the glossary (terms become schema names).
2. **Copy the template** and fill ¦info.description¦ from spec §1. Write each
   endpoint, schema, error response and event as it is derived.
3. **Endpoints and schemas:** one or more per user story; every field traces to a
   data-model column (copy ¦maxLength¦, ¦pattern¦, ¦enum¦); never invent a field;
   shared schemas via ¦$ref¦; lists use cursor pagination wrapped in
   ¦{items, has_next, has_prev, next_cursor}¦.
4. **Errors from the sequences:** each ¦alt¦/¦else¦ branch becomes a response with
   the envelope ¦{code, message, details?}¦, ¦code¦ in neutral ¦module.error_name¦
   form. The sequences hold the authorization and concurrent-state branches the
   spec omits.
5. **Async and idempotency:** a mutating endpoint whose flow shows retry or an
   async actor requires ¦Idempotency-Key¦ (state the TTL); each async message gets
   an ¦events.md¦ entry (name ¦module.action.vN¦, payload, producer, consumers,
   retry, dead-letter).
6. **Examples** (request, success, error) with placeholder data only.
7. **Bidirectional drift check** → ¦api-sync-report.md¦:
   - *Field origins table* ¦schema_path | origin | confidence¦ — **high**: maps to
     a column with matching type; **medium**: from a spec field name with no column
     yet; **low**: inferred from a sequence message only (declared incompleteness,
     never hide it). On a legal skip the origin reads ¦existing schema — <DDL anchor>¦.
   - *Four points*: (1) endpoint ↔ data-model, (2) error code ↔ repo error
     definitions in the form the repo uses (no registry → "contract's proposal"),
     (3) validation ↔ constraint (take the stricter, flag both), (4) OpenAPI ↔
     sequence by flow and alt-branch. Points 1–3 are core; a core failure, or ≥3
     flags, pauses for the user.
   - *Back-feed coverage*: every spec §5 AC maps to ≥1 operation or response; every
     operation maps to a story and ≥1 AC; every §6 alt-branch has a response; an
     error the contract needs but no flow shows is a **sequence gap** — a hole
     upstream, saved as an open question owned by the producing stage.
   Resolve with Accept / Fix the contract / Save as OQ / Fix the source first
   (this stage never edits sources). A field the contract needs that exists in no
   schema means the skip was illegal: run [data](data-model.md).
8. **Lint** suggestion: ¦spectral lint contracts/openapi.yaml¦ if the repo has it.

Depth: **quick** — derive the contract and ledger the defaults, pause only for a
core drift failure or an irreversible public choice; **standard** — confirm each
operation group and each flagged drift point; **full** — every operation with its
trade-offs. The derivation, examples and sync report never vary.

Defaults, changed only by an ADR (record "deviation by ADR-NNNN"): OpenAPI 3.1.0
(nullability as ¦type: [string, "null"]¦); URL versioning (¦/api/v1/¦, never a
query param); global bearer auth with explicit ¦security: []¦ for public
endpoints; no offset pagination; no free-text error bodies; no real personal data
in examples. ¦info.version¦ is never bumped silently.

## Exit

- contract file(s) for each declared surface, sync report with both sections;
- every endpoint maps to a story; every field has an origin; every error ¦code¦
  exists in the repo's definitions or the report says why not;
- the AC coverage table (AC → operation or response) lists every spec §5 AC or N/A.

## Self-check (6 items)

1. contract parses (OpenAPI 3.1 structure; ¦$ref¦ targets exist);
2. every operation has request, success and error examples;
3. every error response uses the envelope;
4. every operation maps to a user story and ≥1 AC;
5. every §5 AC id appears in the coverage table;
6. core drift points all ✓ or explicitly resolved.

## Evidence and gate

¦document¦ evidence for each contract file and the report. Gate ¦contracts¦ →
¦passed¦ (or stage ¦skipped¦: "no contract change").

## Commit

¦api: <slug> openapi.yaml¦ (or the matching form), ¦api: <slug> events.md¦,
¦api: <slug> api-sync-report.md¦ — one commit each.

## Links

Next: [screens](screens.md) (UI surface) else [tasks](tasks.md). Previous:
[data](data-model.md). Templates: [OpenAPI](../templates/openapi.yaml), [events](../templates/events.md),
[sync report](../templates/api-sync-report.md). Reconcile after upstream changes by
re-running this stage with the report open.
`;

// prettier-ignore
export const SCREENS_MD = md`
# Stage 10 — screens (screen manifest)

**Role:** ui. **Gate id:** ¦screens¦. **Output:** ¦screens.md¦ from
[template](../templates/screens.md). Skip when ¦target_surfaces¦ in ¦sad.md¦
declares no UI surface ([depth.md](../depth.md)) — at every depth, with the reason
recorded; an applicable stage always runs. Writes only ¦screens.md¦ (and
¦screens.pen¦ when the repo's tool is pencil) — never production code or tests.
Gate: ¦sad¦ and ¦adr¦ passed; ¦contracts¦ passed or skipped.

The manifest is the **single contract** for what every screen shows in every
state. ¦tasks¦, ¦red¦, ¦green¦ and ¦review¦ read only it — never a raw design file.

## Inputs

¦sad.md¦ (surfaces, §6 branches), ¦ux-flows.md¦ (the SCR inventory; absent →
derive the inventory from spec §4 and the SAD and record a **noted gap**),
¦contracts/¦ (error responses become error states), spec §5, the repo's design
system inventory (¦architecture-map.md¦ §Frontend or ¦docs/design-system.md¦;
absent → inline text wireframes and a note).

## Steps

1. **Gate.** SAD declares a UI surface; otherwise record the stage ¦skipped¦ with
   that reason and move to [tasks](tasks.md).
2. **Derive states per screen:** ¦default¦ plus every state an AC, a §6 branch or
   a contract error implies (loading, empty, error, success, validation). A state
   class that genuinely does not apply gets one explicit ¦N/A: <reason>¦ row — never
   silence, never an invented state with no source.
3. **Components reuse-first:** name each component from the design-system
   inventory; ¦NEW: <name> — <why no existing primitive fits>¦ only with the reason.
4. **Draw** per the repo's tool; with no design tool, an inline text wireframe per
   distinct layout. A visual-tool outage degrades to wireframes, named in §Source.
5. **Confirm per screen** (Accept / Fix / Save as OQ / Drop); quick: derive and
   ledger, ask only where an AC↔state mapping is genuinely ambiguous; standard:
   confirm each screen; full: each screen with its state trade-offs. Write each
   ¦### SCR-NN¦ section as it is confirmed; fill §New components or "None".
6. Architecture decisions are not made here; the surface set and SSR/SPA belong
   to [design](design.md).

## Exit

- every SCR from the inventory has a section; every screen shows ¦default¦ and
  (¦error¦ or ¦empty¦) or an explicit N/A;
- every non-default state traces to an AC, a §6 branch or a contract error;
- every component is in the inventory or in §New components with a reason;
- every UI AC appears in a screen state (coverage table at the end of the file
  lists each UI AC id → SCR state, or N/A).

## Self-check (5 items)

1. every ¦SCR-NN¦ from ¦ux-flows.md¦ has a section (or the gap is noted);
2. every screen has ¦default¦ + (¦error¦ or ¦empty¦) or an N/A row;
3. every component name resolves to the inventory or §New components;
4. every state row has a source reference or its wireframe;
5. every UI-touching AC id is covered or N/A.

## Evidence and gate

¦document¦ evidence for ¦screens.md¦. Gate ¦screens¦ → ¦passed¦ or stage
¦skipped¦ with the reason.

## Commit

¦screens: <slug> screens.md¦.

## Links

Next: [tasks](tasks.md) — each ¦ui¦ task cites SCR ids and states. Previous:
[contracts](contracts.md), or the last applicable stage before it. Template:
[screens](../templates/screens.md).
`;
