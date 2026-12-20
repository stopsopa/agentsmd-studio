# AgentsMD Studio

**Write a rule for your AI agents once. Keep it true in every repository.**

Every project you own has an `AGENTS.md` or a `CLAUDE.md`, and most of what is in them is the same: how you want
code written, how commits look, which commands are allowed. You copy those paragraphs from repository to
repository - and from that moment they drift. A rule gets improved in one project and stays old in eleven others,
and nobody can say which file has which version.

## The idea in one minute

Four words are used everywhere in the app and in this document:

| word        | what it is                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| **md file** | a file with instructions for AI agents which you want to keep an eye on: `AGENTS.md`, `CLAUDE.md`, or any other markdown file of a repository |
| **snippet** | a fragment which appears again and again in md files of different repositories: one rule, one section, a few paragraphs about one thing |
| **library** | all your snippets, each one a plain `*.md` file in one directory on your disk (usually its own git repository) |
| **project** | one of your repositories: where it is, which md files it has, and for each md file the list of snippets which are supposed to be in it |

With those, what AgentsMD Studio does is simple:

1. **You keep each rule once**, as a snippet in the library. That copy is the source of truth.
2. **You say where it belongs**: for every md file of a project you pick the snippets it should contain.
3. **The app looks into the md files** and finds the snippets there - also when somebody reworded a sentence or
   two, it tells how similar the fragment still is.
4. **It compares what should be with what is.** The app knows which snippets every md file should contain, so
   for each md file it can tell which of these cases it found:

   - **A snippet is missing**: it is on the list of the md file, but not in the md file. The app inserts it.
   - **A snippet nobody declared**: the app found a snippet of the library in the md file, but it is not on the
     list of that md file. You decide: add it to the list, or remove it from the md file.
   - **A snippet is there, but it differs** from the one in the library. Both versions are shown side by side in
     a full diff, and you pick the direction:
     - the library is right: the md file is fixed from the snippet,
     - the md file is right (somebody improved the rule there): the change is taken to the snippet in the
       library - and from there to every md file of every project which uses that snippet.
   - **A snippet is there and the same** as in the library: nothing to do.

5. **You edit a snippet in the library** and the app finds every md file which uses it, in all your projects,
   and updates them - with a diff to review first and a report of what was changed.

An md file doesn't have to consist of snippets only. **Everything between the snippets is yours**: an intro, notes
specific to that one repository, whole sections which exist nowhere else. The app doesn't touch that text and it
doesn't get in the way. AgentsMD Studio cares about one thing only - the snippets. It checks that every snippet
an md file should contain is really there, that it is unchanged, and that no snippet is there which shouldn't be.

## How it does that

No database and no server: the source of truth is one directory on your disk, the **storage** (you point the app
at it in the settings, usually it is a git repository of its own). Three directories in it do the whole job:

```
storage/
  snippets/    the library: one *.md file per snippet
  projects/    one *.json file per project
  reports/     what was changed in which md file, after every update of a snippet
```

### `snippets/` - what the rules say

Every snippet is a plain markdown file, directories are free to use for grouping (`git/commit_messages.md`). A
short header with a description, the date of creation and optional tags, then the text exactly as it should stand
in an md file:

```md
---
description: how commit messages should look
created: 2026-03-14 09:26:53
tags: git, style
---

# Commit messages

Use Conventional Commits: `feat(scope): subject`.
Subject in imperative mood, lowercase, no period at the end.
```

This is the source of truth for snippets. The header never goes to an md file, only the text under it.

### `projects/` - where the rules should be

One json file per project, named after the git url of the repository
(`github.com:me__my-app.git.json`). It says where the repository is, which of its md files we decided to track
(a repository can have other markdown files, the app looks only at those listed here), and for each of them the
list of snippets which are supposed to be in it (their order in the md file doesn't matter, it is not tracked):

```json
{
  "project_dir": "my-app",
  "md_files": [
    {
      "md_file": "AGENTS.md",
      "snippets": ["style/general.md", "git/commit_messages.md"]
    },
    {
      "md_file": "CLAUDE.md",
      "snippets": ["claude.md"]
    }
  ]
}
```

| field         | what it is                                                                     |
| ------------- | ------------------------------------------------------------------------------ |
| `project_dir` | directory of the repository, relative to the Workdir of the settings           |
| `md_files`    | md files of that repository we decided to track                                |
| `md_file`     | path of the md file inside of the repository                                   |
| `snippets`    | snippets this md file should contain: paths of files of `snippets/`            |

You don't write these files by hand: the app creates and edits them (form "New project", picking snippets for an
md file). They are plain files only so they can be read, diffed and committed.

### Putting both together

The comparing is done by the matcher: a small process written in [Rust](https://www.rust-lang.org), a low level
language compiled to machine code, picked to keep it fast - every snippet of the library is compared with every
md file of every project, and that has to feel instant. It keeps `snippets/` and `projects/` in memory. For an md
file it takes the text of the file from the repository, searches it for every snippet of the library, and compares what
it found with the list of `projects/`. The result is exactly the cases above: missing, not declared, different,
the same. When a snippet is updated in many md files at once, a report of it lands in `reports/`.

Finding a snippet in an md file is two steps:

1. **Exact check**: the snippet is a substring of the md file - similarity 100%, done.
2. Otherwise **[approximate string matching](https://en.wikipedia.org/wiki/Approximate_string_matching)** with
   the algorithm of Sellers, run on whole lines in place of single characters: it finds the range of lines of the
   md file which is the cheapest to turn into the snippet. A line added or removed costs 1. A line replaced with
   another costs their [Levenshtein distance](https://en.wikipedia.org/wiki/Levenshtein_distance) divided by the
   length of the longer one - and when more than half of the line would have to change, the two are treated as
   different lines and the cost is 1. So a typo fixed in one line costs almost nothing, and a line rewritten from
   scratch costs as much as a missing one.

The cost divided by the number of lines of the snippet gives the similarity in percent, and the range of lines is
what the diff of the app shows. Details: [docs/MATCHER.md](docs/MATCHER.md), section "Similarity".

## demo

[![youtube demo for agentsmd](https://github.com/user-attachments/assets/ff0f0e97-19e1-4f46-ad8d-8a87129620fc)](https://youtu.be/8WI8V0yzmXE)

## What you get

- **One source of truth.** The library is a directory of plain `*.md` files. Nothing to sign up for and nothing is
  uploaded anywhere: the app only reads and writes those files, so you can open them in any editor, and back them
  up or share them with git like any other repository.
- **Sees what is really in your md files.** A fast matcher written in Rust compares the library with the md files
  of a project and tells which snippets are there, where, and how similar they are.
- **Shows drift before it hurts.** One list of all your projects, with those whose md files are no longer in sync
  with the snippets they are supposed to contain.
- **Change once, update everywhere.** Edit a snippet and carry the change to the projects which use it.
- **Lives next to your work.** `agentsmd` typed in the terminal of any repository opens it in the app (or
  registers it as a project, when it is new), "open in IDE" jumps to the exact line, a built in view of git changes
  shows what is about to be committed.
- **Light.** A native Mac app (Apple Silicon). The matcher starts when it is needed and stops by itself when it
  is not.

How it works inside: [docs/CONTEXT.md](docs/CONTEXT.md).

- [The idea in one minute](#the-idea-in-one-minute)
- [How it does that](#how-it-does-that)
- [What you get](#what-you-get)
- [Install the app](#install-the-app)
- [First start: settings](#first-start-settings)
- [Install the command line tool `agentsmd`](#install-the-command-line-tool-agentsmd)
- [Using `agentsmd`](#using-agentsmd)
- [Development](#development)
- [Release](#release)

## Install the app

1. Download `AgentsMD-Studio-<version>-arm64.dmg` from
   [Releases](https://github.com/stopsopa/agentsmd-studio/releases/latest).
2. Open the dmg and drag **AgentsMD Studio** to **Applications**.
3. The app is not signed with an Apple Developer ID, so macOS blocks it after a download. Unblock it once:

   ```sh
   xattr -cr "/Applications/AgentsMD Studio.app"
   ```

4. Start it from Applications / Spotlight.

## First start: settings

The first start shows the **Setup** screen. Fill it and press **Save**:

| field    | what to give                                                                                                |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| Workdir  | directory where your projects (git repositories) live, e.g. `/Users/me/Workspace`                           |
| Storage  | data directory of the tool (usually its own git repository) - `config.json` and `snippets/` have to be there |
| Matcher… | socket / lock / log / keep alive of the matcher process - leave the defaults                                |

The app writes the values to **`~/.config/agentsmd-studio/.env`**, shows that path and only then continues.
Nothing has to be exported in `~/.zshrc`. Later: menu **AgentsMD Studio > Settings...** (`Cmd + ,`) or the link in
the footer of the window - it edits the same file.

Relative paths of the matcher fields (the defaults: `var/matcher/matcher.sock` ...) are relative to the directory of
that file: `~/.config/agentsmd-studio/var/matcher/`.

### When something doesn't work

| what                          | how to open                                                    | what is there                                                     |
| ----------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------- |
| developer console             | `Alt + Cmd + I`, menu **View**, or **console** in the footer   | errors of the UI, every request to the server with its answer     |
| log of the app (main process) | `Alt + Cmd + L`, menu **View**, or **log** in the footer       | `~/Library/Logs/AgentsMD Studio/main.log`: start, refused requests, crashes |
| log of matcher                | the file of field "Matcher log file"                           | start / stop of the matcher process, invalid snippets             |

## Install the command line tool `agentsmd`

`agentsmd` is a small script shipped inside of the app. It lets you register / open a project from the terminal,
standing in the directory of any git repository. It needs only `git`.

### From the app (recommended)

1. Start AgentsMD Studio.
2. Menu **AgentsMD Studio > Install command line tool...** - or **settings** (top right corner of the window /
   footer) and tab **Advanced**.
3. Press **Install**. The command is linked **next to the settings file**, in the same directory:

   ```
   ~/.config/agentsmd-studio/agentsmd -> /Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd
   ```

   No `sudo`, nothing outside of that directory is touched.

4. That directory is not in `PATH` of a terminal, so one line has to be added to the startup file of your shell.
   The same screen has the code doing it in tabs **zsh** / **bash**: press **run** (the app executes exactly
   that code) or **copy** it and paste it into a terminal. A badge says whether the file has the line already
   (**installed** / **not installed**):

   | shell | file                                                              |
   | ----- | ----------------------------------------------------------------- |
   | zsh   | `~/.zshrc`                                                        |
   | bash  | `~/.bash_profile` (or `~/.bashrc` when your `~/.bash_profile` loads it) |

   ```sh
   if grep -qF '# agentsmd-studio - https://github.com/stopsopa/agentsmd-studio' ~/.zshrc 2> /dev/null; then
     echo "already in ~/.zshrc, nothing added"
   else
     cat <<'EEE' >> ~/.zshrc

   # agentsmd-studio - https://github.com/stopsopa/agentsmd-studio
   export PATH="${HOME}/.config/agentsmd-studio:${PATH}"
   EEE
     echo "added to ~/.zshrc"
   fi
   ```

   It adds the line only once, running it again changes nothing. The app writes to those files only when you
   press **run**.

5. Open a **new** terminal and check:

   ```sh
   agentsmd --version
   ```

   or press **Check live version** on the same screen: it runs that command through your login shell and shows
   the output (also "command not found" when the `PATH` line is still missing).

Versions of the app before 0.5 linked the command to `/usr/local/bin` or `~/.local/bin`. Such a link still works;
the screen lists it with the command which removes it.

### Keeping it up to date

Nothing to do in the normal case: the command is a **symlink into the installed app**, not a copy. Installing a
new version of the app (replacing `AgentsMD Studio.app` in Applications) replaces the script too, the link keeps
pointing to it.

To make sure, ask the command - it knows the version it was released with and compares it with the app:

```sh
agentsmd --version
```

```
agentsmd 0.3.1
  script: /Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd
  app:    0.3.1 (/Applications/AgentsMD Studio.app)
```

Both versions the same (exit code `0`): up to date. The footer of the window of the app shows the same number.

When they differ, the command prints an error with the fix and ends with exit code `1`. It happens when:

| what happened                                                        | what `--version` shows                              | fix                                     |
| -------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------- |
| the script was **copied** to `PATH` instead of linked                | `script:` is not inside of `AgentsMD Studio.app`    | link it again (below)                   |
| the link points to **another copy** of the app (e.g. in `Downloads`) | `script:` / `app:` show that other, older app       | link it again from the app you really use |
| the app was **moved / renamed** after linking                        | `agentsmd: command not found` or a dangling link    | link it again                           |

Link it again = **Install again** in settings, tab **Advanced**, of the app you use (it replaces the old link), or
the command from [By hand](#by-hand).

### By hand

The same thing the button does:

```sh
mkdir -p ~/.config/agentsmd-studio

ln -sf "/Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd" ~/.config/agentsmd-studio/agentsmd

```

and the code of point 4 above for the `PATH` line.

### Uninstall

```sh
rm -f ~/.config/agentsmd-studio/agentsmd /usr/local/bin/agentsmd ~/.local/bin/agentsmd
```

and remove the `PATH` line from the startup file of the shell.

## Using `agentsmd`

One command, no arguments. Run it anywhere inside of a git repository which has remote `origin`. The app is
started when it is not running.

```sh
cd ~/Workspace/my-project

agentsmd
```

What happens depends on what the app knows about the repository:

| the repository is             | `agentsmd` does                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| a project of the app already  | opens tab "Project" of it                                                                   |
| a project deleted before      | restores it and opens it                                                                    |
| not known to the app          | opens the form "New project" filled with the origin url, the directory of the repository and `AGENTS.md` / `CLAUDE.md` found in it |

Nothing is saved until **Create project** is pressed in the form.

The only flags:

```sh
agentsmd --help       # what it does
agentsmd --version    # version of the command and of the app, exit code 1 when they differ
```

Earlier versions had two commands, `agentsmd new_project` and `agentsmd open_project`, and a flag `--print`.
They are gone: `agentsmd` alone does what both did.

Troubleshooting:

| problem                                     | fix                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `command not found: agentsmd`               | add the `PATH` line (settings, tab **Advanced**) to `~/.zshrc` / `~/.bash_profile`, open a new terminal |
| `no url of remote 'origin'`                 | you are not in a git repository, or it has no remote `origin`                         |
| `'open' failed`                             | the app is not installed, or was never started (macOS learns the link on first start) |
| app opens the Setup screen instead          | settings are missing / wrong - save them first, then run the command again            |

## Development

Requirements: node (version of `.nvmrc`), pnpm, rust ([rustup](https://rustup.rs)),
[xx](https://github.com/stopsopa/xx).

```sh
xx install    # node packages + rust crates
xx doctor     # is the machine ready
xx dev        # build everything and start the app from the sources
xx test       # rust + bash + node tests
xx type       # typescript check
xx dist       # release/AgentsMD-Studio-<version>-arm64.dmg + .zip
```

- `xx dev` keeps its settings in `var/dev.env` (not in the file of the installed app) and answers to its own link
  protocol. To try the command line tool against it (while `xx dev` is running):

  ```sh
  AGENTSMD_STUDIO_PROTOCOL=agentsmd-studio-dev /bin/bash electron/cli/agentsmd
  ```

- TypeScript of the main process is executed directly by electron (native type stripping), only the UI is bundled
  (`scripts/build.ts`).
- Layout of the code: [docs/CONTEXT.md](docs/CONTEXT.md), plan and status of the migration: [PLAN.md](PLAN.md).

## Release

Whole process, tools and how commit messages become the changelog: [RELEASE.md](RELEASE.md). In short:

[Conventional Commits](https://www.conventionalcommits.org) + release-please (`.github/workflows/release.yml`):
pushes to `main` keep a pull request "release x.y.z" up to date (version bump + `CHANGELOG.md`). Merging it creates
the tag and the GitHub release, then the mac app is built and attached to it.

First run in a new repository fails with "GitHub Actions is not permitted to create or approve pull requests":
repository **Settings > Actions > General > Workflow permissions** > tick **Allow GitHub Actions to create and
approve pull requests** > Save, then re-run the failed job. The failed run prints the same instruction.
