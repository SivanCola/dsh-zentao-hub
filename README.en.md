# dsh-zentao-hub

**English** · [简体中文](README.md)

A ZenTao panel for DSH: read the requirements, tasks and bugs assigned to you, pick a workspace, type a branch name, dispatch the item to an agent — and write the outcome back into ZenTao.

This package is the ZenTao half of dsh-task-hub (TAPD + ZenTao in one panel), with four capabilities added on top of the split: **switchable data channels (including the official zentao-cli)**, **地盘 ("my work") + an open-item count**, **a bug triage matrix**, and **state write-back**.

## The four capabilities

### 1. Data channels: v1 / v2 / auto / zentao-cli

| Channel | Reads | Writes | Notes |
| --- | --- | --- | --- |
| `v1` | product/project enumeration | ✗ | What the split started from; most conservative |
| `v2` | server-side `/my/*` | ✓ | `/my/*` needs ZenTao 22.5+, transitions need 22.0+ |
| `auto` | probe v2, fall back to v1 | ✓ when v2 wins | Survives an instance upgrade without reconfiguring |
| `cli` | `zentao my tasks/bugs/stories` | ✓ | Delegates auth, paging and version gates to [zentao-cli](https://github.com/easysoft/zentao-cli) |

The `cli` channel takes a command line (default `zentao`, and `npx zentao-cli@0.4.4`-style forms work too); the plugin stops storing a ZenTao password, reads site and account from `zentao auth status`, and still builds correct item links.

**Why switch to cli:** the v1 approach enumerates every product/project and filters the assignee locally, so request volume grows with container count, while `my` is filtered server-side. The write endpoints, the `E2010` version check and the "re-read after writing" rule are already implemented there.

### 2. 地盘 ("my work") + an open-item count

- When the channel supports `/my/*`, the panel reads "assigned to me" directly and stops asking for products/projects (v1 degrades to enumeration; ZenTao below 22.5 falls back automatically).
- The sidebar row reads 「禅道 (N)」, where N is the number of unfinished items in the current scope. DSH's `sidebar.panellist` only hands icons `{ size, active }` and the sidebar owns the row layout — there is **no badge slot** — so nothing is drawn on the glyph: the count lives in `label`, a thunk the sidebar re-reads on every projection, which also means screen readers and the collapsed "More" menu get the number.
- Sources: updated whenever the list loads, plus a cheap `/api/zentao/counts` poll (counts only, never the list) every 180s and immediately on `connection/reset`.

Known trade-off: `label` is not reactive — the number refreshes when the sidebar next projects (opening a panel or switching a session does it). Bring back a small dot on the glyph if an instant visual cue matters.

### 3. Bug triage matrix

With "read from = product bugs" the panel gains a **severity × status** matrix (P1–P4 / none × open / resolved / closed). Each cell lists up to four items and shows `+N`; clicking an item opens the dispatch dialog with "reproduce first, confirm the root cause, then change code" prefilled. Items whose status or severity falls outside the axes stay reachable instead of disappearing.

After 提测, bugs are what a developer actually gets handed — and "which P1 is still open" takes 40 cards to answer on a board, one glance on a matrix.

### 4. Write-back: dispatching means starting

After a successful dispatch of a task that is still 未开始, the panel opens the write-back dialog and turns the dispatch into a state transition:

```
PUT /tasks/31/start   { realStarted: "2026-11-17 10:00:00", comment: "dispatched to a DSH session on feature/x" }
```

or through the CLI: `zentao task start --task-id=31 --real-started=... --comment=...`.

The dialog shows **the exact request or command first** and only sends after you confirm. Bug cards get a 「解决」 action with a `resolution` choice (fixed / notrepro / bydesign / duplicate / external / postponed / willnotfix / tostory) plus a note. After executing, the item is re-read and the state ZenTao actually stored is reported; if the re-read fails, the plugin says it could not verify instead of claiming success.

Card actions are layered: an unstarted task promotes 「派发 Agent」 to the only primary button and tucks 「开始 / 完成 / 指派 / 关闭」 under the 「更多」 disclosure (an unstarted task can also be finished directly; the dialog prefills its actual start from the task's start/opened date and lets you change it). Once the work is under way the first state transition (e.g. 「完成」, 「重新激活」) becomes primary and dispatch is secondary; 「关闭」 stays red and lives in the overflow tray, and completed items explain that dispatching again needs reactivation first. Button labels carry no ellipsis; the dialog title and confirm button name the action instead (e.g. 「完成任务 #2467」 / 「确认完成」). The card metadata is merged into one row (kind · id · priority chip · due date), and the external-link icon beside the title says the title opens ZenTao. Board columns are capped at 300–340px; a lone status group becomes an auto-fill card grid, empty status columns are hidden while the rest follow ZenTao's workflow order, and board / list stay switchable.

## One API limitation worth stating

ZenTao API 2.0's 239 paths contain **no standalone "add comment" endpoint** — `comment` only rides on a state transition (`start` / `finish` / `close` / `resolve` / `activate`). So "write a note back" is always also a state change; for a dispatch that is exactly `start`, which is semantically right. See [docs/zentao-api-notes.md](docs/zentao-api-notes.md): every endpoint, method and required field there was read out of the `zentao-api` SDK's machine-readable definitions, not guessed.

## Install

```sh
dsh plugin --profile web add dsh-zentao-hub                     # from npm (recommended)
dsh plugin --profile web add github:SivanCola/dsh-zentao-hub    # or straight from GitHub
```

> **Package and repo name** are both `dsh-zentao-hub`. The name avoids `dsh-zentao`, which belongs to an unrelated plugin on npm.

Restart `dsh web` afterwards; a 「禅道」 entry appears in the sidebar. On desktop, install from **Settings → Plugins**. Requires DSH 0.2.1+; tested on 0.3.x (0.3.0-rc.2). The `cli` channel additionally needs `npm i -g zentao-cli` (0.4.4+ recommended) and a prior `zentao auth login`.

## First configuration

Open 「设置」 in the panel:

| Field | Meaning |
| --- | --- |
| Data channel | `v1` / `v2` / `Auto` / `zentao-cli` |
| ZenTao URL | e.g. `https://zentao.example.com`; `/api.php/v1` or `/v2` is appended (optional for the cli channel) |
| Basic Auth | Enable when a gateway adds its own HTTP auth |
| Account / password | Required for REST channels; the password only goes to DSH credentials (`ZENTAO_PASSWORD` also works) |
| Read from | 产品需求 (dev/user/business requirements), 项目任务 (tasks), 产品缺陷 (bugs) |
| Prefer 地盘 (`/my/*`) | On by default where supported; off returns to container enumeration |
| Products / projects | Load and tick, or type ids (not needed on the cli channel) |

## Dispatch

1. The panel lists items where 处理人 = me, newest first, filtered by 未完成 / 已完成 / 全部, switchable between board / list (plus the matrix for bugs), filtered by container, and searchable by id, parent id or title.
2. Pick one, then continue the original conversation or open a new one. A first dispatch asks for the workspace, the **branch name** (validated with `git check-ref-format`), worktree and base branch.
3. The plugin creates or reuses a worktree, sets up the workspace and session, writes the title, source link, full body, references and environment into the session's **composer draft** (downloading images and attachments from the body), renames the session to `<branch> · <title>`, and jumps there. **Nothing is sent for you.**
4. If the item is a task still 未开始, the write-back dialog follows immediately so the plan can mark it 进行中 and record which dispatch started it.

## Data and failure modes

- Settings live in `~/.dsh/zentao/settings.json`, dispatch records in `~/.dsh/zentao/state.json` (keyed `zentao:<item id>`).
- First run imports the ZenTao settings and `zentao:*` records from `~/.dsh/task-hub/`; TAPD records stay behind.
- Write-back is a real, irreversible change: planning and execution are two separate calls, the plan is shown first, and the note is capped at 500 characters.
- The `cli` channel has no binary download (v2 documents no attachment endpoint either), so without REST credentials the draft says the attachments were not carried — nothing is dropped silently.
- Old `zentao-cli` builds (≤0.4.1) parse flags differently; the adapter reports `E2009` as "CLI too old" with an upgrade command instead of a confusing argument error.

## Development

```bash
npm test     # 117 tests: pure helpers, the three read channels, write planning/execution, git flows, host routes, client rendering and the badge
```

An installed bundle needs a DSH restart to load the new JS generation.

Releases use npm Trusted Publishing: add a GitHub Actions trusted publisher on npmjs.com for `dsh-zentao-hub` (user `SivanCola`, repository `dsh-zentao-hub`, workflow `publish.yml`, with direct `npm publish` allowed). Pushing a tag that matches the `package.json` version (e.g. `v0.4.0`) triggers `.github/workflows/publish.yml`; no npm token or OTP is needed and provenance is generated automatically.

## Limitations

- Write-back covers 开始 / 解决 / 关闭 only; no field editing, and `consumed` is passed through but has no UI yet.
- The cli channel's 地盘 needs ZenTao 22.5+; below that it reports `E2010`.
- Assignee filtering is still local on v1, so request volume grows with the number of containers.
- Asset limits: 6 MB per image, 20 MB total.
- The plugin does not plan the work; the dispatched agent does.

## Changelog

### 0.4.1

- **Fixed: 「完成」 appeared to do nothing**. ZenTao's REST v2 answers a business failure with HTTP 200 and a body of `{"status":"fail","message":…}`. The client only checked `response.ok`, so a refusal was treated as success: the dialog closed, the toast said it had been written back, and the board did not change. `status` / `result` of `fail` or `failed` now raises `zentao/api-failed`, and the dialog stays open with ZenTao's own wording (e.g. 「总计消耗为0时不能完成任务，请填写本次消耗工时」).
- **Field-level errors are flattened**: when `message` is nested per field (`{ currentConsumed: [ … ] }`) the text is joined into one readable line instead of `[object Object]`.
- **A rejected login is no longer misread**: the framework refuses with `{"status":"failed","reason":…}`, which is now recognised as `zentao/auth-failed` carrying the server's reason — no more 「禅道没有返回登录 Token」, and `auto` no longer mistakes it for an older build and falls back to v1.
- The API notes document both failure shapes; tests grew from 117 to 121.

### 0.4.0

- **Task card redesign**: a single status group no longer stretches one column across the whole window; columns are capped at 300–340px and a lone group becomes an auto-fill card grid. Board / list / matrix are switchable, status columns follow ZenTao's workflow order, and empty columns are hidden.
- **Action hierarchy**: one primary button per card — dispatch leads for unstarted tasks and the rest move under 「更多」; the first state transition leads once work is under way; 「关闭」 stays red. Unstarted tasks can now be finished directly, with actual start, consumed hours and finished date prefilled in the dialog and still editable.
- **Card metadata**: kind, id, priority chip and due date merge into one row and the repeated owner is gone; the title gets an external-link icon; priority colours meet AA contrast; the list view gets the same priority chip, external-link icon and a labelled created date.
- **Copy and dialogs**: button labels lose their ellipses; the write-back dialog title and confirm button name the action (e.g. 「完成任务 #2467」 / 「确认完成」); the modal no longer jumps focus back to the close button on a parent re-render, and opens on a form field first.
- Tests grew from 115 to 117.

### 0.3.0

- **DSH 0.3.x compatibility**: `engines.dsh` widens from `<0.3.0-0` to `<0.4.0-0`; loaded on 0.3.0-rc.2, DSH 0.2.1+ is still supported.
- **Draft attachments**: DSH 0.3 added a third argument to `conversation.createDrafts(sessionId, files, uploadImages)`; it now receives `true`, so image attachments upload as image drafts.
- **macOS Desktop overlay**: the modal backdrop declares `data-window-drag-exclude` so the window drag region no longer takes over the dialog.
- Tests grew from 114 to 115.

### 0.2.1

- The sidebar glyph now matches `icon.svg`: only the package icon had been changed, while the sidebar draws its own inline SVG, so a restart could not fix it.

### 0.2.0

- **The v2 channel works**: `/users/me` replaces the nonexistent `/user` (a 401 there aborted the whole `/my/*` path), paging reads `pager.recTotal` (no more first-page-only lists), and `auto` no longer pins a site to v1 after one network blip.
- **Seven write-back actions**: start, finish, close, reactivate, assign, resolve, confirm — with required fields prefilled for finish and a fuzzy-searchable assignee roster.
- **26 audit findings fixed**, five of them severe: `git status -z` losing the first path (so the pre-switch backup silently skipped a file), untracked files overwritten without a trace, saving settings always reporting `setApp is not defined`, a blank panel whenever the network dropped, and a crash on the container picker with Basic Auth enabled.
- **Panel**: the read scope moved to the toolbar, containers appear only where the enumeration path uses them, the sidebar count became `禅道 (N)`, and the icon is now a Zen circle with a check.
- Tests grew from 92 to 114.

## Links

- [dsh-task-hub](https://github.com/handsomeboy65/dsh-task-hub) — the upstream TAPD + ZenTao project this plugin was split from.
- [npm: dsh-zentao-hub](https://www.npmjs.com/package/dsh-zentao-hub)
