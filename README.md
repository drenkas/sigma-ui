<h1 align="center">Sigma UI</h1>

<p align="center">
  <strong>Work across repositories, choose an agent team, and follow each run in T3 Code Desktop.</strong>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#capsules">Capsules</a> ·
  <a href="#teams">Teams</a> ·
  <a href="#agent-graph-and-log">Agent graph</a> ·
  <a href="#workflows">Workflows</a> ·
  <a href="#updates">Updates</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

![The agent graph for a checkout review with three forks, a side chat and the selected chat’s execution log](docs/screenshots/agent-graph.webp)

Sigma UI is an **unofficial custom frontend** for [T3 Code Desktop](https://t3.codes/download). Your installed app still runs the server, connects to providers and manages your chats. You can switch back from the desktop menu at any time.

The examples below follow a checkout change across `payments-api` and `store-ui`. Screenshots use sample projects and T3’s Replay provider. Your model list comes from your connected providers.

## Install

### 1. Check your desktop version

Open **About T3 Code**. This checkout targets **[T3 Code 0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16)**. The [version file](t3-version.json) records the exact upstream commit. If your version differs, clone the repository below and follow [Updates](#updates) before switching frontends.

For a local build on macOS or Linux, install [Git](https://git-scm.com/downloads), [Node.js with npm](https://nodejs.org/en/download) and [pnpm](https://pnpm.io/installation). T3 0.1.16 specifies Node.js `26.14.0` and pnpm `12.26.0`. Allow several GB of temporary disk space and an internet connection.

### 2. Build the frontend

```sh
git clone https://github.com/drenkas/sigma-ui.git
cd sigma-ui
npm run build
```

The build downloads the pinned T3 source, checks its commit, applies Sigma’s changes, installs the locked dependencies and runs the web checks. You can skip `npm install`. When the build finishes, it prints the full path to **`dist/0.1.16`**.

### 3. Connect it to T3 Code

1. Save unsent drafts. Switching frontends reloads the window.
2. Open **View → Use Custom Frontend…** in T3 Code Desktop. On Linux, press **Alt** if the menu is hidden.
3. Choose **Browse…** or paste the printed path. Select the version folder containing `index.html`.
4. Choose **Trust and Use**. Look for **Capsules** beside Projects in the sidebar and **Orchestration** beside the model picker in a writable chat.

Keep the build folder in place. T3 remembers it on this device. You can close the terminal.

> [!WARNING]
> A custom frontend runs with your desktop permissions. It can read conversations, access connected environments and run commands. Only load a build you trust, including any later changes to its files.

**To switch back**, choose **View → Restore Bundled Frontend**. This menu works even if the custom page is blank.

## Capsules

| What you want to share | Start here | What changes |
| --- | --- | --- |
| Several project folders and one brief | **Sidebar → Capsules → New capsule** | T3 creates a workspace with its own chats and tracked folders. |
| A brief across chats in one project | **Composer → Task capsules → New task** | Sigma links a Markdown file to chats or a group. The chats keep their project. |

### Work across repositories

1. Add the repositories to T3 on the same environment. Open **Capsules → New capsule** and choose that environment.
2. Name the capsule and write the goal in **Task brief**. For example, “Retrying a payment must never charge the customer twice.”
3. Select the projects and describe each responsibility. The API handles duplicate requests. The store keeps the checkout state when a request fails.
4. Optionally select a [team](#teams), then choose **Create capsule**. The first chat opens automatically.

![New capsule with payments-api and store-ui selected and a different role for each repository](docs/screenshots/workspace.webp)

Select a capsule in the sidebar to filter its chats. Use **+** beside the name to start another chat, or the pencil to change the brief, team or folders. Archive the capsule project in T3 when the work is finished.

**Folder access.** T3 tracks the selected folders on the capsule project. Local-mode chats share those working files, so use worktrees for independent edits. The original projects keep their folder lists. Each chat’s permission mode and provider sandbox still apply, and some operations may need approval.

### Move an existing chat into a capsule

Wait for the chat to finish its current turn. Open its **⋯** menu, choose **Move to project…**, select the capsule and confirm **Move thread**. The conversation moves with the chat. Files stay where they are. To move it back, repeat the steps and select the original project.

<details>
<summary>See the destination picker with Checkout rollout selected</summary>

![Move thread to project dialog showing the current folder and the selected Checkout rollout capsule](docs/screenshots/move-chat.webp)

</details>

### Link a task to several chats

In a regular project, open **Task capsules → New task**, save a brief, then open another chat in that project. Choose **Task capsules → Link this chat** on the same task. You can also share a task with a chat group.

![One task brief linked to Checkout review and Keyboard checks, with the Sent with messages badge](docs/screenshots/task-capsule.webp)

**Sent with messages** identifies the active task. The most recently updated open task linked directly to the chat wins. If there is none, Sigma checks the group. **Detach this chat** removes the direct link. A group link may still apply. **Close** pauses the task for everyone and **Reopen** restores its links.

### What the agent receives

Expand **Sigma context** on a sent message to see the brief, project roles and team instructions sent to the lead. Sigma includes them on the first regular message and again when they change. When you clear the setup, the next regular message tells the lead to stop using it. Slash commands pass through unchanged.

<details>
<summary>See the exact project context sent with “Review the payment flow”</summary>

![Expanded Sigma context showing the task brief, both project paths and roles, and instructions for delegation](docs/screenshots/context.webp)

</details>

A workspace keeps its brief in `CAPSULE.md` in the capsule’s own folder. T3 controls the tracked folders. Editing the Markdown alone cannot grant access. Single-project tasks live in `.sigma/capsules/*.md` and include chat IDs. Review these files before committing them. Open **Task capsules** on each device to discover tasks and use **Reload** after external edits.

## Teams

Open **Orchestration** beside the model picker and turn it on. The model you chose in the composer leads the team. Name the preset, enable the roles you need, then use **Add model** to assign one or more models per role. Set effort where supported and add instructions for each role.

![The Studio team preset in the composer with Workers, Review, UI and QA enabled](docs/screenshots/orchestration.webp)

| Role | Example instruction for the checkout change |
| --- | --- |
| **Research** | Read-only. Find every place that retries a payment and check the provider’s idempotency-key docs. Cite files and URLs. |
| **Workers** | Trace the retry path and reuse the payment key across attempts. |
| **Review** | Check the integrated diff for duplicate charges and race conditions. |
| **UI** | Preserve form values and return keyboard focus to the retry button. |
| **QA** | Simulate a timeout followed by a retry and verify a single charge. |

Try sending this as an ordinary chat message in the capsule.

> A customer sees a timeout after submitting payment. Trace what happens when they click Retry. Fix any path that could charge them twice, then show the test that proves it.

The lead receives the selected models and instructions. With a team on, the lead only plans and orchestrates. It is told not to edit code or search files and the web itself, to delegate that work and ask for short summaries, and to start new chats when a separate line of work needs one. It starts independent tasks in parallel, including several children for one role, reusing a model when there are more parts than models. Children that edit files alongside other children run in their own worktree. Each one commits, merges the lead’s branch into its own, fast-forwards the lead’s branch, then removes its worktree and branch. A worktree starts from the last commit, so commit changes the children need first. Actual delegation depends on the lead’s access to T3’s `delegate_task` tool and the selected providers.

Presets are saved locally per environment. Editing a preset’s roles, members, effort or instructions affects every chat using it on that device. A chat’s explicit choice, including **Off**, takes priority over the capsule team, then **Default preset for this project** (formerly **Default team for this project**). An explicit **Off** overrides those inherited choices for that chat only.

### SDD mode

**Orchestration → Mode** switches between **Team** and **SDD** (spec-driven development). SDD is a separate mode that uses the same presets and the same model, effort and lead-composer controls.

The **Team**, **SDD** or **Off** choice is local to the chat you are in. Changing the mode never changes another chat or the shared preset. A preset’s stored mode is kept as its default, including **SDD** for a legacy preset saved with it, and a preset with no stored mode defaults to **Team**. That default applies until you choose a mode for a chat, and a choice made in one chat affects only that chat. Choosing **Off** in a chat overrides anything it would inherit. Turning orchestration back on in that chat restores the mode it already had.

A preset’s roles, members, effort and instructions, and the SDD depth, document language and auto-commit settings, stay shared. Changing them affects every chat that uses the preset.

SDD adds the roles **Analyst**, **Architect** and **Planner** to **Research**, **Workers**, **UI**, **QA** and **Review**. Assign models as in a team. A role with no model, or switched off, runs as a fresh delegate with no model preference and is marked degraded. Sigma never changes a model silently. An assigned model that is unavailable is reported to you.

The lead interviews you, then moves one feature through spec, design, tasks, implementation and verification. The lead writes only the documents the protocol assigns to its stage and the state file, never code or tests. Fresh delegates write the rest, one editing delegate at a time and each reviewed by a new reviewer.

| Setting | What it does |
| --- | --- |
| **Depth** | **Quick**, **Standard** (default) or **Full**: how long the interview is and how many stages and reviews run. |
| **Document language** | English (default) or Ukrainian for the feature documents. Code and identifiers stay English. |
| **Auto-commit** | On by default. The lead asks once per feature and branch for explicit permission, then commits the documents and each verified task. With it off, nothing is staged or committed. |

- **Gates are model-directed.** The protocol tells the models to run gates and checks between stages. Sigma does not enforce them, so read the results yourself.
- **Shipping is separate.** Permission to commit is not permission to push, open a PR, merge or deploy. The lead asks each time.
- **Scope.** SDD sends from a single lead in a regular message. In a regular project it works in the one existing checkout that chat resolves to. In a [workspace capsule](#capsules) it works in the capsule root, across the tracked repositories, with no primary repository and no dependence on their order. Use a Local thread without an attached worktree to access those repositories. A generated [Team workflow](#workflows) is not available for SDD.
- **Git and consent follow the repository.** In a capsule, Git operations and the **Auto-commit** permission apply to the repository the lead actually selects for that change, not to the capsule as a whole. The lead asks once per feature and branch in each repository it commits to. Pushes, PRs, merges and deploys stay separate approvals.
- **Full brief every time.** Every regular message repeats the whole SDD brief and a reminder to re-read the protocol files, so the lead keeps the roles, models and settings after a compacted context. Expand **Sigma context** to see it. This costs the brief’s size on each message.

#### Protocol files and state

Before a regular SDD message is sent, Sigma installs or verifies the protocol in `.sigma/sdd/1/` in the chat’s checkout. In a workspace capsule that folder is under the capsule root and is not copied into the member repositories. The files are untracked and Sigma never edits `.gitignore`. Do not commit them. Add the folder to your ignore rules if you want it hidden. A verified install writes nothing.

Each feature keeps its documents and a lead-owned `.sdd.json` state file in `docs/features/<slug>/`, also under the capsule root for a capsule and not in the member repositories. A new message resumes from the recorded stage. Only the lead edits that file. Each chat’s Team, SDD or Off mode stays independent, including between chats of the same capsule.

Sigma checks the whole package before it writes anything, and checks again just before it creates each missing file. If an installed file differs from the bundled one, including a file you created or edited in the meantime, Sigma refuses to send and names the file instead of replacing it. T3’s file API has no exclusive create or compare-and-swap, so a change made in the instant between that last check and the write can still be overwritten. A link that points outside the checkout is refused, but a link that stays inside it is followed, so Sigma reads and writes its target.

To recover, copy any change you want to keep elsewhere, then move or delete `.sigma/sdd/1/` (or restore it from version control) and send again. The protocol installs fresh, and missing files from an interrupted install are written on the next send. Maintainers must bump `SDD_PROTOCOL_VERSION` in `src/sdd/install.ts` whenever the bundled content changes. A new version installs beside the old one.

#### Example

Switch **Orchestration → Mode** to **SDD**, assign a model to each role you want and keep **Auto-commit** on. Send this as an ordinary message:

> Add a retry limit to checkout payments. Interview me first.

Answer the lead’s questions. It writes the documents in `docs/features/payment-retry-limit/` and asks to commit them before it does. Review each stage, then tell it to continue. Ask for a push or PR separately when you are ready.

#### Methodology

The methodology is adapted from [genkovich/sdd](https://github.com/genkovich/sdd/tree/b7e1e6ecdb9e38e1bccede006af7890f6d52a1f0). Sigma’s version differs from the original:

- It needs no plugin, developer config or slash commands. The lead follows bundled files in `.sigma/sdd/1/`.
- The design stage needs an architecture decision record (ADR) for each decision that meets at least two of three tests: it is irreversible, it spans several modules, and it has real alternatives. If no ADR is written for such a decision, a reviewer or you must waive it explicitly with a reason. The SAD has 12 sections.
- It requires a test plan, test-first (TDD) work and review evidence.

It does not claim compatibility with the original plugin.

## Agent graph and log

After a turn, open **Thread details → Lineage → Agent graph and log**. The [checkout example](docs/screenshots/agent-graph.webp) shows three forks and a side chat.

- Select a node to inspect its model, status, task and available results. Use **Open thread** or **Open subagent** to continue there.
- Drag to pan, zoom with **Ctrl/⌘ + scroll**, or use **Fit to view** to see the whole graph. With a node focused, use **↑** and **↓** to move between agents.
- Read the execution log from newest to oldest. It includes turns, checkpoints, questions and approvals. Choose **Load this thread’s activity** to fetch another chat’s history.

The graph shows up to 80 nodes from the current thread’s known relationships. The log shows up to 120 events from loaded history.

## Workflows

Use a workflow when the same steps should run in a fixed order. Each agent receives the original task and the earlier agents’ reports.

1. Enable **Settings → Labs → Workflows** on the target server.
2. Open **Workflows** from the command palette. Choose **Definitions → From team**.
3. Name the workflow, select a preset and reorder the steps. Turn on **Ask before each next step** to approve each handoff.
4. Choose **Review draft**, inspect the generated definition and **Save**. Supply a project path or ID and a task when [starting a run](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/workflows.md#cli-commands).

![Team workflow named checkout-review with two ordered steps and approval enabled](docs/screenshots/workflow.webp)

Workflow export works for **Team** presets only. It filters by the preset’s default mode, not by a chat’s choice, so a legacy preset whose default is **SDD** stays excluded even if a chat overrides it to **Team**. The saved workflow keeps a copy of the models and instructions. Later preset edits leave it unchanged.

## Updates

**After any update**, whether you pulled Sigma UI changes with `git pull --ff-only` or T3 Code updated itself, rebuild:

```sh
npm run build
```

On macOS the build reads the version of the T3 Code app in `/Applications` or `~/Applications` and builds for it. If that differs from the [version file](t3-version.json), it resolves the official tag, builds against its commit and updates `t3-version.json` locally once the build succeeds. Select the new `dist/<version>` folder from **View → Use Custom Frontend…**. Earlier version folders remain available if you return to a matching desktop version.

When no app is found, as on Linux, the build uses the pinned version. With several T3 Code apps on different versions, it stops and asks you to choose. To build a specific release, pass it without the leading `v`. To ignore the installed app and keep the pin, add `--pinned`.

```sh
npm run update -- 0.1.16
npm run build -- --pinned
```

New T3 releases can change the integration points. If an update fails, restore the bundled frontend while you resolve the mismatch.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `pnpm` is missing or installation fails | Check `node --version` and `pnpm --version` against the [build requirements](#install). |
| The custom page is blank | Restore the bundled frontend. Verify the desktop version and select the version folder containing `index.html`. |
| A tag is missing or the patch fails | Check the exact release number and [pinned commit](t3-version.json). An incompatible release needs an updated patch. |
| A team is missing or no agents start | Check this device’s preset, enabled roles, provider availability and delegation tools. Check whether the chat is set to **Off**. |
| A capsule cannot load | Use **Edit capsule** to recreate a missing `CAPSULE.md`. For a task file, reopen **Task capsules** and choose **Reload**. |
| An SDD message is refused | A file in `.sigma/sdd/1/` (under the capsule root for a capsule) differs from the bundled one. Keep what you need, move or delete the folder and send again. See [SDD mode](#sdd-mode). |
| The graph is missing | Complete a turn and check that **Lineage** is visible in thread details. |

<details>
<summary><strong>Development and verification</strong></summary>

[Components](src/) · [Integration patch](patches/web.patch) · [Build scripts](scripts/) · [Browser scenarios](scenarios/)

The build uses a temporary checkout in `.work/`. It verifies the patch checksum, generates translation catalogs, type-checks the web app, runs focused tests and builds without source maps. The temporary source is removed by default. pnpm keeps its local package cache.

```sh
npm test
npm run build -- --keep-source
```

The first command runs offline tests of the build tools. The second keeps the upstream checkout for debugging. From the printed **source checkout**, run the browser scenarios with T3’s Replay provider and an isolated T3 home.

```sh
cd scripts
PATH="$PWD/../node_modules/.bin:$PATH" E2E_TELEMETRY_DISABLED=1 ./node_modules/.bin/e2e run scenarios/sigma-*.e2e.ts --target web
```

For an incompatible release, append `--keep-source` after the version in the update command. Inspect the conflict in that checkout and make permanent changes in this repository. After reviewing any intentional patch changes, regenerate its checksum from the Sigma UI root and retry the update.

```sh
shasum -a 256 patches/web.patch > patches/web.patch.sha256
```

</details>

## License

[MIT](LICENSE). Sigma UI is independent of T3 Tools, Inc. T3 Tools does not endorse or maintain this project. The [upstream trademark policy](https://github.com/pingdotgg/t3code/blob/v0.1.16/TRADEMARK.md) covers its names and brand assets.
