// oxlint-disable effecttsgo/node-builtin-import -- The scenario checks the protocol files the app installs on disk.
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";

import { expect } from "e2e";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { rpcClient, runPromise, test, WEB } from "./t3.ts";

const SDD_BRIEF = "you are the lead of a spec-driven development workflow";

const exists = (path: string) =>
  NodeFSP.stat(path).then(
    () => true,
    () => false,
  );

test(
  "A capsule shares a brief and selected repositories across chats without expanding source projects",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const api = await t3.project("payments-api");
    const ui = await t3.project("store-ui");
    const original = await t3.thread({
      project: ui,
      title: "Ordinary thread",
      messages: ["Hello"],
    });
    const snapshot = () =>
      runPromise(
        Effect.gen(function* () {
          const client = yield* rpcClient(T3_HOME, app.baseUrl ?? "");
          const { projects } = yield* client["orchestration.getArchivedShellSnapshot"]({});
          const capsule = projects.find((project) => project.title === "Checkout rollout");
          if (!capsule) throw new Error("Missing capsule project");
          const { folders } = yield* client["workspace.listFolders"]({ projectId: capsule.id });
          return {
            capsule,
            folders,
            sources: projects.filter((p) => p.workspaceRoot === api || p.workspaceRoot === ui),
          };
        }).pipe(Effect.scoped),
      );
    await t3.open(original);
    await screen.getByRole("button", "Capsules", { exact: true }).tap({ timeout: 120_000 });
    await screen.getByRole("button", "New capsule").tap();
    await screen.getByLabel("Capsule name").fill("Checkout rollout");
    await screen.getByLabel("Task brief").fill("Keep payment retries idempotent.");
    await screen.getByRole("checkbox", /payments-api/).tap();
    await screen.getByRole("checkbox", /store-ui/).tap();
    await screen.getByLabel("Role of payments-api").fill("Handle duplicate requests");
    await screen.getByLabel("Role of store-ui").fill("Preserve checkout state");
    await app.screenshot("capsule-form");
    await screen.getByRole("button", "Create capsule").tap();
    const edit = screen.getByRole("button", "Edit capsule", { exact: true });
    await edit.waitFor();
    const { capsule, folders, sources } = await snapshot();
    t3.trackProject(capsule.id);
    expect(capsule.workspaceRoot).toBe(`${T3_HOME}/capsules/${capsule.id}`);
    expect(capsule.defaultThreadEnvMode).toBe("local");
    expect(folders.map((f) => [f.path, f.state])).toEqual([
      [api, "git"],
      [ui, "git"],
    ]);
    expect(sources.map((p) => p.trackedFolders ?? [])).toEqual([[], []]);
    await browser.locator("[data-chat-provider-model-picker-label]").first().tap();
    await screen.getByRole("option", /^Multi turn/).tap();
    const composer = screen.getByTestId("composer-editor");
    await composer.fill("Review the payment flow");
    await composer.press("Enter");
    const context = screen.getByText("Sigma context", { exact: true });
    await context.tap();
    await screen.getByText("first fixture turn complete", { exact: true }).waitFor();
    await expect(
      screen.getByText(
        /Keep payment retries idempotent.*Handle duplicate requests.*Preserve checkout state/s,
      ),
    ).toHaveCount(1);
    await app.screenshot("shared-task");
    await edit.tap();
    await screen.getByLabel("Task brief").fill("Review retries in the API only.");
    await screen.getByLabel("Remove store-ui").tap();
    await screen.getByRole("button", "Save changes", { exact: true }).tap();
    await screen.getByRole("button", /^Capsules \(1\)/).tap();
    await screen.getByRole("button", "New chat in Checkout rollout").waitFor();
    expect((await snapshot()).folders.map((f) => f.path)).toEqual([api]);
    await app.screenshot("capsule-list");
    await screen.getByRole("button", "New chat in Checkout rollout").tap();
    await edit.waitFor();
    await expect(context).toHaveCount(0);
    await composer.fill("Verify again");
    await composer.press("Enter");
    await context.tap();
    await expect(
      screen.getByText(/Review retries in the API only.*Handle duplicate requests/s),
    ).toHaveCount(1);
    await expect(screen.getByText(/Preserve checkout state/)).toHaveCount(0);
    await t3.open(original);
    await screen.getByRole("button", "Task capsules", { exact: true }).waitFor();
  },
);

test(
  "A capsule with two source folders sends under SDD and installs the protocol at the capsule root",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const api = await t3.project("sdd-payments-api");
    const ui = await t3.project("sdd-store-ui");
    const original = await t3.thread({
      project: ui,
      title: "Ordinary thread",
      messages: ["Hello"],
    });
    const capsuleProject = () =>
      runPromise(
        Effect.gen(function* () {
          const client = yield* rpcClient(T3_HOME, app.baseUrl ?? "");
          const { projects } = yield* client["orchestration.getArchivedShellSnapshot"]({});
          const capsule = projects.find((project) => project.title === "SDD rollout");
          if (!capsule) throw new Error("Missing capsule project");
          const { folders } = yield* client["workspace.listFolders"]({ projectId: capsule.id });
          return { capsule, folders };
        }).pipe(Effect.scoped),
      );
    const blocks = (needle: string | RegExp) =>
      browser.locator("details").filter({ hasText: needle });

    await t3.open(original);
    await screen.getByRole("button", "Capsules", { exact: true }).tap({ timeout: 120_000 });
    await screen.getByRole("button", "New capsule").tap();
    await screen.getByLabel("Capsule name").fill("SDD rollout");
    await screen.getByLabel("Task brief").fill("Ship the SDD checkout spec.");
    await screen.getByRole("checkbox", /sdd-payments-api/).tap();
    await screen.getByRole("checkbox", /sdd-store-ui/).tap();
    await screen.getByLabel("Role of sdd-payments-api").fill("Own the retry rules");
    await screen.getByLabel("Role of sdd-store-ui").fill("Own the checkout screens");
    await screen.getByRole("button", "Create capsule").tap();
    await screen.getByRole("button", "Edit capsule", { exact: true }).waitFor();
    const { capsule, folders } = await capsuleProject();
    t3.trackProject(capsule.id);
    const root = capsule.workspaceRoot;
    expect(root).toBe(`${T3_HOME}/capsules/${capsule.id}`);
    expect(folders.map((f) => f.path)).toEqual([api, ui]);

    // Orchestration starts off. Turn it on and switch the mode to SDD for this capsule chat.
    await browser.locator("[data-chat-provider-model-picker-label]").first().tap();
    await screen.getByRole("option", /^Multi turn/).tap();
    await screen
      .getByLabel(/^(?:Team delegation off|(?:Team|SDD): .+)$/)
      .tap({ timeout: 120_000 });
    await screen.getByLabel(/^Use (?:a team|orchestration)\b/).tap();
    const mode = screen.getByRole("group", "Mode");
    await mode.getByRole("button", "SDD").tap();
    await expect(mode.getByRole("button", "SDD", { pressed: true })).toHaveCount(1);
    await browser.keyboard.press("Escape");
    await expect(screen.getByRole("dialog")).toBeHidden();

    // A normal send goes out: no refusal, the draft is consumed and the fixture turn completes.
    const composer = screen.getByTestId("composer-editor");
    await composer.fill("Write the checkout spec");
    await composer.press("Enter");
    await screen.getByText("first fixture turn complete", { exact: true }).waitFor();
    await expect(screen.getByText(/SDD needs one project checkout/)).toHaveCount(0);
    await expect(screen.getByText(/so the message was not sent/)).toHaveCount(0);
    await screen.getByText("Sigma context", { exact: true }).tap();
    await app.screenshot("capsule-sdd");

    // One sent block carries the SDD brief and the capsule with both selected folders.
    await expect(blocks(SDD_BRIEF)).toHaveCount(1);
    for (const needle of [
      "Task capsule: SDD rollout",
      "Ship the SDD checkout spec.",
      `- sdd-payments-api (${api}) · Own the retry rules`,
      `- sdd-store-ui (${ui}) · Own the checkout screens`,
    ]) {
      await expect(blocks(SDD_BRIEF).filter({ hasText: needle }), needle).toHaveCount(1);
    }

    // The protocol lives at the capsule root and matches its manifest. Neither source is touched.
    const directory = `${root}/.sigma/sdd/1`;
    await expect.poll(() => exists(`${directory}/manifest.json`), { timeout: 15_000 }).toBe(true);
    const core = await NodeFSP.readFile(`${directory}/core.md`, "utf8");
    const manifest = JSON.parse(await NodeFSP.readFile(`${directory}/manifest.json`, "utf8")) as {
      readonly version: string;
      readonly files: Readonly<Record<string, string>>;
    };
    expect(core.length).toBeGreaterThan(0);
    expect(manifest.version).toBe("1");
    expect(manifest.files).toEqual(
      expect.objectContaining({
        "core.md": NodeCrypto.createHash("sha256").update(core).digest("hex"),
      }),
    );
    expect(await exists(`${api}/.sigma`)).toBe(false);
    expect(await exists(`${ui}/.sigma`)).toBe(false);
  },
);
