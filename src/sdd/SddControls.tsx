import { msg, T, useGT, useMessages } from "gt-react";
import { ChevronRightIcon, FileTextIcon, InfoIcon, NetworkIcon } from "lucide-react";
import { useId } from "react";

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../../ui/collapsible";
import { Switch } from "../../ui/switch";
import { Toggle, ToggleGroup } from "../../ui/toggle-group";
import type { SddSettings } from "./profile";

/**
 * Native controls for spec-driven development (SDD) orchestration, meant to sit inside the
 * Orchestration popover. They only edit values; members, models and roles stay in the existing
 * team picker, and persistence belongs to the caller.
 */

export type { SddSettings };
export type OrchestrationMode = "team" | "sdd";
export type SddDepth = SddSettings["depth"];
export type SddArtifactLanguage = SddSettings["artifactLanguage"];

export const ORCHESTRATION_MODES: ReadonlyArray<OrchestrationMode> = ["team", "sdd"];
export const SDD_DEPTHS: ReadonlyArray<SddDepth> = ["quick", "standard", "full"];
export const SDD_ARTIFACT_LANGUAGES: ReadonlyArray<SddArtifactLanguage> = ["en", "uk"];

/**
 * Reads a single-select toggle group's next value. Base UI reports an empty array when the
 * pressed item is clicked again; returning null keeps the current choice instead.
 */
export function pickToggleValue<Value extends string>(
  next: ReadonlyArray<unknown>,
  allowed: ReadonlyArray<Value>,
): Value | null {
  const value = next[0];
  return allowed.find((candidate) => candidate === value) ?? null;
}

const MODE_LABELS = {
  team: msg({ context: "orchestration mode that delegates to a team of models" })`Team`,
  sdd: msg({ context: "orchestration mode: spec-driven development, short form" })`SDD`,
} as const;
const MODE_DESCRIPTIONS = {
  team: msg`The lead plans and delegates each message to the team.`,
  sdd: msg`Spec-driven: the lead writes a spec, plans tasks, then delegates and verifies them.`,
} as const;

const DEPTH_LABELS = {
  quick: msg({ context: "SDD depth option" })`Quick`,
  standard: msg({ context: "SDD depth option" })`Standard`,
  full: msg({ context: "SDD depth option" })`Full`,
} as const;
const DEPTH_DESCRIPTIONS = {
  quick: msg`A short interview and the fewest stages, for small, well-understood changes.`,
  standard: msg`The normal stages, with a check after each one.`,
  full: msg`A deep interview, every stage and a review of each document, for larger or risky features.`,
} as const;

const STAGES = [
  {
    id: "interview",
    label: msg({ context: "SDD stage where the lead asks the user questions" })`Interview`,
  },
  { id: "spec", label: msg({ context: "SDD stage" })`Spec` },
  { id: "design", label: msg({ context: "SDD stage" })`Design` },
  { id: "tasks", label: msg({ context: "SDD stage" })`Tasks` },
  { id: "implement", label: msg({ context: "SDD stage" })`Implement` },
  { id: "verify", label: msg({ context: "SDD stage" })`Verify` },
  { id: "review", label: msg({ context: "SDD stage" })`Review` },
] as const;

/** Language names stay in their own language so each reader can find theirs. */
const LANGUAGE_NAMES: Record<SddArtifactLanguage, string> = { en: "English", uk: "Українська" };

const FIELD_LABEL = "font-medium text-xs";
const FIELD_HINT = "text-muted-foreground text-xs";

/**
 * The mode of one chat. With `presetDefault`, the hint says the choice is local to the chat and
 * names the preset default. An explicit choice stays set even if it matches the preset default.
 */
export function OrchestrationModeControl(props: {
  mode: OrchestrationMode;
  presetDefault?: OrchestrationMode;
  onChange: (mode: OrchestrationMode) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const labelId = useId();
  const hintId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span id={labelId} className={FIELD_LABEL}>
          <T>Mode</T>
        </span>
        <ToggleGroup
          variant="segmented"
          className="ms-auto"
          aria-labelledby={labelId}
          aria-describedby={hintId}
          value={[props.mode]}
          onValueChange={(next) => {
            const mode = pickToggleValue(next, ORCHESTRATION_MODES);
            if (mode && mode !== props.mode) props.onChange(mode);
          }}
        >
          {ORCHESTRATION_MODES.map((mode) => (
            <Toggle key={mode} value={mode}>
              {mode === "team" ? (
                <NetworkIcon aria-hidden className="size-3.5" />
              ) : (
                <FileTextIcon aria-hidden className="size-3.5" />
              )}
              {messages(MODE_LABELS[mode])}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
      <p id={hintId} className={FIELD_HINT}>
        {messages(MODE_DESCRIPTIONS[props.mode])}
        {props.presetDefault ? (
          <>
            {" "}
            {gt`This chat only; the preset default is ${{
              mode: messages(MODE_LABELS[props.presetDefault]),
            }}.`}
          </>
        ) : null}
      </p>
    </div>
  );
}

export function SddSettingsControl(props: {
  settings: SddSettings;
  onChange: (settings: SddSettings) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { settings } = props;
  const depthLabelId = useId();
  const depthHintId = useId();
  const languageLabelId = useId();
  const languageHintId = useId();
  const commitHintId = useId();
  const update = (patch: Partial<SddSettings>) => props.onChange({ ...settings, ...patch });

  return (
    <div className="flex flex-col gap-3">
      <ol
        aria-label={gt`SDD stages`}
        className="flex flex-wrap items-center gap-x-1 gap-y-1 rounded-xl bg-muted/60 px-2 py-1.5 text-xs"
      >
        {STAGES.map((stage, index) => (
          <li key={stage.id} className="flex items-center gap-1">
            {index > 0 ? (
              <ChevronRightIcon aria-hidden className="size-3 text-muted-foreground" />
            ) : null}
            <span className="font-medium text-foreground">{messages(stage.label)}</span>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span id={depthLabelId} className={FIELD_LABEL}>
            <T>Depth</T>
          </span>
          <ToggleGroup
            variant="segmented"
            className="ms-auto"
            aria-labelledby={depthLabelId}
            aria-describedby={depthHintId}
            value={[settings.depth]}
            onValueChange={(next) => {
              const depth = pickToggleValue(next, SDD_DEPTHS);
              if (depth && depth !== settings.depth) update({ depth });
            }}
          >
            {SDD_DEPTHS.map((depth) => (
              <Toggle key={depth} value={depth}>
                {messages(DEPTH_LABELS[depth])}
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
        <p id={depthHintId} className={FIELD_HINT}>
          {messages(DEPTH_DESCRIPTIONS[settings.depth])}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span id={languageLabelId} className={FIELD_LABEL}>
            <T>Document language</T>
          </span>
          <ToggleGroup
            variant="segmented"
            className="ms-auto"
            aria-labelledby={languageLabelId}
            aria-describedby={languageHintId}
            value={[settings.artifactLanguage]}
            onValueChange={(next) => {
              const artifactLanguage = pickToggleValue(next, SDD_ARTIFACT_LANGUAGES);
              if (artifactLanguage && artifactLanguage !== settings.artifactLanguage)
                update({ artifactLanguage });
            }}
          >
            {SDD_ARTIFACT_LANGUAGES.map((language) => (
              <Toggle key={language} value={language} lang={language}>
                {LANGUAGE_NAMES[language]}
              </Toggle>
            ))}
          </ToggleGroup>
        </div>
        <p id={languageHintId} className={FIELD_HINT}>
          <T>Used for the spec, plan and task files. Code and identifiers stay in English.</T>
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-2 text-xs">
          <span className={`flex-1 ${FIELD_LABEL}`}>
            <T>Auto-commit</T>
          </span>
          <span className="text-muted-foreground">
            {settings.autoCommit
              ? gt({ context: "option state" })`On`
              : gt({ context: "option state" })`Off`}
          </span>
          <Switch
            size="sm"
            checked={settings.autoCommit}
            onCheckedChange={(autoCommit) => update({ autoCommit })}
            aria-describedby={commitHintId}
          />
        </label>
        <p id={commitHintId} className={FIELD_HINT}>
          {settings.autoCommit ? (
            <T>
              Asks once per feature and branch, then commits the docs and each verified task. Never
              pushes or ships.
            </T>
          ) : (
            <T>Nothing is committed. Review and commit the changes yourself.</T>
          )}
        </p>
      </div>

      <div className="border-t pt-2">
        <Collapsible>
          <CollapsibleTrigger className="group flex w-full items-center gap-1.5 rounded-md text-muted-foreground text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <InfoIcon aria-hidden className="size-3.5" />
            <span className="flex-1 text-start">
              <T>What SDD adds to this project</T>
            </span>
            <ChevronRightIcon
              aria-hidden
              className="size-3.5 shrink-0 transition-transform duration-150 group-data-panel-open:rotate-90 motion-reduce:transition-none"
            />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <ul className="flex list-disc flex-col gap-1 ps-5 pt-2 text-muted-foreground text-xs marker:text-muted-foreground/60">
              <li>
                <T>
                  The next regular message installs the protocol files in{" "}
                  <code className="font-mono text-foreground">.sigma/sdd/1/</code>.
                </T>
              </li>
              <li>
                <T>
                  Each feature keeps its spec, plan and tasks in{" "}
                  <code className="font-mono text-foreground">docs/features/&lt;slug&gt;/</code>.
                </T>
              </li>
              <li>
                <T>Gates between stages are checked by the models. Sigma does not enforce them.</T>
              </li>
              <li>
                <T>
                  A role without an assigned model is handed to a fresh delegate with no model
                  preference.
                </T>
              </li>
            </ul>
          </CollapsiblePanel>
        </Collapsible>
      </div>
    </div>
  );
}
