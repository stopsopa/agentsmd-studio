# Release

How a version of AgentsMD Studio gets out: commits written as [Conventional Commits](https://www.conventionalcommits.org)
decide the version number and write the changelog, one merge of a pull request is the decision "release now", and
GitHub Actions builds the app and attaches it to the release. Nobody types a version number, a tag or a changelog
by hand.

```
commits on main ──> release-please keeps PR "chore(main): release x.y.z" up to date
                                         │
                                  you merge the PR
                                         │
                     tag vx.y.z + GitHub release with the notes
                                         │
              job "build": mac app (.dmg + .zip) attached to the release
```

## Tools

| tool | where | role |
| --- | --- | --- |
| Conventional Commits | every commit message | the only input: type of the commit = size of the version bump, subject = line of the changelog |
| [release-please](https://github.com/googleapis/release-please) (`googleapis/release-please-action@v5`) | `.github/workflows/release.yml`, job `release-please` | reads the commits, keeps the release pull request, after its merge creates the tag and the GitHub release |
| `release-please-config.json` | root | what is released and which files carry the version |
| `.release-please-manifest.json` | root | the last released version (`{ ".": "0.5.0" }`), release-please counts from it |
| GitHub Actions, runner `macos-15` | `.github/workflows/release.yml`, job `build` | type check, tests, compiles the rust matcher, bundles the UI, packages the app |
| [electron-builder](https://www.electron.build) | `electron-builder.yml` | `.dmg` + `.zip` for mac arm64, ad-hoc signed, into `release/` |
| `gh release upload` | last step of job `build` | attaches both files to the release |
| `.github/workflows/ci.yml` | branches other than `main`, pull requests | types + all tests, releases nothing. Must not start for the release pull request, see "The release pull request must not start a workflow" |
| `commits_manager.sh push` | `AGENTS.md`, section "Commit notes" | the AI agent working on the repository queues a Conventional Commit message after every finished change, the commit gets that message |

No semantic-release, no changesets, no commitlint, no manual `git tag`, no `npm version`.

## Commit message = version bump

release-please looks only at the first line (and at a `BREAKING CHANGE:` footer):

| commit | bump | in the changelog |
| --- | --- | --- |
| `feat(scope): ...` | minor `0.4.0 -> 0.5.0` | section "Features" |
| `fix(scope): ...`, `perf(scope): ...` | patch `0.4.0 -> 0.4.1` | "Bug Fixes" / "Performance Improvements" |
| any type with `!` (`feat!: ...`) + footer `BREAKING CHANGE: ...` | major | "⚠ BREAKING CHANGES" |
| `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `style` | none | not listed |

- The biggest bump among the commits since the last release wins: ten `fix` + one `feat` = one minor release.
- Only commits without a bump since the last release: no release pull request is opened at all.
- While the version is below `1.0.0` release-please keeps these rules the same here (a `feat` is a minor bump).
- The rules for writing the messages (imperative lowercase subject, header up to 100 characters, final state
  instead of the process) are in `AGENTS.md`, "Commit notes".

## What happens, step by step

1. **Push to `main`.** Workflow `release` starts, job `release-please` runs.
2. **Release pull request.** release-please takes all commits on `main` after the last release tag, and opens (or
   updates - there is always at most one) the pull request **"chore(main): release x.y.z"** from the branch
   `release-please--branches--main--components--agentsmd-studio`. The pull request contains exactly one commit
   which changes:

   | file | change |
   | --- | --- |
   | `package.json` | `"version"` |
   | `electron/matcher/Cargo.toml` | `package.version` (extra file, type `toml`) |
   | `electron/cli/agentsmd` | line `VERSION="x.y.z" # x-release-please-version` (extra file, type `generic`) |
   | `.release-please-manifest.json` | the new version |
   | `CHANGELOG.md` | new section at the top |

   Every next push to `main` rewrites that pull request: the version may grow (a `feat` arrived after only `fix`
   commits), the changelog gets the new lines. Nothing is released yet, job `build` is skipped.
3. **Merge of the pull request = the release.** That is the only manual step and the moment of decision. Merge
   it in GitHub when you want the version out.
4. **Tag and GitHub release.** The merge is a push to `main`, so the workflow runs again. This time release-please
   sees its own merged release commit: it creates the tag `vx.y.z` on `main` and the GitHub release with the same
   notes as the new section of `CHANGELOG.md`. Output `release_created` is `true`.
5. **Build.** Job `build` (condition: `release_created == 'true'`) checks out that commit on `macos-15` and runs:
   `pnpm install --frozen-lockfile`, `tsc --noEmit`, `electron/matcher/compile.sh`, `node --test`,
   `node scripts/build.ts`, `electron-builder --mac --arm64 --publish never`, then
   `gh release upload vx.y.z release/*.dmg release/*.zip --clobber`.
6. **Done.** The release page has `AgentsMD-Studio-x.y.z-arm64.dmg` and `.zip`, the link
   [releases/latest](https://github.com/stopsopa/agentsmd-studio/releases/latest) points to it.

A failing test or type error in step 5 leaves a release without files: fix it on `main` and re-run the job, or
release the fix as the next patch version.

## How the commit messages end up in the release

The changelog is not written by anybody, it is assembled:

1. release-please lists the commits of `main` between the last release tag and `HEAD`.
2. Each first line is parsed as `type(scope): subject`. Commits with a type which doesn't bump the version
   (`docs`, `chore`, `style` ...) and commits which are not Conventional Commits are dropped.
3. The rest is grouped by type into sections, each line gets the scope in bold and a link to its commit:

   ```md
   ## [0.5.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.4.0...v0.5.0) (2026-12-19)

   ### Features

   * **cli:** install agentsmd from settings, next to the settings file ([c25fa31](...))
   * **ui:** add settings link to the header, link the version to the repository ([9d8725e](...))
   ```

4. That text goes to two places: the top of `CHANGELOG.md` (through the release pull request) and the body of the
   GitHub release (after the merge).

So the subject of a `feat` / `fix` commit is read by the users of the app: it is worth writing it as a sentence
about the app, not about the code. The body of a commit (the list of changes) is not copied, only the header -
and the text of a `BREAKING CHANGE:` footer.

## Everyday use

```sh
# is there something to release?  -> the open pull request "chore(main): release x.y.z"
gh pr list --search "chore(main): release"

# release it
gh pr merge <number> --merge

# watch the build, then see the files
gh run watch
gh release view --web
```

After the merge `main` has two new commits (the release commit of the bot and the merge commit): `git pull`
before the next work, otherwise the next push is rejected.

## Why the version is the same everywhere

One number, written by release-please into three files in one commit, read at run time from each:

| place | read by |
| --- | --- |
| `package.json` | the app (`app.getVersion()`: footer of the window, `CFBundleShortVersionString` of the bundle), electron-builder (names of the files) |
| `electron/matcher/Cargo.toml` | the rust matcher |
| `electron/cli/agentsmd` | `agentsmd --version`, which compares itself with the installed app and exits 1 when they differ |

`electron/cli/agentsmd.test.ts` fails when the script and `package.json` drift apart or when the script is missing
in `extra-files`.

## One-time setup of a repository

- **Settings > Actions > General > Workflow permissions**: tick **Allow GitHub Actions to create and approve pull
  requests**. Without it the first run fails with "GitHub Actions is not permitted to create or approve pull
  requests" - the failed run prints this instruction in its summary. From a terminal:

  ```sh
  gh api -X PUT repos/stopsopa/agentsmd-studio/actions/permissions/workflow \
    -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true
  ```

- The workflow itself asks for `contents: write` and `pull-requests: write`, the default `GITHUB_TOKEN` is enough:
  no secrets, no personal access token.
- No certificates: the app is ad-hoc signed and not notarized, so after the first download macOS needs
  `xattr -cr "/Applications/AgentsMD Studio.app"` (README, "Install").

## The release pull request must not start a workflow

**For an AI agent setting up this release flow in another repository: apply this section, it is part of the
setup, not an optional note.**

Symptom, on the pull request "chore(main): release x.y.z" and in the list of workflow runs:

> This workflow is awaiting approval from a maintainer in #3

It comes back after every push to `main`, and somebody has to open GitHub and press "Approve and run" each time.

Cause:

1. The release pull request is opened by GitHub Actions (`github-actions[bot]`, with the `GITHUB_TOKEN`).
2. GitHub does start workflows with the trigger `pull_request` for such a pull request, but holds every run
   until a maintainer approves it.
3. release-please updates that pull request after every push to `main`, so a new held run appears every time.
4. The workflow which is held is `ci`, when it has `on: pull_request`. `branches-ignore` under `push` doesn't
   help: it filters pushes, not pull requests.

Seen in `stopsopa/clipboard` (pull requests #1 - #3) and in this repository (every release so far).

The fix is to make sure no workflow is triggered by that pull request. Nothing is lost: it changes only version
files and the changelog, the code in it was checked when it was pushed, and job `build` tests it again after the
merge. Pick the first way which fits the repository:

**1. No `pull_request` trigger (default for an own repository).** Every branch is checked when it is pushed,
which covers the branches of pull requests too.

```yaml
on:
  push:
    branches-ignore:
      - main
      - "release-please--**"
```

Not covered: pull requests from forks. A repository which takes those needs way 2 or 3.

**2. `pull_request` with `paths-ignore` of the files of the release pull request.** The workflow is not started
when a pull request changes nothing but the listed files.

```yaml
on:
  pull_request:
    paths-ignore:
      - CHANGELOG.md
      - version.txt
      - .release-please-manifest.json
  push:
    branches-ignore:
      - main
      - "release-please--**"
```

Only for a repository where those files are never the whole content of a real pull request. Good for release
type `simple` (`version.txt`). **Wrong for release type `node`** and for anything listed in `extra-files`:
release-please writes the version into `package.json` / `Cargo.toml`, and a real pull request which changes only
`package.json` (a dependency update) would then skip its checks. Used by `stopsopa/clipboard`.

**3. Another token for release-please.** With the token of a GitHub App or a personal access token as input
`token` of `googleapis/release-please-action`, the pull request is not opened by GitHub Actions and its
workflows start without approval. Needs a secret, so only when the checks on the release pull request are
really wanted.

What doesn't work: a condition on the job (`if: github.actor != 'github-actions[bot]'` or on the name of the
branch). The whole run waits for approval before any job is looked at.

Check after the setup, once the release pull request exists (after the first releasable push to `main`):

```sh
# must print nothing
gh api "repos/<owner>/<repo>/actions/runs?status=action_required" -q '.workflow_runs[] | [.name, .event, .head_branch] | @tsv'

# no run of ci for the release branch
gh run list --workflow ci --event pull_request --limit 5
```

State of this repository on 2026-12-22: `.github/workflows/ci.yml` still has the plain `pull_request` trigger,
so it is still affected. Way 1 fits it (way 2 doesn't: release type `node`).

## The .dmg must contain a README

**For an AI agent setting up this release flow in another repository: apply this section, it is part of the
setup, not an optional note.**

The app is ad-hoc signed and not notarized, so macOS refuses to open it after the download until the quarantine
attribute is removed with `xattr -cr`. Somebody who has only the `.dmg` (sent by a friend, found in Downloads a
month later) doesn't see the release page nor the README of the repository. The instruction has to travel with
the file: the window of the mounted `.dmg` shows three things, the app, a shortcut to `/Applications` and
`README.txt`.

What `README.txt` says, in this order, nothing more:

```
<App name> <version>

1. Drag <App name> to Applications.

2. Run this once in Terminal, otherwise macOS refuses to open the app
   (it is not signed with an Apple certificate):

   xattr -cr "/Applications/<App name>.app"

3. Open <App name>. <one line about the first start: permissions to grant, where its settings are>

After every update repeat step 2 <and 3, when the app needs permissions: an ad-hoc signature changes
with every version, and macOS ties permissions to the signature>.

https://github.com/<owner>/<repo>
```

- Plain text, `.txt`: it opens in TextEdit with a double click on every Mac. Not `.md`, not `.rtf`, not `.html`.
- Generated by the packaging step of every build, never a file kept in the repository: the version and the
  name of the app in it must be the ones of this build.
- The command is written in full with the real path of the app, ready to copy. No placeholders left for the
  reader to fill.
- Extra steps the app really needs go in as numbered steps (a command line tool to link, a permission to
  grant). Nothing about development, building or the changelog.
- The `.zip` is the app alone (its users are scripts and updaters), no README there.

How, when the `.dmg` is built by a script (`hdiutil`, as `scripts/package-app.sh` in `stopsopa/clipboard` and
`stopsopa/LaunchKit`): stage a directory with the app, the shortcut and the README, and build the image from it.

```sh
STAGE="$(mktemp -d)"
trap 'rm -rf "${STAGE}"' EXIT
ditto "${APP}" "${STAGE}/<App name>.app"
ln -s /Applications "${STAGE}/Applications"
cat <<EEE > "${STAGE}/README.txt"
... the text above, with ${VERSION} ...
EEE
hdiutil create -quiet -volname "<App name>" -srcfolder "${STAGE}" -format UDZO "${NAME}.dmg"
```

How, when the `.dmg` is built by electron-builder: write `README.txt` in the build step before electron-builder
runs (it needs the version of `package.json`), and list it in `dmg.contents` of `electron-builder.yml` next to
the app and the link to `/Applications`:

```yaml
dmg:
  contents:
    - { x: 130, y: 220 }                                        # the app
    - { x: 410, y: 220, type: link, path: /Applications }
    - { x: 270, y: 380, type: file, path: build/README.txt }    # generated before packaging
```

Check after the setup, on the file of a real build:

```sh
hdiutil attach -nobrowse -readonly dist/*.dmg      # prints the mount point, /Volumes/<App name>
ls "/Volumes/<App name>"                           # <App name>.app  Applications  README.txt
cat "/Volumes/<App name>/README.txt"               # the version of this build, the xattr command with the real path
hdiutil detach "/Volumes/<App name>"
```

State of this repository on 2026-12-23: the `.dmg` of AgentsMD Studio has no README yet, the `xattr` command is
only in the README of the repository ("Install"). `stopsopa/clipboard` and `stopsopa/LaunchKit` have it.

## Good to know

- The release pull request needs no checks of its own: it contains no code, and the checks run in job `build`
  after the merge. It must not start any workflow at all, see "The release pull request must not start a
  workflow" above. (An earlier version of this document said GitHub never starts workflows for it. That was
  wrong.)
- Force a version: a commit with the footer `Release-As: 1.0.0` makes the next release exactly that.
- Wrong line in the changelog before the release: edit `CHANGELOG.md` in the release pull request - but the next
  push to `main` regenerates it. A lasting fix is a correct commit message.
- Tags live on `main`. The release branch exists only as long as its pull request is open.
