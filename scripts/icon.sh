
# Generates the icon of the app from its source fav/01-document-match.svg (1024x1024, macOS rounded square with
# margin, transparent corners). Run it only after the svg was changed - the results are committed:
#
#   electron/resources/icon.icns   icon of the packaged app (electron-builder.yml "mac.icon"): Finder, Dock, dmg
#   electron/resources/icon.png    1024x1024, icon in the Dock of the app started from the sources (xx dev,
#                                  electron/main/main.ts) - there is no bundle with an icns then
#
# Usage (pwd doesn't matter):
#
#   /bin/bash scripts/icon.sh
#   xx icon
#
# Only tools of macOS are used: sips (svg -> png, resizing) and iconutil (iconset -> icns).
#
# Steps:
#   1. svg -> png 1024x1024
#   2. all sizes macOS wants (16 ... 512, each also @2x) into a temporary *.iconset directory
#   3. iconutil packs them to icon.icns, the temporary directory is removed
#
# Exit code: 0 both files generated, 1 any error

_SHELL="$(ps -p $$ -o comm=)"; # bash || sh || zsh
_SHELL="$(basename ${_SHELL//-/})"
case ${_SHELL} in
  zsh)
    _DIR="$( cd "$( dirname "${(%):-%x}" )" && pwd -P )"
    ;;
  sh)
    _DIR="$( cd "$( dirname "${0}" )" && pwd -P )"
    ;;
  *)
    _DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd -P )"
    ;;
esac

_ROOT="$(cd "${_DIR}/.." && pwd)"

SVG="${_ROOT}/fav/01-document-match.svg"

OUT="${_ROOT}/electron/resources"

if [[ ! -f "${SVG}" ]]; then
  echo "${0} error: source of the icon SVG=>${SVG}< doesn't exist"
  exit 1
fi

for TOOL in sips iconutil; do
  if ! command -v "${TOOL}" > /dev/null 2>&1; then
    echo "${0} error: TOOL=>${TOOL}< not found in PATH (it is a tool of macOS)"
    exit 1
  fi
done

TMP="$(mktemp -d)"

ICONSET="${TMP}/icon.iconset"

mkdir -p "${ICONSET}" "${OUT}"

# 1.
sips -s format png "${SVG}" --out "${OUT}/icon.png" > /dev/null

CODE="${?}"

if [[ "${CODE}" != "0" || ! -f "${OUT}/icon.png" ]]; then
  echo "${0} error: sips can't convert SVG=>${SVG}< to png, exit code >${CODE}<"
  rm -rf "${TMP}"
  exit 1
fi

# 2. name of the file in the iconset : size in pixels
while IFS="\n" read -r LINE; do

  NAME="${LINE%%:*}"

  SIZE="${LINE##*:}"

  sips -z "${SIZE}" "${SIZE}" "${OUT}/icon.png" --out "${ICONSET}/${NAME}" > /dev/null

  CODE="${?}"

  if [[ "${CODE}" != "0" ]]; then
    echo "${0} error: sips can't resize to SIZE=>${SIZE}< NAME=>${NAME}<, exit code >${CODE}<"
    rm -rf "${TMP}"
    exit 1
  fi
done <<< "icon_16x16.png:16
icon_16x16@2x.png:32
icon_32x32.png:32
icon_32x32@2x.png:64
icon_128x128.png:128
icon_128x128@2x.png:256
icon_256x256.png:256
icon_256x256@2x.png:512
icon_512x512.png:512
icon_512x512@2x.png:1024"

# 3.
iconutil -c icns "${ICONSET}" -o "${OUT}/icon.icns"

CODE="${?}"

rm -rf "${TMP}"

if [[ "${CODE}" != "0" ]]; then
  echo "${0} error: iconutil failed with exit code >${CODE}<"
  exit 1
fi

cat <<EEE

generated from ${SVG}:
  ${OUT}/icon.icns
  ${OUT}/icon.png

EEE
