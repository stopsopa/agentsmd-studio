#
# Purpose:
#   Shared logic of scripts/run.sh and scripts/coordinate.sh. Both walk
#   reports/*/.../update.sh in chronological order (ordered by timestamped
#   directory names) and run them. This file holds parts common to both:
#   going to project root, validating reports/ directory, listing update.sh
#   files and reporting/stopping on failure.
#
#   Not meant to be executed directly, only sourced. Caller must define
#   _ROOT (project root) before sourcing.
#
# Usage (from scripts/run.sh or scripts/coordinate.sh):
#   _ROOT="$(cd "${_DIR}/.." && pwd)"
#   source "${_DIR}/lib.sh"
#   lib_enter_root
#   LIST="$(lib_list_updates)"
#

REPORTS_DIR="reports"

if [[ -z "${_ROOT}" ]]; then
  echo "${0} error: lib.sh requires _ROOT to be defined before sourcing _ROOT=>${_ROOT}<" >&2
  exit 1
fi

# cds to project root and verifies that reports/ directory exists
function lib_enter_root {
  cd "${_ROOT}" || {
    echo "${0} error: can't cd to project root _ROOT=>${_ROOT}<" >&2
    exit 1
  }

  if [[ ! -d "${REPORTS_DIR}" ]]; then
    echo "${0} error: reports directory doesn't exist REPORTS_DIR=>${_ROOT}/${REPORTS_DIR}<" >&2
    exit 1
  fi
}

# prints all update.sh paths (relative to project root) sorted oldest first
function lib_list_updates {
  find "${REPORTS_DIR}" -type f -name update.sh | LC_ALL=C sort
}

# prints separator header before running given update.sh
function lib_print_header {
  cat <<EEE

===== ${1} =====

EEE
}

# exits with given code if it is not 0, reporting which update.sh failed
# usage: lib_stop_on_failure "${UPDATE}" "${CODE}"
function lib_stop_on_failure {
  if [[ "${2}" != "0" ]]; then
    echo "${0} error: UPDATE=>${1}< failed with exit code CODE=>${2}<, stopping, next update.sh are not executed" >&2

    exit "${2}"
  fi
}
