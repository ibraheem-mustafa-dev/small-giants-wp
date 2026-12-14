"""TEMPORARY deploy step: a site's shop Customizer settings are copied onto its shop template's blocks by the deploy itself.

REMOVE THIS STEP once every site that runs the SGS shop (`sandybrown`, `eye-care-test`, `eye-care-clone-test` and `mamas-test`
in `deploy_common.TARGETS`; `sgs-test`, `mic-test` and `indus-test` run no shop) has been deployed with it and reported nothing to
move, and the mirrors `local-sandybrown`, `local-eye-care` and `local-mamas` have synced with the same copy (`sync-shop-copy.sh`)
and reported nothing to move. To remove it, delete all five: (1) this module, (2) its self-test case (the
`deploy_shop_migrate.self_test()` call and its `import` in `deploy_selftest.py`, and the numbered line 30 it prints), (3) its calls
and import in `build-deploy.py::main`, (4) the `shop-settings-precheck` / `shop-settings-copy` sentence and the table row in
`.claude/deploy-architecture.md`, (5) the mirror sync's copy: `scripts/local-wp/sync-shop-copy.sh`, `test-sync-shop-copy.sh`, the
`source` line, the `shop_copy_site` call and the `shop_copy_report` calls in `sync-build.sh`, and the sentence in its README section.

Shop plan Task 3 deleted every theme reader of the shop Customizer settings (`sgs_shop_*` theme mods) and added
`wp sgs shop-settings-migrate [--dry-run]`, which copies a site's saved theme mods onto its shop template's blocks and deletes
them. A site that receives the new code without the copy falls back to default shop settings, so the deploy runs the copy on each
site's first deploy with the new code, and does nothing on a site with nothing left to move.

The step applies only when the build being deployed holds `includes/class-sgs-shop-settings-migrate-command.php`; any other
build logs one line and does nothing. Two stages:

1. `step_shop_migrate_precheck` (before the upload, beside the other guards). It reads the target's `sgs_shop_*` theme mods
   (read-only). None: "nothing to move", and the post-upload stage is skipped. Some: it sends a small bundle to a folder in the
   server's home, outside the site (the copy's planner `migrate.php`, `settings.json`, the payload's theme templates and a check
   script), runs the planner read-only with the site's own mods and aborts the deploy, nothing uploaded, when it refuses any value;
   the folder is deleted afterwards, success or failure. On a `live` target it then takes a database backup
   (`scripts/local-wp/backup-remote-db.sh <target> shop-settings-copy`) and aborts if that fails. Any read error aborts too.
   With mods waiting it refuses a plugin-only deploy (the copy deletes them while the site's current theme may still read
   them) and a theme-only deploy to a site whose plugin lacks the command.
2. `step_shop_migrate_copy` (after the files land, before the cache purge): `wp sgs shop-settings-migrate --dry-run`, parse its
   count line, then (nothing refused) the real copy with `--user=Claude`, then a second dry run that must report 0 to delete,
   0 refused and 0 to write. Anything else ends the deploy non-zero with `[DEPLOYED-NEEDS-SHOP-COPY]`: the code is live.

The pre-upload planner run catches every refusal the copy would make: a value the planner refuses (`sgs_shop_migrate_plan`)
and one that depends on the templates (no block of that name in a shop template, no filter block for the switch), which
`SGS\\Blocks\\sgs_shop_migrate_run_templates( $table, $copy, $plan, $templates )` in migrate.php makes for the command too.
The check passes it the site's saved copy of each shop template, else the payload's file (a list of
`array( 'slug' => string, 'content' => string )`). The check still asks `function_exists` first, so a payload whose migrate.php
predates that function checks values only and leaves the template refusals to the post-upload dry run.
"""
from __future__ import annotations

import contextlib
import json
import re
import shlex
import subprocess
import tarfile
import tempfile
from pathlib import Path

from deploy_common import RUN_ID, TARGETS, REPO_ROOT, PLUGIN_DIR, err, log, posix_bash, ssh_base_cmd
from deploy_scratch import scratch_dir

COMMAND_FILE = PLUGIN_DIR / "includes" / "class-sgs-shop-settings-migrate-command.php"
SHOP_SETTINGS_DIR = PLUGIN_DIR / "includes" / "woocommerce" / "shop-settings"
THEME_TEMPLATES_DIR = REPO_ROOT / "theme" / "sgs-theme" / "templates"
SERVER_COMMAND_REL = "plugins/sgs-blocks/includes/class-sgs-shop-settings-migrate-command.php"
ADMIN_USER = "Claude"
MODS_MARKER = "SGS_SHOP_MODS "
SERVER_CMD_MARKER = "SGS_SHOP_SERVER_CMD "
CHECK_MARKER = "SGS_SHOP_PRECHECK "
COUNT_RE = re.compile(r"(\d+) theme mod\(s\) to delete, (\d+) refused, (\d+) template\(s\) to write\.")
BACKUP_LABEL = "shop-settings-copy"
# Return codes of step_shop_migrate_copy (every non-zero one ends the deploy with [DEPLOYED-NEEDS-SHOP-COPY]).
COPY_OK, COPY_UNREADABLE, COPY_REFUSED, COPY_NOT_CLEAN, COPY_STALE = 0, 1, 2, 3, 4

_READ_PHP = (
    '$m = get_theme_mods(); $k = array_values( array_filter( array_keys( is_array( $m ) ? $m : array() ), '
    'static function ( $k ) { return 0 === strpos( (string) $k, "sgs_shop_" ); } ) ); '
    'echo "\\n' + MODS_MARKER + '" . wp_json_encode( $k ) . "\\n";'
)

# Runs on the target under `wp eval-file --skip-plugins --skip-themes` from the bundle folder; reads, never writes.
CHECK_PHP = r"""<?php
// The shop settings copy's planner run read-only on this site's own theme mods, before the deploy uploads anything.
$sgs_table = json_decode( (string) file_get_contents( __DIR__ . '/settings.json' ), true );
if ( ! is_array( $sgs_table ) || ! is_array( $sgs_table['copy'] ?? null ) ) {
	fwrite( STDERR, "settings.json in the bundle is unreadable or has no copy section\n" );
	exit( 1 );
}
require_once __DIR__ . '/migrate.php';
$sgs_mods = get_theme_mods();
$sgs_mods = is_array( $sgs_mods ) ? $sgs_mods : array();
$sgs_plan = \SGS\Blocks\sgs_shop_migrate_plan( $sgs_table, $sgs_mods );
$sgs_refused = $sgs_plan['refused'];
$sgs_templates_checked = false;
if ( function_exists( '\SGS\Blocks\sgs_shop_migrate_run_templates' ) ) {
	$sgs_templates = array();
	$sgs_saved = get_posts( array( 'post_type' => 'wp_template', 'post_status' => 'publish', 'numberposts' => -1, 'tax_query' => array( array( 'taxonomy' => 'wp_theme', 'field' => 'name', 'terms' => get_stylesheet() ) ) ) );
	foreach ( $sgs_saved as $sgs_post ) {
		if ( \SGS\Blocks\sgs_shop_migrate_is_shop_template( (string) $sgs_post->post_name, $sgs_table['copy'] ) ) {
			$sgs_templates[ $sgs_post->post_name ] = array( 'slug' => (string) $sgs_post->post_name, 'content' => (string) $sgs_post->post_content );
		}
	}
	$sgs_files = glob( __DIR__ . '/templates/*.html' );
	if ( ! $sgs_files ) {
		$sgs_files = glob( get_stylesheet_directory() . '/templates/*.html' );
	}
	foreach ( (array) $sgs_files as $sgs_file ) {
		$sgs_slug = basename( $sgs_file, '.html' );
		if ( ! isset( $sgs_templates[ $sgs_slug ] ) && \SGS\Blocks\sgs_shop_migrate_is_shop_template( $sgs_slug, $sgs_table['copy'] ) ) {
			$sgs_templates[ $sgs_slug ] = array( 'slug' => $sgs_slug, 'content' => (string) file_get_contents( $sgs_file ) );
		}
	}
	$sgs_result = \SGS\Blocks\sgs_shop_migrate_run_templates( $sgs_table, $sgs_table['copy'], $sgs_plan, array_values( $sgs_templates ) );
	$sgs_refused = $sgs_result['refused'];
	$sgs_templates_checked = true;
}
echo "\n__MARKER__" . wp_json_encode( array( 'refused' => (object) $sgs_refused, 'templates_checked' => $sgs_templates_checked ) ) . "\n";
""".replace("__MARKER__", CHECK_MARKER)


def build_ships_command() -> bool:
    """True when the build being deployed holds the copy command (the local tree, as the cart guard reads block.json)."""
    return COMMAND_FILE.is_file()


def wp_root_of(wp_content: str) -> str:
    return wp_content.rsplit("/wp-content", 1)[0]


def bundle_dir_name(run_id: str) -> str:
    return f"sgs-shop-precheck-{run_id}"


def build_bundle(dest: Path, deploy_theme: bool, shop_dir: Path | None = None, templates_dir: Path | None = None) -> Path:
    """The tarball sent to the server: `check.php`, the planner, the settings table and (a theme deploy) the payload's templates."""
    shop_dir = shop_dir or SHOP_SETTINGS_DIR
    templates_dir = templates_dir or THEME_TEMPLATES_DIR
    with tarfile.open(dest, "w:gz") as tar:
        for name in ("migrate.php", "settings.json"):
            tar.add(shop_dir / name, arcname=name)
        if deploy_theme and templates_dir.is_dir():
            for f in sorted(templates_dir.glob("*.html")):
                tar.add(f, arcname=f"templates/{f.name}")
        check = Path(dest).with_suffix(".check.php")
        check.write_text(CHECK_PHP, encoding="utf-8")
        try:
            tar.add(check, arcname="check.php")
        finally:
            check.unlink(missing_ok=True)
    return dest


def _ssh_runner(use_alias: bool):
    def run(command: str, timeout: int = 240) -> tuple[int, str]:
        try:
            out = subprocess.run(ssh_base_cmd(use_alias) + [command], capture_output=True, text=True, encoding="utf-8",
                                 errors="replace", timeout=timeout)
        except subprocess.TimeoutExpired:
            return 124, f"no answer within {timeout}s"
        return out.returncode, (out.stdout or "") + (("\n" + out.stderr) if out.stderr else "")
    return run


def read_command(wp_root: str, wp_content: str) -> str:
    return (f"cd {shlex.quote(wp_root)} && wp eval --skip-plugins --skip-themes {shlex.quote(_READ_PHP)} && "
            f"echo \"{SERVER_CMD_MARKER}$(test -f {shlex.quote(wp_content + '/' + SERVER_COMMAND_REL)} && echo 1 || echo 0)\"")


def parse_marker(raw: str, marker: str):
    for line in raw.splitlines():
        if line.startswith(marker):
            return json.loads(line[len(marker):])
    raise ValueError(f"no {marker.strip()} line in the output")


def default_upload(use_alias: bool, local: Path, remote: str) -> int:
    from deploy_ship import upload_resumable  # the deploy's own resumable upload
    # sftp's batch parser reads a backslash as an escape, so a Windows scratch path goes in with forward slashes.
    return upload_resumable(use_alias, Path(local).as_posix(), remote, False)


def default_backup(target_key: str) -> int:
    bash = posix_bash()
    if not bash:
        err("[shop-settings-precheck] no Git Bash found to run the backup script")
        return 1
    return subprocess.run([bash, "scripts/local-wp/backup-remote-db.sh", target_key, BACKUP_LABEL], cwd=str(REPO_ROOT),
                          check=False, timeout=900).returncode


def step_shop_migrate_precheck(dry_run: bool, use_alias: bool, target_key: str, target: dict, deploy_theme: bool, deploy_blocks: bool,
                               *, ssh=None, upload=None, backup=None, has_command=None, run_id: str | None = None,
                               make_bundle=None) -> tuple[int, bool]:
    """Before the upload. Returns (0 to continue or 1 to abort, whether the post-upload copy has work to do).

    The keyword arguments are test seams; the real ones use ssh, the deploy's resumable upload, the backup script and the tree."""
    shipped = build_ships_command() if has_command is None else has_command
    if not shipped:
        log("[shop-settings-precheck] SKIPPED: this build does not ship the shop settings copy command")
        return 0, False
    wp_content = target["wp_content"]
    wp_root = wp_root_of(wp_content)
    run_id = run_id or RUN_ID
    folder = bundle_dir_name(run_id)
    if dry_run:
        log(f"[shop-settings-precheck] SKIPPED (--dry-run); would read {target_key}'s sgs_shop_* theme mods, check the copy planner "
            f"on a bundle in ~/{folder} (deleted afterwards)" + (f" and run scripts/local-wp/backup-remote-db.sh {target_key} {BACKUP_LABEL}"
                                                                if target.get("kind") == "live" else ""))
        return 0, False
    ssh = ssh or _ssh_runner(use_alias)
    log(f"[shop-settings-precheck] reading {target_key}'s shop theme mods (read-only)")
    try:
        rc, raw = ssh(read_command(wp_root, wp_content), 120)
        if rc != 0:
            raise RuntimeError(f"the read failed (exit {rc}): {raw.strip()[:300]}")
        mods = parse_marker(raw, MODS_MARKER)
        on_server = parse_marker(raw, SERVER_CMD_MARKER)
        if not isinstance(mods, list):
            raise ValueError("the theme mod list is not a list")
    except (RuntimeError, ValueError, OSError, subprocess.SubprocessError) as e:
        err(f"[shop-settings-precheck] {target_key}: cannot read the shop theme mods: {e}")
        err("fail-closed on purpose: a deploy that cannot tell whether shop settings are waiting could drop them")
        return 1, False
    if not mods:
        log(f"[shop-settings-precheck] {target_key}: nothing to move (no sgs_shop_* theme mods); the copy step will not run")
        return 0, False
    log(f"[shop-settings-precheck] {target_key} holds {len(mods)} shop theme mod(s) to move")
    if not deploy_blocks and int(on_server) != 1:
        err(f"[shop-settings-precheck] REFUSED: {target_key} holds shop settings to copy, this deploy ships the theme only and the "
            "site's plugin has no copy command yet. Deploy the plugin with the theme (drop --theme-only).")
        return 1, False
    if not deploy_theme:
        # The copy deletes the theme mods it moves, and a theme from before the copy still reads them: a plugin-only deploy
        # would leave the site's current theme drawing default shop settings until the theme arrives.
        err(f"[shop-settings-precheck] REFUSED: {target_key} holds shop settings to copy and this deploy ships the plugin only; "
            "the copy deletes them while the site's current theme may still read them. Deploy the theme with the plugin "
            "(drop --blocks-only).")
        return 1, False

    refused: dict = {}
    try:
        refused = _planner_check(use_alias, wp_root, folder, deploy_theme, ssh, upload, make_bundle)
    except (RuntimeError, ValueError, OSError, subprocess.SubprocessError) as e:
        err(f"[shop-settings-precheck] {target_key}: the planner check could not run: {e}")
        err("fail-closed on purpose: unchecked shop settings could be left uncopied")
        return 1, False
    if refused:
        err(f"[shop-settings-precheck] REFUSED: {target_key} holds shop theme mods the copy cannot place; nothing was uploaded:")
        for ident, why in refused.items():
            err(f"  {ident}: {why}")
        err("fix these on the site (in the Customizer's saved values, or by deleting the theme mod) and run the deploy again")
        return 1, False
    log(f"[shop-settings-precheck] {target_key}: the planner refuses nothing")
    if target.get("kind") == "live":
        log(f"[shop-settings-precheck] live target: database backup first ({BACKUP_LABEL})")
        rc = (backup or default_backup)(target_key)
        if rc != 0:
            err(f"[shop-settings-precheck] the database backup of {target_key} failed (exit {rc}); aborting, nothing was uploaded")
            return 1, False
    return 0, True


def _planner_check(use_alias, wp_root, folder, deploy_theme, ssh, upload, make_bundle) -> dict:
    """Send the bundle, run the planner on the server, read its refusals. The server folder is deleted in every case."""
    upload = upload or (lambda local, remote: default_upload(use_alias, local, remote))
    tgz = f"{folder}.tgz"
    try:
        with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-shop-precheck-") as td:
            local = Path(td) / tgz
            (make_bundle or build_bundle)(local, deploy_theme)
            if upload(local, tgz) != 0:
                raise RuntimeError("the bundle did not upload")
        cmd = (f"mkdir -p {shlex.quote(folder)} && tar -xzf {shlex.quote(tgz)} -C {shlex.quote(folder)} && "
               f"cd {shlex.quote(wp_root)} && wp eval-file \"$HOME/\"{shlex.quote(folder + '/check.php')} --skip-plugins --skip-themes")
        rc, raw = ssh(cmd, 180)
        if rc != 0:
            raise RuntimeError(f"the check exited {rc}: {raw.strip()[:300]}")
        data = parse_marker(raw, CHECK_MARKER)
        refused = data["refused"]
        if not isinstance(refused, dict):
            raise ValueError("the refusals are not a map")
        return refused
    finally:
        rc, out = ssh(f"rm -rf {shlex.quote(folder)} {shlex.quote(tgz)}", 60)
        if rc != 0:
            err(f"[shop-settings-precheck] could not delete ~/{folder} on the server ({out.strip()[:120]}); delete it by hand: rm -rf ~/{folder} ~/{tgz}")


def _wp_command(wp_root: str, args: str) -> str:
    return f"cd {shlex.quote(wp_root)} && wp sgs shop-settings-migrate {args} 2>&1"


def parse_counts(raw: str) -> tuple[int, int, int]:
    found = COUNT_RE.findall(raw)
    if not found:
        raise ValueError("no `N theme mod(s) to delete, M refused, K template(s) to write.` line in the output")
    return tuple(int(n) for n in found[-1])  # type: ignore[return-value]


def step_shop_migrate_copy(dry_run: bool, use_alias: bool, target_key: str, wp_content: str, has_work: bool, *, ssh=None) -> int:
    """After the files land. 0 when nothing was to move or the copy completed clean; else a COPY_* code (the code is live)."""
    if not has_work and not dry_run:
        return COPY_OK
    wp_root = wp_root_of(wp_content)
    dry_cmd = _wp_command(wp_root, "--dry-run")
    real_cmd = _wp_command(wp_root, f"--user={ADMIN_USER}")
    if dry_run:
        log(f"[shop-settings-copy] SKIPPED (--dry-run); on {target_key}, if the pre-upload check found shop theme mods, would run:")
        for c in (dry_cmd, real_cmd, dry_cmd):
            log(f"  $ {c}")
        return COPY_OK
    ssh = ssh or _ssh_runner(use_alias)
    log(f"[shop-settings-copy] {target_key}: dry run of wp sgs shop-settings-migrate")
    try:
        rc, raw = ssh(dry_cmd, 300)
        counts = parse_counts(raw)
    except ValueError as e:
        err(f"[shop-settings-copy] {target_key}: {e}")
        return COPY_UNREADABLE
    _delete, refused, _write = counts
    if refused > 0:
        err(f"[shop-settings-copy] {refused} value(s) cannot be placed, so the copy was NOT run:")
        for line in raw.splitlines():
            if "REFUSED" in line:
                err(f"  {line.strip()}")
        return COPY_REFUSED
    log(f"[shop-settings-copy] {target_key}: {counts[0]} theme mod(s) to delete, {counts[2]} template(s) to write; running the copy as {ADMIN_USER}")
    rc, out = ssh(real_cmd, 600)
    if rc != 0:
        err(f"[shop-settings-copy] the copy exited {rc}:")
        err(out.strip()[:1500])
        return COPY_NOT_CLEAN
    try:
        rc, raw2 = ssh(dry_cmd, 300)
        again = parse_counts(raw2)
    except ValueError as e:
        err(f"[shop-settings-copy] {target_key}: the check dry run after the copy: {e}")
        return COPY_NOT_CLEAN
    if again != (0, 0, 0):
        err(f"[shop-settings-copy] after the copy the dry run still finds work (to delete {again[0]}, refused {again[1]}, to write {again[2]}):")
        err(raw2.strip()[:1500])
        return COPY_NOT_CLEAN
    log(f"[shop-settings-copy] {target_key}: copied, and a second dry run finds nothing left to move")
    return COPY_OK


def needs_copy_message(target_key: str, wp_content: str, code: int) -> list[str]:
    """The lines printed under [DEPLOYED-NEEDS-SHOP-COPY]: the code IS live, what to run by hand."""
    root = wp_root_of(wp_content)
    why = {COPY_UNREADABLE: "the copy's dry run gave no readable answer", COPY_REFUSED: "the copy refuses some values and was not run",
           COPY_NOT_CLEAN: "the copy did not finish clean",
           COPY_STALE: "the live tree is not this deploy's payload, so the copy was not run against it"}.get(code, "the copy did not complete")
    return [f"[DEPLOYED-NEEDS-SHOP-COPY] the new code IS live on {target_key} but {why}, so its shop pages show default shop settings until it is run.",
            "[DEPLOYED-NEEDS-SHOP-COPY] do NOT re-run the deploy. Fix what is listed above, then run by hand:",
            f"[DEPLOYED-NEEDS-SHOP-COPY]   ssh hd \"cd {root} && wp sgs shop-settings-migrate --dry-run\"",
            f"[DEPLOYED-NEEDS-SHOP-COPY]   ssh hd \"cd {root} && wp sgs shop-settings-migrate --user={ADMIN_USER}\"",
            "[DEPLOYED-NEEDS-SHOP-COPY] and run the dry run again: it must end `0 theme mod(s) to delete, 0 refused, 0 template(s) to write.`"]


# ---------------------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------------------
_FAKE_MIGRATE = r"""<?php
namespace SGS\Blocks;
function sgs_shop_migrate_plan( array $table, array $mods ): array {
	$refused = array();
	foreach ( $mods as $id => $value ) {
		if ( 'bad' === $value ) {
			$refused[ $id ] = 'a value the copy cannot place';
		}
	}
	return array( 'refused' => $refused, 'writes' => array() );
}
function sgs_shop_migrate_is_shop_template( string $slug, array $copy ): bool {
	return 'archive-product' === $slug;
}
"""
_FAKE_RUN_TEMPLATES = r"""
function sgs_shop_migrate_run_templates( array $table, array $copy, array $plan, array $templates ): array {
	$refused = $plan['refused'];
	foreach ( $templates as $t ) {
		if ( false === strpos( $t['content'], 'wp:sgs/button' ) ) {
			$refused['sgs_shop_filter_button_x'] = 'no sgs/button block in ' . $t['slug'];
		}
	}
	return array( 'refused' => $refused );
}
"""
_WP_STUBS = r"""<?php
define( 'ABSPATH', __DIR__ . '/' );
function get_theme_mods() { global $argv; return json_decode( getenv( 'FAKE_MODS' ) ?: '{}', true ); }
function wp_json_encode( $v ) { return json_encode( $v ); }
function get_posts( $a ) { return array(); }
function get_stylesheet() { return 'sgs-theme'; }
function get_stylesheet_directory() { return __DIR__ . '/nonexistent'; }
// The template run parses each template; with no saved values nothing is written, so an empty parse is enough here.
function parse_blocks( $c ) { return array(); }
function serialize_blocks( $b ) { return ''; }
require $argv[1];
"""


class _Remote:
    """A stubbed server: records every command, answers reads, planner checks, dry runs and the copy."""

    def __init__(self, mods=("sgs_shop_a",), server_cmd=1, refused=None, counts=((1, 0, 1), (0, 0, 0)), check_rc=0, read_out=None,
                 copy_rc=0, check_out=None):
        self.calls: list[str] = []
        self.mods, self.server_cmd, self.refused, self.counts = list(mods), server_cmd, refused or {}, list(counts)
        self.check_rc, self.read_out, self.copy_rc, self.check_out = check_rc, read_out, copy_rc, check_out

    def __call__(self, command: str, timeout: int = 0):
        self.calls.append(command)
        if "get_theme_mods" in command:
            return 0, self.read_out if self.read_out is not None else f"x\n{MODS_MARKER}{json.dumps(self.mods)}\n{SERVER_CMD_MARKER}{self.server_cmd}\n"
        if "check.php" in command:
            out = self.check_out if self.check_out is not None else f"{CHECK_MARKER}{json.dumps({'refused': self.refused, 'templates_checked': False})}\n"
            return self.check_rc, out
        if command.startswith("rm -rf"):
            return 0, ""
        if "--dry-run" in command:
            c = self.counts.pop(0) if self.counts else (0, 0, 0)
            refused_lines = "".join(f"Warning: REFUSED {i}: {w}; the theme mod is kept.\n" for i, w in self.refused.items())
            return 0, f"Shop settings copy (dry run):\n{refused_lines}{c[0]} theme mod(s) to delete, {len(self.refused) if self.refused else c[1]} refused, {c[2]} template(s) to write.\n"
        if "shop-settings-migrate" in command:
            return self.copy_rc, "Success: Moved 1 theme mod(s); 1 template(s) written.\n"
        return 1, "unexpected command"

    def had(self, fragment: str) -> bool:
        return any(fragment in c for c in self.calls)


def self_test() -> list[str]:
    """Skips, the refusal before upload, the backup order, the bundle clean-up and every post-upload outcome. No network."""
    failures: list[str] = []
    live = {"kind": "live", "wp_content": "domains/x/public_html/wp-content"}
    test = {"kind": "test", "wp_content": "domains/x/public_html/wp-content"}
    ups: list = []

    def pre(remote, target=test, theme=True, blocks=True, backup_rc=0, upload_rc=0, has_command=True, backups=None):
        backups = backups if backups is not None else []
        buf = __import__("io").StringIO()
        with contextlib.redirect_stderr(buf):
            res = step_shop_migrate_precheck(
                False, False, "t", target, theme, blocks, ssh=remote,
                upload=lambda local, remote_path: (ups.append(remote_path), upload_rc)[1],
                backup=lambda key: (backups.append(key), backup_rc)[1], has_command=has_command, run_id="7",
                make_bundle=lambda dest, theme_flag: Path(dest).write_bytes(b"x"))
        return res, buf.getvalue()

    r = _Remote()
    if pre(r, has_command=False)[0] != (0, False) or r.calls:
        failures.append("shop migrate: a build without the copy command did not skip without touching the server")
    r = _Remote(mods=[])
    (rc, work), _ = pre(r)
    if (rc, work) != (0, False) or r.had("check.php") or r.had("rm -rf"):
        failures.append("shop migrate: a site with no shop theme mods did not skip (nothing may be sent or deleted)")
    b: list = []
    r = _Remote()
    (rc, work), _ = pre(r, target=live, backups=b)
    if (rc, work) != (0, True) or b != ["t"]:
        failures.append("shop migrate NEGATIVE CONTROL: a live target with mods did not take the backup before continuing")
    b = []
    r = _Remote()
    (rc, work), _ = pre(r, target=test, backups=b)
    if (rc, work) != (0, True) or b:
        failures.append("shop migrate: a test target took a backup or did not continue")
    b = []
    (rc, _w), _ = pre(_Remote(), target=live, backups=b, backup_rc=1)
    if rc != 1 or b != ["t"]:
        failures.append("shop migrate NEGATIVE CONTROL: a failed backup on a live target did not abort the deploy")
    b = []
    r = _Remote(refused={"sgs_shop_bad": "cannot place"})
    (rc, _w), msg = pre(r, target=live, backups=b)
    if rc != 1 or "sgs_shop_bad" not in msg or "cannot place" not in msg or "nothing was uploaded" not in msg:
        failures.append("shop migrate NEGATIVE CONTROL: a refusal found before the upload did not abort with the id and reason")
    if b:
        failures.append("shop migrate: a refused deploy took a backup it did not need")
    if not r.had("rm -rf sgs-shop-precheck-7"):
        failures.append("shop migrate: the bundle folder was not deleted after a refusal")
    r = _Remote()
    pre(r)
    if not r.had("rm -rf sgs-shop-precheck-7") or not r.had("check.php"):
        failures.append("shop migrate: the bundle folder was not deleted after a clean check")
    r = _Remote(check_rc=1)
    (rc, _w), _ = pre(r)
    if rc != 1 or not r.had("rm -rf sgs-shop-precheck-7"):
        failures.append("shop migrate: a failing check did not abort or did not delete the bundle folder")
    r = _Remote()
    (rc, _w), _ = pre(r, upload_rc=1)
    if rc != 1 or not r.had("rm -rf sgs-shop-precheck-7"):
        failures.append("shop migrate: a failed bundle upload did not abort or did not delete the folder")
    (rc, _w), _ = pre(_Remote(check_out="no marker here\n"))
    if rc != 1:
        failures.append("shop migrate: a check with no result line did not fail closed")
    (rc, _w), _ = pre(_Remote(read_out="Warning: nothing useful\n"))
    if rc != 1:
        failures.append("shop migrate: an unreadable theme mod list did not fail closed")
    (rc, _w), _ = pre(_Remote(server_cmd=0), blocks=False)
    if rc != 1:
        failures.append("shop migrate: a theme-only deploy to a site whose plugin lacks the command with mods waiting was not refused")
    (rc, _w), _ = pre(_Remote(server_cmd=1), blocks=False)
    if rc != 0:
        failures.append("shop migrate: a theme-only deploy to a site whose plugin has the command was refused")
    r = _Remote()
    (rc, _w), msg = pre(r, theme=False)
    if rc != 1 or "--blocks-only" not in msg or r.had("check.php"):
        failures.append("shop migrate NEGATIVE CONTROL: a plugin-only deploy with shop theme mods waiting was not refused before the check")
    (rc, _w), _ = pre(_Remote(mods=[]), theme=False)
    if rc != 0:
        failures.append("shop migrate: a plugin-only deploy to a site with nothing to move was refused")
    r = _Remote()
    if step_shop_migrate_precheck(True, False, "t", live, True, True, ssh=r, has_command=True) != (0, False) or r.calls:
        failures.append("shop migrate: a --dry-run deploy touched the server in the pre-upload step")

    def post(remote, work=True):
        buf = __import__("io").StringIO()
        with contextlib.redirect_stderr(buf):
            code = step_shop_migrate_copy(False, False, "t", "domains/x/public_html/wp-content", work, ssh=remote)
        return code, buf.getvalue()

    r = _Remote()
    code, _m = post(r, work=False)
    if code != COPY_OK or r.calls:
        failures.append("shop migrate: nothing to move still ran commands after the upload")
    r = _Remote()
    code, _m = post(r)
    real = [c for c in r.calls if "--user=Claude" in c]
    if code != COPY_OK or len(real) != 1 or len([c for c in r.calls if "--dry-run" in c]) != 2:
        failures.append("shop migrate: a clean copy was not dry run, copied once as Claude and dry run again")
    r = _Remote(refused={"sgs_shop_bad": "x"})
    code, msg = post(r)
    if code != COPY_REFUSED or r.had("--user=Claude") or "sgs_shop_bad" not in msg:
        failures.append("shop migrate NEGATIVE CONTROL: a refusal after the upload did not stop before the real copy, naming the id")
    r = _Remote(counts=((1, 0, 1), (1, 0, 0)))
    code, _m = post(r)
    if code != COPY_NOT_CLEAN:
        failures.append("shop migrate NEGATIVE CONTROL: a second dry run that still finds work did not fail")
    r = _Remote(counts=((1, 0, 1), (0, 0, 1)))
    if post(r)[0] != COPY_NOT_CLEAN:
        failures.append("shop migrate: a second dry run that still has a template to write did not fail")
    code, _m = post(_Remote(copy_rc=1))
    if code != COPY_NOT_CLEAN:
        failures.append("shop migrate: a copy that exited non-zero did not fail the deploy")
    r = _Remote()
    r.__class__ = type("NoCount", (_Remote,), {"__call__": lambda self, c, t=0: (0, "Success: Dry run: nothing was written.\n") if "--dry-run" in c else (0, "")})
    if post(r)[0] != COPY_UNREADABLE:
        failures.append("shop migrate NEGATIVE CONTROL: a dry run with no count line was not treated as unreadable")
    r = _Remote()
    if step_shop_migrate_copy(True, False, "t", "domains/x/public_html/wp-content", True, ssh=r) != COPY_OK or r.calls:
        failures.append("shop migrate: a --dry-run deploy ran the copy")
    if "--user=Claude" not in "\n".join(needs_copy_message("t", "domains/x/public_html/wp-content", COPY_REFUSED)):
        failures.append("shop migrate: the hand-run message does not name the real copy command")
    failures.extend(_php_self_test())
    return failures


def _php_self_test() -> list[str]:
    """The check script run by a real PHP against a fake planner: it prints a refusal, and with the templates function present uses it."""
    php = __import__("shutil").which("php")
    if not php:
        log("[shop-settings-precheck] self-test: php not found, the check script was not run")
        return []
    failures: list[str] = []
    with tempfile.TemporaryDirectory(dir=scratch_dir(), prefix="sgs-shop-php-") as td:
        d = Path(td)
        (d / "settings.json").write_text(json.dumps({"copy": {"templates": ["archive-product"]}, "settings": []}), encoding="utf-8")
        (d / "check.php").write_text(CHECK_PHP, encoding="utf-8")
        (d / "stubs.php").write_text(_WP_STUBS, encoding="utf-8")
        (d / "templates").mkdir()
        (d / "templates" / "archive-product.html").write_text("<!-- wp:woocommerce/product-collection /-->", encoding="utf-8")

        def run(mods: dict, with_templates: bool):
            (d / "migrate.php").write_text(_FAKE_MIGRATE + (_FAKE_RUN_TEMPLATES if with_templates else ""), encoding="utf-8")
            import os
            env = dict(os.environ, FAKE_MODS=json.dumps(mods))
            out = subprocess.run([php, str(d / "stubs.php"), str(d / "check.php")], capture_output=True, text=True, env=env, timeout=60)
            return out.returncode, out.stdout + out.stderr

        rc, out = run({"sgs_shop_a": "ok"}, False)
        try:
            clean = parse_marker(out, CHECK_MARKER)
        except ValueError:
            return [f"shop migrate: the check script printed no result line: {out.strip()[:200]}"]
        if rc != 0 or clean["refused"] != {} or clean["templates_checked"] is not False:
            failures.append(f"shop migrate: the check script did not report a clean site as clean: {out.strip()[:200]}")
        rc, out = run({"sgs_shop_a": "bad"}, False)
        data = parse_marker(out, CHECK_MARKER)
        if data["refused"] != {"sgs_shop_a": "a value the copy cannot place"}:
            failures.append(f"shop migrate NEGATIVE CONTROL: the check script did not report the planner's refusal: {out.strip()[:200]}")
        rc, out = run({"sgs_shop_a": "ok"}, True)
        data = parse_marker(out, CHECK_MARKER)
        if data["templates_checked"] is not True or "sgs_shop_filter_button_x" not in data["refused"]:
            failures.append(f"shop migrate NEGATIVE CONTROL: with the templates function present the check did not use the bundled template: {out.strip()[:200]}")
        real = SHOP_SETTINGS_DIR / "migrate.php"
        if real.is_file() and (SHOP_SETTINGS_DIR / "settings.json").is_file():
            # The tree being deployed holds the real planner: it loads under the bundle's folder layout and finds nothing to refuse on a site with no mods.
            (d / "migrate.php").write_text(real.read_text(encoding="utf-8"), encoding="utf-8")
            (d / "settings.json").write_text((SHOP_SETTINGS_DIR / "settings.json").read_text(encoding="utf-8"), encoding="utf-8")
            import os
            out = subprocess.run([php, str(d / "stubs.php"), str(d / "check.php")], capture_output=True, text=True,
                                 env=dict(os.environ, FAKE_MODS="{}"), timeout=60)
            try:
                if parse_marker(out.stdout, CHECK_MARKER)["refused"] != {}:
                    failures.append("shop migrate: the real planner refused a site with no shop theme mods")
            except ValueError:
                failures.append(f"shop migrate: the check script did not run against the real planner: {(out.stdout + out.stderr).strip()[:200]}")
    return failures
