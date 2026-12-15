# Sigma UI

A custom frontend for T3 Code Desktop. Bring several repositories into a chat, choose models for each role, and inspect the resulting work in an agent graph and log.

**Unofficial and independent.** Sigma UI is based on [T3 Code](https://github.com/pingdotgg/t3code). It is unaffiliated with T3 Tools, Inc. and receives no endorsement or maintenance from them.

## Build and connect

Check **About T3 Code**. The compatible desktop release and its exact upstream commit are in [t3-version.json](./t3-version.json). For a different version, follow [Updating](#updating).

On macOS or Linux, install Git, Node.js and pnpm. The initial T3 0.1.16 release targets Node.js 26.14.0 and pnpm 12.26.0. From a terminal, run

```sh
git clone https://github.com/drenkas/sigma-ui.git
cd sigma-ui
npm run build
```

Open **View → Use Custom Frontend…** in T3 Code and select the folder printed by the build, for example `dist/0.1.16`. Confirm **Trust and Use** only for a build you trust. It has access to your conversations and connected environments. The desktop app supplies the server and providers.

Save drafts before switching or rebuilding. Choose **View → Restore Bundled Frontend** to return to the built-in UI.

## Working in Sigma UI

- **Capsules** in the sidebar let you create a multi-project workspace on one environment. Select projects, describe each role, add a Markdown brief and optionally pick a team. Creating the capsule opens its first chat. Use the chat menu’s **Move to project…** action to move an eligible existing chat into it.
- **Orchestration** beside the model picker lets you choose models, effort and instructions for Workers, Review, UI and QA. The current model leads. Team presets are local to the device. A chat’s explicit choice, including Off, takes priority over capsule and project defaults.
- **Sigma context** on a sent message shows the instructions the lead received. The first regular message and later changes carry this context. Delegation requires access to the host’s delegation tools.
- **Thread details → Lineage → Agent graph and log** shows related agents, conversations and activity after a turn. Select a node for details. The graph shows up to 80 nodes and the log shows up to 120 events from loaded history.
- **Workflows → Definitions → From team** creates a separate workflow draft when Workflows is enabled. Reorder steps, choose where to pause, review and save.

A workspace capsule is a T3 project with a `CAPSULE.md` brief in its own folder. T3 manages the folder list and permissions. Roles describe responsibilities. Local-mode chats can edit the same files, so use worktrees for independent changes. Archive the capsule project to put it away.

For smaller tasks within one project, use **Task capsules** to link a Markdown brief in `.sigma/capsules` to individual chats or a group. Open the panel to load external edits. If a refresh fails, reload before sending a message with the linked task. These files can appear in the project’s Git history.

## Updating

After T3 Code updates, use the exact installed version without the leading `v`. For example

```sh
npm run update -- 0.1.16
```

The command resolves the official release tag, verifies its commit, applies the integration patch, and runs the same checks and build. A successful update writes the new pin. Select the new version’s folder in T3 Code. Previous versions stay available for rollback.

A missing tag, a tag that no longer matches the pin or an incompatible patch stops the build. If the patch conflicts, pass `--keep-source` after the version to keep the checkout for inspection. Update [the patch](./patches/web.patch) against the new release. After reviewing the diff, run `shasum -a 256 patches/web.patch > patches/web.patch.sha256` from the Sigma UI repository and retry the update. Verify the desktop bridge and server compatibility before relying on a new version.

## How it works

The repository contains [Sigma components](./src), [the integration patch](./patches/web.patch), [build scripts](./scripts) and [browser scenarios](./scenarios). The build fetches a single upstream commit into a temporary checkout in `.work/`, installs upstream’s locked dependencies, generates translation catalogs, type-checks the web app, runs focused tests and builds the frontend without source maps. Allow several GB of temporary space and network access. The checkout is removed afterwards. pnpm keeps its own package cache. Neither the upstream checkout nor the compiled UI is tracked.

Run `npm test` for offline tests of the build tools. Use `npm run build -- --keep-source` to keep an isolated checkout for debugging. To run the browser scenarios with T3’s Replay provider, go to the printed checkout and run

```sh
cd scripts
PATH="$PWD/../node_modules/.bin:$PATH" E2E_TELEMETRY_DISABLED=1 ./node_modules/.bin/e2e run scenarios/sigma-*.e2e.ts --target web
```

The scenarios use a disposable T3 home and require the browser tooling used by the pinned release. Make lasting edits in this repository. Changes to a temporary checkout do not carry over to the next build.

## License

[MIT](./LICENSE). Upstream trademarks and brand assets remain subject to the [T3 Tools trademark policy](https://github.com/pingdotgg/t3code/blob/64fe9a63cd58b36bf61ef950796c1a2f7fcfcbff/TRADEMARK.md).
