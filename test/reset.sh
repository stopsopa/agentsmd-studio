#
# Builds from scratch, right next to this script, a playground for demos of AgentsMD Studio: three projects with
# their "remotes", and an (almost) empty storage for the tool, with a "remote" too. Everything is local, nothing touches the network.
# Repeatable: every run removes what the previous one created and creates it again - the way to get back to
# a known state after a demo.
#
# Result (wherever this script is placed):
#
#   reset.sh
#   origins/                    pretend "GitHub": the remotes, normal repositories (not --bare)
#     project_a/
#     project_b/
#     project_c/
#     agents-md-example-store/
#   project_a/                   working copies, each cloned from origins/<the same name>
#   project_b/                   every one with its own readme.md + a few *.ts files,
#   project_c/                   committed and pushed to its remote
#   agents-md-example-store/    storage of the tool to be: cloned from origins/agents-md-example-store, only
#                               a readme.md in it, committed and pushed - so "git push" of the tool works at once.
#                               config.json, snippets/, projects/, reports/, scripts/ are NOT created here:
#                               the app makes them when its settings are saved with this directory as Storage
#
# Usage (from any directory):
#
#   /bin/bash ~/agentstudio-demo/reset.sh        removes the five directories above and creates them again
#   /bin/bash reset.sh --help                    prints this description, changes nothing
#
# Steps:
#   1. remove origins/, project_a/, project_b/, project_c/, agents-md-example-store/ (only these, only next to the script)
#   2. for a, b, c: "git init" of origins/project_X, clone it to project_X, add files, commit, push
#   3. the same for agents-md-example-store, with only a readme.md
#
# Good to know:
#   - a push to a normal (not bare) repository is refused by git when it goes to the branch which is checked out
#     there. The remotes get "receive.denyCurrentBranch updateInstead": the push is accepted and their working
#     tree follows it - so the pushed files are visible in origins/project_X too.
#   - branch of every repository: main
#   - commits are made as the git user of this machine. None configured: as "Demo User <demo@example.com>",
#     set only inside of the created repositories.
#   - anything else next to the script is left alone.
#

_SHELL="$(ps -p $$ -o comm=)"; # bash || sh || zsh
_SHELL="$(basename ${_SHELL//-/})"
case ${_SHELL} in
  zsh)
    _DIR="$( cd "$( dirname "${(%):-%x}" )" && pwd -P )"
    _0="$( basename "${(%):-%N}" )"
    _SCRIPT="${(%):-%N}"
    _BINARY="/bin/zsh"
    ;;
  sh)
    # be carefull this will not work when sourcing this file in sh shell
    # will though work when called /bin/sh my_script.sh from any shell
    _DIR="$( cd "$( dirname "${0}" )" && pwd -P )"
    _0="$( basename "${0}" )"
    _SCRIPT="${0}"
    _BINARY="/bin/sh"
    ;;
  *)
    _DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd -P )"
    _0="$( basename "${BASH_SOURCE[0]}" )"
    _SCRIPT="${BASH_SOURCE[0]}"
    _BINARY="/bin/bash"
    ;;
esac

set -e

if [[ "${1}" = "--help" || "${1}" = "-h" ]]; then
  # the comment at the top of this file, without the leading "# "
  sed -n '1,/^$/p' "${_SCRIPT}" | sed -e 's/^# \{0,1\}//'

  exit 0
fi

if [[ "${1}" != "" ]]; then
  echo "${0} error: unknown argument >${1}<, the script takes none (or --help)" >&2

  exit 1
fi

if ! command -v git > /dev/null 2>&1; then
  echo "${0} error: git not found in PATH=>${PATH}<" >&2

  exit 1
fi

if [[ "${_DIR}" = "" || "${_DIR}" = "/" || ! -d "${_DIR}" ]]; then
  echo "${0} error: can't tell where the script is, _DIR=>${_DIR}<" >&2

  exit 1
fi

ORIGINS="${_DIR}/origins"
STORE_NAME="agents-md-example-store"
STORE="${_DIR}/${STORE_NAME}"
NAMES="project_a project_b project_c"
BRANCH="main"

# commits need an author: the one of this machine, or a demo one set only in the created repository
function git_identity {
  if [[ "$(git -C "${1}" config user.name)" = "" ]]; then
    git -C "${1}" config user.name "Demo User"
  fi

  if [[ "$(git -C "${1}" config user.email)" = "" ]]; then
    git -C "${1}" config user.email "demo@example.com"
  fi
}

# files of a project, each one something different. ${1} - directory of the working copy, ${2} - its name
function project_files {
  case "${2}" in
    project_a)
      cat <<'EEE' > "${1}/readme.md"
# project_a - todo api

Small http api keeping a list of todos in memory.

## Run

```sh
node src/server.ts
```
EEE
      mkdir -p "${1}/src"
      cat <<'EEE' > "${1}/src/todo.ts"
export type Todo = {
  id: number;
  title: string;
  done: boolean;
};

let nextId = 1;

export function createTodo(title: string): Todo {
  return { id: nextId++, title, done: false };
}

export function toggle(todo: Todo): Todo {
  return { ...todo, done: !todo.done };
}
EEE
      cat <<'EEE' > "${1}/src/server.ts"
import http from "node:http";

import { createTodo, type Todo } from "./todo.ts";

const todos: Todo[] = [createTodo("write the readme"), createTodo("add tests")];

const server = http.createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");

  res.end(JSON.stringify(todos));
});

server.listen(3000, () => console.log("todo api: http://localhost:3000"));
EEE
      ;;
    project_b)
      cat <<'EEE' > "${1}/readme.md"
# project_b - date utils

Library of small functions for dates. No dependencies.

## Usage

```ts
import { addDays, isWeekend } from "./src/index.ts";

addDays(new Date("2026-01-30"), 3); // 2026-02-02
```
EEE
      mkdir -p "${1}/src"
      cat <<'EEE' > "${1}/src/addDays.ts"
export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());

  copy.setDate(copy.getDate() + days);

  return copy;
}
EEE
      cat <<'EEE' > "${1}/src/isWeekend.ts"
export function isWeekend(date: Date): boolean {
  const day = date.getDay();

  return day === 0 || day === 6;
}
EEE
      cat <<'EEE' > "${1}/src/index.ts"
export { addDays } from "./addDays.ts";

export { isWeekend } from "./isWeekend.ts";
EEE
      ;;
    project_c)
      cat <<'EEE' > "${1}/readme.md"
# project_c - csv cli

Command line tool printing a csv file as a table.

## Usage

```sh
node cli.ts data.csv
node cli.ts data.csv --separator ";"
```
EEE
      cat <<'EEE' > "${1}/parseCsv.ts"
export function parseCsv(text: string, separator = ","): string[][] {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.split(separator).map((cell) => cell.trim()));
}
EEE
      cat <<'EEE' > "${1}/table.ts"
export function table(rows: string[][]): string {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => (row[column] ?? "").length)));

  return rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column])).join(" | ")).join("\n");
}
EEE
      cat <<'EEE' > "${1}/cli.ts"
import fs from "node:fs";

import { parseCsv } from "./parseCsv.ts";

import { table } from "./table.ts";

const file = process.argv[2];

const index = process.argv.indexOf("--separator");

const separator = index === -1 ? "," : process.argv[index + 1];

const text = fs.readFileSync(file, "utf8");

console.log(table(parseCsv(text, separator)));
EEE
      ;;
    *)
      echo "${0} error: no files defined for project NAME=>${2}<" >&2

      exit 1
      ;;
  esac
}

# 1. remove what the previous run created (fixed names, always inside of the directory of this script)
rm -rf "${ORIGINS}" "${STORE}"

# origin_a ...: names of the working copies and remotes before they were renamed to project_a ...
for NAME in ${NAMES} origin_a origin_b origin_c; do
  rm -rf "${_DIR:?}/${NAME}"
done

# remote in origins/ + working copy next to the script, linked as "origin", branch with upstream.
# ${1} - name of both directories. Leaves the working copy empty, on branch BRANCH, ready for the first commit
function remote_and_clone {
  local REMOTE="${ORIGINS}/${1}"
  local LOCAL="${_DIR}/${1}"

  git init --quiet --initial-branch "${BRANCH}" "${REMOTE}"

  # not bare: accept a push to the checked out branch and update the working tree with it
  git -C "${REMOTE}" config receive.denyCurrentBranch updateInstead

  # "cloned an empty repository" is expected here: stderr of the clone is not shown
  git clone --quiet "${REMOTE}" "${LOCAL}" 2> /dev/null

  if [[ ! -d "${LOCAL}/.git" ]]; then
    echo "${0} error: clone of REMOTE=>${REMOTE}< to LOCAL=>${LOCAL}< failed" >&2

    exit 1
  fi

  # an empty remote has no branch to follow: the working copy starts its own "main"
  git -C "${LOCAL}" checkout --quiet -B "${BRANCH}"

  git_identity "${LOCAL}"
}

# everything of the working copy ${1} committed with the message ${2} and pushed (upstream set: later a plain
# "git push" is enough)
function commit_and_push {
  local LOCAL="${_DIR}/${1}"

  git -C "${LOCAL}" add --all

  git -C "${LOCAL}" commit --quiet -m "${2}"

  git -C "${LOCAL}" push --quiet --set-upstream origin "${BRANCH}"
}

# 2. remotes and their working copies
mkdir -p "${ORIGINS}"

for NAME in ${NAMES}; do
  remote_and_clone "${NAME}"

  project_files "${_DIR}/${NAME}" "${NAME}"

  commit_and_push "${NAME}" "feat: first version of ${NAME}"
done

# 3. storage of the tool: the same, with one file only - a push needs a commit, the rest is made by the app
remote_and_clone "${STORE_NAME}"

cat <<'EEE' > "${STORE}/readme.md"
# agents-md-example-store

Storage of AgentsMD Studio for demos: library of snippets, registered projects and reports.
Point the settings of the app here (Storage), the app creates what it needs on Save.
EEE

commit_and_push "${STORE_NAME}" "docs: readme of the storage"

cat <<EEE

created in ${_DIR}:

EEE

for NAME in ${NAMES} ${STORE_NAME}; do
  LOCAL="${_DIR}/${NAME}"

  cat <<EEE
  ${NAME}/
    remote: $(git -C "${LOCAL}" remote get-url origin)
    commit: $(git -C "${LOCAL}" log -1 --format='%h %s')
    files:  $(git -C "${LOCAL}" ls-files | tr '\n' ' ')
EEE
done

echo ""
