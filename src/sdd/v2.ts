import { V2_GUIDES } from "./guides";
import { serializeManifest } from "./install";
import { LEGACY_LEAD_RULES } from "./profile";
import { SDD_PROTOCOL_FILES as legacy } from "./protocol";
import { SDD_RUNTIME } from "./runtime";
import { SECURITY_TARGET } from "./route";
import { LEGACY_WORKSPACE_INSTRUCTIONS } from "./workspace";

// Pin the old content independently of the checkout's manifest. Only a v1 resume
// pays for reading the old files. New installs never write into the old directory.
const verifyLegacy = `import { readFileSync, realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
const manifest = ${serializeManifest("1", legacy).trim()};
for (const [file, digest] of Object.entries(manifest.files)) {
  const path = resolve(".sigma/sdd/1", file);
  if (realpathSync(path) !== path ||
      createHash("sha256").update(readFileSync(path)).digest("hex") !== digest)
    throw new Error("Unverified v1 file: " + file);
}
console.log("Verified v1");
`;

const runtimeGuide = `# Local state and generated views

Run node .sigma/sdd/2/runtime.mjs <slug> from the administrative root with
one JSON object on stdin. Use a lowercase slug with digits, hyphens or underscores.
Use Node 24. Record only concise, sanitized evidence and stable references.
Never pass credentials. A failed operation does not authorize bypassing checks.

- New feature: {"op":"init","ui":true,"language":"uk"} (or "en"). Set ui
  false only for work without user-facing behavior. Include "issue" with the
  verified Jira key only for an existing ticket supplied in context. Omit the
  field otherwise, including when a referenced ticket does not exist. Create decisions.md using
  the template. On resume use {"op":"status"} and check for changed decisions.
- {"op":"git","checkout":"."} returns root, branch, head and changed paths.
  For a capsule specify the affected checkout, e.g. "checkouts/api". Record
  the baseline and ownership with an event. Verify exact diffs before committing.
- {"op":"advance","stage":"discovery","evidence":"D01 and AC01 agreed"}
  closes the CURRENT stage. Advance architecture similarly.
- During planning submit all implementation tasks in dependency order:
  {"op":"plan","tasks":[{"id":"T01","decision":"D01","title":"Contact lookup","check":"AC01: existing contact appears after login","depends":[]}]}
  Include the relevant checkout, scope and verification in title/check. Record
  the QA plan. For an existing linked ticket follow core.md to attach decisions.md,
  then record {"op":"publication","issue":"ABC-123","status":"attached","receipt":"attachment id","evidence":"Verified content"}.
  This records the result only. It never uploads files or creates tickets. With a
  blocker record status "pending" with the reason as evidence. Advance planning
  and continue independent local work. Resolve pending publication before closing.
- {"op":"task","id":"T01","status":"doing","evidence":"Worker started"}
  Use todo, doing, blocked or done. Include concrete results for done. Advance
  implementation after completing all tasks and checking the integrated result.
- Read verification.md. For review, security and live-qa use advance only on
  verified success. Example: {"op":"advance","stage":"review","verdict":"PASS","revision":"api@abc123","evidence":"Independent review passed for D01"}
  Use the same revision across checks (include every checkout and uncommitted
  diff fingerprint). Security requires "model":"${SECURITY_TARGET.model}" and
  "delegate" with the actual completed Mythos task ID. Live QA requires
  "environment":"local", "dynamic" or "stage" and "build" identifying the running
  build. Include "browser":true for actual browser checks. Record real results,
  never copy example evidence. Report done only after all checks on current code.
- {"op":"event","evidence":"BLOCKED: stage unavailable"} records a blocker,
  observation or receipt without advancing. On failure return work to a worker:
  {"op":"reopen","stage":"implementation","evidence":"AC01 failed on stage"}
  Mark affected tasks doing. Reopen planning and submit a refreshed plan after
  decision changes. Recheck all invalidated evidence.
- After an interrupted write inspect state and views, then {"op":"sync"}
  repairs the projections. Never clear a lock while another writer might be
  active. Reconcile incomplete history from verified records before resuming.
`;

export const SDD_PROTOCOL_FILES: Readonly<Record<string, string>> = Object.freeze({
  ...V2_GUIDES,
  "runtime.md": runtimeGuide,
  "runtime.mjs": SDD_RUNTIME,
  "verify-v1.mjs": verifyLegacy,
  "legacy.md": LEGACY_LEAD_RULES + "\n",
  "workspace.md": LEGACY_WORKSPACE_INSTRUCTIONS + "\n",
  "NOTICE.md": legacy["NOTICE.md"]!,
});
