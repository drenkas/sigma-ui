import {
  CORE_MD,
  DEPTH_MD,
  DIALOGUE_MD,
  GIT_MD,
  NOTICE_MD,
  ROLES_MD,
  SELF_CHECK_MD,
  STATE_MD,
} from "./stages/core";
import {
  CLARIFY_MD,
  DISCOVERY_MD,
  INTERVIEW_MD,
  SPECIFY_MD,
  UX_MD,
} from "./stages/discovery";
import {
  ADR_MD,
  CONTRACTS_MD,
  DATA_MODEL_MD,
  DESIGN_MD,
  SCREENS_MD,
  SEQUENCES_MD,
} from "./stages/design";
import {
  COMMANDS_MD,
  GREEN_MD,
  RED_MD,
  REFACTOR_GATE_MD,
  REVIEW_MD,
  SHIP_MD,
  TASKS_MD,
  TEST_PLAN_MD,
} from "./stages/delivery";
import {
  ARCHITECTURE_MAP_TEMPLATE,
  CONTEXT_TEMPLATE,
  IDEA_BRIEF_TEMPLATE,
  SPEC_TEMPLATE,
  UX_FLOWS_TEMPLATE,
} from "./stages/templates-docs";
import {
  ADR_TEMPLATE,
  API_SYNC_REPORT_TEMPLATE,
  DATA_MODEL_TEMPLATE,
  DEPLOYMENT_TEMPLATE,
  EVENTS_TEMPLATE,
  OPENAPI_TEMPLATE,
  SAD_TEMPLATE,
  SCREENS_TEMPLATE,
  SEQUENCE_TEMPLATE,
} from "./stages/templates-design";
import {
  CHANGELOG_TEMPLATE,
  EPIC_TEMPLATE,
  PR_BODY_TEMPLATE,
  REVIEW_TEMPLATE,
  STATE_TEMPLATE,
  TASKS_JSON_TEMPLATE,
  TASK_TEMPLATE,
  TEST_PLAN_TEMPLATE,
  TRACKER_TEMPLATE,
} from "./stages/templates-delivery";

/** Integer version of the bundled methodology; also the install directory name. */
export const SDD_PROTOCOL_VERSION = 1;

/** Where a separate installer places the files, relative to the project root. */
export const SDD_INSTALL_DIR = ".sigma/sdd/1";

/** Entry file the chat prompt points the lead at (relative to `SDD_INSTALL_DIR`). */
export const SDD_ENTRY_FILE = "core.md";

/** Per-feature state file, relative to the project root, with the feature slug filled in. */
export const sddStatePath = (slug: string): string => `docs/features/${slug}/.sdd.json`;

export type SddDepth = "quick" | "standard" | "full";
export type SddArtifactLanguage = "en" | "uk";

export interface SddSettings {
  readonly depth: SddDepth;
  readonly artifactLanguage: SddArtifactLanguage;
  readonly autoCommit: boolean;
}

export const SDD_DEFAULT_SETTINGS: SddSettings = Object.freeze({
  depth: "standard",
  artifactLanguage: "en",
  autoCommit: false,
});

export const SDD_DEPTHS: readonly SddDepth[] = Object.freeze(["quick", "standard", "full"]);
export const SDD_ARTIFACT_LANGUAGES: readonly SddArtifactLanguage[] = Object.freeze(["en", "uk"]);

/** Roles a lead may delegate to. The lead itself is never delegated. */
export const SDD_ROLES: readonly string[] = Object.freeze([
  "analyst",
  "architect",
  "planner",
  "research",
  "workers",
  "ui",
  "qa",
  "review",
]);

/** Stage ids in route order. */
export const SDD_STAGE_IDS: readonly string[] = Object.freeze([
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

/** Gate ids as written in `.sdd.json` `gates`. */
export const SDD_GATE_IDS: readonly string[] = Object.freeze([
  "discovery",
  "interview",
  "spec",
  "clarify",
  "ux",
  "sad",
  "adr",
  "sequences",
  "data",
  "contracts",
  "screens",
  "tasks",
  "test-plan",
  "review",
  "ship",
]);

/**
 * Bundled methodology files. Keys are paths relative to the install directory
 * (`SDD_INSTALL_DIR`), with no root prefix. Values are the complete file text.
 */
export const SDD_PROTOCOL_FILES: Readonly<Record<string, string>> = Object.freeze({
  "core.md": CORE_MD,
  "depth.md": DEPTH_MD,
  "roles.md": ROLES_MD,
  "state.md": STATE_MD,
  "git.md": GIT_MD,
  "dialogue.md": DIALOGUE_MD,
  "self-check.md": SELF_CHECK_MD,
  "commands.md": COMMANDS_MD,
  "NOTICE.md": NOTICE_MD,

  "stages/discovery.md": DISCOVERY_MD,
  "stages/interview.md": INTERVIEW_MD,
  "stages/specify.md": SPECIFY_MD,
  "stages/clarify.md": CLARIFY_MD,
  "stages/ux.md": UX_MD,
  "stages/design.md": DESIGN_MD,
  "stages/adr.md": ADR_MD,
  "stages/sequences.md": SEQUENCES_MD,
  "stages/data-model.md": DATA_MODEL_MD,
  "stages/contracts.md": CONTRACTS_MD,
  "stages/screens.md": SCREENS_MD,
  "stages/tasks.md": TASKS_MD,
  "stages/test-plan.md": TEST_PLAN_MD,
  "stages/red.md": RED_MD,
  "stages/green.md": GREEN_MD,
  "stages/refactor-gate.md": REFACTOR_GATE_MD,
  "stages/review.md": REVIEW_MD,
  "stages/ship.md": SHIP_MD,

  "templates/idea-brief.md": IDEA_BRIEF_TEMPLATE,
  "templates/context.md": CONTEXT_TEMPLATE,
  "templates/architecture-map.md": ARCHITECTURE_MAP_TEMPLATE,
  "templates/spec.md": SPEC_TEMPLATE,
  "templates/ux-flows.md": UX_FLOWS_TEMPLATE,
  "templates/sad.md": SAD_TEMPLATE,
  "templates/adr.md": ADR_TEMPLATE,
  "templates/deployment.md": DEPLOYMENT_TEMPLATE,
  "templates/sequence.md": SEQUENCE_TEMPLATE,
  "templates/data-model.md": DATA_MODEL_TEMPLATE,
  "templates/openapi.yaml": OPENAPI_TEMPLATE,
  "templates/events.md": EVENTS_TEMPLATE,
  "templates/api-sync-report.md": API_SYNC_REPORT_TEMPLATE,
  "templates/screens.md": SCREENS_TEMPLATE,
  "templates/tasks/_epic.md": EPIC_TEMPLATE,
  "templates/tasks/tracker.md": TRACKER_TEMPLATE,
  "templates/tasks/task.md": TASK_TEMPLATE,
  "templates/tasks.json": TASKS_JSON_TEMPLATE,
  "templates/test-plan.md": TEST_PLAN_TEMPLATE,
  "templates/review.md": REVIEW_TEMPLATE,
  "templates/changelog.md": CHANGELOG_TEMPLATE,
  "templates/pr-body.md": PR_BODY_TEMPLATE,
  "templates/sdd-state.json": STATE_TEMPLATE,
});
