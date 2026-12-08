#!/usr/bin/env bash
# TEMPORARY: copies a mirror's saved shop Customizer settings onto its shop template's blocks after a sync (sourced by sync-build.sh).
#
# REMOVE THIS once every site that runs the shop (`sandybrown`, `eye-care-test`, `eye-care-clone-test` and `mamas-test` in
# plugins/sgs-blocks/scripts/deploy_common.py::TARGETS) has been deployed with the deploy's copy step and reported nothing to move,
# and the mirrors `local-sandybrown`, `local-eye-care` and `local-mamas` have reported nothing to move. Delete: this file,
# test-sync-shop-copy.sh, the `source` line, the `shop_copy_site` call and the `shop_copy_report` calls in sync-build.sh, the
# README.md sentence in the sync section, and the deploy step's four places (plugins/sgs-blocks/scripts/deploy_shop_migrate.py).
#
# A synced mirror runs the new code, which no longer reads the shop Customizer settings (theme mods named sgs_shop_*): without
# this copy its shop silently falls back to defaults and every clone comparison is skewed. The deploy does the same on a hosted
# site (deploy_shop_migrate.py); a mirror never goes through the deploy.
#
# shop_copy_site <site> <docroot>: does nothing when the synced plugin has no copy command or the site holds no sgs_shop_* theme
# mod (one line says so). Otherwise: a local database dump (<docroot>-before-shop-copy.sql, overwritten), `wp sgs shop-settings-migrate
# --dry-run`, then (nothing refused) the real copy as the mirror's first administrator, then the dry run again, which must report 0 to
# delete, 0 refused and 0 to write. A refusal or a leftover prints the restore command and returns 1; sync-build.sh records the site and
# carries on with the next, then exits non-zero.

SHOP_COPY_FAILED=()
SHOP_COPY_COMMAND_REL="wp-content/plugins/sgs-blocks/includes/class-sgs-shop-settings-migrate-command.php"

# The two plain reads (the theme mod count, the administrator's login) load no plugin or theme: another plugin may print its own line
# on any call (a cache plugin's "Purged all caches"), which would be read as the answer.
# Run wp as the site's own user (templates it writes keep the files' owner) or as root (the database dump and its restore).
shop_wp() { sudo -u www-data wp --path="$1" "${@:2}"; }
shop_wp_root() { wp --allow-root --path="$1" "${@:2}"; }

shop_copy_counts() {  # prints "<delete> <refused> <write>" from the command's count line, or nothing
  sed -n 's/.*\([0-9][0-9]*\) theme mod(s) to delete, \([0-9][0-9]*\) refused, \([0-9][0-9]*\) template(s) to write\..*/\1 \2 \3/p' | tail -n 1
}

shop_copy_loud() {  # site dir why
  local dump="$2-before-shop-copy.sql"
  {
    echo "!!!!!! SHOP SETTINGS COPY FAILED on $1: $3"
    echo "!!!!!! the mirror's shop falls back to default settings until this is fixed."
    echo "!!!!!! restore the database from before the copy:  wp --allow-root --path=$2 db import $dump"
    echo "!!!!!! then fix what is listed above and run:      sync-build.sh $1"
  } >&2
}

shop_copy_site() {
  local site="$1" dir="$2" count dump="$2-before-shop-copy.sql" admin out counts rc=0
  if [ ! -f "$dir/$SHOP_COPY_COMMAND_REL" ]; then
    echo "shop settings copy: $site: skipped (the synced plugin has no copy command)"
    return 0
  fi
  if ! count="$(shop_wp "$dir" eval --skip-plugins --skip-themes 'echo count( array_filter( array_keys( (array) get_theme_mods() ), static function ( $k ) { return 0 === strpos( (string) $k, "sgs_shop_" ); } ) );' 2>&1)" \
     || ! [[ "$count" =~ ^[0-9]+$ ]]; then
    shop_copy_loud "$site" "$dir" "could not read the saved shop settings: ${count:-no output}"
    return 1
  fi
  if [ "$count" -eq 0 ]; then
    echo "shop settings copy: $site: nothing to move"
    return 0
  fi
  echo "shop settings copy: $site holds $count shop theme mod(s)"
  if ! shop_wp_root "$dir" db export "$dump" --quiet; then
    shop_copy_loud "$site" "$dir" "the local database dump failed, so nothing was copied"
    return 1
  fi
  echo "shop settings copy: $site: database saved to $dump"
  admin="$(shop_wp "$dir" user list --skip-plugins --skip-themes --role=administrator --field=user_login 2>/dev/null | sed -n 1p)"
  if [ -z "$admin" ]; then
    shop_copy_loud "$site" "$dir" "no administrator login exists on this mirror, so the copy cannot run"
    return 1
  fi
  out="$(shop_wp "$dir" sgs shop-settings-migrate --dry-run 2>&1)" || rc=$?
  echo "$out"
  counts="$(printf '%s\n' "$out" | shop_copy_counts)"
  if [ -z "$counts" ]; then
    shop_copy_loud "$site" "$dir" "the dry run printed no count line (exit $rc)"
    return 1
  fi
  set -- $counts
  if [ "$2" -gt 0 ]; then
    shop_copy_loud "$site" "$dir" "$2 value(s) cannot be placed (listed above as REFUSED), so the copy was not run and nothing changed"
    return 1
  fi
  rc=0
  out="$(shop_wp "$dir" sgs shop-settings-migrate --user="$admin" 2>&1)" || rc=$?
  echo "$out"
  if [ "$rc" -ne 0 ]; then
    shop_copy_loud "$site" "$dir" "the copy exited $rc (listed above)"
    return 1
  fi
  rc=0
  out="$(shop_wp "$dir" sgs shop-settings-migrate --dry-run 2>&1)" || rc=$?
  echo "$out"
  counts="$(printf '%s\n' "$out" | shop_copy_counts)"
  if [ "$counts" != "0 0 0" ]; then
    shop_copy_loud "$site" "$dir" "after the copy the dry run still finds work (${counts:-no count line})"
    return 1
  fi
  echo "shop settings copy: $site: copied, and a second dry run finds nothing left to move"
}

# Prints the sites whose copy failed; returns 1 when there are any (the sync's exit status).
shop_copy_report() {
  [ "${#SHOP_COPY_FAILED[@]}" -eq 0 ] && return 0
  echo "!!!!!! shop settings copy failed on: ${SHOP_COPY_FAILED[*]}" >&2
  return 1
}
