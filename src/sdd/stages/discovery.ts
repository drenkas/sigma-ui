/* oxlint-disable t3code/no-em-dash-copy -- agent-facing protocol text, upstream punctuation kept */
import { md } from "./util";

// prettier-ignore
export const DISCOVERY_MD = md`
# Stage 0 — discovery (architecture map)

**Role:** analyst (read-only scan, then writes the map). **Gate id:** ¦discovery¦.
**Output:** ¦docs/architecture-map.md¦ from [template](../templates/architecture-map.md).

Purpose: scan the repository once so every later stage reads one map instead of
rediscovering the code. A hand-written architecture document, if present, is
authoritative: reconcile with it, never overwrite it. Writes only the map and,
for greenfield, foundational ADRs under ¦docs/adr/¦ — never production code or
tests.

## Inputs

- The repository, and any authored architecture doc (¦docs/architecture.md¦,
  ¦ARCHITECTURE.md¦, project instruction files, existing ADRs) — read first.
- ¦docs/features/<slug>/idea-brief.md¦ if it already exists (greenfield intent).

## Steps

0. **State.** The map is repo-level but its gate and evidence live in the feature's
   ¦docs/features/<slug>/.sdd.json¦. If it does not exist yet, create it from
   [state.md](../state.md) first (the kickoff settings, the slug), so evidence has
   somewhere to land.
1. **Freshness test.** One rule, used here and by every stage that reads the map.
   Let ¦R¦ be ¦reflects_commit¦. The map is **fresh** when ¦R¦ is an ancestor of
   HEAD and no path changed since ¦R¦ — committed (¦git diff --name-only R HEAD¦),
   staged or edited (¦git diff --name-only R¦), or untracked (¦git status
   --porcelain¦) — outside the SDD-owned documents: ¦docs/architecture-map.md¦,
   ¦CONTEXT.md¦, ¦docs/features/¦, ¦docs/adr/¦ and ¦.sigma/¦. Commits that only
   add those never make the map stale, so committing the map itself does not.
   - **Fresh** — tell the user and reuse it: re-hash the file, record ¦document¦
     evidence, gate passes. Leave ¦reflects_commit¦ at ¦R¦.
   - **Stale or unreadable** (no ¦R¦, not an ancestor, history rewritten) —
     incremental re-survey: list changed paths since ¦R¦, group by top-level
     module, rescan only those, update the touched rows, restamp ¦updated_at¦
     and set ¦reflects_commit¦ to the current short HEAD. Re-scan fully only if
     the diff touches more than half of the modules. Uncommitted source changes
     you read are scanned like any other and keep counting as changes until they
     are committed.
   - **Later refresh** (any stage, with the user's go-ahead) is the same
     incremental re-survey. It is a sanctioned update of a document the ¦discovery¦
     gate cites: append new ¦document¦ evidence and re-point the gate in the same
     state write, so resume never reads the replaced hash as stale. Gates for
     other documents do not cite the map; if the refresh changed a convention a
     passed document relied on, tell the user which documents may be affected.
2. **Mode.** Source beyond bare config → **brownfield**; empty or scaffolding only →
   **greenfield**. Depth never changes what the scan covers, only how much is
   asked (step 4).
3. **Brownfield scan** (analyst, read-only until it writes the map). Report, with
   ¦file:line¦ citations: (a) language, frameworks, versions; (b) module layout and
   layers; (c) layering and wiring conventions; (d) datastores and access;
   (e) inter-module communication; (f) conventions with one cited example each
   (errors, ids, tests, migrations); (g) two or three precedent features; (h) if
   a frontend exists: component library or design system, design tokens, styling
   approach, shared primitives, and one representative screen — the **reuse
   source** for every ¦ui¦ task later. Large repo: one delegate per subtree,
   sequentially.
4. **Greenfield foundation.** Ask the intent in one or two sentences (not the
   feature brief). Propose a coherent default set — stack, architectural style,
   folder structure, persistence and migration approach, error/test conventions —
   and walk it by ¦depth¦: **quick** — present the whole set once with an
   assumptions ledger and ask only the irreversible picks; **standard** — one
   question per pick, trivial defaults bundled; **full** — every pick with its
   trade-off. Write each confirmed pick into the map at once
   (¦mode: greenfield-bootstrap¦). Irreversible picks (stack, module style,
   persistence) become foundational ADRs under ¦docs/adr/¦ using the
   [ADR template](../templates/adr.md), status ¦Accepted¦; each is its own
   commit and gets its own ¦document¦ evidence. These repo-level ADRs are cited
   by feature SADs, never renumbered.
5. **Write the map** progressively from the template: copy it on the first
   report, fill each section as it is synthesized. Fill the machine keys
   (¦language¦, ¦build_cmd¦, ¦test_cmd¦, ¦lint_cmd¦, ¦migration_tool¦, ¦frontend¦)
   from evidence; a key without evidence stays ¦""¦ — never guess.
   ¦test_cmd¦ and ¦lint_cmd¦ feed the gate stage's command detection.
6. **Validate** every mermaid block ([self-check.md](../self-check.md) §Mermaid).

## Exit

- ¦docs/architecture-map.md¦ exists with ¦updated_at¦ today and ¦reflects_commit¦
  = the short HEAD at the scan or refresh (a reused fresh map keeps its ¦R¦) and
  passes the freshness test against the current tree.
- Brownfield: C4 of what exists, module inventory, cited conventions, datastores,
  frontend foundation (or the N/A line), precedent guide, constraints and debt.
- Greenfield: the foundation is fixed and confirmed; foundational ADRs written.
- An authored architecture doc, if any, is reconciled (noted in the last section).

## Self-check (4 items)

1. every machine key holds a value backed by a cited finding, or ¦""¦;
2. every convention line cites a file that exists;
3. every mermaid block validates;
4. the freshness test passes: ¦reflects_commit¦ is the scan's short HEAD (or the
   kept ¦R¦ of a fresh map) and no non-SDD path has changed since it.

## Evidence and gate

Record ¦document¦ evidence for the map (hash) and for each foundational ADR. Gate
¦discovery¦ → ¦passed¦. If the user declines discovery for a tiny repo, record a
¦user-decision¦ and mark the stage ¦skipped¦ with the reason.

## Commit

One commit if allowed: ¦survey: architecture-map.md (reflects <sha>)¦, where
¦<sha>¦ is the HEAD the scan read (the commit itself moves HEAD; the freshness
test ignores it); each foundational ADR separately. Repo-level documents omit the
slug.

## Links

Next: [interview](interview.md), or [specify](specify.md) when the idea is
already settled. Templates: [architecture map](../templates/architecture-map.md).
`;

// prettier-ignore
export const INTERVIEW_MD = md`
# Stage 1 — interview (the lead talks to the user)

**Role:** lead (conversation), research (fact-check), review (devil's-advocate).
**Gate id:** ¦interview¦. **Output:** ¦docs/features/<slug>/idea-brief.md¦ from
[template](../templates/idea-brief.md). Not a spec, not a design, no code.

Purpose: turn an unsettled idea into a traceable decision — which problem, for
whom, under which constraints, with which evidence still missing.

## When

Run when the problem, outcome, scope or a key assumption is unsettled. Skip (record
the reason) when the user already gave a settled, specific request; a bug that is
already actionable is just a task, not a feature.

## Ceiling and tone

The question ceiling comes from ¦depth¦: quick ≤4, standard ≤10, full ≤15 user
questions, counting every question that seeks a decision or fact (including a
final acceptance). There is no minimum: stop when the decision is clear. State
the ceiling in one line. Reaching it means summarizing the actual readiness and
blockers, never inventing answers. In this stage even on quick you do not decide
for the user. Delegates by depth: **quick** — none unless a decision-changing fact
is missing or the change is consequential (step 5); **standard** — research for
decision-changing facts, a fresh review for consequential changes; **full** —
research as needed and always one fresh review. The brief's ¦depth¦ key records
the setting (¦quick¦, ¦standard¦ or ¦full¦).

## Steps

1. **Gather.** Preserve the user's raw idea verbatim (§1 of the brief, never
   rewritten later). Read supplied tickets and links, the map, any existing brief.
   An existing brief for the same idea is patched; for a different or unclear
   idea ask how it relates; never replace silently. Never ask for something
   already said.
2. **One substantive question at a time**, adapting to the answer. Owner intent
   and trade-offs → ask. A discoverable fact → inspect the code or delegate to
   research. Something needing new observation → name the experiment or data
   source. Probe: concrete problem, affected actors, observable outcome,
   constraints, non-goals, current workaround.
3. **Write as you go.** After the first real user answer, copy the template and
   keep every settled section on disk.
4. **Check decision-changing facts.** Local evidence first, then primary external
   sources. A research delegate reports claim, source, date, limits; you inspect
   its evidence before relying on it. A research report that came back
   limited stays limited in the brief.
5. **Stress-test.** Use fitting lenses: existing contracts, reversibility,
   operational ownership, how success and failure will be observed. For
   consequential access, data or public-contract changes, hard-to-reverse
   commitments, an explicit request, or depth ¦full¦, send a fresh review
   delegate with the raw idea, accepted decisions, evidence and unknowns (not
   your summary) to return at most three grounded findings. Resolve findings
   that change intent or accepted risk with the user.
6. **Choose the outcome.** Summarize direction, strongest evidence, weakest
   assumption, tradeoff; offer a simpler or no-change alternative when credible.
   Outcome tokens: ¦ready-for-specify¦, ¦needs-evidence¦, ¦reframe¦, ¦stop¦. The
   route has no stage after the interview other than [specify](specify.md), so
   there is no roadmap outcome: an idea larger than one feature is a ¦reframe¦
   to its first deliverable slice, and that slice becomes ¦ready-for-specify¦. A
   blocking unknown or an unconfirmed consequential choice forbids
   ¦ready-for-specify¦. If the user says "summary", stop asking and report the
   incomplete state honestly.

## Evidence classes

Label every material claim **owner-reported**, **source-verified** (URL and date,
or file and line), **assumption**, or **unknown**. A user agreeing with your
recommendation is a decision, not evidence for its factual premises. Never turn a
hypothetical failure into an observed incident.

## Exit

- The brief has all eight headings, non-empty, with exactly four frontmatter
  keys (¦status¦ stays ¦Draft¦; readiness lives in §7).
- §1 equals the user's raw words; every blocking unknown has a consequence,
  verification action and owner (or "unassigned"); the outcome agrees with the
  blockers and the user's decisions.

## Self-check (5 items)

1. all eight template headings present and non-empty ("None identified" is valid);
2. no template instruction comments or placeholders remain;
3. frontmatter has exactly ¦status¦ (¦Draft¦), ¦owner¦, ¦updated_at¦, and ¦depth¦
   (¦quick¦, ¦standard¦ or ¦full¦, equal to the setting);
4. §1 matches the raw user words verbatim;
5. the file exists under the feature folder.

Report structural result (N/5) separately from the readiness judgment.

## Evidence and gate

¦document¦ evidence for the brief; a ¦user-decision¦ evidence quoting the user's
acceptance of the outcome. Gate ¦interview¦ → ¦passed¦ only with
¦ready-for-specify¦. ¦needs-evidence¦, ¦reframe¦ and ¦stop¦ leave the gate ¦open¦
and the feature paused; tell the user the next action.

## Commit

¦interview: <slug> idea-brief.md¦ if allowed.

## Links

Next: [specify](specify.md). Template: [idea brief](../templates/idea-brief.md).
Dialogue rules: [dialogue](../dialogue.md).
`;

// prettier-ignore
export const SPECIFY_MD = md`
# Stage 2 — specify

**Role:** analyst drafts; the lead runs the dialogue; review checks.
**Gate id:** ¦spec¦. **Output:** ¦docs/features/<slug>/spec.md¦ from
[template](../templates/spec.md), plus ¦CONTEXT.md¦ glossary entries from
[template](../templates/context.md).

The spec is WHAT and WHY — the trace anchor for everything after it. No concrete
technology in §1–§3, no implementation detail in §5.

## Inputs

¦idea-brief.md¦ (reuse accepted decisions and evidence; ask only specification
gaps), ¦docs/architecture-map.md¦ (shapes §1 context, §2 goals, §3 non-goals —
the map never leaks technology into §5), ¦CONTEXT.md¦ at repo root and under the
feature folder (feature wins on conflict; its glossary is canonical).

## Steps

1. **Bootstrap state and files.** ¦.sdd.json¦ normally exists since discovery or
   interview; create it from [state.md](../state.md) only if missing. **Classify
   size once** with one question over the four signals ([depth.md](../depth.md));
   record ¦size¦. Copy the spec template to disk.
2. **Reuse or capture the idea** (do not make the user repeat). Then a Socratic
   deep-dive over problem clarity, success criteria, constraints, strategic fit.
   By ¦depth¦: **quick** — one batch per topic, reversible product details go
   into the assumptions ledger; **standard** — batches of 2–3 questions;
   **full** — every topic with its trade-off foregrounded.
3. **Ideation** by depth: quick — none (the committed approach is an assumption in
   the ledger); standard — a research delegate (competitors, precedents) and a
   review delegate in devil's-advocate mode (failure modes); full — research plus
   three alternative approaches, multi-perspective review and devil's-advocate,
   then a feasibility confirmation. All product-level, no technology. Never invent
   competitors or scores: "N/A — internal tool" beats fake rows; accept a limited
   research report as a noted gap.
4. **Glossary in-flow.** Each new domain term that appears is compared with
   ¦CONTEXT.md¦ and added or updated immediately (term, one-sentence definition,
   one-sentence boundary). By the time the spec is written every §4 role and §5
   term is glossary-canonical. Roles come only from the glossary; never invent
   "user" or "admin".
5. **Extra channels.** Ask which sources to read (reference module, project docs,
   tickets); for each ask the specific path or query; no silent broad scans.
6. **Draft §1–§8** from the template; its instruction comments are the contract.
   Write §1–§3 as soon as drafted.
   - §4: at least five user stories (no cap), covering every glossary role and
     every §2 goal.
   - §5: Given/When/Then, business-observable. **At least one AC of each type**:
     happy, error, authorization, domain invariant, cross-context — and
     **at least one AC for every user story** (re-checked after every
     resolution; if a drop leaves a type or a story empty, regenerate). Tag each
     ¦AC-NN (US-XX)¦; concurrent edge cases are ¦AC-NNb¦.
   - §6: numeric targets with a named measurement; unknown number → TBD with
     owner and due in §8, never "fast".
   - §6.1 security and privacy, §7 at least three KPIs with baseline and target.
   - §8 holds the questions that are **really open** — zero is valid. Never write
     a question to fill the section; an empty §8 reads
     ¦None — no open questions.¦. Every row, including each unknown NFR number
     (TBD) and each Save-as-OQ from step 7, carries an owner and a due date or
     stage trigger.
7. **Socratic validation** of §4 → §5 → §6 → §7 with the four resolutions
   ([dialogue.md](../dialogue.md)); write each section right after it resolves;
   each Save-as-OQ lands in §8.
8. **Test plan seed.** Only on ¦quick¦ is the test plan inline: the ¦## Test plan¦
   section is added to ¦spec.md¦ later by [test-plan](test-plan.md), which then
   re-records the spec evidence (see Evidence and gate). Standard and full use a
   separate ¦test-plan.md¦ and never write into the spec. Nothing to do now except
   keep AC wording testable.
9. **Independent document check — at every depth, quick included.** A fresh
   read-only reviewer reads ¦spec.md¦, ¦CONTEXT.md¦, ¦idea-brief.md¦ and
   ¦docs/architecture-map.md¦ from disk and probes F1–F6
   ([self-check.md](../self-check.md) §Independent document check); the lead
   supplies only the edits-log. Resolve each finding with the user (Accept revert,
   Accept amendment, Override with rationale → a §1 bullet). Quick resolves
   nothing silently: a finding that changes an AC or a stated number is asked.

## Exit

- ¦spec.md¦ has all sections filled or ¦<!-- N/A: reason -->¦, ¦updated_at¦ today.
- §5 holds all five AC types after drops, every user story has ≥1 AC, zero
  forbidden tokens ([self-check.md](../self-check.md) §Forbidden tokens).
- §4 roles equal the glossary; §8 is either ¦None — no open questions.¦ or rows
  that all have owner and due.
- ¦size¦ recorded; the independent document check ran on the on-disk spec at the
  chosen depth (quick too) and every finding is resolved or overridden with
  rationale in §1.

## Self-check (7 items)

1. all eight sections plus §6.1 exist and are non-empty or N/A with a reason;
2. every AC id is unique, tagged with a user story, and every user story has ≥1 AC;
3. at least one AC of each of the five types;
4. forbidden-token scan over §5 returns zero hits; no product names in §1–§3;
5. every NFR target is numeric with a measurement, or a TBD row exists in §8;
6. §8 is the explicit none-line or every question in it has owner and due;
7. every §4 role appears in ¦CONTEXT.md¦.

## Evidence and gate

¦document¦ evidence for ¦spec.md¦ and any ¦CONTEXT.md¦ changed; ¦review¦ evidence
for the document check (¦NO_CONTESTED_DECISIONS¦ or resolved findings). Gate
¦spec¦ → ¦passed¦. Changing an AC later makes every downstream gate stale.
Sanctioned later edits of ¦spec.md¦ that tighten rather than change it — the
[clarify](clarify.md) resolutions and the inline ¦## Test plan¦ on quick — append
new ¦document¦ evidence and re-point gate ¦spec¦ in the same state write, so the
superseded hash is never left in the gate (the inline plan also writes the
¦test-plan¦ gate's entry in that write, [test-plan](test-plan.md)).

## Commit

¦specify: <slug> spec.md¦, ¦specify: <slug> CONTEXT.md¦ for each glossary file
changed. ¦.sdd.json¦ rides with the first.

## Links

Next: [clarify](clarify.md) (or [ux](ux.md) / [design](design.md) when skipped, per
[depth](../depth.md)). Later AC consumers: [test plan](test-plan.md),
[tasks](tasks.md), [review](review.md). Templates: [spec](../templates/spec.md),
[context](../templates/context.md).
`;

// prettier-ignore
export const CLARIFY_MD = md`
# Stage 3 — clarify (ambiguity sweep)

**Role:** analyst self-sweep, review (fresh, devil's-advocate), lead resolves with
the user. **Gate id:** ¦clarify¦. **Output:** a tightened ¦spec.md¦ — no new file.

Question answered: *where would two engineers reasonably build different things
from this spec?* clarify sharpens what the spec says; it never adds scope (new
scope goes back through [specify](specify.md)). **Skip when the spec's §8 has no
open question** (the none-line is valid) **and no AC was flagged ambiguous during
specify** ([depth.md](../depth.md)). That condition is the same at every depth:
quick records the skip itself, standard states the reason and asks, full states
the reason and records it; when it does not hold the stage always runs. Writes
only ¦spec.md¦ and ¦CONTEXT.md¦ — never production code or tests.

## The eight ambiguity classes

vague term · unmeasured NFR · under-specified AC · unstated assumption ·
conflicting requirement · undefined term · missing actor · scope creep.

Priority when several hit: conflicting requirement > under-specified AC >
unmeasured NFR > undefined term > missing actor > scope creep > vague term >
unstated assumption.

## Steps

1. **Read** the spec and the glossary; a term already in ¦CONTEXT.md¦ is not an
   "undefined term".
2. **Self-sweep** against the eight classes; note candidates with a ¦§ref¦.
3. **Fresh review delegate** (read-only). Brief: read ¦spec.md¦ and ¦CONTEXT.md¦
   yourself and list where two engineers would diverge, one finding per fork with
   class, ¦§ref¦ and the two plausible readings; ¦NO_AMBIGUITIES¦ if none. Never
   inline the spec into the brief.
4. **Merge and dedupe** (same ¦§ref¦ and class). Empty set → report "spec is
   unambiguous", change nothing (no new spec hash), keep the reviewer report as
   ¦review¦ evidence and pass the gate.
5. **Resolve or defer, per finding, with the user**: *Resolve now* (the user picks
   or dictates the tightening), *Defer to §8* (row with owner and due; missing
   either stays unresolved, ask once more), *Not an ambiguity* (drop). Depth:
   **quick** resolves unambiguous low-stakes findings itself and lists them in the
   ledger, asks only behavioural forks; **standard** asks every behavioural fork
   and confirms the rest as one batch; **full** asks every finding. Every finding
   ends resolved or deferred — none dangling, at every depth.
6. **Write each resolution immediately** in the spec's native section: tighten an
   AC into business-observable form, replace an adjective with a number and
   measurement, fix a §1 term, add a missing actor or story (with its AC), cut a
   scope-creep line. Deferrals append ¦- [ ] <question>? Default now: <X>. —
   owner: <who>, due: <date or stage>¦. An undefined term resolves by adding it to
   ¦CONTEXT.md¦ at once, never with an inline invented meaning.
7. **Keep an edits-log** (one line per finding: class · ¦§ref¦ · resolved|deferred ·
   before → after). Set ¦updated_at¦.

## Exit

- every finding is resolved or deferred with owner and due; zero dangling;
- the §5 contract still holds (five AC types, story coverage, no forbidden
  tokens), §6 targets are numeric, §4 roles are glossary roles;
- the fresh reviewer actually ran (not paraphrased into the main thread).

## Self-check (5 items)

1. zero dangling findings (log lines = merged findings);
2. forbidden-token scan over §5 still zero;
3. every §6 target numeric with measurement or an owned TBD in §8;
4. every §4 role present in ¦CONTEXT.md¦;
5. every new §8 row has owner and due.

## Evidence and gate

¦review¦ evidence (the reviewer report), ¦document¦ evidence (new spec hash and
changed glossary files). Gate ¦clarify¦ → ¦passed¦, or the stage ¦skipped¦ with the
reason above. Tightening the spec is a sanctioned update of a document gate
¦spec¦ cites: append the new hash and re-point gate ¦spec¦ in the same state
write. If ux or later gates were already passed (clarify re-run later) and an AC
they cite changed, they are stale per [state.md](../state.md).

## Commit

¦clarify: <slug> spec.md (N resolved, M deferred)¦ and ¦clarify: <slug> CONTEXT.md¦
per changed glossary file; skip unchanged files.

## Links

Next: [ux](ux.md) when the feature has a human-facing UI, else [design](design.md).
Previous: [specify](specify.md). Check classes: [self-check](../self-check.md).
`;

// prettier-ignore
export const UX_MD = md`
# Stage 4 — ux (user flows and screen inventory)

**Role:** ui. **Gate id:** ¦ux¦. **Output:** ¦docs/features/<slug>/ux-flows.md¦
from [template](../templates/ux-flows.md). Always markdown plus mermaid
¦flowchart¦, whatever tool the repo uses for visuals — this is flow altitude, not
visual design.

Skip when there is no human-facing UI ([depth.md](../depth.md)) — at every depth,
with the reason recorded; an applicable stage always runs. The formal surface
declaration is made later in [design](design.md); this stage is its **evidence**.
Writes only ¦ux-flows.md¦ — never production code or tests. Gate: ¦spec¦ passed,
¦clarify¦ passed or skipped.

## Inputs

¦spec.md§4¦ and §5 (which stories touch a UI?), ¦CONTEXT.md¦ roles,
¦architecture-map.md¦ §Frontend (posture, design system), ¦docs/design-system.md¦
if the repo has one (absent → proceed with stated assumptions and note it).

## Steps

1. **Read and pick posture.** Confirm the platform posture (mobile-first,
   desktop-first, responsive) with the user; default to the repo's, record any
   deviation with its reason. Apply ¦depth¦ to the per-flow questions: **quick**
   — derive and summarize, ask only an ambiguous AC-to-flow mapping; **standard**
   — confirm each flow; **full** — each flow with its alternatives and trade-offs.
2. **Derive flows and inventory.** For every UI-touching user story: one flow with
   the happy path plus an alt/error branch for each relevant AC. Collect every
   screen into the inventory (¦SCR-NN¦, purpose, entry, exit); flow nodes name
   SCR ids. Backend-only stories are listed as out of scope with one line.
3. **Confirm in prose** ([dialogue.md](../dialogue.md) §Diagrams). Write each flow
   to disk as soon as drafted, validate, describe every branch in words, resolve
   with the four resolutions. Quick: write and summarize in the ledger.
4. **Fill the AC coverage table**: every UI-touching AC → flow, node or branch, or
   ¦N/A: <reason>¦.
5. **Flag architecture implied** by a flow ("needs live updates") as design input,
   never as a decision here. Do not name components, layouts or styling.

## Exit

- platform decisions, inventory, one flow per UI-touching story, AC table complete;
- every mermaid block parses; nothing visual leaked in.

## Self-check (4 items)

1. every UI-touching user story has a flow;
2. every SCR id used by a node exists in the inventory, and every inventory row
   appears in at least one flow;
3. every UI-touching AC appears in the coverage table with a pointer or N/A;
4. every mermaid block validates.

## Evidence and gate

¦document¦ evidence for ¦ux-flows.md¦. Gate ¦ux¦ → ¦passed¦. The SCR ids are a
downstream contract for [sequences](sequences.md), [screens](screens.md) and the
UI tests in [test-plan](test-plan.md).

## Commit

¦ux-flows: <slug> ux-flows.md¦.

## Links

Next: [design](design.md). Template: [ux flows](../templates/ux-flows.md).
`;
