# PLAN: agents_md -> standalone Electron app (agentsmd-studio)

## Context

`agents_md` (library of snippets for AGENTS.md / CLAUDE.md + rust matcher + express endpoints + React UI) lives
inside `SPECIAL_web` (`pages/ai/xx/agents_md`) and depends on its dev server, its `.env`, its css/layout, its
`node_modules` and a few of its shared libs. Goal: move it to this repository as a self-contained mac (arm64)
Electron app, released from GitHub Actions with Conventional Commits. Behaviour stays the same; only what ties it
to `SPECIAL_web` is replaced.

Decisions already made (answers from planning):

| topic   | decision                                                                                 |
| ------- | ---------------------------------------------------------------------------------------- |
| config  | stays env vars `AGENTS_MD_*`; app starts with a Setup page when they are missing / wrong |
| CLI     | deep link `agentsmd-studio://` + menu "Install command line tool"                        |
| signing | none (ad-hoc), no auto-update                                                            |
| arch    | arm64 only                                                                               |

## Target layout

Sibling layout of the original is kept, so relative imports and links of the docs (`../express/ENDPOINTS.md`,
`../matcher/MATCHER.md` ...) survive the move.

```
express/  matcher/  ui/  lib/  templates/  cli/      <- copied from agents_md (CONTEXT.md and other *.md too)
electron/                                            <- NEW (directory already exists, empty)
  main.ts        lifecycle, window, menu, single instance, protocol
  env.ts         resolves AGENTS_MD_* (point 1)
  paths.ts       dev vs packaged locations (matcher binary, templates, prettier config, cli)
  server.ts      express on 127.0.0.1 + guard, mounts ../express/index.ts
  deepLink.ts    agentsmd-studio://... -> url of the UI (point 4)
  cliInstall.ts  symlink of the cli command
  settings.ts    GET / PUT /app/settings (form of Setup + Settings, writes the .env file), GET /app/info
  preload.ts
vendor/          libs taken from SPECIAL_web (see below)
resources/       prettier.config.cjs, icon
scripts/build.ts esbuild of main / preload / ui
xx.ts  package.json  tsconfig.json  electron-builder.yml  .nvmrc  .tool-versions
release-please-config.json  .release-please-manifest.json  .github/workflows/{ci,release}.yml
```

Taken from `SPECIAL_web` outside of `agents_md` (all imports leaving the directory, found by grep):

| from SPECIAL_web                                    | to                          | used by                         |
| --------------------------------------------------- | --------------------------- | ------------------------------- |
| `bash/socket/socket_on_demand/onDemandSocket.ts`    | `vendor/onDemandSocket.ts`  | `express/lib/matcherClient.ts`  |
| `lib/cli.ts`                                        | `vendor/cli.ts`             | `express/lib/matcherCli.ts`     |
| `lib/popover/PopoverModal.tsx`                      | `vendor/popover/`           | 11 ui files                     |
| `pages/tabs/Tabs.tsx` + `vanilla-tabs.css`          | `vendor/tabs/`              | 6 ui files                      |
| `pages/queryparams/react/useQueryParams.ts`         | `vendor/queryparams/`       | `ui/urlState.ts`                |
| `css/gcp-css.css`                                   | `ui/vendor/` (gcp-css skill)| `ui/index.html`                 |
| ace build 1.5.0, `ace-web-component.js`, `alert-box.js` | `ui/vendor/` (local copies, app has to work offline) | `ui/index.html` |

npm: `express@5`, `react@18`, `react-dom@18`, `composite-select`, `composite-monaco-diff`, `prettier@2`
(dependencies); `electron`, `electron-builder`, `esbuild`, `typescript` (dev). Dropped: `dotenv`, `js/github.js`,
`css/main.css`.

Transport stays HTTP: main process starts express on `127.0.0.1:<random port>` and the window loads
`http://127.0.0.1:<port>/` - `fetch("/agents_md/...")` of the UI needs no change. The server can write files and
run commands, so `electron/server.ts` adds a guard: `Host` header has to be `127.0.0.1:<port>` and every request
needs a per-launch token cookie set by main on the session of the window (other local pages / browsers get 403).

## 1. Env vars

### Is there a canonical place on macOS for env vars of GUI apps?

No good one. Apps started from Finder / Dock / Spotlight are children of `launchd`, they never see `~/.zshrc`.

| place                                             | works for GUI app          | notes                                                                                  |
| ------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------- |
| `~/.zshrc`, `~/.zprofile`, `~/.zshenv`, `~/.bashrc` | no (only terminal children) | where people already have them                                                       |
| `launchctl setenv NAME value`                     | yes, apps started after it | Apple's mechanism, but lost on reboot; persistent only with own LaunchAgent plist      |
| `~/.MacOSX/environment.plist`, `/etc/launchd.conf` | no                         | removed from macOS years ago                                                           |
| start from terminal (`"/Applications/X.app/Contents/MacOS/X"`) | yes             | inherits the shell, not how apps are normally started                                  |
| **app imports env of the login shell** on start (`$SHELL -ilc env`) | yes      | de facto standard of Electron apps (VS Code does it) - vars from `~/.zshrc` just work  |
| **own env file of the app**                       | yes                        | `~/.config/agentsmd-studio/.env`, loaded with native `process.loadEnvFile()`           |

### Chosen

**One place for the user: `~/.config/agentsmd-studio/.env`** (the last row of the table). No import of the login
shell, no `launchctl` - the app itself writes this file (Setup / Settings below), user never has to edit it by hand.

`electron/env.ts` loads it with native `process.loadEnvFile()`. A variable already in the environment of the
process wins (how `process.loadEnvFile()` works) - not advertised to the user, it is how `xx dev` and tests give
the dev instance its own values. Source of every value (file / environment / default) is remembered for the
Setup page.

Result is written to `process.env` before express is loaded -> **express code, matcher binary and shell scripts
keep reading the same env vars as today**, no settings layer added.

- required from the user: `AGENTS_MD_WORKDIR`, `AGENTS_MD_STORAGE`
- `AGENTS_MD_MATCHER_SOCKET` / `_LOCK` / `_LOG` / `_KEEP_ALIVE_SEC`: when not defined, `env.ts` fills defaults
  (`~/.agentsmd-studio/run/matcher.sock|lock|log`, `30`) - short path because of the ~100 chars limit of unix
  sockets. Strict checks of express and matcher stay untouched (they see complete env). Relative values: from
  `~/.agentsmd-studio` (was: root of SPECIAL_web).
- validation: existing `express/lib/envCheck.ts` `agentsMdEnvProblems()`, called by main instead of thrown at
  import of `express/index.ts` (the `dotenv` block and the `CI` exception are removed from there)
- problems -> window shows **Setup page** instead of the UI - a form, not instructions:
  1. field per variable (what it is for - text of CONTEXT.md "Env vars", directory picker for
     `AGENTS_MD_WORKDIR` / `AGENTS_MD_STORAGE`, optional ones prefilled with defaults), problems next to fields
  2. "Save": values validated (`agentsMdEnvProblems()` on the candidate values), problems -> nothing written
  3. valid -> **the app writes them to `~/.config/agentsmd-studio/.env`** (directory created when missing,
     temporary file + rename; lines which are not `AGENTS_MD_*` and comments of an existing file are kept)
  4. confirmation screen: "Saved to `/Users/<me>/.config/agentsmd-studio/.env`" with [copy] + [open in editor]
     and the saved values; **only after "Continue"** the router is mounted and the UI loaded
- **Settings** (menu "Settings..." `Cmd+,` + link in the footer): the same form filled with the current values,
  for editing later. Save = the same steps 2-4, then the matcher process is stopped (its env is stale) and the
  UI reloaded
- both screens always show, above the form, where the values live: "These settings are stored in
  `~/.config/agentsmd-studio/.env`" (full path, [copy], [open in editor])
- a variable which came from the environment of the process (not from the file) is shown read only with that
  note - saving the file wouldn't change it
- endpoints of main, outside of the `/agents_md` router: `GET /app/settings` (values, sources, problems, path of
  the file), `PUT /app/settings` (validate + write)
- dev instance is separated from an installed one: `xx dev` sets its own socket/lock/log (`var/`) and protocol
  `agentsmd-studio-dev://`

## 2. Matcher (rust) build + bundling

- `matcher/` copied as is (src, tests, `Cargo.toml`, `Cargo.lock`, scripts). `compile.sh` stays the one way to build
- `electron-builder.yml` `extraResources`: `matcher/target/release/matcher` -> `Contents/Resources/bin/matcher`,
  `templates/` -> `Resources/templates`, `find_snippets.sh`, `cli/`, `resources/prettier.config.cjs`
- `electron/paths.ts`: `app.isPackaged` -> `process.resourcesPath/...`, otherwise paths of the repository. It
  passes them to express once (`setPaths()` of new `lib/paths.ts`, no `electron` import outside of `electron/`,
  so express stays testable with plain node)
- replace `import.meta.url` based paths (break after bundling): `express/index.ts` (root),
  `express/lib/matcherClient.ts` (`matcherBinary`, `projectRoot` = cwd of the process -> `~/.agentsmd-studio`),
  `express/lib/matcherCli.ts` (binary, `find_snippets.sh`), `express/prettier.ts` (root), + whoever points to
  `templates/` (grep during the move)
- version: `matcher/Cargo.toml` bumped together with `package.json` by release-please (`extra-files`)
- binary is inside of the bundle before signing, so the ad-hoc signature covers it

## 3. Matcher process over the socket

Unchanged: `vendor/onDemandSocket.ts` starts the binary when nobody listens, process stops itself after
`AGENTS_MD_MATCHER_KEEP_ALIVE_SEC`. Only additions:

- on `before-quit` main sends `{"cmd":"stop"}` - an updated app never talks to a process of the old binary
- save of Setup / Settings stops it too (env of a running process is stale)

## 4. CLI

Options considered: (a) deep link, (b) calling the binary of the app + single instance argv, (c) scripts talking
HTTP to a port file. Chosen (a):

- protocol `agentsmd-studio://` (`protocols` of electron-builder -> Info.plist, `app.setAsDefaultProtocolClient`,
  `open-url` + `requestSingleInstanceLock`). macOS starts the app when it is not running
- one script `cli/agentsmd` (bash, `bash-scripting` skill) replaces `new_project.sh`, `open_project.sh`, `lib.sh`,
  `matcher.sh`:
  ```
  agentsmd new_project  [--print]   # open "agentsmd-studio://new_project?git=<origin>&cwd=<pwd>&md_files=AGENTS.md,CLAUDE.md"
  agentsmd open_project [--print]   # open "agentsmd-studio://open_project?git=<origin>"
  ```
  Needs only `git` and `open`: no env vars, no `jq`, no running server, no matcher
- logic of the old scripts moves to `electron/deepLink.ts`: name of the project (`lib/projectName.ts`, bash copy
  of the normalisation dies), `project_dir` = `cwd` relative to `AGENTS_MD_WORKDIR`, exists -> `?t=project&project=`,
  deleted -> `project_restore` through `matcherRequest()` then the same, otherwise
  `?t=projects&new_project_git=...&project_dir=...&md_files=...` (params `ui/ProjectsTab.tsx` already reads)
- shipping: script is in `Contents/Resources/cli/agentsmd`. Menu "Install command line tool" symlinks it to
  `/usr/local/bin/agentsmd` (fallback `~/.local/bin`, with the PATH line to copy). Setup page and an empty
  "Projects" tab show the same hint. Symlink into the bundle = always the version of the installed app
- `ai agents_md -- new_project` of SPECIAL_web can later call `agentsmd new_project` (out of scope here)

## 5. Prettier

- `prettier@^2.8.4` as dependency (same major as SPECIAL_web = same formatting), kept external in the bundle of
  main and packed in `node_modules` of the app
- config: `resources/prettier.config.cjs` = copy of SPECIAL_web's, shipped in `Resources/`. `express/prettier.ts`
  stops searching from a virtual path of the repository:
  `prettier.resolveConfig(filename, { config: paths.prettierConfig, useCache: false })` - `overrides` still applied
- endpoint and `ui/PrettierButton.tsx` unchanged

## 6. xx.ts (`xx` skill)

| command      | does                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------- |
| `xx install` | `pnpm install` + `cargo fetch` for `matcher/`                                                  |
| `xx doctor`  | node vs `.nvmrc` / `.tool-versions` (and both equal), pnpm, cargo + `aarch64-apple-darwin`, matcher binary, `AGENTS_MD_*` through `agentsMdEnvProblems()` |
| `xx compile` | `matcher/compile.sh`                                                                           |
| `xx build`   | compile + `node scripts/build.ts` (esbuild: main, preload, ui -> `dist/`)                      |
| `xx dev`     | build, then `electron .` (dev protocol, dev socket)                                            |
| `xx test`    | `cargo test` + `matcher/test.sh` (bash tests 001-013) + `node --test` (`lib/`, `ui/bridge/`, new `electron/*.test.ts`) |
| `xx type`    | `tsc --noEmit` - whole codebase, `tsconfig.json` excludes `__linked`, `node_modules`, `dist`, `matcher/target` |
| `xx dist`    | build + `electron-builder --mac --arm64` (local dmg)                                           |

`.nvmrc` + `.tool-versions` are missing in this repository now - added (node of the Electron in use, pnpm, rust).
`.npmrc`: `node-linker=hoisted` (electron-builder with pnpm).

## 7. Release

- **release-please** (`googleapis/release-please-action@v5`, `release-type: node`): reads Conventional Commits on
  `main`, keeps a release PR with version bump + `CHANGELOG.md`; merging it creates tag + GitHub release.
  (Alternatives: semantic-release - releases on every push without a PR to review; changesets - not commit based.)
- `.github/workflows/release.yml`: release created -> job on `macos-15` (arm64): node from `.nvmrc`, pnpm,
  `dtolnay/rust-toolchain@stable` + `Swatinem/rust-cache`, test, build, `electron-builder --mac --arm64
  --publish never`, `gh release upload` of `.dmg` + `.zip`
- `.github/workflows/ci.yml`: push / PR -> `xx type` + `xx test` equivalents
- ad-hoc signature (`mac.identity: "-"`), no notarization. Release notes + README: `xattr -cr "/Applications/AgentsMD Studio.app"`
  after the first download. No auto-update: app compares its version with the latest GitHub release and shows a link

## 8. Layout

Centering came from `css/main.css` + `js/github.js` (`body.layout .body .inside`), both dropped.

- `ui/index.html`: local assets only, no `layout bg wide no-anchor-links`, plain `<header>` + `<main id="app">`
- `ui/agents_md.entry.css`: own shell at the top (full width, padding, max-width + `margin: 0 auto`), the long
  selectors written only to win with `main.css` (`body[wide].layout .body .inside`, `body.layout :is(h1...)`)
  become plain ones; grep ui css for other classes of `main.css` (`.cards` ...) and define what is still used
- nested css, styles next to components - as now
- **footer** of the window (`ui/AppFooter.tsx` + `.css`, always visible at the bottom of the shell, also on the
  Setup / Settings screens): `AgentsMD Studio v<app> · prettier v<prettier>` + link "Settings". Values from
  `GET /app/info` of main: `app.getVersion()` and `prettier.version` of the bundled package (the one the
  prettier endpoint really uses, not a number typed by hand)

## Phases

1. scaffold: package.json, tsconfig, `.nvmrc`, `.tool-versions`, `xx.ts` (install, doctor, type), copy PLAN.md
2. copy `matcher/` -> `xx compile`, rust + bash tests green
3. copy `express/`, `lib/`, `templates/`, vendor libs; `lib/paths.ts`; remove dotenv; prettier config
4. copy `ui/` + vendor assets; `scripts/build.ts`; layout (point 8)
5. `electron/`: env + Setup page, server + guard, window, menu -> `xx dev` works
6. deep link + `cli/agentsmd` + install menu
7. `electron-builder.yml`, `xx dist`, packaged app checked by hand
8. release-please + workflows, README
9. docs moved and corrected (CONTEXT.md "Env vars", ENDPOINTS.md, UI.md paths)

Commit message pushed to the queue after every phase (AGENTS.md "Commit notes").

## Verification

- `xx doctor`, `xx type`, `xx test` green
- `xx dev` without `AGENTS_MD_*` and without the file -> Setup form; wrong directory -> problem, nothing written;
  valid -> confirmation names `~/.config/agentsmd-studio/.env`, file has the values, "Continue" -> UI
- Settings: change of `AGENTS_MD_MATCHER_KEEP_ALIVE_SEC` -> file updated (other lines kept), matcher restarted
- footer shows version of `package.json` and of prettier from `node_modules`
- in the UI: "Run matcher" on an md file, save of a snippet, prettier button, git box, "open in IDE";
  `ps` shows `matcher --flag matcher85884`, gone after keep-alive, started again by the next request
- `curl http://127.0.0.1:<port>/agents_md/matcher/status` from a terminal -> 403 (guard)
- `agentsmd new_project` in a not registered repository -> form filled; in a registered -> tab "Project";
  with the app closed -> app starts and lands on the same page
- `xx dist` -> install dmg -> all of the above with the packaged app (bundled matcher, templates, prettier config)
- test release: merge release PR -> dmg + zip attached to the GitHub release

## To verify during implementation

- Electron's node has `process.loadEnvFile` and which node version goes to `.nvmrc`
- how `composite-monaco-diff` and `<zero-md>` load their assets (CDN?) - vendor when remote
- electron-builder ad-hoc signing on arm64 covers `Resources/bin/matcher` (otherwise `afterPack` codesign)

## Status (what was done, where it differs from the plan above)

Done: phases 1 - 8 (scaffold, matcher, express, ui, main process, deep link + cli, packaging, release workflows).
`xx dist` gives `release/AgentsMD-Studio-<version>-arm64.dmg` + `.zip`, the packaged app starts.

Differences from the plan:

- **everything of the app lives in `electron/`** (`express/`, `matcher/`, `ui/`, `lib/`, `templates/`, `cli/`,
  `vendor/`, `resources/`, docs, + `main/` for the main process), the root has only tooling (`package.json`,
  `xx.ts`, `scripts/`, `tsconfig.json`, `electron-builder.yml`, workflows)
- **no build of the main process**: electron 45 (node 24) executes `electron/main/main.ts` and everything it
  imports directly (native type stripping). `typescript` is only for `xx type`. Only the UI is bundled
  (`scripts/build.ts`, esbuild) - a browser can't run tsx / css imports / packages
- because of that the app is packaged with `asar: false`, the same layout as the repository - so `import.meta.url`
  paths and "matcher finds `cli/` and `templates/` 3 directories above its binary" work unchanged. `main/paths.ts`
  and `lib/paths.ts` of the plan were not needed
- no `preload.ts`: the UI is a plain web page talking http, it needs nothing of electron
- Setup / Settings is its own page (`ui/settings.html`, `ui/Settings.tsx`), not a tab of the UI
- `cli/matcher.sh` stays (used by `update.sh` of reports), it loads the env file of the app

Done later: the app loads nothing from the internet. `<zero-md>`, marked + plugins and highlight.js are bundled,
monaco, mermaid, katex and the css of the markdown preview are copied from `node_modules` to `electron/ui/dist/npm`
by `scripts/build.ts` (served as `/dist/npm/...`). ace, gcp-css, alert-box, ace web component: `electron/ui/vendor`.

Still open:

- "new version available" check, README
- all docs of the tool are in `docs/` (`CONTEXT.md`, `ENDPOINTS.md`, `MATCHER.md`, `UI.md`, `CHANGE_SNIPPET_CONTENT.md`,
  `TEMPLATE_ENGINE.md`, `TOOLS.md`, `OPTIMISE.md`); code refers to them as `docs/<NAME>.md` from the root of the
  repository. Inline paths of code inside of them are still relative to where each document lived (note at its top)
- docs `docs/ENDPOINTS.md`, `docs/UI.md`, `docs/MATCHER.md` still mention paths of
  SPECIAL_web (`pages/ai/xx/agents_md/...`, `server.ts`, `ai agents_md -- new_project`)
- first real release: push to GitHub, merge the release-please pull request
