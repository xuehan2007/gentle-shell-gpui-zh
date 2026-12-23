#!/usr/bin/env bash
# Assemble locales/zh-CN.json from the translated parts in locales/parts/.
#
#   scripts/build-locale.sh            # write locales/zh-CN.json
#   scripts/build-locale.sh --check    # fail when it is out of date
#
# The parts are the reviewable unit: one file per screen area, each holding the
# same keys as upstream's en.json. The assembled file keeps upstream's order so a
# diff against a newer en.json reads as "these keys are new".
set -euo pipefail

cd "$(dirname "$0")/.."
node scripts/assemble-locale.mjs "$@"
