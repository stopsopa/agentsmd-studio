#
# Purpose:
#   Each run of the reporting tooling leaves a directory in reports/ named with
#   a sortable timestamp (e.g. reports/2026-12-13_11-08-44_commands/) holding an
#   update.sh. This script walks those update.sh files in chronological order
#   (oldest first), ordering by the timestamped directory name.
#
# Steps:
#   1. Determine script location (_DIR) and project root (_ROOT).
#   2. cd to project root, so it works no matter where it was called from.
#   3. List all reports/*/.../update.sh sorted by path (= sorted by date).
#   4. Run them one by one with /bin/bash (each update.sh cds to its own
#      directory itself). All arguments of this script are forwarded to each.
#   5. First update.sh which fails stops everything: later ones are NOT run
#      and its exit code becomes exit code of this script (set -e as a safety
#      net for everything else).
#
# Usage (designed to be run from project root, but works from anywhere):
#   /bin/bash scripts/run.sh
#     -> dry run of every update.sh, oldest first, changes nothing
#   /bin/bash scripts/run.sh --force
#     -> every update.sh really updates md files
#
# exit code: 0 - all update.sh passed, otherwise exit code of the first failed
#

set -e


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
_PWD="$(pwd)"

_ROOT="$(cd "${_DIR}/.." && pwd)"


source "${_DIR}/lib.sh"

lib_enter_root

# Iterates over all update.sh found in reports/ ordered by the timestamped
# directory names (oldest first) and runs each. Paths are relative to project root.
# Arguments are forwarded to each update.sh. Exits on the first failure with its exit code.
function iterate_updates {
  local LIST
  local UPDATE
  local CODE

  LIST="$(lib_list_updates)"

  if [[ -z "${LIST}" ]]; then
    return 0
  fi

  # list is read through descriptor 3, so update.sh can't eat it by reading stdin
  while IFS="\n" read -r -u 3 UPDATE; do
    lib_print_header "${UPDATE}"

    CODE="0"

    /bin/bash "${UPDATE}" "${@}" || CODE="${?}"

    lib_stop_on_failure "${UPDATE}" "${CODE}"
  done 3<<< "${LIST}"
}

iterate_updates "${@}"
