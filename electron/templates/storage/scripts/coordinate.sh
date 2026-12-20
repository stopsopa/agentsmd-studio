#
# Purpose:
#   Same job as scripts/run.sh (run every reports/*/update.sh in chronological
#   order, oldest first, ordered by timestamped directory name), but additionally:
#     - everything (stdout + stderr of this script and of every update.sh) is
#       written to a log file var/YYYY-MM-DD_HH-MM-SS.log (one per execution,
#       dry run gets suffix: var/YYYY-MM-DD_HH-MM-SS_dryrun.log)
#       and also forwarded to stderr of this script,
#     - stdout of each update.sh is inspected and if it contains string
#       'CAN BE REMOVED' then whole report directory of that update.sh
#       (e.g. reports/2026-12-14_18-43-59_grug/) is removed.
#       update.sh prints that marker only when run with --force, so in dry run
#       nothing is ever removed.
#
# Steps:
#   1. Determine script location (_DIR) and project root (_ROOT), cd to root.
#   2. Create var/ and redirect all further output to var/<timestamp>.log + stderr.
#   3. List all reports/*/.../update.sh sorted by path (= sorted by date).
#   4. Run them one by one with /bin/bash, forwarding all arguments.
#   5. If stdout of update.sh contains 'CAN BE REMOVED' remove its directory.
#   6. First update.sh which fails stops everything: later ones are NOT run
#      and its exit code becomes exit code of this script.
#
# Usage (designed to be run from project root, but works from anywhere):
#   /bin/bash scripts/coordinate.sh
#     -> dry run of every update.sh, oldest first, changes nothing, removes nothing
#   /bin/bash scripts/coordinate.sh --force
#     -> every update.sh really updates md files, report directories which
#        reported 'CAN BE REMOVED' are deleted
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

# everything below (reports/, var/, relative update.sh paths) is resolved
# against project root, so go there first no matter where script was called from
cd "${_ROOT}" || {
  echo "${0} error: can't cd to project root _ROOT=>${_ROOT}<" >&2
  exit 1
}

VAR_DIR="var"
REMOVE_MARKER="CAN BE REMOVED"

source "${_DIR}/lib.sh"

lib_enter_root

mkdir -p "${VAR_DIR}" || {
  echo "${0} error: can't create var directory VAR_DIR=>${_ROOT}/${VAR_DIR}<" >&2
  exit 1
}

# without --force every update.sh runs in dry run mode, mark such log with suffix
LOG_SUFFIX="_dryrun"

for ARG in "${@}"; do
  if [[ "${ARG}" == "--force" ]]; then
    LOG_SUFFIX=""
  fi
done

LOG="${_ROOT}/${VAR_DIR}/$(date +%Y-%m-%d_%H-%M-%S)${LOG_SUFFIX}.log"

# from now on all stdout and stderr goes to log file and to stderr of this script
exec > >(tee -a "${LOG}" >&2) 2>&1

STDOUT_FILE="$(mktemp)"

trap 'rm -f "${STDOUT_FILE}"' EXIT

cat <<EEE
log file: ${LOG}
arguments: ${*}
EEE

# Iterates over all update.sh found in reports/ ordered by the timestamped
# directory names (oldest first) and runs each. Paths are relative to project root.
# Arguments are forwarded to each update.sh. Exits on the first failure with its exit code.
# Directory of update.sh which printed REMOVE_MARKER to stdout is removed.
function iterate_updates {
  local LIST
  local UPDATE
  local UPDATE_DIR
  local CODE

  LIST="$(lib_list_updates)"

  if [[ -z "${LIST}" ]]; then
    echo "no update.sh found in REPORTS_DIR=>${_ROOT}/${REPORTS_DIR}<"
    return 0
  fi

  # list is read through descriptor 3, so update.sh can't eat it by reading stdin
  while IFS="\n" read -r -u 3 UPDATE; do
    lib_print_header "${UPDATE}"

    # stdout of update.sh is copied to STDOUT_FILE (for marker detection)
    # and passed further to stdout of this script (= log + stderr)
    /bin/bash "${UPDATE}" "${@}" | tee "${STDOUT_FILE}"
    CODE="${PIPESTATUS[0]}"

    lib_stop_on_failure "${UPDATE}" "${CODE}"

    if grep -qF "${REMOVE_MARKER}" "${STDOUT_FILE}"; then
      UPDATE_DIR="$(dirname "${UPDATE}")"

      rm -rf "${UPDATE_DIR}"

      echo "removed UPDATE_DIR=>${UPDATE_DIR}<"
    fi
  done 3<<< "${LIST}"
}

iterate_updates "${@}"
