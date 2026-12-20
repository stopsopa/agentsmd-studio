#
# Builds from scratch, right next to this script, a playground for demos of AgentsMD Studio: three projects with
# their "remotes", and an empty storage for the tool. Everything is local, nothing touches the network.
# Repeatable: every run removes what the previous one created and creates it again - the way to get back to
# a known state after a demo.
#
# Result (wherever this script is placed):
#
#   reset.sh
#   origins/                    pretend "GitHub": the remotes, normal repositories (not --bare)
#     origin_a/
#     origin_b/
#     origin_c/
#   origin_a/                   working copies, each cloned from origins/<the same name>
#   origin_b/                   every one with its own readme.md + a few *.ts files,
#   origin_c/                   committed and pushed to its remote
#   agents-md-example-store/    fresh "git init" + what the tool needs in its storage, not committed:
#                               config.json, snippets/, projects/, reports/ (empty) and scripts/ copied from
#                               SCRIPTS_SOURCE (default: scripts/ of the real storage, see below)
#
# Usage (from any directory):
#
#   /bin/bash ~/agentstudio-demo/reset.sh        removes the five directories above and creates them again
#   /bin/bash reset.sh --help                    prints this description, changes nothing
#
# Steps:
#   1. remove origins/, origin_a/, origin_b/, origin_c/, agents-md-example-store/ (only these, only next to the script)
#   2. for a, b, c: "git init" of origins/origin_X, clone it to origin_X, add files, commit, push
#   3. "git init" of agents-md-example-store/, config.json, empty directories and copy of scripts/ in it
#
# Good to know:
#   - a push to a normal (not bare) repository is refused by git when it goes to the branch which is checked out
#     there. The remotes get "receive.denyCurrentBranch updateInstead": the push is accepted and their working
#     tree follows it - so the pushed files are visible in origins/origin_X too.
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
STORE="${_DIR}/agents-md-example-store"

# scripts/ of the storage are copied from here (coordinate.sh, lib.sh, run.sh), other place:
#   SCRIPTS_SOURCE="/path/to/scripts" /bin/bash reset.sh
SCRIPTS_SOURCE="${SCRIPTS_SOURCE:-/Users/szdz/Workspace/STOPSOPA__agents_md/STOPSOPA__agents_md/scripts}"

if [[ ! -d "${SCRIPTS_SOURCE}" ]]; then
  echo "${0} error: directory with the scripts of the storage doesn't exist SCRIPTS_SOURCE=>${SCRIPTS_SOURCE}<" >&2
  exit 1
fi
NAMES="origin_a origin_b origin_c"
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
    origin_a)
      cat <<'EEE' > "${1}/readme.md"
# origin_a - todo api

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
    origin_b)
      cat <<'EEE' > "${1}/readme.md"
# origin_b - date utils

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
    origin_c)
      cat <<'EEE' > "${1}/readme.md"
# origin_c - csv cli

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

for NAME in ${NAMES}; do
  rm -rf "${_DIR:?}/${NAME}"
done

# 2. remotes and their working copies
mkdir -p "${ORIGINS}"

for NAME in ${NAMES}; do
  REMOTE="${ORIGINS}/${NAME}"
  LOCAL="${_DIR}/${NAME}"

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

  project_files "${LOCAL}" "${NAME}"

  git -C "${LOCAL}" add --all

  git -C "${LOCAL}" commit --quiet -m "feat: first version of ${NAME}"

  git -C "${LOCAL}" push --quiet --set-upstream origin "${BRANCH}"
done

# 3. storage of the tool: only an empty repository
git init --quiet --initial-branch "${BRANCH}" "${STORE}"

# config.json of the tool, as is (quoted heredoc: nothing is expanded, the variables are for the tool)
cat <<'EEE' > "${STORE}/config.json"
{
  "similarity_threshold_percentage": 50,
  "min_section_coverage": 50,
  "open_in_ide_command": "\"/Users/szdz/Workspace/vscode/javascript/Visual Studio Code.app/Contents/Resources/app/bin/code\" \\\n      --folder-uri \"file://$AGENTS_MD_WORKDIR/$project_dir\" \\\n      --goto \"$ABSOLUTE_PATH_TO_FILE:$LINE:$COLUMN\""
}
EEE

mkdir -p "${STORE}/snippets" "${STORE}/projects" "${STORE}/reports"

cp -R "${SCRIPTS_SOURCE}" "${STORE}/scripts"

cat <<EEE

created in ${_DIR}:

EEE

for NAME in ${NAMES}; do
  LOCAL="${_DIR}/${NAME}"

  cat <<EEE
  ${NAME}/
    remote: $(git -C "${LOCAL}" remote get-url origin)
    commit: $(git -C "${LOCAL}" log -1 --format='%h %s')
    files:  $(git -C "${LOCAL}" ls-files | tr '\n' ' ')
EEE
done

cat <<EEE
  agents-md-example-store/
    empty git repository, branch ${BRANCH}

EEE
