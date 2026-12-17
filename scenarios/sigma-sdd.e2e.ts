// oxlint-disable effecttsgo/node-builtin-import -- The scenario checks and edits the protocol files the app installs on disk.
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";

import type { Browser } from "@e2e-dev/web";
import { ThreadId } from "@t3tools/contracts";
import { expect, type Screen } from "e2e";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { environmentId, rpcClient, runPromise, test, WEB } from "./t3.ts";

// The eight SDD roles in the order the 4x2 grid shows them, with the delegate_task role each one
// is briefed as (src/sdd/profile.ts).
const ROLES = [
  { label: "Analyst", id: "analyst", task: "general" },
  { label: "Architect", id: "architect", task: "general" },
  { label: "Planner", id: "planner", task: "general" },
  { label: "Research", id: "research", task: "research" },
  { label: "Workers", id: "workers", task: "implementation" },
  { label: "UI", id: "ui", task: "design" },
  { label: "QA", id: "qa", task: "test" },
  { label: "Review", id: "review", task: "review" },
] as const;

// One distinctive sentence per kind of sent context. Each message carries at most one of them.
const SDD_BRIEF = "you are the lead of a spec-driven development workflow";
const TEAM_BRIEF = "Lead rules, set by the user: you only orchestrate and plan";
const CLEARED = "Stop using the previous Sigma team and capsule for this thread.";

type StoredRole = {
  readonly members: ReadonlyArray<{ readonly label: string }>;
  readonly instructions: string;
};
type StoredProfile = {
  readonly name: string;
  readonly sdd?: {
    readonly depth: string;
    readonly artifactLanguage: string;
    readonly autoCommit: boolean;
  };
  readonly roles: Readonly<Record<string, StoredRole>>;
};

/** What the scenario reads from the disposable project's `.sigma/sdd/1` folder. */
async function readProtocol(project: string) {
  const directory = `${project}/.sigma/sdd/1`;
  const [core, manifestSource, coreInfo, manifestInfo] = await Promise.all([
    NodeFSP.readFile(`${directory}/core.md`, "utf8"),
    NodeFSP.readFile(`${directory}/manifest.json`, "utf8"),
    NodeFSP.stat(`${directory}/core.md`),
    NodeFSP.stat(`${directory}/manifest.json`),
  ]);
  const manifest = JSON.parse(manifestSource) as {
    readonly version: string;
    readonly files: Readonly<Record<string, string>>;
  };
  return {
    core,
    manifestSource,
    manifest,
    coreModified: coreInfo.mtimeMs,
    manifestModified: manifestInfo.mtimeMs,
  };
}

const exists = (path: string) =>
  NodeFSP.stat(path).then(
    () => true,
    () => false,
  );

/**
 * The Orchestration control and the sent-context blocks of one thread, by role, label and text
 * only. Everything that depends on how the integrated panel names things lives here.
 */
function studio(screen: Screen, browser: Browser, baseUrl: string, project: string) {
  const panel = screen.getByRole("dialog");
  // Off, the control says so; on, it names the active preset (the integration may say SDD or Team).
  const trigger = screen.getByLabel(/^(?:Team delegation off|(?:Team|SDD): .+)$/);
  const master = screen.getByLabel(/^Use (?:a team|orchestration)\b/);
  const autoCommit = screen.getByRole("switch", /Auto-commit/);
  const role = (label: string) => panel.getByRole("button", new RegExp(`^${label}\\s*\\d*$`));
  const choice = (group: string, label: string, pressed?: boolean) =>
    screen
      .getByRole("group", group)
      .getByRole("button", label, pressed === undefined ? {} : { pressed });
  // A sent message folds its context into a <details>, counted whether it is open or not.
  const blocks = (needle: string | RegExp) =>
    browser.locator("details").filter({ hasText: needle });

  const open = async (options?: { timeout?: number }) => {
    await trigger.tap(options);
    await master.waitFor();
  };
  const close = async () => {
    await browser.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  };
  const mode = async (label: "Team" | "SDD") => {
    await choice("Mode", label).tap();
    await expect(choice("Mode", label, true)).toHaveCount(1);
  };
  const send = async (text: string) => {
    const composer = screen.getByTestId("composer-editor");
    await composer.fill(text);
    await composer.press("Enter");
    await screen.getByText(text, { exact: true }).waitFor();
    await screen.getByRole("button", "Submit message", { exact: true }).waitFor();
  };

  /**
   * Sends a short reply and waits until it has really gone out: the composer let go of the draft,
   * the reply shows in the thread, and the thread is ready for the next message. Matching the text
   * by count tolerates a short reply such as "1" also appearing elsewhere on the page.
   */
  const reply = async (text: string) => {
    const composer = screen.getByTestId("composer-editor");
    await composer.fill(text);
    await composer.press("Enter");
    await expect
      .poll(async () => ((await composer.textContent()) ?? "").includes(text))
      .toBe(false);
    await expect
      .poll(async () => (await screen.getByText(text, { exact: true }).all()).length)
      .toBeGreaterThan(0);
    await screen.getByRole("button", "Submit message", { exact: true }).waitFor();
  };

  const expectFourByTwo = async () => {
    const boxes = [];
    for (const { label } of ROLES) {
      const box = await role(label).boundingBox();
      if (!box) throw new Error(`The ${label} role has no box`);
      boxes.push(box);
    }
    const rows = [boxes.slice(0, 4), boxes.slice(4)] as const;
    for (const row of rows) {
      row.forEach((box, index) => {
        expect(Math.abs(box.y - row[0]!.y), "roles in a row share a top").toBeLessThan(3);
        if (index > 0) expect(box.x, "roles run left to right").toBeGreaterThan(row[index - 1]!.x);
      });
    }
    expect(rows[1][0]!.y, "the second row sits below the first").toBeGreaterThan(
      rows[0][0]!.y + rows[0][0]!.height / 2,
    );
    rows[0].forEach((box, index) =>
      expect(Math.abs(box.x - rows[1][index]!.x), "columns line up").toBeLessThan(3),
    );
  };

  /** Picks the first model the open picker offers that the row does not show yet. */
  const pickOtherModel = async () => {
    const picker = screen.getByLabel("Model", { exact: true });
    const current = (await picker.textContent()) ?? "";
    await picker.tap();
    await screen.getByRole("option", "Showcase", { exact: true }).waitFor();
    for (const option of await screen.getByRole("option").all()) {
      const label = ((await option.textContent()) ?? "").trim();
      if (label && !current.includes(label)) {
        await option.tap();
        await expect(picker).toContainText(label);
        return label;
      }
    }
    throw new Error(`The picker offers no model other than ${current}`);
  };

  // Presets live in one localStorage entry per environment, the same key Team presets use.
  const savedProfile = async (name: string) => {
    const key = `sigma:teams:v1:${await runPromise(environmentId(baseUrl))}`;
    const raw = await browser.evaluate<string | null>(
      `window.localStorage.getItem(${JSON.stringify(key)})`,
    );
    const store = raw === null ? null : (JSON.parse(raw) as { profiles: StoredProfile[] });
    return store?.profiles.find((profile) => profile.name === name) ?? null;
  };

  /** The protocol once the message that installs it has gone out, checked against its manifest. */
  const installed = async () => {
    const present = () =>
      readProtocol(project).then(
        () => true,
        () => false,
      );
    await expect.poll(present, { timeout: 15_000 }).toBe(true);
    const files = await readProtocol(project);
    expect(files.manifest.version).toBe("1");
    expect(Object.keys(files.manifest.files)).toContain("core.md");
    expect(files.core.length).toBeGreaterThan(0);
    const digest = NodeCrypto.createHash("sha256").update(files.core).digest("hex");
    expect(files.manifest.files).toEqual(expect.objectContaining({ "core.md": digest }));
    return files;
  };

  return {
    trigger,
    master,
    autoCommit,
    role,
    choice,
    blocks,
    open,
    close,
    mode,
    send,
    reply,
    expectFourByTwo,
    pickOtherModel,
    savedProfile,
    installed,
  };
}

test(
  "A new SDD preset keeps its roles and settings and installs the protocol with the first message",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("sdd-studio");
    const thread = await t3.thread({ project, title: "Settings page", messages: ["Hello"] });
    const ui = studio(screen, browser, app.baseUrl ?? "", project);
    await t3.open(thread);

    // A new preset starts in rename mode and seeds Workers from the composer's model. Switched to
    // SDD mode it shows eight roles, and only Workers has a model.
    await ui.open({ timeout: 120_000 });
    await ui.master.tap();
    await screen.getByRole("button", "New preset").tap();
    await screen.getByLabel("Preset name").fill("SDD Studio");
    await screen.getByLabel("Finish renaming").tap();
    await ui.mode("SDD");
    for (const { label } of ROLES) await ui.role(label).waitFor();
    await ui.expectFourByTwo();
    await ui.role("Analyst").tap();
    await screen.getByLabel("Instructions for Analyst").waitFor();

    await ui.choice("Depth", "Full").tap();
    await ui.choice("Document language", "Українська").tap();
    await ui.autoCommit.tap();
    await expect(ui.choice("Depth", "Full", true)).toHaveCount(1);
    await expect(ui.choice("Document language", "Українська", true)).toHaveCount(1);
    await expect(ui.autoCommit).toBeChecked({ checked: false });
    await app.screenshot("sdd-settings");
    await ui.close();

    // Unassigned roles still appear in the full brief, alongside the seeded Worker.
    await screen.getByLabel(/^(?:Team|SDD): SDD Studio$/).waitFor();
    await ui.send("Draft the settings spec");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    for (const needle of [
      'SDD "SDD Studio":',
      "Only the SDD setup and task below apply.",
      "depth: full (",
      "write docs/features artifacts in Ukrainian",
      "autoCommit is OFF: never stage or commit",
      "SDD reminder: you are still the sole lead",
      /(?:NO MODEL ASSIGNED|OFF): DEGRADED/,
      ...ROLES.map(({ id, task }) => `- ${id} [role "${task}"]`),
    ]) {
      await expect(ui.blocks(needle), String(needle)).toHaveCount(1);
    }
    await screen.getByText("Sigma context", { exact: true }).tap();
    await app.screenshot("sdd-context");
    const first = await ui.installed();

    // A model and instructions for one role, saved under the same storage key.
    await ui.open();
    await ui.role("Research").tap();
    await screen.getByRole("button", "Add model").tap();
    const model = await ui.pickOtherModel();
    await screen.getByLabel("Instructions for Research").fill("Cite file:line evidence.");
    await expect
      .poll(() => ui.savedProfile("SDD Studio"))
      .toMatchObject({
        sdd: { depth: "full", artifactLanguage: "uk", autoCommit: false },
        roles: {
          research: {
            instructions: "Cite file:line evidence.",
            members: [{ label: expect.stringContaining(model) }],
          },
        },
      });
    await ui.close();

    await browser.reload();
    await ui.open({ timeout: 120_000 });
    await expect(ui.choice("Mode", "SDD", true)).toHaveCount(1);
    await expect(ui.choice("Depth", "Full", true)).toHaveCount(1);
    await expect(ui.choice("Document language", "Українська", true)).toHaveCount(1);
    await expect(ui.autoCommit).toBeChecked({ checked: false });
    await ui.role("Research").tap();
    await expect(screen.getByLabel("Model", { exact: true })).toContainText(model);
    await expect(screen.getByLabel("Instructions for Research")).toHaveValue(
      "Cite file:line evidence.",
    );
    await ui.close();

    // Another message repeats the brief with the new role and finds the protocol already there.
    // Both briefs list the seeded Worker's target; only this one also carries the Research target
    // and its instructions, and the roles without a model are still marked degraded in both.
    await ui.send("Write the plan");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(2);
    await expect(ui.blocks("depth: full (")).toHaveCount(2);
    await expect(ui.blocks("Targets (pick one per task):")).toHaveCount(2);
    await expect(ui.blocks('{"providerInstanceId":')).toHaveCount(2);
    await expect(ui.blocks(/(?:NO MODEL ASSIGNED|OFF): DEGRADED/)).toHaveCount(2);
    await expect(
      ui.blocks("Instructions (pass verbatim to this role's delegates): Cite file:line evidence."),
    ).toHaveCount(1);
    const second = await ui.installed();
    expect(second.core).toBe(first.core);
    expect(second.manifestSource).toBe(first.manifestSource);
    expect(second.coreModified).toBe(first.coreModified);
    expect(second.manifestModified).toBe(first.manifestModified);
  },
);

test(
  "Switching SDD off or to Team keeps the three kinds of context apart",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("sdd-separation");
    const thread = await t3.thread({ project, title: "Separation", messages: ["Hello"] });
    const ui = studio(screen, browser, app.baseUrl ?? "", project);
    await t3.open(thread);

    // A profile starts as Team with five roles, and must not install or mention SDD.
    await ui.open({ timeout: 120_000 });
    await ui.master.tap();
    await expect(ui.choice("Mode", "Team", true)).toHaveCount(1);
    await ui.role("Workers").waitFor();
    for (const label of ["Analyst", "Architect", "Planner"]) {
      await expect(ui.role(label)).toHaveCount(0);
    }
    await ui.close();
    await ui.send("Plan with the team");
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(0);
    expect(await exists(`${project}/.sigma/sdd`)).toBe(false);

    // The same preset in SDD mode: the SDD brief, with its defaults, and no Team text.
    await ui.open();
    await ui.mode("SDD");
    for (const { label } of ROLES) await ui.role(label).waitFor();
    await ui.close();
    await ui.send("Write the spec");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(SDD_BRIEF).filter({ hasText: TEAM_BRIEF })).toHaveCount(0);
    for (const needle of [
      "depth: standard (",
      "write docs/features artifacts in English",
      "autoCommit is ON",
      "ask the user once per feature and branch for explicit permission to commit",
    ]) {
      await expect(ui.blocks(needle), needle).toHaveCount(1);
    }
    const installed = await ui.installed();

    // Off: the lead is told to stop, and nothing is written.
    await ui.open();
    await ui.master.tap();
    await ui.close();
    await ui.send("Just a question");
    await expect(ui.blocks(CLEARED)).toHaveCount(1);
    await expect(ui.blocks(CLEARED).filter({ hasText: SDD_BRIEF })).toHaveCount(0);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(1);

    // On again: the preset is still in SDD mode, and its brief is sent whole.
    await ui.open();
    await ui.master.tap();
    await expect(ui.choice("Mode", "SDD", true)).toHaveCount(1);
    await app.screenshot("sdd-after-off");
    await ui.close();
    await ui.send("Plan the tasks");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(2);

    // Back to Team: the Team brief returns on its own, and no block mixes the two.
    await ui.open();
    await ui.mode("Team");
    await ui.close();
    await ui.send("Back to the team");
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(2);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(2);
    await expect(ui.blocks(TEAM_BRIEF).filter({ hasText: SDD_BRIEF })).toHaveCount(0);
    await expect(ui.blocks(TEAM_BRIEF).filter({ hasText: "SDD reminder" })).toHaveCount(0);

    const final = await ui.installed();
    expect(final.core).toBe(installed.core);
    expect(final.manifestSource).toBe(installed.manifestSource);
    expect(final.coreModified).toBe(installed.coreModified);
    expect(final.manifestModified).toBe(installed.manifestModified);
  },
);

test(
  "Chats sharing one preset keep independent Team, SDD and Off modes across reload",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("sdd-thread-modes");
    const first = await t3.thread({ project, title: "First chat", messages: ["Hello"] });
    const second = await t3.thread({ project, title: "Second chat", messages: ["Hi"] });
    const ui = studio(screen, browser, app.baseUrl ?? "", project);
    const sharedPreset = screen.getByLabel(/^(?:Team|SDD): Shared delivery$/);
    const off = screen.getByLabel("Team delegation off", { exact: true });
    const workerInstructions = screen.getByLabel("Instructions for Workers");
    const analystInstructions = screen.getByLabel("Instructions for Analyst");
    const fromSdd = "Check assumptions against the existing tests.";
    const fromTeam = "Cite the tests that justify each change.";
    const sddOnly = "Record open questions in the requirements document.";
    const sddSettingsContext = [
      "depth: full (",
      "write docs/features artifacts in Ukrainian",
      "autoCommit is OFF: never stage or commit",
    ];

    await t3.open(first);
    await ui.open({ timeout: 120_000 });
    await ui.master.tap();
    await screen.getByRole("button", "New preset").tap();
    await screen.getByLabel("Preset name").fill("Shared delivery");
    await screen.getByLabel("Finish renaming").tap();
    await expect(ui.choice("Mode", "Team", true)).toHaveCount(1);
    await ui.close();
    await sharedPreset.waitFor();

    await t3.open(second);
    await off.waitFor();
    await ui.open();
    await ui.master.tap();
    await screen.getByLabel(/Switch preset/i).tap();
    await screen.getByText("Shared delivery", { exact: true }).tap();
    await expect(ui.choice("Mode", "Team", true)).toHaveCount(1);
    await ui.close();
    await sharedPreset.waitFor();

    await t3.open(first);
    await sharedPreset.waitFor();
    await ui.open();
    await ui.mode("SDD");
    await ui.choice("Depth", "Full").tap();
    await ui.choice("Document language", "Українська").tap();
    await ui.autoCommit.tap();
    await ui.role("Workers").tap();
    await workerInstructions.fill(fromSdd);
    await ui.role("Analyst").tap();
    await screen.getByRole("switch", "Use Analyst", { exact: true }).tap();
    await analystInstructions.fill(sddOnly);
    await ui.close();

    await t3.open(second);
    await sharedPreset.waitFor();
    await ui.open();
    await expect(ui.choice("Mode", "Team", true)).toHaveCount(1);
    await expect(ui.role("Analyst")).toHaveCount(0);
    await expect(ui.choice("Depth", "Full")).toHaveCount(0);
    await ui.role("Workers").tap();
    await expect(workerInstructions).toHaveValue(fromSdd);
    await workerInstructions.fill(fromTeam);
    await expect
      .poll(() => ui.savedProfile("Shared delivery"))
      .toMatchObject({
        sdd: { depth: "full", artifactLanguage: "uk", autoCommit: false },
        roles: {
          workers: { instructions: fromTeam },
          analyst: { enabled: true, instructions: sddOnly },
        },
      });
    await ui.close();
    await browser.reload();
    await ui.open({ timeout: 120_000 });
    await expect(ui.choice("Mode", "Team", true)).toHaveCount(1);
    await ui.role("Workers").tap();
    await expect(workerInstructions).toHaveValue(fromTeam);
    await ui.close();
    await sharedPreset.waitFor();
    await ui.send("Plan in the second chat");
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(0);
    await expect(ui.blocks(CLEARED)).toHaveCount(0);
    await expect(ui.blocks(TEAM_BRIEF).filter({ hasText: fromTeam })).toHaveCount(1);
    await screen.getByText("second fixture turn complete", { exact: true }).waitFor();

    await t3.open(first);
    await sharedPreset.waitFor();
    await ui.open();
    await expect(ui.choice("Mode", "SDD", true)).toHaveCount(1);
    await expect(ui.choice("Depth", "Full", true)).toHaveCount(1);
    await expect(ui.choice("Document language", "Українська", true)).toHaveCount(1);
    await expect(ui.autoCommit).toBeChecked({ checked: false });
    await ui.role("Workers").tap();
    await expect(workerInstructions).toHaveValue(fromTeam);
    await ui.role("Analyst").tap();
    await expect(analystInstructions).toHaveValue(sddOnly);
    await ui.close();
    await ui.send("Write the spec in the first chat");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(0);
    await expect(ui.blocks(CLEARED)).toHaveCount(0);
    for (const needle of [fromTeam, sddOnly, ...sddSettingsContext]) {
      await expect(ui.blocks(SDD_BRIEF).filter({ hasText: needle }), needle).toHaveCount(1);
    }
    await expect(ui.blocks(fromSdd)).toHaveCount(0);
    await screen.getByText("second fixture turn complete", { exact: true }).waitFor();

    await ui.open();
    await ui.master.tap();
    await ui.close();
    await off.waitFor();
    await ui.send("Continue without orchestration");
    await expect(ui.blocks(CLEARED)).toHaveCount(1);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(CLEARED).filter({ hasText: SDD_BRIEF })).toHaveCount(0);
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(0);
    await browser.reload();
    await off.waitFor({ timeout: 120_000 });

    await t3.open(second);
    await sharedPreset.waitFor();
    await ui.open();
    await expect(ui.choice("Mode", "Team", true)).toHaveCount(1);
    await ui.close();
    await ui.send("Keep planning with the team");
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(1);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(0);
    await expect(ui.blocks(CLEARED)).toHaveCount(0);

    await ui.open();
    await ui.role("Workers").tap();
    const updatedInstructions = `${fromTeam} Report the checks that ran.`;
    await workerInstructions.fill(updatedInstructions);
    await ui.close();
    await ui.send("Use the updated team instructions");
    await expect(ui.blocks(TEAM_BRIEF)).toHaveCount(2);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(0);
    await expect(ui.blocks(CLEARED)).toHaveCount(0);
    await expect(ui.blocks(TEAM_BRIEF).filter({ hasText: fromTeam })).toHaveCount(2);
    await expect(ui.blocks(TEAM_BRIEF).filter({ hasText: updatedInstructions })).toHaveCount(1);
    for (const needle of [fromSdd, sddOnly, ...sddSettingsContext]) {
      await expect(ui.blocks(needle), needle).toHaveCount(0);
    }
  },
);

test(
  "An SDD send refuses an edited protocol file, keeps the draft and leaves the file alone",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("sdd-edited-protocol");
    const thread = await t3.thread({ project, title: "Edited protocol", messages: ["Hello"] });
    const ui = studio(screen, browser, app.baseUrl ?? "", project);
    await t3.open(thread);

    // The first SDD message installs the protocol.
    await ui.open({ timeout: 120_000 });
    await ui.master.tap();
    await ui.mode("SDD");
    await ui.close();
    await ui.send("Write the spec");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await screen.getByText("second fixture turn complete", { exact: true }).waitFor();
    const first = await ui.installed();

    // The user edits a bundled file in place. Sigma must not overwrite it or send around it.
    const corePath = `${project}/.sigma/sdd/1/core.md`;
    const edited = `${first.core}\nLocal rule: keep this line.\n`;
    await NodeFSP.writeFile(corePath, edited);

    const draft = "Plan the tasks";
    const composer = screen.getByTestId("composer-editor");
    await composer.fill(draft);
    await composer.press("Enter");
    await expect(
      screen.getByText(
        /so the message was not sent\. Your draft was kept\..*differs from the bundled protocol file/,
      ),
    ).toBeVisible();
    await app.screenshot("sdd-edited-protocol");

    // Nothing went out, the draft is still in the composer and the edited file is untouched.
    await expect(composer).toContainText(draft);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    expect(await NodeFSP.readFile(corePath, "utf8")).toBe(edited);
    expect(await NodeFSP.readFile(`${project}/.sigma/sdd/1/manifest.json`, "utf8")).toBe(
      first.manifestSource,
    );
  },
);

test(
  "A short reply under an unchanged SDD setup goes out as typed, and a changed setup brings the full brief back",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("sdd-short-reply");
    const thread = await t3.thread({ project, title: "Short replies", messages: ["Hello"] });
    const origin = app.baseUrl ?? "";
    const ui = studio(screen, browser, origin, project);
    const readUserMessages = () =>
      runPromise(
        Effect.gen(function* () {
          const client = yield* rpcClient(T3_HOME, origin);
          const { messages } = yield* client["orchestration.getThreadProjection"]({
            threadId: ThreadId.make(thread.threadId),
            fields: ["messages"],
          });
          return messages.filter((message) => message.role === "user");
        }).pipe(Effect.scoped),
      );
    const sendAndRead = async (send: () => Promise<void>) => {
      const previousIds = new Set((await readUserMessages()).map((message) => message.id));
      await send();
      // The projection has persisted text, including any suffix the UI folds into a block.
      let rawText = "";
      await expect
        .poll(async () => {
          const saved = (await readUserMessages()).filter(
            (message) => !previousIds.has(message.id),
          );
          rawText = saved[0]?.text ?? "";
          return saved.length;
        })
        .toBe(1);
      return rawText;
    };
    // Every sent context is one folded "Sigma context" block, whatever it carries.
    const anyContext = ui.blocks("Sigma context");
    await t3.open(thread);

    // The first SDD message carries the whole brief and installs the protocol.
    await ui.open({ timeout: 120_000 });
    await ui.master.tap();
    await ui.mode("SDD");
    await ui.close();
    const initial = await sendAndRead(() => ui.send("Write the spec"));
    expect(initial).toContain(SDD_BRIEF);
    expect(initial).toContain("Interactive questions");
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await expect(ui.blocks("Interactive questions")).toHaveCount(1);
    await expect(ui.blocks("depth: standard (")).toHaveCount(1);
    await expect(anyContext).toHaveCount(1);
    await screen.getByText("second fixture turn complete", { exact: true }).waitFor();
    const installed = await ui.installed();

    // The same setup: a short reply is sent as typed. It really goes out and the thread is ready
    // again, but the thread gains no context block and no second brief.
    expect(await sendAndRead(() => ui.reply("1"))).toBe("1");
    await expect(anyContext).toHaveCount(1);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(1);
    await expect(ui.blocks("SDD reminder: you are still the sole lead")).toHaveCount(1);

    // A change to the effective setup restores the full brief, with the new setting in it.
    await ui.open();
    await ui.choice("Depth", "Full").tap();
    await expect(ui.choice("Depth", "Full", true)).toHaveCount(1);
    await ui.close();
    const changed = await sendAndRead(() => ui.reply("2"));
    expect(changed).toMatch(/^2\n\n<sigma_context>\n/);
    expect(changed).toContain("Only the SDD setup and task below apply.");
    expect(changed).toContain(SDD_BRIEF);
    expect(changed).toContain("depth: full (");
    expect(changed).toContain("Interactive questions");
    expect(changed).toContain("SDD reminder: you are still the sole lead");
    expect(changed).toMatch(/\n<\/sigma_context>$/);
    await expect(anyContext).toHaveCount(2);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(2);
    await expect(ui.blocks("Interactive questions")).toHaveCount(2);
    await expect(ui.blocks("depth: full (")).toHaveCount(1);
    await expect(ui.blocks("depth: standard (")).toHaveCount(1);
    await expect(ui.blocks("Only the SDD setup and task below apply.")).toHaveCount(2);
    await expect(ui.blocks("SDD reminder: you are still the sole lead")).toHaveCount(2);

    // The new setup is now the unchanged one, so the next short reply adds nothing again.
    expect(await sendAndRead(() => ui.reply("3"))).toBe("3");
    await expect(anyContext).toHaveCount(2);
    await expect(ui.blocks(SDD_BRIEF)).toHaveCount(2);

    // None of this reinstalled or rewrote the protocol.
    const final = await ui.installed();
    expect(final.core).toBe(installed.core);
    expect(final.manifestSource).toBe(installed.manifestSource);
    expect(final.coreModified).toBe(installed.coreModified);
    expect(final.manifestModified).toBe(installed.manifestModified);
  },
);
