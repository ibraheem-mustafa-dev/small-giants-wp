#!/usr/bin/env bash
# Test for sync-shop-copy.sh with `wp` stubbed: no WordPress, database or WSL needed.
# Usage: bash scripts/local-wp/test-sync-shop-copy.sh
set -uo pipefail
HERE="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
source "$HERE/sync-shop-copy.sh"
ROOT="$( mktemp -d "$( [ -d E:/sgs-tmp ] && echo E:/sgs-tmp || echo "${TMPDIR:-/tmp}" )/shop-copy-test-XXXXXX" )"
trap 'rm -rf "$ROOT"' EXIT
fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: got [$2], want [$3]"; fail=1; fi; }

# The stubbed server: MODS = how many shop theme mods, LOG = every call, REFUSE = a refused id the dry run prints,
# LEFT = what the dry run after the copy reports, COPY_RC = the copy's exit status, ADMIN = the administrator login,
# NOISE = what another active plugin prints first (a cache plugin's "Purged" line) on every call that loads the plugins.
LOG="$ROOT/log"; MODS=1; REFUSE=""; LEFT="0 theme mod(s) to delete, 0 refused, 0 template(s) to write."; COPY_RC=0; ADMIN=boss; DUMP_RC=0; NOISE=""
shop_wp() {
  local dir="$1"; shift
  echo "wp $*" >> "$LOG"
  [ -n "$NOISE" ] && [[ " $* " != *" --skip-plugins "* ]] && echo "$NOISE"
  case "$*" in
    eval*) echo "$MODS" ;;
    "user list"*) if [ -n "$ADMIN" ]; then echo "$ADMIN"; echo second; fi ;;
    "sgs shop-settings-migrate --dry-run")
      if [ -f "$ROOT/copied" ]; then echo "$LEFT"
      elif [ -n "$REFUSE" ]; then echo "Warning: REFUSED $REFUSE: no block; the theme mod is kept."; echo "1 theme mod(s) to delete, 1 refused, 1 template(s) to write."
      else echo "1 theme mod(s) to delete, 0 refused, 1 template(s) to write."; fi ;;
    "sgs shop-settings-migrate --user="*) touch "$ROOT/copied"; echo "Success: Moved 1 theme mod(s)."; return "$COPY_RC" ;;
  esac
}
shop_wp_root() { local dir="$1"; shift; echo "root $*" >> "$LOG"; case "$*" in "db export"*) return "$DUMP_RC" ;; esac; }
reset() { : > "$LOG"; MODS=1; REFUSE=""; LEFT="0 theme mod(s) to delete, 0 refused, 0 template(s) to write."; COPY_RC=0; ADMIN=boss; DUMP_RC=0; NOISE=""; rm -f "$ROOT/copied"; }
site() { local d="$ROOT/$1"; mkdir -p "$d/$(dirname "$SHOP_COPY_COMMAND_REL")"; [ "${2:-yes}" = yes ] && touch "$d/$SHOP_COPY_COMMAND_REL"; echo "$d"; }
run() { OUT="$(shop_copy_site "$@" 2>&1)"; RC=$?; }

reset; D="$(site nocmd no)"; run nocmd "$D"
check "a plugin without the command skips" "$RC $(wc -l < "$LOG" | tr -d ' ')" "0 0"
reset; MODS=0; D="$(site none)"; run none "$D"
check "nothing to move prints one line and does nothing" "$RC|$(echo "$OUT" | wc -l | tr -d ' ')|$(grep -c 'db export\|migrate' "$LOG")" "0|1|0"
reset; D="$(site clean)"; run clean "$D"
check "a clean copy succeeds" "$RC" 0
check "the dump comes first, then dry run, copy as the first administrator, dry run" \
  "$(grep -n 'db export\|--dry-run\|--user=' "$LOG" | sed 's/^[0-9]*://' | tr '\n' ';')" \
  "root db export $D-before-shop-copy.sql --quiet;wp sgs shop-settings-migrate --dry-run;wp sgs shop-settings-migrate --user=boss;wp sgs shop-settings-migrate --dry-run;"
reset; REFUSE=sgs_shop_x; D="$(site refused)"; run refused "$D"
check "a refusal fails the site, names the id and the restore command, and never runs the copy" \
  "$RC|$(echo "$OUT" | grep -c 'REFUSED sgs_shop_x')|$(echo "$OUT" | grep -c 'db import '"$D"'-before-shop-copy.sql')|$(grep -c -- '--user=' "$LOG")" "1|1|1|0"
reset; LEFT="1 theme mod(s) to delete, 0 refused, 0 template(s) to write."; D="$(site left)"; run left "$D"
check "a second dry run that still finds work fails the site with the restore command" "$RC|$(echo "$OUT" | grep -c 'db import ')" "1|1"
reset; LEFT="Success: Dry run: nothing was written."; D="$(site nocount)"; run nocount "$D"
check "a second dry run with no count line fails" "$RC" 1
reset; COPY_RC=1; D="$(site copyfail)"; run copyfail "$D"
check "a copy that exits non-zero fails the site" "$RC" 1
reset; DUMP_RC=1; D="$(site nodump)"; run nodump "$D"
check "a failed dump stops before the dry run" "$RC|$(grep -c 'dry-run' "$LOG")" "1|0"
reset; ADMIN=""; D="$(site noadmin)"; run noadmin "$D"
check "no administrator login stops before the copy" "$RC|$(grep -c -- '--user=' "$LOG")" "1|0"
reset; NOISE="Success: Purged all caches successfully."; MODS=0; D="$(site noisynone)"; run noisynone "$D"
check "another plugin's printed line never hides that there is nothing to move" "$RC|$(echo "$OUT" | grep -c 'nothing to move')" "0|1"
reset; NOISE="Success: Purged all caches successfully."; D="$(site noisy)"; run noisy "$D"
check "another plugin's printed line is never taken for the administrator's login" "$RC|$(grep -- '--user=' "$LOG")" "0|wp sgs shop-settings-migrate --user=boss"

# One failing site must not stop the others: sync-build.sh records it and exits non-zero at the end.
reset; REFUSE=sgs_shop_x; DA="$(site a)"; REFUSE=""; DB="$(site b)"
OUT="$( ( set -e; SHOP_COPY_FAILED=(); REFUSE=sgs_shop_x; shop_copy_site a "$DA" >/dev/null 2>&1 || SHOP_COPY_FAILED+=(a)
  REFUSE=""; rm -f "$ROOT/copied"; shop_copy_site b "$DB" >/dev/null 2>&1 || SHOP_COPY_FAILED+=(b); echo "failed=${SHOP_COPY_FAILED[*]}"; shop_copy_report 2>&1 ) 2>&1 )"
check "a failing site is recorded, the next one still runs, and the report fails" "$(echo "$OUT" | grep -c 'failed=a$')|$(echo "$OUT" | grep -c 'copy failed on: a')" "1|1"
check "sync-build.sh calls the copy once per site and ends with the report" \
  "$(grep -c 'shop_copy_site "\$site" "\$dir" ||' "$HERE/sync-build.sh")|$(grep -c 'shop_copy_report' "$HERE/sync-build.sh")" "1|3"
exit $fail
