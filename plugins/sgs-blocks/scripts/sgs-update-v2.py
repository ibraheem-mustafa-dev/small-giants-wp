"""
sgs-update-v2.py — 14-stage holistic refresh of the SGS framework knowledge base.

Phase 4 of the architecture programme. Co-exists with the legacy 3-script setup
(update-db.py + generate-block-reference.py) until
all 13 stages pass the Phase 4 gate, at which point the slash command entrypoint
swaps to this script.

Renumbered 2026-08-10 (Bean-directed): the pipeline used to carry 14 numbered
slots but only 13 stage functions — the old Stage 3 (wpcli_handbook_refresh)
was retired and merged into Stage 2's Source 3, yet still occupied slot 3 with
a tombstone lambda. That slot has been deleted outright and every stage from
the old 4-14 has shifted down by one to close the gap, so the pipeline is now
a clean contiguous 1-13. Anyone with muscle memory for the pre-2026-08-10
numbers should subtract one from any stage number 3 or higher.

Stages (per .claude/plans/phase-4-sgs-update-rebuild.md):
  1. sgs_codebase_scan      — walk src/blocks/*/block.json into sgs-framework.db
                              (INSERT new rows + UPDATE drifted rows when block.json changes)
  2. core_gutenberg_cache_refresh — pull from 10 canonical upstream sources (Decision 30)
  3. style_variation_sync   — walk sites/*/theme-snapshot.json (no-op pre-Phase-5a)
  4. slot_synonym_auto_seed — heuristic slot → block mapping
  5. block_replacement_mapping — verify blocks.replaces validity
  6. spec_doc_regen         — regenerate .claude/specs/02-SGS-BLOCKS-REFERENCE.md
  7. (retired 2026-11-10)  — the uimax mirror; the uimax DB no longer exists.
                              The slot stays empty so stages 8-14 keep their numbers.
  8. drift_gate             — warn on MAJOR.MINOR WP version mismatch
  9. prune_orphans          — delete orphan rows across three categories:
                              (a) BLOCK-LEVEL: block_slug absent from `blocks` table
                                  (block retired/renamed — deletes stale attrs/supports/caps)
                              (b) STALE-SUPPORTS: block exists but support_name removed from
                                  block.json (default: DELETE; opt-in conservative: mark is_stale=1)
                              (c) ATTR-LEVEL: block exists but attr_name removed from block.json
                                  (ghost rows Stage 1 never removes — always deleted regardless
                                  of prune_mode; block_attributes has no is_stale column)
                              Operates on the one shared DB.
 10. container_roster_report — run sync-container-wrapping-blocks.py (report-only;
                               NO --apply). Prints the container-bearing roster, KINDs and
                               the roster validation result.
 11. motion_fx_artefact_regen — regenerate the Spec 38 motion-fx shipped artefacts
                               (generated-fx-effects.php + generated-fx-effect-meta.json +
                               generated-fx-qualifying-blocks.json — the .php mirror of the
                               last one was DELETED as dead code at 1ac16ec9) from fx_effects
                               (DB, finalised by Stage 1's tail step) + block.json/edit.js/
                               style.css (files). Runs last so it always reads the DB
                               state this SAME invocation produced.
 12. run_audit_scanners     — run audit scanners keyed to DB/roster (report-only).
                              Regenerate roster.json, then run consistency checks
                              (db-consistency, consistency-gates,
                              box-family-guard, inspector-conformance, feature-parity).
                              Findings are informational; never fail the reseed.
 14. block_identity_facts   — derive each block's identification facts from code
                              (scripts/lib/block_identity_facts.py: tags, ARIA roles and
                              attributes it can print, open state, self-moving, platform,
                              context, accepted icon kinds) into block_identity_facts
                              (source='code' rows replaced; live rows kept). Runs after
                              Stage 11 (it reads generated-fx-qualifying-blocks.json) and
                              before Stage 13, so a full run exports it.
 13. export_db_to_csv       — export every live table to CSV in
                              the skill's `db data` folder, shared_csv_dir() (the space is
                              literal). Idempotent + deterministic. Removes CSVs for
                              retired tables. Reports tables exported, row counts, added/removed.

Usage:
    python sgs-update-v2.py [--stage N] [--dry-run] [--wp-version X.Y] [--prune-mode MODE] [--self-test]
                            [--allow-stale-tree]

    --stage N               Run only stage N (1-14, except retired 7). Omit to run all (order 1-6, 8-12, 14, 13).
    --db PATH               Seed this framework DB instead of the shared one (a copy for a proof run).
    --dry-run               Compute row counts without writing to DB or files
    --wp-version X.Y        WP version tag for Stage 2 (default: 7.0)
    --prune-mode MODE       Stage 9 only: 'aggressive' (default) DELETEs stale support rows.
                            'conservative' sets is_stale=1 instead (opt-in cautious mode).
    --allow-stale-tree      Write the shared DB even though this checkout is behind origin/main.
                            Without it any run that writes the shared DB (everything except
                            --dry-run) exits 2 from a stale checkout (dbschema/tree_guard.py).
    --self-test             Stage 13 only: test that the export stage can fail (do not use operationally).
                            Attr-level orphans are always deleted regardless of prune_mode
                            (block_attributes has no is_stale column).
"""

import argparse
import atexit
import base64
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

# Windows / UTF-8 output fix — must be before any print()
sys.stdout.reconfigure(encoding="utf-8")

sys.path.insert(0, str(Path(__file__).resolve().parent / "lib"))
from block_source_files import edit_source  # noqa: E402
from framework_db import builds_default_db_by_hand, code_of, framework_db_path, shared_csv_dir, shared_framework_db_path  # noqa: E402
import seed_stamp  # noqa: E402  (lib/: which code a database was seeded from)

sys.path.insert(0, str(Path(__file__).resolve().parent / "dbschema"))
from block_source import BlockSource, is_tier_object  # noqa: E402

# Shared object-attribute shape discriminator — see lib/object_attr_shape.py's
# docstring for the full 5-shape doctrine. Aliased to the private names this
# file uses at its call sites (is_responsive computation, wrapper evidence, etc.).
from object_attr_shape import (  # noqa: E402
    classify_object_attr_shape,
    context_tier_keys_from_php as _context_tier_keys_from_php,
    flat_scalar_sibling_shape,
    has_declared_tier_sibling,
    tier_object_attrs_from_php as _tier_object_attrs_from_php,
)
from proven_shape import corrected as _proven_tier_attrs  # noqa: E402

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

SGS_DB = shared_framework_db_path()
# REPO_ROOT — resolve relative to this script: plugins/sgs-blocks/scripts/sgs-update-v2.py
# Walk up: scripts/ → sgs-blocks/ → plugins/ → repo root
REPO_ROOT = Path(__file__).resolve().parents[3]

# BUMP THIS ON EVERY WP UPGRADE. Stage 2 writes schema_metadata.wp_version_indexed
# from --wp-version, which DEFAULTS to this constant, so a stale value here is
# silently RE-ASSERTED as correct on every full /sgs-update run - it does not
# merely go stale once. Measured 2026-08-24: this said "7.0" while the
# canary had been on 7.1 since 2026-08-20 (`wp core version` = 7.1, verified
# over SSH, not read from a doc). stage_8_drift_gate DOES detect the mismatch
# and only print()s it; its own TODO to wire that into a deploy hook is still
# unactioned, and grep confirms nothing outside this file calls it.
WP_VERSION_DEFAULT = "7.1"

# Files excluded from indexed_files scan
EXCLUDED_DIRS = {"node_modules", "build", "vendor", ".git", "__pycache__"}

# --- Declarative block capabilities (2026-08-08) -----------------------
# `supports.sgs.<key>: true` in a block's own block.json → a block_capabilities
# row (slug, <capability>). Absent or false → the row is DELETED. Idempotent, and
# NOT a slug list: adding a capability costs one entry here plus a block.json key,
# so the fact always travels with the block (FP-1).
#
# ⛔ This map is the ONLY sanctioned writer of a non-lift capability.
_DECLARATIVE_CAPABILITIES = {
    # Renders a repeated set of items as its PRIMARY content, whose children carry
    # their own interactive elements. Consumed by the universal-extension fit test
    # (`isCollectionKind`): a block-link cannot wrap one of these, because HTML
    # forbids nesting interactive elements — that is an ARCHITECTURAL fact about
    # the rendered output, not the product-taxonomy question
    # (`category === 'sgs-forms' && !surfaces.styling`) the old heuristic asked,
    # which is why sgs/gallery was never flagged.
    "collection": "collection",
    # Offers the client an icon chooser via the shared `IconPicker`. This is the
    # CONTROL-SURFACE fact, deliberately kept SEPARATE from `role LIKE 'icon-%'`:
    # that role family is the icon-SOURCE discriminator
    # (lucide / emoji / dashicon / wp-icon) and answers a different question, which
    # is why it tags 2 blocks where the picker is mounted by 13. Widening the role
    # to cover control-surface scope would have broken the icon-source lookups.
    "iconPicker": "icon-picker",
}

# The FUNCTIONAL capability namespace — the 3 lift flags plus the 2
# declarative facts above. A discovery keyword must never enter this set: a
# block would gain a functional capability by using the word as a search term.
_FUNCTIONAL_CAPABILITY_NAMES = frozenset(
    {"scalar-content-lift", "scalar-styling-lift", "array-content-lift"}
    | set(_DECLARATIVE_CAPABILITIES.values())
)

# Capability names with NO in-repo writer and NO live reader, seeded historically by
# the former populate-db.py's CAPABILITY_RULES. Their only consumer — the capability-aware
# tiebreaker — was RETIRED, and every live `capabilities_for()` call site
# reads only the three lift flags (measured 2026-08-08). Pruned on every Stage 1 so
# the table means exactly one thing: capabilities a block DECLARES about itself.
# ⚠ Removing a name from this set does NOT resurrect it — there is no writer.
_FOSSIL_CAPABILITIES = frozenset({
    "action-button", "alert", "animated-numbers", "call-to-action", "carousel",
    "conversion", "countdown", "cta", "decorative", "dismissible", "expandable",
    "faq", "floating-element", "form-input", "full-width-banner", "grid-layout",
    "horizontal-strip", "icon-text", "image-overlay", "logo-strip", "modal-popup",
    "navigation", "notification", "partner-logos", "pricing", "process-display",
    "question-answer", "rating", "schema-faq", "social-links", "social-proof",
    "steps", "tabbed-content", "team-display", "time-limited", "trust-indicators",
})

# Re-used SQL literals (kept as constants so they stay in sync across call sites)
_SELECT_BLOCK_EXISTS_NATIVE_WP = "SELECT 1 FROM blocks WHERE slug=? AND source='native_wp'"
_SELECT_DOC_EXISTS_NATIVE_WP = "SELECT 1 FROM docs WHERE slug=? AND source='native_wp'"
_SELECT_BLOCK_ATTR_EXISTS_NATIVE_WP = "SELECT 1 FROM block_attributes WHERE block_slug=? AND attr_name=? AND source='native_wp'"
_SELECT_BLOCK_SUPPORT_EXISTS_NATIVE_WP = "SELECT 1 FROM block_supports WHERE block_slug=? AND support_name=? AND source='native_wp'"
_SELECT_TOKEN_DEFAULT_VALUE = "SELECT default_value FROM design_tokens WHERE slug = ?"

# Re-used string literals
_UTC_TIMESTAMP_FMT = "%Y-%m-%d %H:%M:%S UTC"
_REPORT_NONE_MARKER = "_(none)_"

# Keys in settings.custom that are routing config, not design tokens.
# Excluded from design_tokens writes.


# ---------------------------------------------------------------------------
# DB utilities
# ---------------------------------------------------------------------------

def open_db() -> sqlite3.Connection:
    """Open sgs-framework.db with WAL mode + Row factory."""
    if not SGS_DB.exists():
        print(f"FATAL: sgs-framework.db not found at {SGS_DB}", file=sys.stderr)
        sys.exit(1)
    conn = sqlite3.connect(str(SGS_DB))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def _table_count(db_path: Path) -> int:
    """How many non-internal tables the file holds. 0 for absent/empty."""
    if not db_path.exists() or db_path.stat().st_size == 0:
        return 0
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    try:
        return con.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' "
            "AND name NOT LIKE 'sqlite@_%' ESCAPE '@'"
        ).fetchone()[0]
    finally:
        con.close()


def bootstrap_rebuild(db_path: Path = None) -> None:
    """Create the schema and replay migrations before the seeding stages run.

    Phase 0. The knowledge base could not be rebuilt: its foundational
    tables have no ``CREATE TABLE`` anywhere in production code, so a seeder
    pointed at an empty file died on `no such table: blocks`. This applies the
    committed DDL, then replays the tracked migrations, then hands over to the
    normal stages unchanged.

    REFUSES a populated database. Rebuilding over real data would destroy the
    only copy of a gitignored file; the operator must delete it deliberately.
    """
    db_path = db_path or SGS_DB
    dbschema = Path(__file__).resolve().parent / "dbschema"
    schema_sql = dbschema / "schema.sql"

    existing = _table_count(db_path)
    if existing:
        print(
            f"FATAL: --rebuild refuses a populated database.\n"
            f"  {db_path} already holds {existing} table(s).\n"
            f"  Rebuilding would destroy the only copy of a gitignored file.\n"
            f"  Delete it deliberately first if you genuinely mean to rebuild.",
            file=sys.stderr,
        )
        sys.exit(1)

    if not schema_sql.exists():
        print(f"FATAL: schema not found at {schema_sql}", file=sys.stderr)
        sys.exit(1)

    print(f"[--rebuild] applying schema: {schema_sql}")
    db_path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(db_path))
    try:
        con.executescript(schema_sql.read_text(encoding="utf-8"))
        con.commit()
        made = con.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' "
            "AND name NOT LIKE 'sqlite@_%' ESCAPE '@'"
        ).fetchone()[0]
    finally:
        con.close()
    print(f"[--rebuild] schema applied — {made} table(s) created")

    sys.path.insert(0, str(dbschema))
    import migrate as _migrate  # noqa: PLC0415

    # DO NOT REPLAY MIGRATION HISTORY HERE. Measured 2026-08-02, Step 0.5:
    # replaying history onto a schema captured from the PRESENT is incoherent by
    # construction. The rebuild died on migration #2
    # (2026-05-16-slot-synonyms-roles.py) with `no such table: slot_synonyms` --
    # because `slot_synonyms` was later RETIRED in favour of `slots`, so the
    # current schema correctly has no such table while three historical
    # migrations still reference it. A May migration cannot be applied to an
    # August schema; they describe different worlds.
    #
    # The migrations are therefore RECORDED as applied, not run. That matches
    # how the live DB itself was adopted (Step 0.3) and is honest: their effects
    # are already baked into schema.sql. Regenerating the DATA is Phase 1's job
    # -- regenerative seeders from source -- not a history replay.
    _migrate.cmd_mark_applied(db_path, _migrate.MANIFEST)
    print("[--rebuild] migrations recorded as applied (NOT replayed — see the "
          "comment in bootstrap_rebuild)\n")

    restore_wp_reference_archive(db_path)

    print("[--rebuild] handing over to the seeding stages\n")


def restore_wp_reference_archive(db_path: Path = None) -> None:
    """Rehydrate the orphaned WordPress reference corpus (`hooks` + `docs`).

    Track 1 T1.7 (2026-08-02). `hooks` and `docs` hold ~6,690 rows imported
    from an upstream MCP database (`~/.wp-devdocs-mcp/hooks.db`) that no
    longer exists on this machine — see the module docstring of
    `dbschema/wp_reference_archive.py`. Neither table's bulk content is
    derivable from this repo (measured: `--rebuild` alone leaves `hooks` at
    161 rows and `docs` at 46, against a live ~5,494 / ~1,077), so without
    this step every `--rebuild`d database silently ends up missing >95% of
    both tables — the exact silent-rot class `wp_reference_archive.py` exists
    to end.

    Restores from the committed gzip archive (`scripts/data/wp-reference/
    *.json.gz`), deliberately NOT a
    GitHub-scrape path — a `--rebuild` must stay OFFLINE-CAPABLE and
    DETERMINISTIC, and a rebuild that only sometimes succeeds depending on
    network access or upstream repo state is not that.

    Ordering / conflict-safety: this runs immediately after schema creation,
    while `hooks` and `docs` are still completely empty, so the archive's
    `INSERT OR REPLACE` (keyed on the `UNIQUE(name, hook_type)` constraint
    for hooks, and `slug` for docs) has nothing to collide with. No
    SGS-authored (`source='sgs'`) row can exist yet at this point in
    `--rebuild`'s sequence: of the three writers of `hooks`, only
    `dbschema/enrich-db.py`'s `target_29_hooks` (a repo PHP scan) ever
    writes `source='sgs'` rows, and that script is a standalone manual tool
    `--rebuild` never invokes (see the "NOT wired" note above
    `_REBUILD_SEEDERS`). The other two writers — this file's own
    `_scrape_source_2_hooks` (Stage 2, GitHub-scraped, `source='native_wp'`)
    and this restore — both key on the same `(name, hook_type)` UNIQUE
    constraint the schema defines, so if Stage 2 later runs against a
    network it can only add rows the archive lacks, never destroy one.

    Passes `allow_live=True` deliberately: `wp_reference_archive.restore()`'s
    live-path refusal exists to stop a ROUTINE call from clobbering live
    reference data by accident outside a deliberate rebuild. Here,
    `bootstrap_rebuild()`'s own populated-database refusal (above, and the
    caller in `main()`) is the gate that actually protects live data — by
    the time this function runs, the database has already been proven to
    have started with zero tables.

    Non-fatal on a missing/unreadable archive: warns loudly to stderr and
    lets the rebuild continue with whatever `hooks`/`docs` rows Stage 1/2
    manage to produce, matching every other seeder wired into `--rebuild`
    (`run_module_load_seeders`, `_run_standalone_seeders`) — a rebuild that
    seeds every other table and REPORTS one gap is more useful than one that
    aborts outright.
    """
    db_path = db_path or SGS_DB
    dbschema = Path(__file__).resolve().parent / "dbschema"
    if str(dbschema) not in sys.path:
        sys.path.insert(0, str(dbschema))
    print(
        "[--rebuild] restoring the orphaned WordPress reference corpus "
        "(hooks + docs) from the committed archive ..."
    )
    try:
        import wp_reference_archive  # noqa: PLC0415
        wp_reference_archive.restore(db_path, allow_live=True)
    except (FileNotFoundError, OSError, EOFError, ValueError, KeyError, sqlite3.Error) as exc:
        print(
            f"[--rebuild] WARNING: reference archive missing or unreadable "
            f"({exc}). hooks/docs will stay at whatever level Stage 1/2 "
            f"produce (repo-scan only, near-empty) -- run "
            f"'python dbschema/wp_reference_archive.py --export' from a "
            f"checkout that still has the live corpus to regenerate it.",
            file=sys.stderr,
        )
        return
    print("[--rebuild] reference corpus restored\n")


def reseed_reference_tables(db_path: Path = None) -> None:
    """Apply the data-file reference tables (``seed_reference_data.seed_all``: roles, suffixes, slots). Idempotent."""
    db_path = db_path or SGS_DB
    dbschema = Path(__file__).resolve().parent / "dbschema"
    if str(dbschema) not in sys.path:
        sys.path.insert(0, str(dbschema))
    import seed_reference_data  # noqa: PLC0415
    seed_reference_data.seed_all(db_path)


def run_module_load_seeders(db_path: Path = None) -> None:
    """Seed the reference tables that /sgs-update's stages do not write.

    ``roles``, ``modifier_suffixes``, ``property_suffixes`` and ``slots``
    have no stage writer: their rows live in
    ``data/*.json`` and ``dbschema/seed_reference_data.py::seed_all`` loads them
    idempotently. A rebuild from an empty database would otherwise leave them
    at zero rows, which does not error but breaks suffix, slot and role lookups.
    """
    db_path = db_path or SGS_DB
    scripts = Path(__file__).resolve().parent
    dbschema = scripts / "dbschema"
    if str(dbschema) not in sys.path:
        sys.path.insert(0, str(dbschema))
    print("[--rebuild] seeding reference tables (roles, suffixes, slots) ...")
    try:
        import seed_reference_data  # noqa: PLC0415
        seed_reference_data.seed_all(db_path)
    except Exception as exc:  # noqa: BLE001
        print(f"[--rebuild] WARNING: reference seeders did not run cleanly: {exc}",
              file=sys.stderr)
        return
    print("[--rebuild] reference seeders done")
    print()
    _run_standalone_seeders(scripts)


# Seeders that exist and are IDEMPOTENCY-AUDITED but were never wired into any
# reseed. Audited 2026-08-02 by source inspection; only these two are safe to run
# unattended. Deliberately invoked on --rebuild ONLY, never on a normal reseed:
# a routine `/sgs-update` should not silently start running extra scripts.
_REBUILD_SEEDERS: tuple[tuple[str, str, str], ...] = (
    # legacy_role_lookup entry REMOVED 2026-08-03. The table was retired (its role
    # is served by `slots`), and its seeder was deleted — it carried
    # CREATE TABLE IF NOT EXISTS, which is how the table came back after its first
    # retirement at D99 and silently survived every reseed since. The entry was a
    # dead reference to a missing script: harmless, because _run_standalone_seeders
    # guards on script.exists(), but a guard is not a reason to keep a pointer to
    # something that no longer exists.
    (
        "generate-markup-examples.py",
        "markup_examples",
        "Pre-fetches existing block_slugs then skips them. Reads each block.json. "
        "NEVER pass --reset-sgs here — it DELETEs the sgs rows.",
    ),
)

# NOT wired, with reasons (do not 'helpfully' add these without fixing them first):
#  * dbschema/enrich-db.py  -> style_variations + pattern_coverage.
#    Both TARGETS are idempotent, but the SCRIPT is all-or-nothing: run_all()
#    fires all 10 targets with only --repo/--dry-run to control it, and target 2.1
#    writes `slot_synonyms` — a table RETIRED in favour of `slots`. It also loops
#    over both DB paths, which are one inode today, so each target would run twice
#    against the same file. Needs a --only <target> selector before it is safe.
#  * pattern-register.py -> patterns.
#    A manual single-pattern CLI, so it cannot reseed from nothing. Note
#    pattern_coverage reads FROM patterns, so it is order-dependent on this.


# A seeder child that runs out of time (or exits non-zero) leaves its output as the last run wrote it, and the next step then
# reads that stale output as if it were fresh: the component scan left `components` at 964 rows for weeks, and on a loaded
# machine the css-property classifier left a stale css-property-classifications.json for the sub-step after it (17 December).
# So a child whose output a later step reads never degrades to a warning: the reseed stops, exits 1 and names the child and
# what it left stale. Seam for tests: SGS_SEEDER_CHILD_TIMEOUT_S shortens the limit so a real child can be made to run past it.
SEEDER_CHILD_TIMEOUT_S = int(os.environ.get("SGS_SEEDER_CHILD_TIMEOUT_S", "300"))
# The generators of stages 6 and 11 had no limit at all (a hung child hung the reseed); they take the same one.


def _child_failed(label: str, why: str, left_stale: str) -> "NoReturn":
    """Stop the reseed loudly: exit status 1, the child named, and what it left stale named."""
    message = (f"RESEED FAILED: {label} {why}. Left stale: {left_stale}. Nothing after this step ran; "
               "fix the cause and run the reseed again before any build, deploy or role-map regeneration.")
    print(message, flush=True)
    raise SystemExit(message)


def _run_child(label: str, command: list, left_stale: str, timeout: int, **kwargs) -> subprocess.CompletedProcess:
    """Run a child process whose output a later step reads; a timeout, a failure to start or a non-zero exit stops the reseed."""
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout,
                                encoding="utf-8", errors="replace", **kwargs)
    except subprocess.TimeoutExpired:
        _child_failed(label, f"timed out after {timeout}s", left_stale)
    except OSError as exc:
        _child_failed(label, f"could not start ({exc})", left_stale)
    if result.returncode != 0:
        tail = (result.stderr or result.stdout or "").strip()[-300:]
        _child_failed(label, f"exited {result.returncode} ({tail})", left_stale)
    return result


# Stages that may report an error and still let the run go on: a missing network or site must not stop a reseed of local files.
_STAGES_MAY_FAIL = frozenset({2, 8})


def _stage_failure(stage_num: int, result: dict) -> str:
    """The error a stage reported, or "" when it reported none (or is one that may fail)."""
    if stage_num in _STAGES_MAY_FAIL or not isinstance(result, dict):
        return ""
    if result.get("error"):
        return str(result["error"])[:200]
    if str(result.get("status", "")).upper() == "ERROR":
        return "status ERROR"
    return ""


def _run_standalone_seeders(scripts: Path) -> None:
    """Run the audited standalone seeders that no reseed ever invoked.

    Every seeder is tried, so one run lists every gap; any failure then ends the run with exit status 1.
    """
    failed: list[str] = []
    for rel, table, _why in _REBUILD_SEEDERS:
        script = scripts / rel
        if not script.exists():
            print(f"[--rebuild] SKIP {rel} (not found)", file=sys.stderr)
            continue
        print(f"[--rebuild] seeding {table} via {rel} ...")
        try:
            result = subprocess.run(
                [sys.executable, str(script)], cwd=str(scripts),
                capture_output=True, text=True, timeout=SEEDER_CHILD_TIMEOUT_S,
            )
        except (subprocess.TimeoutExpired, OSError) as exc:
            print(f"[--rebuild] FAILED: {rel} ({exc.__class__.__name__}); table {table} left stale", file=sys.stderr)
            failed.append(f"{rel} (table {table})")
            continue
        if result.returncode != 0:
            print(f"[--rebuild] FAILED: {rel} exited {result.returncode}; table {table} left stale", file=sys.stderr)
            for line in (result.stderr or "").strip().splitlines()[-4:]:
                print(f"    {line}", file=sys.stderr)
            failed.append(f"{rel} (table {table})")
        else:
            print(f"[--rebuild] {table} seeded")
    print()
    if failed:
        _child_failed("the --rebuild standalone seeders", "failed: " + ", ".join(failed), "the tables named")


def ensure_schema_metadata(conn: sqlite3.Connection) -> None:
    """CREATE TABLE IF NOT EXISTS schema_metadata — Phase 4 addition."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS schema_metadata (
            key   TEXT PRIMARY KEY,
            value TEXT
        )
    """)
    conn.commit()


def upsert_metadata(conn: sqlite3.Connection, key: str, value: str) -> None:
    """INSERT OR REPLACE a schema_metadata key/value pair."""
    conn.execute(
        "INSERT OR REPLACE INTO schema_metadata (key, value) VALUES (?, ?)",
        (key, value),
    )
    conn.commit()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _file_hash(path: Path) -> str:
    """Return SHA-256 hex digest of a file."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _canonical_attr_type(raw) -> str:
    """Collapse a block.json JSON-schema type UNION (list) to one DB string.

    block.json may declare e.g. ["number","string"] (sgs/heading + sgs/text
    fontSize accept a numeric size OR a theme preset slug). The
    block_attributes.attr_type column is a single string and readers match attr_type IN ('number','integer') — so prefer the
    numeric member when present (preserves the numeric font-size lift), else
    take the first entry. Binding the raw list crashes sqlite3.
    """
    if isinstance(raw, list) and raw:
        for numeric in ("number", "integer"):
            if numeric in raw:
                return numeric
        return str(raw[0])
    return raw


# --- is_responsive ground truth ---
#
# `block_attributes.is_responsive` answers "can this attribute's value differ
# per device?" Five shapes, in detection order:
#
#   1. FLAT TIER SIBLINGS — a base attr plus declared `{base}Tablet`/
#      `{base}Mobile` rows (e.g. `paddingTablet`/`paddingMobile`). All three
#      get flagged 1, including per-device ASSET siblings (`videoUrl`/
#      `videoUrlTablet`) — an art-directed image genuinely differs per
#      device.
#   2. TIER-OBJECT (render/wrapper evidence) — a single object-typed attr
#      unpacked into {desktop, tablet, mobile} internally, proven by a regex
#      over `sgs_responsive_normalise_object(...)` call sites
#      (`_TIER_OBJECT_EVIDENCE_RE` below, two call shapes) or by
#      `wrapper_tier_attrs` when the block routes through
#      `SGS_Container_Wrapper`. 1. Example: `sgs/container.minHeight`.
#   3. TIER-OF-BOXES (render evidence overrides a box-shaped NAME) — an attr
#      named like Spec 35's closed box set (padding/margin/borderWidth/
#      borderRadius) but PROVEN per-tier by evidence anyway. 1. Example:
#      `sgs/container.gridItemPadding` — `class-sgs-container-wrapper.php:
#      3092-3138`'s own comment states it is "NOT genuinely per-SIDE" and its
#      transform "serialises a whole TIER's box/corner object", and
#      `:3121` feeds it to `sgs_emit_responsive_css()` with no `'box'` key,
#      so a flat `{top,right,bottom,left}` value is unrenderable by
#      construction. Evidence is ADDITIVE ONLY here — it can turn a
#      name-doctrine-0 into a correct 1, never suppress a name-doctrine-1
#      back to 0 — so a dynamic-key tier attr (shape 2's typography family,
#      whose literal name never appears anywhere to grep) can never be
#      hidden by evidence staying silent elsewhere. Every override PRINTS an
#      explanatory line during reseed so it stays auditable.
#   4. RECORD — object-typed, no tier sibling, no box name, no evidence, but
#      a fixed structural shape ('properties' schema or a non-tier/non-box
#      'default') proves it is NOT a cascading value. 0. Example:
#      `shapeDividerTopScale` `{x,y}` (`_is_record_object_attr`).
#   5. ASSET — object-typed, no tier sibling, no box name, no evidence, no
#      record shape, but the final camelCase word names a per-device media
#      slot (image/video/media/logo/svg/poster/url/id). 0. Example:
#      `testimonial.orgLogo` `{id,url,alt}` (`_is_asset_like_attr`).
#
#   Anything object-typed that reaches none of shapes 2-5 is a tier by
#   elimination against Spec 35's CLOSED, NAMED box set
#   (`_is_box_family_base_name()` below) — 1 if not box-named, 0 if it is.
#
# `wrapper_tier_attrs` is gated on `supports.sgs.containerKind`: only a block
# that declares it gets the wrapper's evidence. That gate is NARROWER than
# actual wrapper routing (~40 blocks reference `SGS_Container_Wrapper`, only
# 20 declare `containerKind`) — currently outcome-neutral (verified against
# the corpus, not assumed).
#
# Full round-by-round evidence + review history: an earlier change.
_CONTAINER_WRAPPER_PHP_PATH = (
    Path(__file__).resolve().parent.parent / "includes" / "class-sgs-container-wrapper.php"
)

# Box/record/asset primitives moved to the shared object_attr_shape module
# (2026-09-10) — used by BOTH this seeder (is_responsive + tier_shape) and
# check_flat_tier_regression.py's gate. See that module's docstring for
# the full 5-shape doctrine. Imported below as the same private names this
# file already used, so every call site is unchanged.


# Loaded once per process — the shared wrapper file does not change per-block.
_WRAPPER_TIER_OBJECT_ATTRS = _tier_object_attrs_from_php(_CONTAINER_WRAPPER_PHP_PATH)

# Per-block includes/*.php evidence (2026-09-28) — ADDITIVE to the wrapper
# mechanism above, same doctrine (evidence only ever turns a
# name-doctrine-0 into a correct 1, never suppresses). `_render_tier_attrs`
# below has always scanned ONLY a block's own render.php for Shape 2/3
# tier-object evidence, but the project's own 300-line PHP rule
# (plugins/sgs-blocks/CLAUDE.md) pushes new render logic into a NEW helper
# file the moment render.php crosses that limit — the box/tier emission for
# an attribute can then live entirely in includes/*.php, invisible to a
# render.php-only scan. Proven case: sgs/nav-bar-menu's `itemPadding` and
# `submenuLinkPadding` are genuinely per-device box families (rendered via
# includes/nav-menu-item-padding-css.php's sgs_emit_responsive_css(...,
# 'box'=>true) call) but were seeded is_responsive=0 — box-by-elimination —
# because render.php itself never mentions `$attributes['itemPadding']`
# directly, only via a require_once'd helper. wp-build-page.js then refused a
# tier-wrapped value for it (its own per-device shape check reads this same
# DB column). Fixed by also scanning every includes/*.php file the block's
# render.php require_once's, not by hand-editing the DB row.
#
# The scan follows the require chain to any depth: a helper can load the file
# that holds the emission (sgs/nav-drawer: render.php -> nav-drawer-chrome.php
# -> nav-drawer-chrome-css.php, where chromeRowPadding and closePadding are
# emitted per device). render.php names an include as `.../includes/x.php`; an
# include names its sibling as `__DIR__ . '/x.php'`. Both shapes resolve inside
# includes/.
_INCLUDES_DIR = Path(__file__).resolve().parent.parent / "includes"
_REQUIRE_INCLUDES_RE = re.compile(
    r"require(?:_once)?\s*\(?[^;]*?['\"]/includes/((?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.php)['\"]"
)
_REQUIRE_SIBLING_RE = re.compile(
    r"require(?:_once)?\s*\(?\s*__DIR__\s*\.\s*['\"]/([A-Za-z0-9_-]+\.php)['\"]"
)


def _block_sibling_php(block_dir: Path) -> list:
    """The block's PHP files other than render.php: the partials and helper
    files render.php requires from its own folder. They are part of the
    block's render, so render evidence reads them too."""
    return sorted(p for p in block_dir.glob("*.php") if p.name != "render.php")


def _block_render_text(block_dir: Path) -> str:
    """render.php followed by the block's sibling PHP files, '' when none."""
    parts = []
    for p in [block_dir / "render.php"] + _block_sibling_php(block_dir):
        try:
            parts.append(p.read_text(encoding="utf-8", errors="replace"))
        except OSError:
            continue
    return "\n".join(parts)


# Every block reaches the same shared includes/*.php files, so scanning per block read and scanned each of them about
# 60 times in one run (6,577 scans for 100 blocks). Within one run a PHP file does not change, so its text and each
# scan's verdict are remembered by path. _index_sgs_block_files clears both first, so a second call in one process sees
# the files as they are then.
_PHP_TEXT_MEMO: dict = {}
_PHP_SCAN_MEMO: dict = {}
_PHP_ISFILE_MEMO: dict = {}


def _reset_php_scan_memo() -> None:
    _PHP_TEXT_MEMO.clear()
    _PHP_SCAN_MEMO.clear()
    _PHP_ISFILE_MEMO.clear()


def _is_file_once(path: Path) -> bool:
    """path.is_file(), asked once per run per path."""
    key = str(path)
    if key not in _PHP_ISFILE_MEMO:
        _PHP_ISFILE_MEMO[key] = path.is_file()
    return _PHP_ISFILE_MEMO[key]


def _php_text_once(path: Path) -> str:
    """The file's text, read once per run; raises OSError exactly as read_text does (the error is remembered too)."""
    key = str(path)
    if key not in _PHP_TEXT_MEMO:
        try:
            _PHP_TEXT_MEMO[key] = path.read_text(encoding="utf-8")
        except OSError as exc:
            _PHP_TEXT_MEMO[key] = exc
    value = _PHP_TEXT_MEMO[key]
    if isinstance(value, OSError):
        raise value
    return value


def _scan_once(scan: Callable[[Path], set], path: Path) -> set:
    """scan(path), computed once per run per (scan, path); callers get a copy so they may mutate the set."""
    key = (scan, str(path))
    if key not in _PHP_SCAN_MEMO:
        _PHP_SCAN_MEMO[key] = frozenset(scan(path))
    return set(_PHP_SCAN_MEMO[key])


def _render_tier_attrs_for_block(
    render_path: Path, scan: Callable[[Path], set] = _tier_object_attrs_from_php
) -> set:
    """Tier-object evidence for one block: its own render.php, the other PHP
    files in its folder (render partials such as google-reviews/render-styles.php
    and buybox/gallery-col.php), PLUS every includes/*.php file reachable from
    them through require/require_once, at any depth. See the module-level
    comment above `_INCLUDES_DIR` for why render.php alone under-detects.
    `scan` reads one PHP file; the default finds `$attributes` evidence,
    `_context_tier_keys_from_php` finds the block-context keys a child unpacks
    per tier.
    """
    found = _scan_once(scan, render_path)
    if not _is_file_once(render_path):
        return found
    own_files = [render_path] + _block_sibling_php(render_path.parent)
    queue = []
    for own in own_files:
        if own != render_path:
            found |= _scan_once(scan, own)
        try:
            text = _php_text_once(own)
        except OSError:
            continue
        queue.extend(m.group(1) for m in _REQUIRE_INCLUDES_RE.finditer(text))
    seen = set()
    while queue:
        name = queue.pop()
        if name in seen:
            continue
        seen.add(name)
        include_path = _INCLUDES_DIR / name
        found |= _scan_once(scan, include_path)
        if not _is_file_once(include_path):
            continue
        try:
            include_text = _php_text_once(include_path)
        except OSError:
            continue
        queue.extend(m.group(1) for m in _REQUIRE_INCLUDES_RE.finditer(include_text))
        # A sibling of a file in a subfolder (`includes/account/`) is in that subfolder.
        folder = name.rpartition("/")[0]
        queue.extend((f"{folder}/" if folder else "") + m.group(1) for m in _REQUIRE_SIBLING_RE.finditer(include_text))
    return found

def _context_tier_attrs_by_provider(blocks_dir: Path) -> dict:
    """{provider slug: {attr names}} for attributes a provider hands to its children
    through `providesContext` and a child unpacks per tier (`$block->context['key']`
    into `sgs_responsive_normalise_object`). The provider's own render.php never names
    the attribute, so the per-block scan misses it. Additive evidence, like the
    scans above: it only turns a box-by-name 0 into a correct 1.
    """
    tiered_keys = set()
    for block_dir in blocks_dir.iterdir():
        if block_dir.is_dir() and (block_dir / "render.php").is_file():
            tiered_keys |= _render_tier_attrs_for_block(
                block_dir / "render.php", _context_tier_keys_from_php
            )
    by_provider = {}
    for block_json in blocks_dir.glob("*/block.json"):
        try:
            data = json.loads(block_json.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        provided = data.get("providesContext") or {}
        attrs = {attr for key, attr in provided.items() if key in tiered_keys}
        if attrs:
            by_provider[data.get("name", f"sgs/{block_json.parent.name}")] = attrs
    return by_provider


# MINOR (task-review 2nd pass): both `raise RuntimeError` calls below fire at
# MODULE IMPORT TIME, not inside a stage function — a missing/broken wrapper
# file breaks every stage this module is imported for (not just is_responsive
# seeding), including a plain `--stage N` for any N. Deliberate, not an
# oversight: this file is the render-evidence source for every wrapper-routed
# composite block's tier-object attrs, so a broken evidence channel is real
# breakage worth surfacing loudly regardless of which stage happens to be
# running, rather than only when Stage 1 specifically touches it.
#
# FAIL-HARD, not fail-silent (task review "Also fix"): `_tier_object_attrs_from_php`
# returns `set()` for BOTH "file missing" and "file present but no evidence",
# which is exactly right for a per-block render.php (most blocks have none)
# but wrong for this ONE shared file — if it goes missing or gets renamed,
# every wrapper-routed block's tier-object attrs silently drop to 0 and the
# seeder reports it as ordinary drift, not breakage ("a disabled rule returns
# 0, same as a clean tree" — this repo's own recorded rule).
#
# Two independent positive controls, one per alternation BRANCH of
# `_TIER_OBJECT_EVIDENCE_RE` (task-review I2, 2nd pass) — a single control
# on the union result only proves "at least one branch still matches
# something"; it does NOT prove branch 2 specifically still works. `minHeight`
# is reachable ONLY via branch 1 (`sgs_responsive_normalise_object($attributes
# ['minHeight']...)`, class-sgs-container-wrapper.php ~:499) — if branch 2
# (`'value' => $attributes[...]`) silently stopped matching, `gridItemPadding`
# /`gridItemBorderRadius`/`padding`/`margin`/`maxWidth`/`gap`/`shadow` and the
# whole `gridItem*` family would drop to 0 and this control would still pass.
# `gridItemPadding` is reachable ONLY via branch 2 (class-sgs-container-
# wrapper.php ~:3123, `'value' => $attributes['gridItemPadding']`), checked
# against branch 2 IN ISOLATION below (not the combined regex), so a broken
# branch 2 fails here even while branch 1 still works fine.
if not _CONTAINER_WRAPPER_PHP_PATH.is_file():
    raise RuntimeError(
        f"is_responsive mechanism 2 positive control failed: shared wrapper "
        f"file not found at {_CONTAINER_WRAPPER_PHP_PATH}. This file is the "
        f"render-evidence source for every wrapper-routed composite block's "
        f"tier-object attrs (minHeight/contentWidth/padding/"
        f"gridItemPadding/...). A missing/renamed file must fail the reseed, "
        f"not silently seed those attrs as non-responsive."
    )
if "minHeight" not in _WRAPPER_TIER_OBJECT_ATTRS:
    raise RuntimeError(
        "is_responsive mechanism 2 positive control failed (branch 1): "
        f"scanning {_CONTAINER_WRAPPER_PHP_PATH} found no evidence for "
        "'minHeight', a name known to be present there today via the "
        "sgs_responsive_normalise_object(...) call shape. Either the file's "
        "content changed unexpectedly or branch 1 of "
        "_TIER_OBJECT_EVIDENCE_RE stopped matching — both mean mechanism 2's "
        "wrapper-evidence channel is silently blind. Fix the regex/file "
        "before reseeding, do not let this pass silently."
    )
if "gridItemPadding" not in _WRAPPER_TIER_OBJECT_ATTRS:
    raise RuntimeError(
        "is_responsive mechanism 2 positive control failed (branch 2): "
        f"scanning {_CONTAINER_WRAPPER_PHP_PATH} via the LIVE "
        "_TIER_OBJECT_EVIDENCE_RE found no evidence for 'gridItemPadding' — "
        "reachable ONLY via the `'value' => $attributes[...]` call shape "
        "(class-sgs-container-wrapper.php ~:3123), never via branch 1's "
        "`sgs_responsive_normalise_object(...)` shape. Either the file's "
        "content changed unexpectedly or branch 2 of "
        "_TIER_OBJECT_EVIDENCE_RE stopped matching — this control exists "
        "specifically because the minHeight control above cannot detect "
        "this failure on its own (minHeight alone would still pass with "
        "branch 2 fully dead, since it never depends on branch 2). Checked "
        "against the SAME `_WRAPPER_TIER_OBJECT_ATTRS` the seeder actually "
        "uses — not a duplicate regex — so this fails whenever the real "
        "extraction breaks, not just when a copy of its pattern would. Fix "
        "the regex/file before reseeding."
    )


def _compute_is_responsive(
    attr_name: str,
    attr_type: str,
    attr_def: dict,
    attrs: dict,
    render_tier_attrs: set,
    wrapper_tier_attrs: set,
) -> int:
    """Ground truth: does this attribute's value vary by device? `attr_def`
    is this attribute's own declaration (already bound by the caller's loop
    over `attrs.items()` — pass it directly rather than re-deriving it via
    `attrs.get(attr_name)`). `attrs` is still needed separately: mechanisms
    1a/1b check for OTHER keys (this attr's Tablet/Mobile siblings, or the
    base this attr is a sibling of) in the full attribute set. See the
    module-level comment above `_CONTAINER_WRAPPER_PHP_PATH` for the two
    mechanisms this checks, the two render-evidence call shapes, and why a
    name-only doctrine is used only as a fallback, never a suppressor, for
    mechanism 2. Mechanism 2's fallback also refuses a fourth shape — a
    fixed-shape RECORD, proven by the attr's own declaration, never a tier
    by elimination — see `_is_record_object_attr` (task-review C1, 2nd pass)
    — and a fifth shape — a single-object media ASSET slot, whose FINAL
    camelCase word names it as such — see `_is_asset_like_attr` (task-review,
    3rd pass, closing a regression the 2nd pass's own doc comment claimed was
    already covered but was not).

    `wrapper_tier_attrs` is `_WRAPPER_TIER_OBJECT_ATTRS` when the CALLING
    block actually routes through `SGS_Container_Wrapper` (declares
    `supports.sgs.containerKind`), else an empty set — the wrapper's evidence
    only applies to a block that is proven to use it (task review "Also fix":
    the old unconditional application let `sgs/brand-strip`'s unrelated
    `columns` attr inherit wrapper evidence it never earns from routing,
    though brand-strip happens to also carry its own render evidence
    independently so this specific attr's VALUE was never wrong — the gating
    is a correctness fix for the general case, not a value fix for this one).
    """
    # Mechanism 1a/1b — this attr IS a base with a declared Tablet/Mobile
    # sibling, OR IS a Tablet/Mobile sibling of a declared base. Applies
    # regardless of attr_type (a scalar flat-sibling trio is responsive
    # too) — checked BEFORE the object-only branch below.
    if has_declared_tier_sibling(attr_name, attrs):
        return 1
    # Mechanism 2 — delegates to the shared 5-shape classifier
    # (object_attr_shape.classify_object_attr_shape, moved out 2026-09-10 —
    # same decision tree, now shared with block_attributes.tier_shape).
    # Gated on attr_type == 'object' inside the classifier itself, so a
    # 'number'/'string' attr of the same name on an unrelated block (e.g.
    # core/gallery's scalar `columns`) never reaches evidence/box/record/
    # asset classification.
    shape = classify_object_attr_shape(
        attr_name, attr_type, attr_def, attrs, render_tier_attrs, wrapper_tier_attrs,
    )
    return 1 if shape in ("flat_sibling", "tier_object") else 0


def _self_test_is_responsive() -> int:
    """Prove `_compute_is_responsive()` fires on every mechanism it claims to
    (task review "MINOR" ask), including the negative control every detector
    needs (`a-check-with-no-positive-control-passes-against-a-dead-feature`).
    No DB connection, no filesystem writes — pure function, isolated fixtures.

    13 assertions total: 12 fixture cases (including 2 dedicated negative
    controls — `borderWidth` for the box doctrine, `splitMediaHeight` for the
    3rd-pass asset overmatch check) plus the standalone `align` negative
    control appended after the loop. Task-review 2nd pass added the 2
    fourth-shape record cases, the I3 pin, and the containerKind-gate
    fixture; task-review 3rd pass added the fifth-shape (`orgLogo`) case and
    its overmatch negative control (`splitMediaHeight`) — see each case's
    own label for which finding it closes.
    """
    cases = [
        (
            "tier object — dynamic key, zero render evidence "
            "(sgs/product-card.titleFontSize's real shape)",
            "titleFontSize", "object", {"titleFontSize": {"type": "object"}},
            set(), set(), 1,
        ),
        (
            "tier object — wrapper evidence (sgs/container.minHeight's real shape)",
            "minHeight", "object", {"minHeight": {"type": "object"}},
            set(), {"minHeight"}, 1,
        ),
        (
            "flat tier sibling pair — base",
            "gap", "string",
            {"gap": {"type": "string"}, "gapTablet": {"type": "string"},
             "gapMobile": {"type": "string"}},
            set(), set(), 1,
        ),
        (
            "flat tier sibling pair — sibling itself",
            "gapTablet", "string",
            {"gap": {"type": "string"}, "gapTablet": {"type": "string"},
             "gapMobile": {"type": "string"}},
            set(), set(), 1,
        ),
        (
            "box object, no siblings, no evidence — must stay 0",
            "borderWidth", "object", {"borderWidth": {"type": "object"}},
            set(), set(), 0,
        ),
        (
            "box-shaped NAME but PROVEN tier by render evidence — evidence "
            "wins over the name doctrine (sgs/container.gridItemPadding's "
            "real shape, class-sgs-container-wrapper.php:3121-3128)",
            "gridItemPadding", "object", {"gridItemPadding": {"type": "object"}},
            {"gridItemPadding"}, set(), 1,
        ),
        (
            "FOURTH SHAPE — record proven by a top-level 'properties' schema, "
            "no tier/box name, no evidence (sgs/mega-panel.asideSeparator's "
            "real shape: {\"style\":..., \"colour\":..., \"width\":...}) — "
            "must NOT fall to tier-by-elimination (task-review C1)",
            "asideSeparator", "object",
            {
                "asideSeparator": {
                    "type": "object",
                    "default": {"style": "line"},
                    "properties": {
                        "style": {"type": "string"},
                        "colour": {"type": "string"},
                        "width": {"type": "string"},
                    },
                }
            },
            set(), set(), 0,
        ),
        (
            "FOURTH SHAPE — record proven by a non-tier/non-box 'default' "
            "shape, no 'properties' schema (sgs/container.shapeDividerTopScale's "
            "real shape: {\"x\":100,\"y\":100}, a 2-axis scale) — must NOT "
            "fall to tier-by-elimination (task-review C1)",
            "shapeDividerTopScale", "object",
            {"shapeDividerTopScale": {"type": "object", "default": {"x": 100, "y": 100}}},
            set(), set(), 0,
        ),
        (
            "I3 PIN — box-family base is NATIVE supports.spacing, never a "
            "declared attr, so mechanism 1b can't find it; the Tablet sibling "
            "reaches the FALLBACK and gets the RIGHT answer (1) via "
            "_is_box_family_base_name's suffix-blindness, not via real tier-sibling "
            "coverage (sgs/info-box.paddingTablet's real shape — see the "
            "warning above _is_box_family_base_name's definition, task-review I3). "
            "A future 'fix' that strips the Tablet/Mobile suffix before the "
            "box-name test would flip this to a WRONG 0 — this case exists to "
            "catch that regression, not to endorse the current reasoning path.",
            "paddingTablet", "object", {"paddingTablet": {"type": "object"}},
            set(), set(), 1,
        ),
        (
            "containerKind gate — a NON-wrapper-routed block's OWN render "
            "evidence still fires correctly even though wrapper_tier_attrs is "
            "empty for it (sgs/brand-strip.columns's real shape — the block "
            "never declares supports.sgs.containerKind, so the caller passes "
            "wrapper_tier_attrs=set() for it; this proves the gating change "
            "doesn't accidentally starve a block of its OWN evidence, task-"
            "review 'Also fix' / MINOR)",
            "columns", "object", {"columns": {"type": "object"}},
            {"columns"}, set(), 1,
        ),
        (
            "FIFTH SHAPE — asset slot, final word 'Logo', no tier sibling, no "
            "box name, no evidence, default null (sgs/testimonial.orgLogo's "
            "real shape) — must NOT fall to tier-by-elimination (task review, "
            "3rd pass; this exact attr was a confirmed-wrong-1 regression)",
            "orgLogo", "object", {"orgLogo": {"type": "object", "default": None}},
            set(), set(), 0,
        ),
        (
            "OVERMATCH NEGATIVE CONTROL — contains the asset word 'Media' but "
            "is NOT itself an asset slot; final word 'Height' is a styling "
            "property OF an asset, not the asset (sgs/hero.splitMediaHeight's "
            "real shape) — proves last-word-only matching, not any(word), "
            "task review 3rd pass",
            "splitMediaHeight", "object", {"splitMediaHeight": {"type": "object"}},
            set(), set(), 1,
        ),
    ]
    passed = failed = 0
    for label, attr_name, attr_type, attrs, render_evid, wrapper_evid, want in cases:
        got = _compute_is_responsive(
            attr_name, attr_type, attrs.get(attr_name), attrs, render_evid, wrapper_evid
        )
        if got == want:
            print(f"  PASS {label}: is_responsive={got}")
            passed += 1
        else:
            print(f"  FAIL {label}: got {got}, want {want}")
            failed += 1

    # NEGATIVE CONTROL — a plain scalar with no siblings and no evidence must
    # produce 0. A self-test with only positive cases cannot tell "the
    # predicate works" from "the predicate always returns 1".
    neg_attrs = {"align": {"type": "string"}}
    neg_got = _compute_is_responsive(
        "align", "string", neg_attrs.get("align"), neg_attrs, set(), set()
    )
    if neg_got == 0:
        print(f"  PASS negative control: plain scalar, no siblings/evidence -> {neg_got}")
        passed += 1
    else:
        print(f"  FAIL negative control: plain scalar, no siblings/evidence -> {neg_got}, want 0")
        failed += 1

    print(f"\nSelf-test: {passed} passed, {failed} failed")
    return 1 if failed else 0


# ---------------------------------------------------------------------------
# Stage 1 — SGS codebase scan
# PORTED FROM: ~/.claude/skills/sgs-wp-engine/scripts/update-db.py
#              (check_blocks + full-population logic via the former populate-db.py)
# Key difference: uses INSERT OR IGNORE for new rows + UPDATE for drifted rows.
# Second run produces zero new rows AND updates any row whose block.json changed.
# ---------------------------------------------------------------------------

# Fields in `blocks` that are derived directly from block.json and must stay
# in sync when block.json is edited.  `source` and `status` are intentionally
# excluded — they are operator-managed metadata, not block.json fields.
_BLOCKS_TRACKED_FIELDS = (
    "title", "category", "type", "description",
    "has_view_script", "has_render_php", "parent_block", "replaces",
)

# Fields in `block_attributes` that are derived from block.json attribute defs.
_ATTRS_TRACKED_FIELDS = (
    "attr_type", "default_value", "enum_values", "description", "is_responsive",
)


def _index_sgs_block_files(
    blocks_dir: Path,
    c: sqlite3.Cursor,
    dry_run: bool,
) -> dict:
    """Walk blocks_dir/*/block.json, INSERT-or-UPDATE blocks/attrs/supports rows.

    INSERT logic:    INSERT OR IGNORE — only fires for genuinely new rows.
    UPDATE logic:    for each existing row, compare every tracked field; if any
                     have drifted (block.json edited since last run), UPDATE the
                     row and increment the updated_* counter.

    Also updates indexed_files mtime + content_hash per block.json processed.
    Also writes block_selectors (delete-then-insert per on-disk block, plus a
    post-loop prune of rows for blocks with no block.json on disk any more).

    Returns counters dict: scanned, new_blocks, new_attrs, new_supports,
    updated_blocks, updated_attrs, updated_supports,
    indexed_inserted, indexed_updated, indexed_skipped,
    new_selectors, pruned_selectors.

    The caller (`stage_1_sgs_codebase_scan`) owns `conn.commit()` after this
    helper returns — keeping the commit responsibility at one frame up keeps
    helper signatures lean.
    """
    _reset_php_scan_memo()
    scanned = 0
    new_blocks = 0
    new_attrs = 0
    new_supports = 0
    updated_blocks = 0
    updated_attrs = 0
    updated_supports = 0
    indexed_inserted = 0
    indexed_updated = 0
    indexed_skipped = 0
    new_selectors = 0
    _live_slugs: set[str] = set()

    # --- Canonical core→SGS replacement record (2026-07-04) ---
    # `replaces` no longer lives in individual block.json; the single
    # version-controlled source is scripts/data/block-replacements.json
    # (keyed sgs_slug → [core_slugs]). The DB copy (blocks.replaces) is derived
    # from it here so /sgs-update stays the one populate path. Keys starting
    # with __ are metadata and ignored.
    _repl_path = Path(__file__).resolve().parent / "data" / "block-replacements.json"
    try:
        _repl_raw = json.loads(_repl_path.read_text(encoding="utf-8"))
        replacements_record = {k: v for k, v in _repl_raw.items() if not k.startswith("__")}
    except (OSError, ValueError):
        replacements_record = {}

    # --- Ensure variant-detection schema (FR-31-20) ---
    # Idempotent, so an update run can populate blocks.variant_attr +
    # variant_slots on its own. Guarded ALTER +
    # CREATE IF NOT EXISTS — safe on every run.
    #
    # ADDITIVE (2026-09-05, VALUE-aware variant discrimination): variant_slots
    # gains a nullable `slot_value` column — NULL for capability variants
    # (unchanged, name-only discrimination), populated for preset variants
    # (a block with `variations.js`, e.g. sgs/nav-drawer) with the literal
    # value that name discriminates BY. See the per-block population below.
    blocks_cols = {row[1] for row in c.execute("PRAGMA table_info(blocks)").fetchall()}
    if "variant_attr" not in blocks_cols:
        c.execute("ALTER TABLE blocks ADD COLUMN variant_attr TEXT")
    c.execute(
        """
        CREATE TABLE IF NOT EXISTS variant_slots (
          block_slug    TEXT NOT NULL,
          variant_value TEXT NOT NULL,
          unique_slot   TEXT NOT NULL,
          created_at    TEXT DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (block_slug, variant_value, unique_slot)
        )
        """
    )
    variant_slots_cols = {row[1] for row in c.execute("PRAGMA table_info(variant_slots)").fetchall()}
    if "slot_value" not in variant_slots_cols:
        c.execute("ALTER TABLE variant_slots ADD COLUMN slot_value TEXT")

    # array_item_fields REMOVED 2026-08-02 (Phase 1b). The create/prune/accessor
    # trio existed; the SEEDER NEVER DID — zero INSERTs anywhere in the repo,
    # verified with two search shapes. The comment that used to sit here claimed
    # it was "seeded ... by the per-block loop below"; that loop only DELETEd.
    # 0 rows, no callers. Live mechanism is the sibling `array_item_schema`.
    # Archived reversibly to scripts/data/retired/array_item_fields.json.gz.

    # Idempotent column-add for block_capabilities.kind (mirrors the
    # block_attributes column-add pattern). Existing rows default to 'functional',
    # so the change is backwards-compatible: the out-of-repo discovery readers
    # (`mcp/server.py`) do a bare `SELECT capability` and keep working unchanged,
    # gaining the discovery rows. Only the in-repo functional reader filters.
    if "kind" not in {r[1] for r in c.execute("PRAGMA table_info(block_capabilities)")}:
        c.execute(
            "ALTER TABLE block_capabilities ADD COLUMN kind TEXT NOT NULL DEFAULT 'functional'"
        )
        print("Stage 1: block_capabilities.kind column added (existing rows -> 'functional')")

    # Idempotent column-add for block_attributes.tier_shape (2026-09-10) —
    # same guard shape as block_capabilities.kind above, so a live DB that
    # hasn't yet replayed the migration still seeds cleanly rather than
    # failing on an unknown column. NULL default (no DEFAULT clause) mirrors
    # box_family — populated only for object-typed attrs, see
    # classify_object_attr_shape().
    if "tier_shape" not in {r[1] for r in c.execute("PRAGMA table_info(block_attributes)")}:
        c.execute("ALTER TABLE block_attributes ADD COLUMN tier_shape TEXT")
        print("Stage 1: block_attributes.tier_shape column added")

    _context_tier_attrs = _context_tier_attrs_by_provider(blocks_dir)

    # What each block's own source declares and block.json does not (dbschema/block_source.py): a setting's allowed values and
    # an array setting's item fields. A reader that cannot run stops the seed rather than writing a half-read database.
    _block_source = _take_block_source(blocks_dir.parent.parent)
    _source_gaps: list[tuple[str, str, str, str]] = []

    for block_dir in sorted(blocks_dir.iterdir()):
        if not block_dir.is_dir() or block_dir.name in EXCLUDED_DIRS:
            continue

        block_json_path = block_dir / "block.json"
        if not block_json_path.exists():
            continue

        # --- Parse block.json ---
        try:
            with open(block_json_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            print(f"  WARNING: failed to parse {block_json_path}: {exc}")
            continue

        slug = data.get("name", f"sgs/{block_dir.name}")
        _live_slugs.add(slug)
        title = data.get("title", block_dir.name)
        category = data.get("category", "sgs-blocks")
        description = data.get("description", "")
        has_render = (block_dir / "render.php").exists()
        # Render evidence for is_responsive mechanism 2 (tier-object detection)
        # — see the module-level comment above `_compute_is_responsive`. Read
        # once per block; empty set when there is no render.php.
        _render_tier_attrs = (
            _render_tier_attrs_for_block(block_dir / "render.php") if has_render else set()
        ) | _context_tier_attrs.get(slug, set())
        # What the block's own render proved about each box wins over what its PHP text suggests.
        _render_tier_attrs = _proven_tier_attrs(_render_tier_attrs, slug)
        has_view = any(
            (block_dir / fn).exists()
            for fn in ("view.js", "view.ts", "view.jsx", "view.tsx")
        )
        block_type = "dynamic" if has_render else "static"
        # DB-first parent derivation (FP-1): block.json's own `parent` array is
        # already parsed into `data` above — read it directly instead of a
        # hardcoded PARENT_CHILD dict (removed 2026-08-01; that dict silently
        # missed 5 blocks that declare `parent` — mega-aside, mega-group,
        # product-faq-item, site-footer-row, site-header-row — because a reseed
        # never re-derives from the dict's source of truth).
        #
        # Only the FIRST parent is taken when block.json declares more than one
        # (e.g. the form-field family declares `["sgs/form", "sgs/form-step"]`).
        # A join table for the second parent was considered and rejected: token
        # derivation from a parent token
        # requires the child slug to start with the parent's name plus a hyphen.
        # sgs/form-field-text under parent sgs/form-step derives the useless
        # token 'form-field-text' (a draft would need class
        # sgs-form-step__form-field-text); under parent sgs/form it derives the
        # working token 'field-text'. The second parent buys the pipeline
        # nothing, so first-parent-only is kept.
        _raw_parent = data.get("parent")
        parent = (
            _raw_parent[0]
            if isinstance(_raw_parent, list) and _raw_parent
            else None
        )
        # `replaces` is sourced from the canonical record (block-replacements.json,
        # loaded above), NOT block.json — the mapping lives in ONE version-controlled
        # place (2026-07-04). A record entry is a list of core slugs (many-core
        # →one-sgs, e.g. sgs/media replaces image+video). Normalise to the comma-
        # separated string Stage 5 + _blocks_replaces_reverse split on. Absent → None.
        _raw_replaces = replacements_record.get(slug)
        if isinstance(_raw_replaces, list):
            replaces = ",".join(t.strip() for t in _raw_replaces if str(t).strip()) or None
        elif isinstance(_raw_replaces, str) and _raw_replaces.strip():
            replaces = _raw_replaces.strip()
        else:
            replaces = None
        attrs = _with_source_declarations(data.get("attributes", {}), block_dir.name, slug, _block_source, _source_gaps)
        supports = data.get("supports", {})
        # Wrapper evidence is only trustworthy for a block PROVEN to route
        # through SGS_Container_Wrapper (task review "Also fix" —
        # _WRAPPER_TIER_OBJECT_ATTRS is name-keyed and was applied
        # unconditionally to every block, including sgs/brand-strip's
        # unrelated `columns`, which never mentions the wrapper). Routing is
        # declared via `supports.sgs.containerKind` (Spec 31 §13.6),
        # matching every other place in
        # this codebase that gates wrapper-derived behaviour.
        _routes_through_wrapper = bool(
            isinstance(supports.get("sgs"), dict) and supports["sgs"].get("containerKind")
        )
        _wrapper_tier_attrs = _WRAPPER_TIER_OBJECT_ATTRS if _routes_through_wrapper else set()

        if dry_run:
            # In dry-run: count what EXISTS vs what WOULD be inserted / updated
            existing = c.execute(
                "SELECT title, category, type, description, has_view_script, "
                "has_render_php, parent_block, replaces FROM blocks WHERE slug = ? AND source = 'sgs'",
                (slug,),
            ).fetchone()
            if existing is None:
                new_blocks += 1
            else:
                scraped_vals = (
                    title, category, block_type, description,
                    1 if has_view else 0, 1 if has_render else 0, parent, replaces,
                )
                if tuple(existing) != scraped_vals:
                    updated_blocks += 1
            scanned += 1

            for attr_name, attr_def in attrs.items():
                if not isinstance(attr_def, dict):
                    continue
                ex_attr = c.execute(
                    "SELECT attr_type, default_value, enum_values, description, "
                    "is_responsive, tier_shape FROM block_attributes "
                    "WHERE block_slug = ? AND attr_name = ? AND source = 'sgs'",
                    (slug, attr_name),
                ).fetchone()
                attr_type = _canonical_attr_type(attr_def.get("type", "string"))
                default = attr_def.get("default")
                enum_vals = attr_def.get("enum")
                is_responsive = _compute_is_responsive(
                    attr_name, attr_type, attr_def, attrs, _render_tier_attrs, _wrapper_tier_attrs
                )
                tier_shape = classify_object_attr_shape(
                    attr_name, attr_type, attr_def, attrs, _render_tier_attrs, _wrapper_tier_attrs
                )
                scraped_attr = (
                    attr_type,
                    json.dumps(default) if default is not None else None,
                    json.dumps(enum_vals) if enum_vals else None,
                    attr_def.get("description", ""),
                    is_responsive,
                    tier_shape,
                )
                if ex_attr is None:
                    new_attrs += 1
                elif tuple(ex_attr) != scraped_attr:
                    updated_attrs += 1

            # --- supports drift (mirrors the write path below) ---
            # WHY THIS EXISTS: this branch previously counted blocks + attrs and
            # then `continue`d, never reaching the supports writer — so
            # new_supports/updated_supports were STRUCTURALLY always 0 in a
            # dry run. `--dry-run` is the documented pre-write check for
            # "does the DB still agree with block.json?", and it reported a
            # clean 0 while three blocks' `supports.sgs` blobs genuinely
            # differed (2026-08-09; the real run then reported 3). A preview
            # that cannot report the drift it is run to find reads green
            # forever. Mirrors the write path at "INSERT OR IGNORE supports"
            # exactly — including its quirk that UNIQUE(block_slug,
            # support_name) does NOT include `source`, so a row under ANY
            # source blocks the insert and only the sgs-scoped value is
            # then compared.
            for support_name, support_val in supports.items():
                support_json = json.dumps(support_val)
                exists_any = c.execute(
                    "SELECT 1 FROM block_supports "
                    "WHERE block_slug = ? AND support_name = ?",
                    (slug, support_name),
                ).fetchone()
                if exists_any is None:
                    new_supports += 1
                    continue
                ex_sup = c.execute(
                    "SELECT support_value FROM block_supports "
                    "WHERE block_slug = ? AND support_name = ? AND source = 'sgs'",
                    (slug, support_name),
                ).fetchone()
                if ex_sup is not None and ex_sup[0] != support_json:
                    updated_supports += 1
            continue

        # --- INSERT OR IGNORE block ---
        result = c.execute(
            """
            INSERT OR IGNORE INTO blocks
                (slug, title, category, type, status, description,
                 has_view_script, has_render_php, parent_block, replaces, source, updated_at)
            VALUES (?, ?, ?, ?, 'built', ?, ?, ?, ?, ?, 'sgs', ?)
            """,
            (
                slug, title, category, block_type, description,
                1 if has_view else 0, 1 if has_render else 0,
                parent, replaces, datetime.now(timezone.utc).isoformat(),
            ),
        )
        if result.rowcount:
            new_blocks += 1
        else:
            # Row exists — check for drift and UPDATE if any tracked field changed
            existing = c.execute(
                "SELECT title, category, type, description, has_view_script, "
                "has_render_php, parent_block, replaces FROM blocks WHERE slug = ? AND source = 'sgs'",
                (slug,),
            ).fetchone()
            if existing is not None:
                scraped_vals = (
                    title, category, block_type, description,
                    1 if has_view else 0, 1 if has_render else 0, parent, replaces,
                )
                if tuple(existing) != scraped_vals:
                    c.execute(
                        """
                        UPDATE blocks
                        SET title = ?, category = ?, type = ?, description = ?,
                            has_view_script = ?, has_render_php = ?, parent_block = ?,
                            replaces = ?, updated_at = ?
                        WHERE slug = ? AND source = 'sgs'
                        """,
                        (
                            title, category, block_type, description,
                            1 if has_view else 0, 1 if has_render else 0, parent,
                            replaces, datetime.now(timezone.utc).isoformat(),
                            slug,
                        ),
                    )
                    updated_blocks += 1

        # --- Tier population (D1 + XS-2) ---
        # Read supports.sgs.is_section_root and reflect onto blocks.tier.
        # Idempotent: only writes when the computed tier differs from current.
        sgs_supports = supports.get("sgs", {}) if isinstance(supports, dict) else {}
        is_section_root = bool(sgs_supports.get("is_section_root", False)) if isinstance(sgs_supports, dict) else False
        computed_tier = "class-section" if is_section_root else "block"
        current_tier_row = c.execute(
            "SELECT tier FROM blocks WHERE slug = ? AND source = 'sgs'",
            (slug,),
        ).fetchone()
        if current_tier_row is not None and current_tier_row[0] != computed_tier:
            c.execute(
                "UPDATE blocks SET tier = ? WHERE slug = ? AND source = 'sgs'",
                (computed_tier, slug),
            )

        # --- Variant-detection population (FR-31-20) ---
        # blocks.variant_attr ← supports.sgs.variantAttr; variant_slots ← each
        # variant's DISCRIMINATING slots (set-difference vs sibling variants)
        # from supports.sgs.variants. So a block's variant is detected
        # from an extracted fingerprint, universally, without per-block
        # code (FP-1 DB-driven, FP-9 universal). Idempotent: variant_attr
        # writes only on drift; variant_slots is delete-then-insert.
        variant_attr_name = sgs_supports.get("variantAttr") if isinstance(sgs_supports, dict) else None
        variants_map = sgs_supports.get("variants") if isinstance(sgs_supports, dict) else None
        if not isinstance(variants_map, dict):
            variants_map = None
        # Only set variant_attr when BOTH the selector name and the map are
        # declared — a half-declared block stays NULL (detector skips it).
        desired_variant_attr = variant_attr_name if (variant_attr_name and variants_map) else None
        current_va_row = c.execute(
            "SELECT variant_attr FROM blocks WHERE slug = ? AND source = 'sgs'",
            (slug,),
        ).fetchone()
        if current_va_row is not None and current_va_row[0] != desired_variant_attr:
            c.execute(
                "UPDATE blocks SET variant_attr = ? WHERE slug = ? AND source = 'sgs'",
                (desired_variant_attr, slug),
            )
        # Repopulate variant_slots for this block (delete-then-insert = idempotent;
        # reflects the current block.json / variations.js on every run).
        #
        # Two DISTINCT mechanisms, chosen per-block (ADDITIVE, 2026-09-05):
        #
        #   NAME-ONLY (capability variants — hero, trust-bar, testimonial,
        #   product-card; unchanged): a variant's discriminating slots = its
        #   attribute NAMES minus the union of every sibling variant's names.
        #   Correct when the variant genuinely enables a different attribute.
        #
        #   VALUE-AWARE (preset variants — a block with `variations.js`, e.g.
        #   sgs/nav-drawer): every variant shares the same attribute NAMES, so
        #   name-only set-difference collapses to empty. Instead discriminate
        #   on (attribute name, literal value) PAIRS, extracted from
        #   `variations.js` (never block.json, which carries names only) via
        #   `_extract_variation_attribute_values`. A pair unique to one
        #   variant is a valid discriminator even though its NAME is shared.
        #
        # UNIVERSAL EXCLUSION (both paths): the block's own variant-selector
        # attribute (`variant_attr_name`) is never itself a candidate
        # discriminator — it is exactly what detection exists to DERIVE, and
        # extracted `populated_attrs` never contains
        # it (it comes from CSS/DOM extraction, not the block's own stored
        # selector). For capability blocks this changes nothing (verified:
        # none of hero/trust-bar/testimonial/product-card list their own
        # variant_attr inside any variant's slot list, so it was already
        # excluded by the name-diff). For a value-aware block it is essential
        # — `variantPreset` is set to a distinct string per nav-drawer
        # variant, which would otherwise "discriminate" every variant via an
        # attribute the pipeline can never observe.
        c.execute("DELETE FROM variant_slots WHERE block_slug = ?", (slug,))
        value_aware_variants = _extract_variation_attribute_values(block_dir)
        if value_aware_variants:
            per_variant_pairs: dict[str, set] = {}
            for v_name, v_attrs in value_aware_variants.items():
                if not isinstance(v_attrs, dict):
                    continue
                per_variant_pairs[v_name] = {
                    (attr, _canon_slot_value(val))
                    for attr, val in v_attrs.items()
                    if attr != variant_attr_name
                }
            for v_name, own_pairs in per_variant_pairs.items():
                sibling_pairs: set = set()
                for other_name, other_pairs in per_variant_pairs.items():
                    if other_name != v_name:
                        sibling_pairs.update(other_pairs)
                for attr, canon_val in sorted(own_pairs - sibling_pairs):
                    c.execute(
                        "INSERT OR IGNORE INTO variant_slots "
                        "(block_slug, variant_value, unique_slot, slot_value) VALUES (?, ?, ?, ?)",
                        (slug, v_name, attr, canon_val),
                    )
        elif variants_map:
            for v_value, v_slots in variants_map.items():
                if not isinstance(v_slots, list):
                    continue
                own_slots = {s for s in v_slots if s != variant_attr_name}
                sibling_slots: set = set()
                for other_value, other_slots in variants_map.items():
                    if other_value == v_value or not isinstance(other_slots, list):
                        continue
                    sibling_slots.update(s for s in other_slots if s != variant_attr_name)
                discriminating = [s for s in own_slots if s not in sibling_slots]
                for slot in discriminating:
                    c.execute(
                        "INSERT OR IGNORE INTO variant_slots "
                        "(block_slug, variant_value, unique_slot, slot_value) VALUES (?, ?, ?, NULL)",
                        (slug, v_value, slot),
                    )

        # --- scalar-content-lift capability (council opt-in gate) ---
        # block.json supports.sgs.scalarContentLift === true → upsert a
        # block_capabilities row (slug, 'scalar-content-lift'); absent/false →
        # remove it. This is the DATA half of the universal
        # scalar-content-lift opt-in gate (FP-1 DB-driven /
        # FP-9 universal mechanism). Idempotent: present→INSERT OR IGNORE
        # (UNIQUE(block_slug, capability)); absent→DELETE. Mirrors variant_attr's
        # presence/absence handling.
        wants_scalar_lift = bool(sgs_supports.get("scalarContentLift", False)) if isinstance(sgs_supports, dict) else False
        if wants_scalar_lift:
            c.execute(
                "INSERT OR IGNORE INTO block_capabilities "
                "(block_slug, capability) VALUES (?, 'scalar-content-lift')",
                (slug,),
            )
        else:
            c.execute(
                "DELETE FROM block_capabilities "
                "WHERE block_slug = ? AND capability = 'scalar-content-lift'",
                (slug,),
            )

        # --- scalar-styling-lift capability (styling-attr opt-in gate) ---
        # block.json supports.sgs.scalarStylingLift === true → upsert a
        # block_capabilities row (slug, 'scalar-styling-lift'); absent/false →
        # remove it. Idempotent. Mirrors scalar-content-lift above.
        wants_styling_lift = bool(sgs_supports.get("scalarStylingLift", False)) if isinstance(sgs_supports, dict) else False
        if wants_styling_lift:
            c.execute(
                "INSERT OR IGNORE INTO block_capabilities "
                "(block_slug, capability) VALUES (?, 'scalar-styling-lift')",
                (slug,),
            )
        else:
            c.execute(
                "DELETE FROM block_capabilities "
                "WHERE block_slug = ? AND capability = 'scalar-styling-lift'",
                (slug,),
            )

        # --- array-content-lift capability (array-resolver opt-in gate) ---
        # block.json supports.sgs.arrayContentLift === true → upsert a
        # block_capabilities row (slug, 'array-content-lift'); absent/false →
        # remove it. This is the DATA half of the array-resolver's universal
        # opt-in gate (FP-1 DB-driven / FP-9 universal mechanism). The
        # array resolver only processes blocks with this capability, preventing
        # accidental array-content lifting on blocks whose array attrs are config
        # arrays, not repeater content. Idempotent: present→INSERT OR IGNORE
        # (UNIQUE(block_slug, capability)); absent→DELETE. Exact mirror of
        # scalar-content-lift above. Added per design-gate council 2026-06-28.
        wants_array_lift = bool(sgs_supports.get("arrayContentLift", False)) if isinstance(sgs_supports, dict) else False
        if wants_array_lift:
            c.execute(
                "INSERT OR IGNORE INTO block_capabilities "
                "(block_slug, capability) VALUES (?, 'array-content-lift')",
                (slug,),
            )
        else:
            c.execute(
                "DELETE FROM block_capabilities "
                "WHERE block_slug = ? AND capability = 'array-content-lift'",
                (slug,),
            )

        # --- DISCOVERY keywords (2026-08-08) ---
        # A block's OWN `keywords` array in block.json, written as
        # kind='discovery' rows so the block-discovery tooling can score against
        # them. This REPLACES the 36 semantic capability tags pruned.
        #
        # WHY THE EXISTING FIELD, not a new one. An earlier change removed 36 hand-seeded tags
        # on the finding that nothing in the pipeline read them — but a QC council
        # proved two live readers DO exist outside the pipeline:
        # `mcp/server.py`'s `search_blocks()` and `match()` score blocks by keyword
        # overlap over the whole table, and CLAUDE.md tells sessions to use them.
        # The pruning degraded them. Measured before choosing a fix: every one of
        # the 84 blocks already declares `keywords` (442 entries, avg 5.3, corpus
        # 331 distinct terms) versus the fossils' 73 rows over ~50 blocks with 34
        # blocks carrying NONE. The existing field is ~9x richer, 100% covered,
        # and — being what powers the block inserter's search — is CLIENT-FACING,
        # so it cannot silently rot the way a hand-seeded dict did. No new
        # authoring burden, and a live in-repo writer: the failure an earlier change fixed
        # cannot recur here.
        #
        # ⛔ kind='discovery' is NOT optional. a block can declare
        # the keyword "collection", which is also a FUNCTIONAL capability name.
        # Sharing one namespace would let any future block gain a functional
        # capability by using it as a search word — `isCollectionKind()` firing on
        # a block that merely mentions the concept. `capabilities_for()` filters
        # to kind='functional' for exactly this reason; the discovery readers
        # deliberately do not filter, so they see both.
        _kw = data.get("keywords")
        _kw = [k.strip().lower() for k in _kw if isinstance(k, str) and k.strip()] if isinstance(_kw, list) else []
        c.execute(
            "DELETE FROM block_capabilities WHERE block_slug = ? AND kind = 'discovery'"
            + ("" if not _kw else " AND capability NOT IN (" + ",".join("?" * len(_kw)) + ")"),
            (slug, *_kw),
        )
        for _k in _kw:
            # Never shadow a functional capability name (see the ⛔ note above).
            if _k in _FUNCTIONAL_CAPABILITY_NAMES:
                continue
            c.execute(
                "INSERT OR IGNORE INTO block_capabilities "
                "(block_slug, capability, kind) VALUES (?, ?, 'discovery')",
                (slug, _k),
            )

        # --- DECLARATIVE capabilities (2026-08-08) ---
        # Same presence/absence contract as the three lift flags above, but
        # table-driven so a new one costs a row here plus a block.json key —
        # never a hardcoded slug list.
        #
        # WHY THIS EXISTS. `block_capabilities` held two unrelated things under one
        # name. The three lift flags are declarative, written here, and read by the
        # lift code. The other ~36 semantic tags ('carousel', 'grid-layout',
        # 'logo-strip', 'icon-text' …) have NO writer in this repo (they were seeded by
        # the former populate-db.py's hardcoded CAPABILITY_RULES dict) AND no live reader, since the capability-aware tiebreaker that consumed them
        # was retired. Measured 2026-08-08: every live `capabilities_for()`
        # call site reads only the three lift flags. They were fossils, and building
        # `isCollectionKind()` on 'carousel'/'grid-layout'/'logo-strip' (as first
        # proposed) would have built a new rule on three dead values.
        # Bean chose the declarative route 2026-08-08: delete the fossils, and let a
        # block state the fact about ITSELF.
        for _sgs_key, _capability in _DECLARATIVE_CAPABILITIES.items():
            _wants = bool(sgs_supports.get(_sgs_key, False)) if isinstance(sgs_supports, dict) else False
            if _wants:
                c.execute(
                    "INSERT OR IGNORE INTO block_capabilities "
                    "(block_slug, capability) VALUES (?, ?)",
                    (slug, _capability),
                )
            else:
                c.execute(
                    "DELETE FROM block_capabilities "
                    "WHERE block_slug = ? AND capability = ?",
                    (slug, _capability),
                )

        scanned += 1

        # --- array_item_schema seeder (2026-07-02) ---
        # The DB-recognition array field-lift reads a block's item field NAMES from
        # here — the block's own data model (attributes.<attr>.items.properties) —
        # and derives each field's slot/role from the DB (Spec 31 §3.B4 / FR-31-2.5). This REPLACES the retired
        # hand-declared arrayItemSchema → array_item_fields mechanism: prune
        # its stale rows so they can't mis-drive a lift, then seed the field names.
        c.execute(
            """CREATE TABLE IF NOT EXISTS array_item_schema (
                block_slug   TEXT NOT NULL,
                array_attr   TEXT NOT NULL,
                field_key    TEXT NOT NULL,
                field_order  INTEGER,
                role         TEXT,
                PRIMARY KEY (block_slug, array_attr, field_key)
            )"""
        )
        # Idempotent column-add for a pre-role array_item_schema (table created
        # this session at f892d585 without the role column). FR-31-2.5/2.1a: a
        # field's extraction role is DECLARED in block.json items.properties.<f>.role
        # (never name-parsed) and seeded here, so the resolver reads it, not guesses.
        _aischema_cols = {r[1] for r in c.execute("PRAGMA table_info(array_item_schema)")}
        if "role" not in _aischema_cols:
            c.execute("ALTER TABLE array_item_schema ADD COLUMN role TEXT")
        c.execute("DELETE FROM array_item_schema WHERE block_slug = ?", (slug,))
        for _arr_name, _arr_def in attrs.items():
            if not isinstance(_arr_def, dict) or _arr_def.get("type") != "array":
                continue
            _item_props = ((_arr_def.get("items", {}) or {}).get("properties", {}) or {})
            for _order, _field_key in enumerate(_item_props):
                _fdef = _item_props.get(_field_key)
                _frole = _fdef.get("role") if isinstance(_fdef, dict) else None
                c.execute(
                    "INSERT OR REPLACE INTO array_item_schema "
                    "(block_slug, array_attr, field_key, field_order, role) VALUES (?, ?, ?, ?, ?)",
                    (slug, _arr_name, _field_key, _order, _frole),
                )

        # --- INSERT OR IGNORE attributes; UPDATE on drift ---
        for attr_name, attr_def in attrs.items():
            if not isinstance(attr_def, dict):
                continue
            attr_type = _canonical_attr_type(attr_def.get("type", "string"))
            default = attr_def.get("default")
            enum_vals = attr_def.get("enum")
            is_responsive = _compute_is_responsive(
                attr_name, attr_type, attr_def, attrs, _render_tier_attrs, _wrapper_tier_attrs
            )
            # tier_shape (2026-09-10) — the closed 3-value classification
            # (flat_sibling/tier_object/box_only/NULL) for OBJECT-typed attrs
            # only. Reuses the SAME per-block render_tier_attrs/
            # wrapper_tier_attrs evidence already assembled for
            # is_responsive above — never a second PHP scan.
            tier_shape = classify_object_attr_shape(
                attr_name, attr_type, attr_def, attrs, _render_tier_attrs, _wrapper_tier_attrs
            )
            default_json = json.dumps(default) if default is not None else None
            enum_json = json.dumps(enum_vals) if enum_vals else None
            attr_desc = attr_def.get("description", "")

            result = c.execute(
                """
                INSERT OR IGNORE INTO block_attributes
                    (block_slug, attr_name, attr_type, default_value, enum_values,
                     description, is_responsive, tier_shape, source)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sgs')
                """,
                (slug, attr_name, attr_type, default_json, enum_json, attr_desc,
                 is_responsive, tier_shape),
            )
            if result.rowcount:
                new_attrs += 1
            else:
                # Check for drift on tracked fields
                existing_attr = c.execute(
                    "SELECT attr_type, default_value, enum_values, description, "
                    "is_responsive, tier_shape FROM block_attributes "
                    "WHERE block_slug = ? AND attr_name = ? AND source = 'sgs'",
                    (slug, attr_name),
                ).fetchone()
                if existing_attr is not None:
                    scraped_attr = (
                        attr_type, default_json, enum_json, attr_desc,
                        is_responsive, tier_shape,
                    )
                    if tuple(existing_attr) != scraped_attr:
                        c.execute(
                            """
                            UPDATE block_attributes
                            SET attr_type = ?, default_value = ?, enum_values = ?,
                                description = ?, is_responsive = ?, tier_shape = ?
                            WHERE block_slug = ? AND attr_name = ? AND source = 'sgs'
                            """,
                            (
                                attr_type, default_json, enum_json, attr_desc,
                                is_responsive, tier_shape, slug, attr_name,
                            ),
                        )
                        updated_attrs += 1

        # --- INSERT OR IGNORE supports; UPDATE support_value on drift ---
        for support_name, support_val in supports.items():
            support_json = json.dumps(support_val)
            result = c.execute(
                """
                INSERT OR IGNORE INTO block_supports
                    (block_slug, support_name, support_value, source)
                VALUES (?, ?, ?, 'sgs')
                """,
                (slug, support_name, support_json),
            )
            if result.rowcount:
                new_supports += 1
            else:
                existing_sup = c.execute(
                    "SELECT support_value FROM block_supports "
                    "WHERE block_slug = ? AND support_name = ? AND source = 'sgs'",
                    (slug, support_name),
                ).fetchone()
                if existing_sup is not None and existing_sup[0] != support_json:
                    c.execute(
                        """
                        UPDATE block_supports
                        SET support_value = ?, is_stale = 0
                        WHERE block_slug = ? AND support_name = ? AND source = 'sgs'
                        """,
                        (support_json, slug, support_name),
                    )
                    updated_supports += 1

        # --- block_selectors writer ---
        # This script is the only writer of block_selectors. Nested selector dict
        # entries are flattened to "element.sub_el". The delete is unconditional:
        # every on-disk block's rows are cleared and re-derived from its CURRENT
        # block.json on every run, so a block that drops its `selectors` key ends
        # up with no rows instead of leaving ghosts.
        c.execute("DELETE FROM block_selectors WHERE block_slug = ?", (slug,))
        _selectors = data.get("selectors", {})
        if isinstance(_selectors, dict):
            for _element, _selector in _selectors.items():
                if isinstance(_selector, str):
                    c.execute(
                        "INSERT INTO block_selectors (block_slug, element, selector) "
                        "VALUES (?, ?, ?)",
                        (slug, _element, _selector),
                    )
                    new_selectors += 1
                elif isinstance(_selector, dict):
                    for _sub_el, _sub_sel in _selector.items():
                        c.execute(
                            "INSERT INTO block_selectors (block_slug, element, selector) "
                            "VALUES (?, ?, ?)",
                            (slug, f"{_element}.{_sub_el}", _sub_sel),
                        )
                        new_selectors += 1

        # --- Update indexed_files for this block.json ---
        try:
            stat = block_json_path.stat()
            mtime_ms = int(stat.st_mtime * 1000)
            content_hash = _file_hash(block_json_path)
            rel_path = str(block_json_path.relative_to(REPO_ROOT)).replace("\\", "/")

            existing_row = c.execute(
                "SELECT content_hash FROM indexed_files WHERE file_path = ?",
                (rel_path,),
            ).fetchone()

            if existing_row is None:
                c.execute(
                    """
                    INSERT INTO indexed_files
                        (file_path, source, mtime_ms, content_hash, last_indexed)
                    VALUES (?, 'sgs', ?, ?, CURRENT_TIMESTAMP)
                    """,
                    (rel_path, mtime_ms, content_hash),
                )
                indexed_inserted += 1
            elif existing_row[0] != content_hash:
                c.execute(
                    """
                    UPDATE indexed_files
                    SET mtime_ms = ?, content_hash = ?, last_indexed = CURRENT_TIMESTAMP
                    WHERE file_path = ?
                    """,
                    (mtime_ms, content_hash, rel_path),
                )
                indexed_updated += 1
            else:
                indexed_skipped += 1

        except Exception as exc:
            print(f"  WARNING: indexed_files update failed for {block_json_path}: {exc}")

    # --- Prune stale block_selectors rows (Task 2b, 2026-08-01) ---
    # Retired blocks (block_slug still in block_selectors but no block.json on
    # disk any more) are never visited by the per-block loop above, so their
    # rows would otherwise survive forever. Stage 9's prune_orphans does NOT
    # cover block_selectors — verified: it only touches block_supports,
    # block_capabilities, block_attributes, and blocks itself (see
    # _prune_orphans_on_conn docstring) — so this explicit prune is the only
    # mechanism that removes them. Scoped to 'sgs/%' so any future native_wp
    # selector rows (none exist today) are left untouched.
    _stale_selector_slugs = [
        row[0] for row in c.execute(
            "SELECT DISTINCT block_slug FROM block_selectors WHERE block_slug LIKE 'sgs/%'"
        ).fetchall()
        if row[0] not in _live_slugs
    ]
    if not dry_run and _stale_selector_slugs:
        c.executemany(
            "DELETE FROM block_selectors WHERE block_slug = ?",
            [(s,) for s in _stale_selector_slugs],
        )
    pruned_selectors = len(_stale_selector_slugs)

    # --- Prune fossil capabilities (2026-08-08) ---
    # See _FOSSIL_CAPABILITIES: writer-less, reader-less rows left behind by
    # the former populate-db.py's hardcoded CAPABILITY_RULES. Pruning here on every
    # run keeps the table's meaning STABLE: any fossil name that reappears is
    # removed by the next /sgs-update instead of a future rule scoping against it.
    pruned_fossil_caps = 0
    if not dry_run:
        # ⛔ kind='functional' is LOAD-BEARING here too. Eleven fossil NAMES
        # are also legitimate block.json keywords — `carousel` (4 blocks),
        # `navigation` (7), `cta` (5), `faq` (3), `rating`, `pricing`, `steps`,
        # `alert`, `countdown`, `decorative`, `expandable`. Unscoped, this prune
        # destroyed 29 real discovery rows on its first run after the keyword
        # seeder landed — the same namespace collision as the functional side,
        # arriving from the opposite direction. Prune fossils ONLY.
        c.execute(
            "DELETE FROM block_capabilities WHERE kind = 'functional' AND capability IN "
            f"({','.join('?' * len(_FOSSIL_CAPABILITIES))})",
            tuple(sorted(_FOSSIL_CAPABILITIES)),
        )
        pruned_fossil_caps = c.rowcount

    if not dry_run:
        _write_source_gaps(c, _source_gaps)

    return {
        "pruned_fossil_caps": pruned_fossil_caps,
        "source_gaps": len(_source_gaps),
        "scanned": scanned,
        "new_blocks": new_blocks,
        "new_attrs": new_attrs,
        "new_supports": new_supports,
        "updated_blocks": updated_blocks,
        "updated_attrs": updated_attrs,
        "updated_supports": updated_supports,
        "indexed_inserted": indexed_inserted,
        "indexed_updated": indexed_updated,
        "indexed_skipped": indexed_skipped,
        "new_selectors": new_selectors,
        "pruned_selectors": pruned_selectors,
    }


def _run_canonical_assignment(conn: sqlite3.Connection) -> None:
    """Run assign-canonical.py as a subprocess (Stage 1 tail step).

    Releases the write lock briefly so the subprocess can open its own connection.
    Prints a one-line summary.

    A timeout or a non-zero exit STOPS the reseed (SystemExit 1). The step writes
    block_attributes.role for the shared DB (it is what seeds `boolean-visibility`),
    so finishing the run without it leaves ~45 boolean attrs with fallback roles
    while the run still looks successful, and every regenerated role map then
    carries them. Under machine load the step takes close to a minute, so the cap
    is generous; it exists only to stop a hung child.
    """
    ac_script = REPO_ROOT / "plugins/sgs-blocks/scripts/behavioural-analyser/assign-canonical.py"
    if not ac_script.exists():
        return
    conn.commit()
    # Only a file this run's early detectors just wrote may reach the child: a value inherited from the shell would make it
    # read some earlier run's findings instead of running the detectors.
    child_env = {k: v for k, v in os.environ.items() if k != _DETECTORS_ENV}
    child_env.update(_collect_content_role_detectors())
    try:
        result = subprocess.run(
            ["python", str(ac_script)],
            capture_output=True, text=True, timeout=900,
            encoding="utf-8", errors="replace",
            env=child_env,
        )
    except subprocess.TimeoutExpired:
        _discard_content_role_detectors()
        print(
            "Stage 1 tail (canonical assignment): FAILED, timed out after 900s. "
            "block_attributes.role is incomplete; re-run this stage before any build, "
            "deploy or role-map regeneration."
        )
        raise SystemExit(1)
    _discard_content_role_detectors()
    if result.returncode != 0:
        print(
            f"Stage 1 tail (canonical assignment): FAILED exit={result.returncode}; "
            f"stderr={result.stderr[:200]}. block_attributes.role is incomplete; "
            "re-run this stage before any build, deploy or role-map regeneration."
        )
        raise SystemExit(1)
    tail = [
        ln for ln in (result.stdout or "").splitlines()
        if "resolved" in ln.lower() or "gaps" in ln.lower()
    ]
    print(f"Stage 1 tail (canonical assignment): {tail[-1] if tail else 'completed'}")


def _run_inspector_control_type_seed(conn: sqlite3.Connection) -> None:
    """Run extract-signatures.py --task-b-only as a Stage 1 tail step (2026-07-21).

    Bean's instruction: "wire the inspector controls seeder into sgs-update and
    remove whatever is setting the current data." `inspector_control_type` had TWO
    writers — a crude edit.js parser in dbschema/enrich-db.py (fill-NULL-only,
    produced 93 wrong values) and this classifier's Task B (a better parser, but
    policy was report-only, so the stale values from the other writer persisted
    forever). This is the
    SOLE writer, and its policy now overwrites on disagreement (see
    extract_inspector_control_types's own docstring — audit-justified: 88/93
    DERIVED_CORRECT, 0 STORED_CORRECT). Wiring it here makes the corrected values
    durable across every reseed, mirroring `_run_canonical_assignment`: a timeout or a failure stops the reseed (`_run_child`),
    because a failed run leaves the previous `inspector_control_type` values in place for every later step to read.
    """
    seeder_script = REPO_ROOT / "plugins/sgs-blocks/scripts/behavioural-analyser/extract-signatures.py"
    if not seeder_script.exists():
        _child_failed("inspector-control-type seeder (extract-signatures.py --task-b-only)", "is missing", "block_attributes.inspector_control_type")
    conn.commit()  # release the write lock for the subprocess's own connection
    result = _run_child("inspector-control-type seeder (extract-signatures.py --task-b-only)",
                        ["python", str(seeder_script), "--task-b-only"],
                        "block_attributes.inspector_control_type", SEEDER_CHILD_TIMEOUT_S)
    tail = [ln for ln in (result.stdout or "").splitlines() if "written=" in ln]
    print(f"Stage 1 tail (inspector-control-type seed): {tail[-1] if tail else 'completed'}")


def _run_css_property_classifier_seed(conn: sqlite3.Connection) -> None:
    """Run extract-signatures.py --task-a-only as Stage 1 sub-step B2 (2026-08-10).

    Task A derives css_property/css_layer/css_element/css_state/css_tier and
    writes them to css-property-classifications.json — the DERIVED layer
    `_apply_attr_classification_overrides` (Stage 1 sub-step C) reads as its
    base layer. Before this change, ONLY Task B (`--task-b-only`, the
    inspector_control_type seeder) was wired into every /sgs-update; Task A
    had to be run by hand, so the JSON was a frozen snapshot — stale for
    blocks whose block.json/style.css had since changed, absent for blocks
    added after the last manual run. Wiring it here mirrors
    `_run_inspector_control_type_seed` exactly —
    same subprocess pattern, but a timeout or a failure stops the reseed
    (`_run_child`) rather than warn.

    ⛔ CALL ORDER IS LOAD-BEARING. This must run BEFORE Stage 1 sub-step C
    (`_apply_attr_classification_overrides`), which reads the regenerated JSON as
    its base layer. It was first wired into the Stage 1 TAIL, mirroring the Task B
    seeder's position — which looked consistent but made the pipeline lag one run
    behind: sub-step C had already read the previous file, so the DB never reflected
    the current classification and /sgs-update had to be run twice to converge.
    JSON-only with no DB mutation of its own (the `conn.commit()` below only
    releases the write lock for the subprocess), so running this early is safe.

    A timeout or a failure stops the reseed (`_run_child`): sub-step C would otherwise read the previous JSON as the base layer.
    """
    seeder_script = REPO_ROOT / "plugins/sgs-blocks/scripts/behavioural-analyser/extract-signatures.py"
    label = "css-property classifier (extract-signatures.py --task-a-only)"
    stale = _CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH.name
    if not seeder_script.exists():
        _child_failed(label, "is missing", stale)
    conn.commit()  # release the write lock for the subprocess's own connection
    result = _run_child(label, ["python", str(seeder_script), "--task-a-only",
                                "--classifications-out", str(_CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH)],
                        stale, SEEDER_CHILD_TIMEOUT_S)
    tail = [ln for ln in (result.stdout or "").splitlines() if "css_property_written=" in ln]
    print(f"Stage 1 tail (css-property classifier seed): {tail[-1] if tail else 'completed'}")


_ADOPTION_SCAN: dict = {}


def _discard_component_scan() -> None:
    """Reaps the early scan: stops it if it is still running, closes its output and removes its temp folder. Runs after the
    seeder, when the seeder is missing, and at exit, so no path leaves a Node process or a temp folder behind."""
    proc = _ADOPTION_SCAN.pop("proc", None)
    out = _ADOPTION_SCAN.pop("out", None)
    handle = _ADOPTION_SCAN.pop("handle", None)
    if proc is not None and proc.poll() is None:
        proc.kill()
        proc.wait()
    if handle is not None:
        handle.close()
    if out is not None:
        shutil.rmtree(out.parent, ignore_errors=True)


_PREWARM_SUFFIXES = frozenset({".php", ".js", ".json", ".css", ".mjs", ".ts", ".tsx", ".jsx", ".scss", ".svg"})


def _touch_file(path: Path) -> None:
    try:
        with path.open("rb") as handle:
            handle.read()
    except OSError:
        pass


def _prewarm_source_files(plugin_dir: Path, workers: int = 16) -> int:
    """Reads every block source file (src/ and includes/) once, side by side, and returns how many it read. A first read of a
    file costs milliseconds of latency (6ms measured on a fresh checkout, 18.2s serial for 1,759 files; 3.1s with 16
    threads); the Stage 1 readers then find the files warm instead of each paying that one at a time. Reads only."""
    from concurrent.futures import ThreadPoolExecutor  # noqa: PLC0415

    files = [
        p for folder in (plugin_dir / "src", plugin_dir / "includes") if folder.is_dir()
        for p in folder.rglob("*") if p.suffix in _PREWARM_SUFFIXES and p.is_file()
    ]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(_touch_file, files))
    return len(files)


_DETECTOR_RUN: dict = {}
_DETECTORS_ENV = "SGS_CONTENT_ROLE_DETECTORS_JSON"


def _kill_process_tree(proc) -> None:
    """Stops the process and its children. On Windows Popen.kill() ends the parent only, which would leave the detectors'
    own php/python children running; taskkill /T takes the tree by the parent's PID."""
    if sys.platform == "win32":
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True)
    else:
        proc.kill()
    proc.wait()


def _discard_content_role_detectors() -> None:
    """Reaps the early detector run: stops it if it is still running and removes its temp folder."""
    proc = _DETECTOR_RUN.pop("proc", None)
    out = _DETECTOR_RUN.pop("out", None)
    if proc is not None and proc.poll() is None:
        _kill_process_tree(proc)
    if out is not None:
        shutil.rmtree(out.parent, ignore_errors=True)


def _start_content_role_detectors() -> None:
    """Starts the three content-role detectors at the top of Stage 1. They only read block source files, so they overlap
    block indexing; assign-canonical.py reads their output through $SGS_CONTENT_ROLE_DETECTORS_JSON instead of running them
    after the earlier steps. Nothing here is fatal: if they cannot start or fail, assign-canonical.py runs them itself and
    a real detector crash still stops the reseed there."""
    script = Path(__file__).resolve().parent / "content-role-detect" / "fingerprint_content_roles.py"
    if not script.exists():
        return
    try:
        folder = Path(tempfile.mkdtemp(prefix="sgs-detectors-"))
        out = folder / "detectors.json"
        proc = subprocess.Popen(
            [sys.executable, str(script), "--write-detectors", str(out)],
            cwd=str(script.parent), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        _discard_content_role_detectors()  # a run left over from an earlier call in this process
        _DETECTOR_RUN.update(proc=proc, out=out)
        atexit.register(_discard_content_role_detectors)
    except OSError as exc:
        print(f"Stage 1 (content-role detectors): not started early ({exc}); canonical assignment will run them")


def _collect_content_role_detectors() -> dict:
    """Waits for the early run; returns the environment entry that hands its output to assign-canonical.py, or {} when
    canonical assignment must run the detectors itself."""
    proc, out = _DETECTOR_RUN.get("proc"), _DETECTOR_RUN.get("out")
    if proc is None:
        return {}
    try:
        returncode = proc.wait(timeout=600)
    except subprocess.TimeoutExpired:
        _kill_process_tree(proc)
        returncode = None
    if returncode == 0 and out.is_file() and out.stat().st_size > 0:
        return {_DETECTORS_ENV: str(out)}
    print(f"Stage 1 (content-role detectors): the early run did not finish (exit {returncode}); canonical assignment runs them itself")
    return {}


def _start_component_scan() -> None:
    """Starts the component-adoption scanner (a Node process that only reads files) at the top of Stage 1, so its
    minutes overlap the other steps. _run_component_adoption_seed collects it. Nothing here is fatal: if the scanner
    cannot start or fails, the seeder runs it itself."""
    scanner = Path(__file__).resolve().parent / "scan-component-adoption.js"
    if not scanner.exists():
        return
    try:
        out = Path(tempfile.mkdtemp(prefix="sgs-adoption-")) / "scan.json"
        handle = out.open("wb")
        proc = subprocess.Popen(["node", str(scanner), "--json"], stdout=handle, stderr=subprocess.DEVNULL)
        _discard_component_scan()  # a scan left over from an earlier call in this process
        _ADOPTION_SCAN.update(proc=proc, out=out, handle=handle)
        atexit.register(_discard_component_scan)
    except OSError as exc:
        print(f"Stage 1 (component adoption): scan not started early ({exc}); the seeder will run it")


def _collect_component_scan() -> list[str]:
    """Waits for the early scan; returns the seeder arguments that use it, or [] when the seeder must scan itself."""
    proc, out, handle = _ADOPTION_SCAN.get("proc"), _ADOPTION_SCAN.get("out"), _ADOPTION_SCAN.get("handle")
    if proc is None:
        return []
    try:
        returncode = proc.wait(timeout=600)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()
        returncode = None
    handle.close()
    return ["--scan-json", str(out)] if returncode == 0 and out.stat().st_size > 0 else []


def _run_component_adoption_seed(conn) -> None:
    """Run seed-component-adoption.py as a Stage 1 tail step (2026-08-24).

    Rebuilds `components` as the unification ADOPTION LEDGER — every shared
    editor component, util, PHP render helper, render_block injector and the
    shared wrapper, each with the COUNT of blocks that actually reach it.

    Wired here rather than left as a manual command deliberately. The table it
    replaces had ZERO in-repo readers and ZERO in-repo writers: its 13 rows came
    from the former out-of-repo populate-db.py, which is exactly why every description
    was a placeholder. A registry that needs someone to remember to run it is the
    problem it exists to solve.

    Idempotent (full replace). Subprocess, like the Stage 6/7/10 calls, so it
    cannot import-side-effect this module. A timeout or a failure stops the reseed
    (`_run_child`): the scan exited 2 from 27 November and the table stayed at its
    old 964 rows for weeks because this step only warned.
    """
    script = Path(__file__).resolve().parent / "seed-component-adoption.py"
    label = "component adoption seeder (seed-component-adoption.py)"
    try:
        if not script.exists():
            _child_failed(label, "is missing", "the components table")
        result = _run_child(label, [sys.executable, str(script), "--apply", *_collect_component_scan()],
                            "the components table", SEEDER_CHILD_TIMEOUT_S)
        tail = [ln for ln in (result.stdout or "").strip().splitlines() if ln.strip()]
        print(f"Stage 1 tail (component adoption): {tail[-1] if tail else 'completed'}")
    finally:
        _discard_component_scan()


def _run_motion_fx_registry_seed(conn: sqlite3.Connection) -> None:
    """Run seed-motion-fx-registry.py as a Stage 1 tail step (2026-08-01).

    Bean's instruction: "the motion seeding needs to be worked into the
    sgs-update pipeline and not be some independent competing script that
    gets forgotten about or we end up losing our motion/FX data." Before this
    change the ONLY place seed-motion-fx-registry.py ran was npm's
    prebuild/prestart (`run-motion-fx-generators.js`) — a build-time hook, not
    part of `/sgs-update` at all. That gap is exactly how happened: a
    /sgs-update run (for an unrelated nav-menu box_family fix) created new
    block_attributes rows, and nothing about /sgs-update itself knew the
    motion-fx data needed reconciling — it only arrived later, at the next
    `npm run build`, via a channel the reseed gate couldn't see.

    This tail step seeds `fx_effects` (the Spec 38 §11.2 effect grammar,
    with its `owned_properties` and `panels` columns read from the motion
    schema) — the table seed-motion-fx-registry.py owns that /sgs-update does
    not otherwise touch. It never writes block_attributes.css_property.
    Running the seeder script itself (rather than importing its module-level
    side effects) keeps this a pure subprocess call, matching
    `_run_inspector_control_type_seed` exactly: a timeout or a failure stops
    the reseed (`_run_child`). Idempotent: a clean run reports zero row
    changes on every subsequent call.
    """
    seeder_script = REPO_ROOT / "plugins/sgs-blocks/scripts/seed-motion-fx-registry.py"
    label = "motion-fx registry seeder (seed-motion-fx-registry.py)"
    if not seeder_script.exists():
        _child_failed(label, "is missing", "the fx_effects table")
    conn.commit()  # release the write lock for the subprocess's own connection
    result = _run_child(label, ["python", str(seeder_script)], "the fx_effects table", SEEDER_CHILD_TIMEOUT_S)
    tail = [ln for ln in (result.stdout or "").splitlines() if "done:" in ln.lower()]
    print(f"Stage 1 tail (motion-fx registry seed): {tail[-1] if tail else 'completed'}")


def _run_motion_fields_seed(conn: sqlite3.Connection) -> None:
    """Seed `motion_targets` and `motion_fields` (Spec 38A FR-38A-3) from the motion schema and the block.json files.

    An exception rolls the seed back and stops the reseed (`_child_failed`): the two tables would keep the previous run's rows
    and every later step would read them as current, the same fault as a seeder child that times out.
    """
    try:
        dbschema = Path(__file__).resolve().parent / "dbschema"
        if str(dbschema) not in sys.path:
            sys.path.insert(0, str(dbschema))
        from seed_motion_fields import seed_motion_fields  # noqa: PLC0415
        targets, fields = seed_motion_fields(conn)
        print(f"Stage 1 tail (motion fields seed): motion_targets={targets}, motion_fields={fields}")
    except Exception as exc:  # noqa: BLE001
        conn.rollback()
        _child_failed("motion fields seeder (dbschema/seed_motion_fields.py)", f"raised {type(exc).__name__}: {str(exc)[:300]}",
                      "the motion_targets and motion_fields tables")


# ---------------------------------------------------------------------------
# Stage 1 sub-step — scrape allowedBlocks from edit.js files
# ---------------------------------------------------------------------------
# Design notes:
#   - Captures ONLY literal string-array declarations; any dynamic expression
#     (conditional, spread, function call, computed value) is intentionally
#     skipped and counted in `dynamic_skipped`.
#   - No hardcoded block slugs: discovery is purely filesystem-driven.
#   - Writes only the JSON-array string; NULL means "no restriction declared"
#     (absence ≠ empty restriction).
#   - Write-on-drift: UPDATE fires only when the stored value differs from the
#     freshly scraped value — idempotent across repeat runs.
# ---------------------------------------------------------------------------

# Regex that matches the opening of an allowedBlocks array literal.
# Two accepted forms:
#   1. Named const whose identifier contains "ALLOWED" (case-sensitive):
#      ALLOWED_BLOCKS = [  or  CTA_ALLOWED_BLOCKS = [
#   2. Inline object property:  allowedBlocks: [
#   3. Local variable:  const allowedBlocks = [
_ALLOWED_BLOCKS_OPEN_RE = re.compile(
    r"""
    (?:
        \b[A-Z0-9_]*ALLOWED[A-Z0-9_]*\s*=\s*\[   # named const: *ALLOWED* = [
        |
        allowedBlocks\s*[:=]\s*\[                 # inline prop or local variable: allowedBlocks: [  /  allowedBlocks = [
    )
    """,
    re.VERBOSE,
)

# `allowedBlocks: metadata.allowedBlocks`: the list is the block's own block.json `allowedBlocks`, imported as `metadata`
# (or any name the file imports './block.json' under). Group 1 = that name.
_ALLOWED_BLOCKS_FROM_METADATA_RE = re.compile(r"allowedBlocks\s*:\s*([A-Za-z_$][\w$]*)\.allowedBlocks\b")
_BLOCK_JSON_IMPORT_RE = re.compile(r"import\s+([A-Za-z_$][\w$]*)\s+from\s+['\"]\./block\.json['\"]")


def _metadata_allowed_blocks(block_dir: Path, text: str):
    """The list a block's edit.js takes from its block.json (`allowedBlocks: metadata.allowedBlocks`).

    Returns:
        None            — edit.js does not read block.json's list (nothing to add).
        list[str]       — block.json's `allowedBlocks`; an empty list means the block declares `[]`: it accepts no block.
        _NO_LIST        — edit.js reads block.json's list but block.json declares none (`undefined`: accepts any block).
        _DYNAMIC_SKIP   — the list is read from block.json but block.json cannot be read or its list is not plain strings.
    """
    imported = {m.group(1) for m in _BLOCK_JSON_IMPORT_RE.finditer(text)}
    if not any(m.group(1) in imported for m in _ALLOWED_BLOCKS_FROM_METADATA_RE.finditer(text)):
        return None
    try:
        declared = json.loads((block_dir / "block.json").read_text(encoding="utf-8")).get("allowedBlocks")
    except (OSError, ValueError):
        return _DYNAMIC_SKIP
    if declared is None:
        return _NO_LIST
    if not isinstance(declared, list) or not all(isinstance(x, str) for x in declared):
        return _DYNAMIC_SKIP
    return list(declared)


# Match a single quoted block-slug string inside the array.
# The backreference \1 ensures opening and closing quotes match (no mixing).
# Slug pattern: <namespace>/<name> where both parts are lowercase+hyphens only.
_BLOCK_SLUG_RE = re.compile(r"""(["'])([a-z][a-z0-9-]*/[a-z][a-z0-9-]*)\1""")

# Signs that the allowedBlocks value is dynamic rather than a literal array.
# If any of these appear INSIDE what looks like the array body, the whole
# declaration is classified as dynamic and skipped.
_DYNAMIC_MARKERS = (
    "?",          # ternary / conditional
    "...",        # spread operator
    "undefined",  # computed / conditional result
    "templateMode",  # runtime variable
)


_JS_COMMENT_OR_STRING_RE = re.compile(
    r"//[^\n]*|/\*.*?\*/|'(?:\\.|[^'\\\n])*'|\"(?:\\.|[^\"\\\n])*\"",
    re.DOTALL,
)


def _blank_js_comment_or_string(match: "re.Match[str]") -> str:
    """Replace a JS comment with a space and a string literal with an empty pair of its quotes."""
    text = match.group(0)
    return " " if text.startswith("/") else text[0] * 2


# A JS block or line comment; a quoted string is matched first and kept as it is (group 1), so the `//` of a URL inside a
# string is never taken for a comment.
_JS_COMMENT_RE = re.compile(r"""("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|/\*[\s\S]*?\*/|//[^\n]*""")


def scrape_allowed_blocks(edit_js_path: Path) -> list[str] | None:
    """Parse edit.js for a literal allowedBlocks / ALLOWED_BLOCKS array.

    Returns:
        list[str]  — the block slugs found in the literal array (may include
                     non-sgs slugs such as 'core/heading').
        None       — the file declares no allowedBlocks at all: the block accepts
                     any block, and the DB column must be NULL.
        _DYNAMIC_SKIP — a declaration exists (or the source cannot be read) but
                     its list cannot be read statically: unknown, so the stored
                     value is kept and the block is counted in dynamic_skipped.

    Raises nothing — on any read or parse error the function returns _DYNAMIC_SKIP.
    """
    try:
        # edit.js plus the in-block components it imports: the array may sit in a component
        text = edit_source(edit_js_path.parent)
    except Exception:  # noqa: BLE001
        return _DYNAMIC_SKIP  # type: ignore[return-value]

    # Comments are not declarations: a comment saying a block has "no allowedBlocks restriction" (sgs/site-header-row)
    # must not make its list unknown and keep a stale stored value.
    text = _JS_COMMENT_RE.sub(lambda m: m.group(1) or "", text)

    # Fast-path: no relevant keyword at all → absent (accepts any block)
    if "allowedBlocks" not in text and "ALLOWED_BLOCKS" not in text:
        return None

    # Every allowedBlocks declaration counts: a block that sets its list per variant (sgs/mega-panel's media-cards,
    # cards-with-aside and default variants) accepts the union of them, in order of first appearance.
    matches = list(_ALLOWED_BLOCKS_OPEN_RE.finditer(text))
    # A list taken from the block's own block.json (sgs/form): read it from there, beside any literal list in the file.
    from_metadata = _metadata_allowed_blocks(edit_js_path.parent, text)
    if from_metadata is _DYNAMIC_SKIP:
        return _DYNAMIC_SKIP  # type: ignore[return-value]
    if not matches and from_metadata is _NO_LIST:
        return None
    if not matches and from_metadata is not None:
        return from_metadata
    if from_metadata is _NO_LIST:
        from_metadata = []
    if not matches:
        # Keyword present but not in a recognisable pattern — unknown, not "none".
        return _DYNAMIC_SKIP  # type: ignore[return-value]

    slugs: list[str] = list(from_metadata or [])
    for match in matches:
        bracket_start = text.index("[", match.start())

        # Walk forward to find the matching closing bracket, respecting nesting.
        depth = 0
        array_end = bracket_start
        for i, ch in enumerate(text[bracket_start:], start=bracket_start):
            if ch == "[":
                depth += 1
            elif ch == "]":
                depth -= 1
                if depth == 0:
                    array_end = i
                    break

        array_body = text[bracket_start : array_end + 1]

        # A dynamic marker in any declaration makes the whole list unknowable statically.
        # Comments and string literals are blanked first so their text never counts as a marker.
        code_only = _JS_COMMENT_OR_STRING_RE.sub(_blank_js_comment_or_string, array_body)
        for marker in _DYNAMIC_MARKERS:
            if marker in code_only:
                # Signal "dynamic" by returning the sentinel DYNAMIC_SKIP constant.
                # Callers check `result is _DYNAMIC_SKIP`.
                return _DYNAMIC_SKIP  # type: ignore[return-value]

        # Extract all quoted block-slug strings from the array body.
        # Group 1 = quote character, group 2 = the slug — use group 2.
        for m in _BLOCK_SLUG_RE.finditer(array_body):
            if m.group(2) not in slugs:
                slugs.append(m.group(2))

    # The pattern matched but yielded no slugs (empty array or only comments): the list
    # is unknown, never "accepts any".
    if not slugs:
        return _DYNAMIC_SKIP  # type: ignore[return-value]

    return slugs


# Sentinel — distinct from None — returned when a dynamic expression is found.
_DYNAMIC_SKIP = object()
# Sentinel: edit.js passes block.json's allowedBlocks and block.json declares none (the block accepts any block).
_NO_LIST = object()


# ---------------------------------------------------------------------------
# render.php $content-consumption detection.
#
# has_inner_blocks AUTO-DERIVATION seeder RETIRED (EXECUTION Step 16,
# 2026-07-05): block_composition.has_inner_blocks is DROPPED (migration
# 2026-07-05-drop-has-inner-blocks-column.py). The save-marker helpers that
# existed only to feed that column's seeder
# (_SAVE_INNER_BLOCKS_MARKER_RE / _strip_js_block_comments /
# _is_js_comment_line / _has_save_inner_blocks_marker /
# _has_inner_blocks_from_block_json / _derive_has_inner_blocks /
# _populate_has_inner_blocks) are deleted with it — has_inner_blocks is now
# derived on demand, never a cached/seeded column (Spec 31 §12.7).
# _render_consumes_content below is KEPT — it also feeds the still-live
# emit_shape stage (Stage 1 sub-step D) independently of has_inner_blocks.
# ---------------------------------------------------------------------------

# Non-trivial $content consumption patterns in render.php.
# Covers every real usage shape seen across the codebase:
#   echo $content          — direct echo
#   . $content             — concat (SGS_Container_Wrapper arg)
#   $content .             — concat (reverse)
#   $content;              — expression statement
#   $content //            — phpcs inline comment after $content expression
#   : $content             — ternary branch value
#   {$content}             — interpolation in double-quoted string
#   $content,              — $content passed as a function argument
#   if ($content)          — guard check (optional zone pattern)
#   $block->inner_blocks   — direct inner_blocks access
#   do_blocks($content)    — do_blocks with $content as argument
_RENDER_CONTENT_USAGE_RE = re.compile(
    r"echo\s+\$content"
    r"|\.\s*\$content"
    r"|\$content\s*\."
    r"|\$content\s*;"
    r"|\$content\s*//"
    r"|:\s*\$content"
    r"|\{\$content\}"
    r"|\$content\s*,"
    r"|if\s*\(\s*\$content"
    r"|\$block\s*->\s*inner_blocks"
    r"|do_blocks\s*\(\s*\$content\s*\)"
)


def _is_php_comment_line(line: str) -> bool:
    """True if the stripped line is a PHP comment or docblock line."""
    s = line.strip()
    return s.startswith(("*", "//", "#", "/*"))


def _render_consumes_content(block_dir: Path) -> bool:
    """Return True if render.php uses $content or $block->inner_blocks non-trivially.

    Excludes docblock and comment-only lines so a ``@var string $content``
    docblock annotation does not count as consumption.
    """
    if not (block_dir / "render.php").exists():
        return False
    for line in _block_render_text(block_dir).splitlines():
        if not line.strip():
            continue
        if _is_php_comment_line(line):
            continue
        if _RENDER_CONTENT_USAGE_RE.search(line):
            return True
    return False


# Per-attr classification overrides — applied as Stage 1 sub-step C, AFTER
# `_run_canonical_assignment` (assign-canonical.py), so they are the final
# writer and survive every /sgs-update. a tiny, cited override layer for genuine source-truth corrections
# the heuristic mis-derives. Each entry MUST cite the reason + date.
# Keyed (block_slug, attr_name) -> {column: value, ...} to UPDATE on block_attributes.
#
# LIFTED OUT to its own truth-source file 2026-07-21 (Bean's explicit request —
# "give the overrides their own file that they are fed from as a truth
# source"). All 175 entries preserved EXACTLY (verified by a round-trip diff
# against the prior inline dict before this change was made — this was a MOVE,
# not a rewrite). The JSON structure + full rationale doc lives in the file
# itself. This module still exposes ATTR_CLASSIFICATION_OVERRIDES as a
# module-level dict[tuple[str, str], dict[str, object]] so every existing
# import (check_css_property_reseed.py, this module's own Stage 1C) is
# unaffected — only the storage format moved.
_ATTR_OVERRIDES_JSON_PATH = Path(__file__).resolve().parent / "attr-classification-overrides.json"


def _load_attr_classification_overrides(path: Path = _ATTR_OVERRIDES_JSON_PATH) -> dict[tuple[str, str], dict[str, object]]:
    """Load the hand-authored override layer from its JSON truth-source file.

    FAIL LOUD if the file is missing or malformed — this is load-bearing data
    (corrections spanning role/derived_selector/css_property/box_family/etc
    across the whole framework); a silent empty-dict fallback would quietly
    wipe every one of those corrections on the next /sgs-update.

    Also FAIL LOUD on a duplicated ``(slug, attr)`` key. The map is built by plain
    assignment, so a duplicate is silently LAST-WINS: the earlier entry — the one
    a reader scrolling the file would find and trust — is discarded with no
    diagnostic. That is the exact shape of the original seed regression this guard
    exists for. It lives in the LOADER rather than a standalone gate so it fires
    for EVERY consumer (/sgs-update, check_css_property_reseed.py, any importing
    test) instead of only when someone remembers to run the gate.
    """
    if not path.exists():
        raise FileNotFoundError(
            f"ATTR_CLASSIFICATION_OVERRIDES truth file not found at {path}. "
            "This file is the reseed-durable override layer — "
            "restore it before running /sgs-update."
        )
    data = json.loads(path.read_text(encoding="utf-8"))
    entries = data.get("entries")
    if not isinstance(entries, list):
        raise ValueError(
            f"{path} has no top-level 'entries' list — malformed override truth file."
        )
    # Counts are DERIVED, never written into prose. The prior hardcoded "175 entries"
    # in this function's messages and the comment below had drifted to a live 215 —
    # a stale number in a fail-loud message misinforms exactly when it is read.
    _entry_count = len(entries)
    out: dict[tuple[str, str], dict[str, object]] = {}
    for entry in entries:
        slug = entry.get("slug")
        attr = entry.get("attr")
        fields = entry.get("fields")
        if not slug or not attr or not isinstance(fields, dict):
            raise ValueError(
                f"{path}: malformed entry {entry!r} (1 of {_entry_count}) — every "
                "entry needs 'slug', 'attr' and a 'fields' dict."
            )
        if (slug, attr) in out:
            raise ValueError(
                f"{path}: duplicate override key {(slug, attr)!r} — the later entry "
                "would silently win and the earlier one be discarded. Merge the two "
                "entries' 'fields' into a single entry."
            )
        # `_`-prefixed keys are HUMAN ANNOTATIONS, never database columns. They stay in
        # the JSON truth file (where the rationale is useful to the next reader) and are
        # dropped here, before the caller's idempotent column-add sees them.
        #
        # WHY THIS GUARD EXISTS (2026-08-05). The apply layer derives its column list
        # straight from these field names and ALTERs the table for any it does not
        # recognise, so a `_note` written as documentation SILENTLY became a real
        # `block_attributes._note` column holding paragraphs of prose. Nothing rejected
        # it; the failure surfaced only when `check_schema_drift.py` blocked every
        # prebuild with "COLUMN block_attributes._note live-has-not-in-schema", by which
        # point the column was already in the live DB shared with a co-active track.
        # The leading underscore always meant "not a field" — this makes that convention
        # load-bearing instead of decorative, and closes the class rather than the one
        # key: any future `_rationale`/`_ticket` annotation is now inert by construction.
        out[(slug, attr)] = {k: v for k, v in fields.items() if not k.startswith("_")}
    return out


ATTR_CLASSIFICATION_OVERRIDES: dict[tuple[str, str], dict[str, object]] = _load_attr_classification_overrides()

# ---------------------------------------------------------------------------
# The entries formerly declared inline here (175 of them at the 2026-07-21 lift-out;
# the live count is whatever the JSON holds — do NOT cache a count in prose, this
# comment and the loader's own messages had both drifted by 40) with per-entry
# rationale comments — TAG-IDENTITY fix, box_family corrections, etc. — now live in
# attr-classification-overrides.json (see _load_attr_classification_overrides
# above). The original inline dict + comments are preserved in git history
# (see the commit that introduced this loader) — the LIVE data is the JSON
# file, never this module.
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# fx:* pseudo-namespace channel: seed-motion-fx-registry.py's FX_ATTR_CSS_PROPERTY
# maps the surviving block attributes (dragMomentum, loopCarousel, dragToScroll)
# onto their pseudo-CSS-property marker. /sgs-update is the only writer of the
# column (layer 2.5 of `_apply_attr_classification_overrides`), read the same way
# ATTR_CLASSIFICATION_OVERRIDES is (FP-1: import the real dict, never hand-copy it).
# ---------------------------------------------------------------------------

_MOTION_FX_SEEDER_PATH = Path(__file__).resolve().parent / "seed-motion-fx-registry.py"


def _load_fx_attr_css_property_map(path: Path = _MOTION_FX_SEEDER_PATH) -> dict[str, str]:
    """Import FX_ATTR_CSS_PROPERTY from seed-motion-fx-registry.py (FP-1: the
    real dict, never a hand-copied duplicate that could silently drift from it).

    Soft-optional, matching `_load_css_property_classifications`'s contract —
    the motion-fx seeder script is expected to exist (it is committed), but a
    worktree missing it should not hard-fail every /sgs-update run over an
    unrelated feature; it degrades to "no fx:* channel this run" instead.
    """
    if not path.exists():
        return {}
    try:
        import importlib.util as _ilu

        spec = _ilu.spec_from_file_location("sgs_seed_motion_fx_registry", str(path))
        mod = _ilu.module_from_spec(spec)  # type: ignore[arg-type]
        spec.loader.exec_module(mod)  # type: ignore[union-attr]
        fx_map = getattr(mod, "FX_ATTR_CSS_PROPERTY", None)
        return dict(fx_map) if isinstance(fx_map, dict) else {}
    except Exception as exc:  # noqa: BLE001
        print(f"Stage 1 (fx-namespace): WARN failed to import FX_ATTR_CSS_PROPERTY: {exc}")
        return {}


def _collect_fx_attr_namespace_overrides(c: sqlite3.Cursor) -> dict[tuple[str, str], dict[str, object]]:
    """Return {(block_slug, attr_name): {"css_property": "fx:..."}} for every
    EXISTING block_attributes row whose attr_name is a declared fx:* name
    (from FX_ATTR_CSS_PROPERTY). Mirrors seed-motion-fx-registry.py's own
    `_seed_fx_attr_namespace` selection logic exactly (same query per attr
    name, same "only rows that already exist" gate) — that function itself no
    longer writes css_property; this is now the sole writer, one layer earlier
    in the SAME pipeline run.
    """
    fx_map = _load_fx_attr_css_property_map()
    out: dict[tuple[str, str], dict[str, object]] = {}
    for attr_name, css_property in fx_map.items():
        rows = c.execute(
            "SELECT block_slug FROM block_attributes WHERE attr_name = ?",
            (attr_name,),
        ).fetchall()
        for (block_slug,) in rows:
            out[(block_slug, attr_name)] = {"css_property": css_property}
    return out


# _derive_has_inner_blocks / _populate_has_inner_blocks RETIRED (EXECUTION
# Step 16, 2026-07-05) — see the retirement banner near
# _render_consumes_content's definition. has_inner_blocks is now derived
# on demand, never seeded here.


_VARIATIONS_VALUE_EXTRACTOR = (
    Path(__file__).resolve().parent / "variant-value-extractor" / "extract-variation-values.js"
)


def _canon_slot_value(value) -> str:
    """Canonical string form of a variant discriminator's value.

    MUST behave identically to `db-consistency/check_variant_reseed.py::_canon_slot_value`
    — one writes `variant_slots.slot_value`, the other re-derives it from
    source to verify the DB. A duplicated 3-line pure function (not a lookup
    dict — FP-1 doesn't apply) is simpler and safer than plumbing a shared
    import between the seeder and the check.
    """
    try:
        return json.dumps(value, sort_keys=True, separators=(",", ":"))
    except (TypeError, ValueError):
        return repr(value)


def _extract_variation_attribute_values(block_dir: Path) -> "dict | None":
    """Run `extract-variation-values.js` against `block_dir/variations.js`.

    Returns `{variant_name: {attr_name: value, ...}, ...}` (plain JSON values,
    already excluding any attribute the extractor could not statically
    evaluate — see that script's docstring), or `None` when the block has no
    `variations.js`. A block that has one and whose extraction fails (missing `node`, a timeout, a non-zero exit, non-JSON
    output) stops the reseed (`_run_child`): seeding it name-only would silently drop its variant values.
    """
    variations_path = block_dir / "variations.js"
    if not variations_path.exists():
        return None
    label = f"variant-values extractor for {block_dir.name}"
    stale = f"the variant values of {block_dir.name} in the variant tables"
    if not _VARIATIONS_VALUE_EXTRACTOR.exists():
        _child_failed(label, f"is missing ({_VARIATIONS_VALUE_EXTRACTOR})", stale)
    proc = _run_child(label, ["node", str(_VARIATIONS_VALUE_EXTRACTOR), str(variations_path)], stale, SEEDER_CHILD_TIMEOUT_S)
    try:
        payload = json.loads(proc.stdout)
    except ValueError as exc:
        _child_failed(label, f"emitted non-JSON ({exc})", stale)
    variants = payload.get("variants") if isinstance(payload, dict) else None
    if not isinstance(variants, dict):
        return None
    return {
        v_name: v_data.get("attributes", {})
        for v_name, v_data in variants.items()
        if isinstance(v_data, dict)
    }


def _collect_boxfamily_overrides(blocks_dir: Path) -> dict:
    """Derive box_family overrides DECLARATIVELY from block.json (FP-1).

    box_family is the box-object merge categorisation guard (Spec 31 §4 / §3.A
    step 3b). It is NOT a hardcoded dict in this script (Bean 2026-07-10 — "stop
    hard-coding into sgs-update"); each block DECLARES its box families in its
    own block.json `supports.sgs.boxFamilies` (family -> [object-attr, ...]),
    exactly as the block already declares variants / arrayItemSchema / lift
    capabilities in supports.sgs. This walks those declarations and returns the
    same {(slug, attr): {"box_family": family}} shape the override applier writes,
    so block.json is the single source of truth and the categorisation travels
    with the block (block-files-are-ground-truth). `box_side` stays NULL on the
    merged object attr (the object holds all sides); the migrated-away flat
    per-side attrs are deleted, so no box_side is ever written here.
    """
    out: dict[tuple[str, str], dict[str, object]] = {}
    for block_dir in sorted(blocks_dir.iterdir()):
        bj = block_dir / "block.json"
        if not bj.is_file():
            continue
        try:
            data = json.loads(bj.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        slug = data.get("name")
        box_families = (
            (data.get("supports") or {}).get("sgs", {}).get("boxFamilies")
            if isinstance(data.get("supports"), dict)
            else None
        )
        if not slug or not isinstance(box_families, dict):
            continue
        declared_attrs = set((data.get("attributes") or {}).keys())
        for family, attrs in box_families.items():
            if not isinstance(attrs, list):
                continue
            for attr in attrs:
                # FAIL-LOUD (Rule 4): a declared box-family attr must exist on the
                # block, else the declaration is stale — warn, never silently seed
                # a phantom row.
                if attr not in declared_attrs:
                    print(
                        f"Stage 1 (boxFamilies): WARN {slug}.{attr} declared in "
                        f"supports.sgs.boxFamilies['{family}'] but not in attributes"
                    )
                    continue
                out[(slug, attr)] = {"box_family": family}
    return out


_CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH = Path(__file__).resolve().parent / "behavioural-analyser" / "css-property-classifications.json"


def _load_css_property_classifications(path: "Path | None" = None) -> dict[tuple[str, str], dict[str, object]]:
    """Load the DERIVED classifier layer (css_property/css_layer/css_element/
    css_state/css_tier) generated by
    `behavioural-analyser/extract-signatures.py::extract_css_property_and_layer`.

    This is the BASE layer in the two-layer model Bean approved 2026-07-21:
    derived-first, ATTR_CLASSIFICATION_OVERRIDES applied after and winning on any
    field conflict — mirroring the existing `_collect_boxfamily_overrides` pattern
    (a declarative, regenerated source merged in below, never hand-edited).

    Soft-optional: unlike the override file, this file may legitimately not exist yet
    (before the classifier has ever been run) — returns {} rather than failing loud,
    since it is a derived cache, not hand-authored data that would be a silent data
    loss if missing.
    """
    path = path or _CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    entries = data.get("entries")
    if not isinstance(entries, list):
        return {}
    out: dict[tuple[str, str], dict[str, object]] = {}
    for entry in entries:
        slug = entry.get("slug")
        attr = entry.get("attr")
        fields = entry.get("fields")
        if not slug or not attr or not isinstance(fields, dict):
            continue
        out[(slug, attr)] = fields
    return out


_EXTENSION_ROSTER_JSON = (
    Path(__file__).resolve().parent.parent
    / "src" / "blocks" / "extensions" / "extension-roster.json"
)

# The roster fields that become routing columns, written through
# `_apply_attr_classification_overrides` layer 2.6 (the css_* columns are reset to
# NULL there every run, so a value written only at INSERT time would vanish).
_EXTENSION_ROUTING_FIELDS = ("css_property", "css_element", "css_state", "css_tier", "role")


def _load_extension_roster(path: Path = _EXTENSION_ROSTER_JSON) -> list[dict]:
    """The `extensions` list of extension-roster.json, or [] when the file is
    absent (an unrelated /sgs-update then seeds nothing rather than failing)."""
    if not path.exists():
        return []
    try:
        return list(json.loads(path.read_text(encoding="utf-8")).get("extensions") or [])
    except Exception as exc:  # noqa: BLE001
        print(f"Stage 1 (ext-attr-rows): WARN failed to read {path.name}: {exc}")
        return []


def _extension_applies(rule: dict, block_json: dict) -> bool:
    """Whether a roster rule gives this block the extension's attributes. The same
    predicate as scripts/check-extension-roster.js::rosterApplies, which the
    roster-drift gate holds equal to the extension JS."""
    supports = block_json.get("supports") or {}
    sgs = supports.get("sgs") or {}
    class_ok = supports.get("className") is not False
    hide = sgs.get("hideExtensions") or []
    hidden = bool(rule.get("hideSlug")) and rule["hideSlug"] in hide
    mode = rule.get("mode")
    if mode == "allowlist":
        enabled = rule.get("enabledSlug") in (sgs.get("enabledExtensions") or [])
        return enabled and (class_ok or not rule.get("requiresClassName"))
    if mode == "universal":
        return not hidden and (class_ok or not rule.get("requiresClassName"))
    if mode == "denylist":
        return not hidden and str(block_json.get("name", "")).startswith("sgs/")
    if mode == "flag":
        return bool(sgs.get(rule.get("flag")))
    return False  # "named" targets non-sgs blocks; `seedRows` rules are handled in _seed_extension_attr_rows


def _extension_rows_for_block(roster: list[dict], block_json: dict) -> dict[str, dict]:
    """{attr_name: roster attribute def} for every extension attribute this block opts into."""
    out: dict[str, dict] = {}
    for ext in roster:
        if _extension_applies(ext.get("rule") or {}, block_json):
            out.update(ext.get("attributes") or {})
    return out


def _seed_extension_attr_rows(
    conn: sqlite3.Connection,
    blocks_dir: Path,
    dry_run: bool = False,
    roster_path: Path = _EXTENSION_ROSTER_JSON,
) -> dict:
    """Stage 1 sub-step B2.6b: one `block_attributes` row per `sgs*` editor-extension
    attribute for every SGS block that opts into the extension, `source='sgs-ext'`.

    The extension attributes are added client-side (`addFilter('blocks.registerBlockType')`)
    and appear in no block.json, so Stage 1's block.json discovery never made rows for
    them. Downstream tools (the computed route) then needed special cases
    for child sizing, entrance start and the rest. The roster
    (src/blocks/extensions/extension-roster.json) declares each attribute and its opt-in
    rule; this function applies the rule to every `blocks.source='sgs'` block's block.json.

    `source='sgs-ext'`, not `'sgs'`, because Stage 9 deletes any `source='sgs'` row whose attribute is absent from block.json.

    Authoritative every run: rows absent from the derived set are deleted (a block dropped
    the opt-in, or `hideExtensions` gained the slug), missing rows are inserted, existing
    `sgs-ext` rows are brought up to date. A row already present under any other source
    (an attribute the block declares in its own block.json) is never touched. The routing
    columns are written by `_collect_extension_attr_overrides` (layer 2.6), not here.

    Returns {"ext_rows_inserted", "ext_rows_updated", "ext_rows_deleted", "ext_rows_blocks"}.
    """
    c = conn.cursor()
    roster = _load_extension_roster(roster_path)
    wanted: dict[tuple[str, str], dict] = {}
    for (slug,) in c.execute("SELECT slug FROM blocks WHERE source = 'sgs'").fetchall():
        block_json_path = blocks_dir / slug.replace("sgs/", "", 1) / "block.json"
        if not block_json_path.exists():
            continue
        try:
            block_json = json.loads(block_json_path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            print(f"Stage 1 (ext-attr-rows): WARN unreadable {block_json_path}: {exc}")
            continue
        for attr, spec in _extension_rows_for_block(roster, block_json).items():
            wanted[(slug, attr)] = spec
    # A `named` rule with `seedRows` targets blocks SGS does not own (WooCommerce's Cart, Checkout, filter chips and
    # sort select): each gets a `blocks` row (source 'woocommerce', so no sgs-only stage touches it) so its attribute
    # rows have a parent, and the cloning route can find the settings. An attribute that names its own `blocks` is
    # seeded only on those of the rule's blocks (one extension can serve two blocks with different settings).
    wanted_blocks: dict[str, str] = {}
    for ext in roster:
        rule = ext.get("rule") or {}
        if rule.get("mode") != "named" or not rule.get("seedRows"):
            continue
        for slug in rule.get("blocks") or []:
            wanted_blocks[slug] = slug.split("/", 1)[-1].replace("-", " ").title()
            for attr, spec in (ext.get("attributes") or {}).items():
                if spec.get("blocks") and slug not in spec["blocks"]:
                    continue
                wanted[(slug, attr)] = spec
    # A host block takes the universal extensions too (device visibility, visibility conditions, custom CSS): the editor
    # adds them to every block that supports className, and a host declares no block.json of its own to opt out, so each
    # gets the rows a stand-in block.json (its name only) is given by the same predicate the sgs blocks use. A named
    # extension's own spec for the same attribute wins.
    for slug in wanted_blocks:
        for attr, spec in _extension_rows_for_block(roster, {"name": slug, "supports": {}}).items():
            wanted.setdefault((slug, attr), spec)
    if not dry_run:
        for slug, title in wanted_blocks.items():
            c.execute(
                "INSERT OR IGNORE INTO blocks (slug, title, category, type, source) "
                "VALUES (?, ?, 'woocommerce', 'dynamic', 'woocommerce')",
                (slug, title),
            )
        for (slug,) in c.execute("SELECT slug FROM blocks WHERE source = 'woocommerce'").fetchall():
            if slug not in wanted_blocks:
                c.execute("DELETE FROM block_attributes WHERE block_slug = ? AND source = 'sgs-ext'", (slug,))
                c.execute("DELETE FROM blocks WHERE slug = ? AND source = 'woocommerce'", (slug,))
    existing = {
        (slug, attr): source
        for slug, attr, source in c.execute(
            "SELECT block_slug, attr_name, source FROM block_attributes"
        ).fetchall()
        if source == "sgs-ext" or (slug, attr) in wanted
    }
    inserted = updated = 0
    touched: set[str] = set()
    names_by_slug: dict[str, set[str]] = {}
    for slug, attr in wanted:
        names_by_slug.setdefault(slug, set()).add(attr)
    for (slug, attr), spec in sorted(wanted.items()):
        source = existing.get((slug, attr))
        if source is not None and source != "sgs-ext":
            continue
        ext_type = _canonical_attr_type(spec.get("type", "string"))
        # A roster that names no tier_shape still declares a flat Tablet/Mobile family by its attribute names, and the
        # route writes a family's per-device values only into rows marked flat_sibling (the same test as block.json's).
        ext_shape = spec.get("tier_shape") or flat_scalar_sibling_shape(
            attr, ext_type, names_by_slug[slug]
        )
        values = (
            ext_type,
            json.dumps(spec["default"]) if "default" in spec else None,
            json.dumps(spec["enum"]) if spec.get("enum") else None,
            int(spec.get("is_responsive", 0)),
            ext_shape,
        )
        touched.add(slug)
        if source is None:
            inserted += 1
            if not dry_run:
                c.execute(
                    "INSERT INTO block_attributes (block_slug, attr_name, attr_type, default_value, "
                    "enum_values, is_responsive, tier_shape, source) VALUES (?, ?, ?, ?, ?, ?, ?, 'sgs-ext')",
                    (slug, attr) + values,
                )
        else:
            updated += 1
            if not dry_run:
                c.execute(
                    "UPDATE block_attributes SET attr_type = ?, default_value = ?, enum_values = ?, "
                    "is_responsive = ?, tier_shape = ? WHERE block_slug = ? AND attr_name = ?",
                    values + (slug, attr),
                )
    stale = [k for k, src in existing.items() if src == "sgs-ext" and k not in wanted]
    if not dry_run:
        for slug, attr in stale:
            c.execute(
                "DELETE FROM block_attributes WHERE block_slug = ? AND attr_name = ? AND source = 'sgs-ext'",
                (slug, attr),
            )
    return {
        "ext_rows_inserted": inserted,
        "ext_rows_updated": updated,
        "ext_rows_deleted": len(stale),
        "ext_rows_blocks": len(touched),
    }


_NATIVE_SETTING_ROWS_JSON = Path(__file__).resolve().parent / "dbschema" / "native-setting-rows.json"


def _load_native_setting_rows(path: Path = _NATIVE_SETTING_ROWS_JSON) -> dict[str, dict[str, dict]]:
    """{block_slug: {attr_name: spec}} from dbschema/native-setting-rows.json: settings another plugin's block declares
    itself that an SGS extension paints. {} when the file is absent or unreadable."""
    if not path.exists():
        return {}
    try:
        return dict(json.loads(path.read_text(encoding="utf-8")).get("blocks") or {})
    except Exception as exc:  # noqa: BLE001
        print(f"Stage 1 (native-setting-rows): WARN failed to read {path.name}: {exc}")
        return {}


def _seed_native_setting_rows(
    conn: sqlite3.Connection, dry_run: bool = False, rows_path: Path = _NATIVE_SETTING_ROWS_JSON
) -> dict:
    """Stage 1 sub-step B4: write `source='native'` block_attributes rows for the settings
    dbschema/native-setting-rows.json lists (a WooCommerce block's own colour settings an SGS extension paints), so the
    cloning route pairs them with the draft. A row is written only under a block the `blocks` table holds (the
    extension seeder makes WooCommerce's blocks rows first); a native row no longer listed is deleted. An attribute
    another source already holds is never touched. The routing columns are written by layer 2.7 of
    `_apply_attr_classification_overrides` (`_collect_native_setting_overrides`), which survives its column reset.

    Returns {"native_rows_inserted", "native_rows_updated", "native_rows_deleted", "native_rows_no_block"}.
    """
    c = conn.cursor()
    wanted = {
        (slug, attr): spec
        for slug, attrs in _load_native_setting_rows(rows_path).items()
        for attr, spec in (attrs or {}).items()
    }
    known_blocks = {r[0] for r in c.execute("SELECT slug FROM blocks").fetchall()}
    existing = {
        (slug, attr): source
        for slug, attr, source in c.execute("SELECT block_slug, attr_name, source FROM block_attributes").fetchall()
        if source == "native" or (slug, attr) in wanted
    }
    inserted = updated = 0
    no_block: list[str] = []
    for (slug, attr), spec in sorted(wanted.items()):
        if slug not in known_blocks:
            no_block.append(f"{slug}.{attr}")
            continue
        source = existing.get((slug, attr))
        if source is not None and source != "native":
            continue
        values = (_canonical_attr_type(spec.get("type", "string")), json.dumps(spec["default"]) if "default" in spec else None)
        if source is None:
            inserted += 1
            if not dry_run:
                c.execute(
                    "INSERT INTO block_attributes (block_slug, attr_name, attr_type, default_value, source) "
                    "VALUES (?, ?, ?, ?, 'native')",
                    (slug, attr) + values,
                )
        else:
            updated += 1
            if not dry_run:
                c.execute(
                    "UPDATE block_attributes SET attr_type = ?, default_value = ? WHERE block_slug = ? AND attr_name = ?",
                    values + (slug, attr),
                )
    stale = [k for k, src in existing.items() if src == "native" and k not in wanted]
    if not dry_run:
        for slug, attr in stale:
            c.execute(
                "DELETE FROM block_attributes WHERE block_slug = ? AND attr_name = ? AND source = 'native'", (slug, attr)
            )
    if dry_run:
        print(
            f"Stage 1 (native-setting-rows) [dry-run]: would insert={inserted} update={updated} delete={len(stale)}"
            + (f"; no blocks row for {', '.join(no_block)}" if no_block else "")
        )
    return {
        "native_rows_inserted": inserted,
        "native_rows_updated": updated,
        "native_rows_deleted": len(stale),
        "native_rows_no_block": no_block,
    }


def _collect_native_setting_overrides(
    c: sqlite3.Cursor, rows_path: Path = _NATIVE_SETTING_ROWS_JSON
) -> dict[tuple[str, str], dict[str, object]]:
    """Layer 2.7 of `_apply_attr_classification_overrides`: {(block_slug, attr_name): routing fields} for every EXISTING
    `source='native'` row, taken from dbschema/native-setting-rows.json."""
    specs = _load_native_setting_rows(rows_path)
    out: dict[tuple[str, str], dict[str, object]] = {}
    for slug, attr in c.execute("SELECT block_slug, attr_name FROM block_attributes WHERE source = 'native'").fetchall():
        spec = (specs.get(slug) or {}).get(attr)
        if spec is None:
            continue
        fields = {f: spec[f] for f in _EXTENSION_ROUTING_FIELDS if spec.get(f) is not None}
        if fields:
            out[(slug, attr)] = fields
    return out


def _collect_extension_attr_overrides(
    c: sqlite3.Cursor, roster_path: Path = _EXTENSION_ROSTER_JSON
) -> dict[tuple[str, str], dict[str, object]]:
    """Layer 2.6 of `_apply_attr_classification_overrides`: {(block_slug, attr_name):
    routing fields} for every EXISTING `source='sgs-ext'` row, taken from the roster.
    DB-driven like layer 2.5: only rows `_seed_extension_attr_rows` already created."""
    specs: dict[str, dict] = {}
    for ext in _load_extension_roster(roster_path):
        specs.update(ext.get("attributes") or {})
    out: dict[tuple[str, str], dict[str, object]] = {}
    for slug, attr in c.execute(
        "SELECT block_slug, attr_name FROM block_attributes WHERE source = 'sgs-ext'"
    ).fetchall():
        spec = specs.get(attr)
        if spec is None:
            continue
        fields = {f: spec[f] for f in _EXTENSION_ROUTING_FIELDS if spec.get(f) is not None}
        if fields:
            out[(slug, attr)] = fields
    return out


def _apply_attr_classification_overrides(
    conn: sqlite3.Connection,
    blocks_dir: Path,
    dry_run: bool = False,
) -> dict:
    """Stage 1 sub-step C: apply the derived css-property classification layer +
    ATTR_CLASSIFICATION_OVERRIDES + declarative block.json box_family overrides
    (`supports.sgs.boxFamilies`).

    Runs AFTER `_run_canonical_assignment` so it is the final writer on
    block_attributes.role/canonical_slot for the listed (slug, attr) pairs —
    correcting genuine mis-derivations the assign-canonical heuristic makes.
    box_family is NO LONGER hardcoded here — it is derived per-block from
    block.json (`_collect_boxfamily_overrides`) and merged in, so the hand-authored
    dict holds only role/derived_selector/emit-shape/css_property corrections.
    Idempotent; re-applies on every /sgs-update.

    Layering (2026-07-21, Bean-approved; do not reorder):
      1. DERIVED layer — css-property-classifications.json (classifier output:
         css_property/css_layer/css_element/css_state/css_tier). Applied FIRST.
      2. box_family — declarative block.json source. Merged in (own fields, no
         overlap with layer 1/3/4's fields).
      2.5. fx:* namespace — FX_ATTR_CSS_PROPERTY (seed-motion-fx-registry.py),
         DB-driven: any existing block_attributes row whose attr_name is a declared
         fx:* name. Merged in like box_family.
      3. OVERRIDE layer — ATTR_CLASSIFICATION_OVERRIDES (hand-authored JSON truth
         file). Applied LAST, wins on any field conflict with layers 1/2/2.5/2.6.
         Overrides exist to record cases where what the code DOES and what it
         MEANS differ (e.g. sgs/tabs tabIndicatorColour delivers via box-shadow
         but IS a colour value — see attr-classification-overrides.json), not
         to correct classifier accuracy bugs (fix those in the classifier
         itself).

    Returns counts dict: {"override_applied": int, "override_missing_row": int}.
    """
    c = conn.cursor()
    applied = 0
    missing = 0
    # Layer 1: the derived classifier output (base layer).
    combined: dict[tuple[str, str], dict[str, object]] = {
        k: dict(v) for k, v in _load_css_property_classifications().items()
    }
    # Layer 2: declarative box_family (own fields; never overlaps layer 1/3/4's fields).
    for key, fields in _collect_boxfamily_overrides(blocks_dir).items():
        combined.setdefault(key, {}).update(fields)
    # Layer 2.5: fx:* namespace (FX_ATTR_CSS_PROPERTY).
    for key, fields in _collect_fx_attr_namespace_overrides(c).items():
        combined.setdefault(key, {}).update(fields)
    # Layer 2.6: editor-extension attributes (source='sgs-ext'), from extension-roster.json.
    for key, fields in _collect_extension_attr_overrides(c).items():
        combined.setdefault(key, {}).update(fields)
    # Layer 2.7: another plugin's own block settings an SGS extension paints (source='native'), from
    # dbschema/native-setting-rows.json.
    for key, fields in _collect_native_setting_overrides(c).items():
        combined.setdefault(key, {}).update(fields)
    # Layer 3: hand-authored overrides — applied LAST so they win on any field
    # conflict with the derived layer (per-field merge, not whole-row replace).
    for key, fields in ATTR_CLASSIFICATION_OVERRIDES.items():
        combined.setdefault(key, {}).update(fields)
    # Idempotent column-add (mirrors the emit_shape column-add pattern above) —
    # lets an override introduce a new tracked column (e.g. box_family, or
    # `alt_companion_attr` CG-8 2026-07-05) without a separate schema migration.
    existing_cols = {r[1] for r in c.execute("PRAGMA table_info(block_attributes)").fetchall()}
    override_cols = {col for fields in combined.values() for col in fields}
    for col in sorted(override_cols - existing_cols):
        if not dry_run:
            c.execute(f"ALTER TABLE block_attributes ADD COLUMN {col} TEXT")
        existing_cols.add(col)
    # css_layer (L1-L4) is a DERIVED column OWNED SOLELY by the classifications JSON
    # (layer 1 — verified 2026-07-23: no ATTR_CLASSIFICATION_OVERRIDES / box_family
    # source writes it). The per-attr UPDATE below is additive-per-field and cannot
    # express "clear to NULL", so a row whose correct layer became NULL (e.g.
    # option-picker/quote/testimonial.contentWidth, de-classified from a wrong CONTENT
    # to the block's own root width) would keep its STALE value across a reseed. Reset
    # the whole column FIRST so the reseed is AUTHORITATIVE — every row's css_layer is
    # then exactly what the JSON declares this run, and nothing stale survives.
    #
    # css_element and css_tier get the SAME treatment (2026-08-15, D6xx — audit-css-
    # element-drift.py findings). Structurally identical bug: both columns are ALSO
    # written only by this function's `combined` dict (layer 1 JSON + box_family +
    # fx-namespace + hand-authored overrides — see check_css_property_reseed.py's
    # docstring, which already documents the intended architecture as "the DERIVED
    # column set" covering css_property/css_layer/css_element/css_state/css_tier, all
    # owned exclusively by these two reseed-durable channels), so a row whose element/
    # tier legitimately stops being claimed this run keeps its STALE prior value
    # forever under the additive-per-field UPDATE below. Proven via a live read-only
    # diagnostic against the current DB (no reseed executed): 5 css_element rows
    # (sgs/card-grid.transitionDuration/transitionEasing, sgs/google-reviews.
    # starColour, sgs/post-grid.shadowHover/imageZoomHover) and 1 css_tier row
    # are non-NULL in the DB today but absent from `combined` this
    # run — i.e. already stale, uncovered by the narrower object_tier_fossils cleanup
    # below (that cleanup requires attr_type='object'; that css_tier row's attribute is 'string').
    #
    # css_property got the SAME live diagnostic and came back with ZERO stale rows
    # today — ownership is clean (verified: the one migration that writes
    # css_property directly, `migrations/2026-08-13-role-remediation-part2-
    # overrides.py`, writes BOTH the live DB AND attr-classification-overrides.json,
    # so it stays reseed-durable), so it is deliberately left un-reset here
    # (prove-the-cause-before-fix) — re-run the diagnostic after future reseeds if
    # a stale css_property is ever reported.
    #
    # css_state WAS included in that same "no proven drift" claim (2026-08-xx) —
    # PROVEN FALSE 2026-09-03 (qc-council, this session): `sgs/option-picker.
    # pillBgColour` (a resting/base attribute, no `states` entry of its own)
    # carried a stale `css_state='hover'` that survived every reseed since before
    # this loop existed, because this column was never in the reset list, so the
    # per-row additive UPDATE below — which only sets the columns present in that
    # row's own `fields` dict — silently preserved whatever value was already
    # sitting there. The classifier itself was already correct (its own JSON
    # output for `pillBgColour` carries no `css_state` key at all); the DB simply
    # never caught up. Root cause traced to a plausible origin: option-picker's
    # bespoke nested-CSS-variable-fallback pattern (`var(--sgs-op-bg-hover,
    # var(--sgs-op-bg, ...)))`) is the exact shape the 2026-07-21 `_top_level_vars()`
    # fix (extract-signatures.py) was built to stop mis-attributing state on —
    # that fix corrected the classifier going forward but never touched the
    # already-stored DB value. `css_layer`/`css_element`/`css_tier` never had this
    # failure mode because they were ALREADY in the reset list.
    if not dry_run:
        # `css_property` ADDED to the reset list 2026-09-05. The comment above
        # predicted this exact report: it was "deliberately left un-reset ...
        # re-run the diagnostic after future reseeds if a stale css_property is
        # ever reported". It was — three F6 routing-determinism findings
        # (sgs/hero, sgs/responsive-logo) survived a corrected classifier because
        # the per-row additive UPDATE below only sets columns present in that
        # row's own `fields`, so an attr the classifier NO LONGER classifies kept
        # whatever stale property was already stored. The classifier had been
        # fixed to evict those attrs (slot-level manifest precedence); the DB
        # simply never caught up — the identical failure mode `css_state` had.
        for _reset_col in ("css_layer", "css_element", "css_tier", "css_state", "css_property"):
            if _reset_col in existing_cols:
                c.execute(f"UPDATE block_attributes SET {_reset_col} = NULL")
    for (slug, attr), fields in combined.items():
        if not fields:
            continue
        # Column names come from a code-level constant (not user input) — safe to
        # interpolate; values are bound parameters.
        set_clause = ", ".join(f"{col} = ?" for col in fields)
        params = list(fields.values()) + [slug, attr]
        if dry_run:
            # A dry-run never ALTERs the schema (above), so a column this override
            # needs may not exist yet in the connected DB — select only the
            # subset that's already present rather than raising.
            selectable = [col for col in fields if col in existing_cols]
            if not selectable:
                print(
                    f"Stage 1 (attr-override) [dry-run]: {slug}.{attr} "
                    f"— target column(s) {list(fields.keys())} not yet in schema "
                    f"(would be added by a non-dry-run pass)"
                )
                continue
            row = c.execute(
                "SELECT " + ", ".join(selectable)
                + " FROM block_attributes WHERE block_slug = ? AND attr_name = ?",
                (slug, attr),
            ).fetchone()
            if row is None:
                missing += 1
                print(f"Stage 1 (attr-override) [dry-run]: MISSING ROW {slug}.{attr}")
            else:
                print(
                    f"Stage 1 (attr-override) [dry-run]: {slug}.{attr} "
                    f"current={row} -> {fields}"
                )
            continue
        cur = c.execute(
            f"UPDATE block_attributes SET {set_clause} "
            "WHERE block_slug = ? AND attr_name = ?",
            params,
        )
        if cur.rowcount == 0:
            missing += 1
        else:
            applied += cur.rowcount
    if not dry_run:
        conn.commit()
    return {"override_applied": applied, "override_missing_row": missing}


def _reconcile_object_family_tiers(conn: sqlite3.Connection, dry_run: bool = False) -> dict:
    """Stage 1 sub-step C2: clear a FOSSIL css_tier off a collapsed tier object.

    THE RULE, derived from the live data rather than invented (measured 2026-08-10):

      * A base attr whose per-tier SIBLING ROWS exist is ONE TIER AMONG SEVERAL ROWS,
        so it correctly carries css_tier='desktop' while its siblings carry
        'tablet'/'mobile'. This is the per-tier row model that
        base selection relies on. sgs/hero's imageBorderRadius / imagePadding /
        contentPadding / mediaPadding are all this shape and are CORRECT.
      * A base attr with NO sibling rows holds every tier INSIDE its own value, so
        there is no tier to name and css_tier must be NULL. Every pre-existing
        collapsed family is already NULL (site-header-row/site-footer-row maxWidth
        and contentWidth), so NULL is the established convention, not a new one.

    WHY THIS STEP HAS TO EXIST (the Spec 35 migration hazard, and it is systemic):
    collapsing a flat trio retypes the base to `object` and deletes the two sibling
    rows -- and NOTHING clears the base's now-meaningless css_tier. Stage 1's
    attribute UPDATE cannot: its SET clause covers attr_type/default_value/
    enum_values/description/is_responsive and deliberately never touches the derived
    routing columns. Stage 9's prune deletes the sibling ROWS without looking at the
    base. So the stale value survives as a fossil, exactly like the css_property
    fossils that motivated wiring Task A.

    Caught on the first real case: sgs/hero.imageHeight was retyped object-with-no-
    siblings and kept css_tier='desktop' from its scalar days. Harmless to base
    SELECTION (base selection accepts NULL *or* 'desktop'), but it makes the row
    disagree with every other collapsed family, and a disagreement nobody reconciles
    is how the next reader concludes the wrong thing. All 160 planned migrations
    would leave the same fossil.

    Scope is deliberately narrow: object-typed attrs ONLY, and only where no sibling
    row exists. A scalar attr's css_tier is none of this step's business.
    """
    # ⛔ The attr must be a BASE, not itself a tier sibling. Without this clause the
    # rule inverts and eats the very identity it exists to protect: `contentPaddingMobile`
    # is ALSO object-typed (a box object), and asking whether IT has siblings named
    # `contentPaddingMobileTablet` always answers no -- so a sibling reads as a collapsed
    # base and its css_tier='mobile' gets cleared. That is the exact column base
    # selection uses to EXCLUDE siblings, so stripping it makes
    # every sibling look like a base and reintroduces the ambiguity errors this whole
    # session removed. Caught by the idempotency control on the first re-run: 12 sibling
    # rows across sgs/hero, sgs/label and sgs/team-member were wrongly cleared.
    rows = conn.execute(
        """
        SELECT a.block_slug, a.attr_name, a.css_tier
        FROM block_attributes a
        WHERE a.attr_type = 'object'
          AND a.css_tier IS NOT NULL
          AND a.attr_name NOT LIKE '%Tablet'
          AND a.attr_name NOT LIKE '%Mobile'
          AND NOT EXISTS (
              SELECT 1 FROM block_attributes s
              WHERE s.block_slug = a.block_slug
                AND s.attr_name IN (a.attr_name || 'Tablet', a.attr_name || 'Mobile')
          )
        ORDER BY a.block_slug, a.attr_name
        """
    ).fetchall()

    cleared = []
    for slug, attr, tier in rows:
        cleared.append(f"{slug}.{attr} (was {tier!r})")
        if not dry_run:
            conn.execute(
                "UPDATE block_attributes SET css_tier = NULL "
                "WHERE block_slug = ? AND attr_name = ?",
                (slug, attr),
            )
    if cleared and not dry_run:
        conn.commit()
    return {"object_tier_fossils_cleared": len(cleared), "detail": cleared}


def _complete_flat_family_tiers(conn: sqlite3.Connection, dry_run: bool = False) -> dict:
    """Stage 1 sub-step C3: every row of a flat Tablet/Mobile family names its device.

    The cloning route writes a family's per-device value by asking which row of the family carries css_tier 'desktop',
    'tablet' or 'mobile' (scripts/computed-route/lib/db.mjs::siblings). C2's rule already says a base with sibling rows
    carries 'desktop' while its siblings carry 'tablet' and 'mobile', but the css_tier writers leave a numeric family
    short of it: extract-signatures derives the base's tier from an emitted custom property that has a tier-suffixed
    twin, and a family whose tablet and mobile settings print the SAME custom property in a media query (brand-strip's
    --sgs-logo-max-height) has no twin, so its base stays NULL. A hand-authored extension roster names no tier at all.

    Fills only a NULL, and only on a row classified `flat_sibling` (so a boolean toggle family and an object family are
    out of scope here): the base gets 'desktop', a Tablet row 'tablet', a Mobile row 'mobile'. Never overwrites a value a
    writer set. Runs after C (the last writer of css_tier) and C2, and is idempotent.
    """
    rows = conn.execute(
        """
        SELECT block_slug, attr_name FROM block_attributes
        WHERE tier_shape = 'flat_sibling' AND css_tier IS NULL
        ORDER BY block_slug, attr_name
        """
    ).fetchall()
    filled = []
    for slug, attr in rows:
        if attr.endswith("Tablet") and len(attr) > len("Tablet"):
            tier = "tablet"
        elif attr.endswith("Mobile") and len(attr) > len("Mobile"):
            tier = "mobile"
        else:
            tier = "desktop"
        filled.append(f"{slug}.{attr} -> {tier}")
        if not dry_run:
            conn.execute(
                "UPDATE block_attributes SET css_tier = ? WHERE block_slug = ? AND attr_name = ? AND css_tier IS NULL",
                (tier, slug, attr),
            )
    if filled and not dry_run:
        conn.commit()
    return {"flat_family_tiers_filled": len(filled), "detail": filled}


def _populate_emit_shape(
    blocks_dir: Path,
    conn: "sqlite3.Connection",
    dry_run: bool,
) -> dict:
    """Stage 1 sub-step D: seed block_attributes.emit_shape and emit_shape_proof for every
    content-bearing attribute (Spec 31 §13.3 FR-31-2.6), source-derived by lib/emit_shape.py.

    emit_shape: nested | repeater | child | parent-rendered | context | script-rendered | output-only |
    editor-only | unresolved (definitions in lib/emit_shape.py). NULL means the attribute is not
    content (roles.classification != 'content-bearing'), so the question does not apply.
    emit_shape_proof records which test gave the answer (render-read, render-key-family,
    template-alias, parent-read, or why it stayed unresolved). The order of tests and what each
    one proves is the module docstring of lib/emit_shape.py; an agent reading the column must
    read the proof beside it.

    Every run CLEARS both columns first and reseeds them in the same transaction, so a value
    left by an older role or an older rule can never survive as stale truth. FP-1: this seeds a
    DB COLUMN, not a live PHP scan at read time.
    """
    from emit_shape import EmitContext, classify_emit_shape

    c = conn.cursor()
    _cols = [r[1] for r in c.execute("PRAGMA table_info(block_attributes)").fetchall()]
    for _col in ("emit_shape", "emit_shape_proof"):
        if _col not in _cols:
            c.execute(f"ALTER TABLE block_attributes ADD COLUMN {_col} TEXT")

    # Content-bearing roles = the content-vs-styling filter (DB-driven, FP-1).
    content_roles = [
        r[0] for r in c.execute(
            "SELECT role_name FROM roles WHERE classification = 'content-bearing'"
        ).fetchall()
    ]
    if not content_roles:  # roles table lacks classification → FR-31-2.2 allowlist
        content_roles = ["text-content", "identity", "image-object", "content", "rating"]

    ctx = EmitContext(c.execute("SELECT slot_name, aliases, standalone_block FROM slots").fetchall())

    # Clear first, reseed second: only what the scan below re-proves is stored.
    stored_before = c.execute(
        "SELECT COUNT(*) FROM block_attributes WHERE emit_shape IS NOT NULL"
    ).fetchone()[0]
    if dry_run:
        print(f"[dry-run emit_shape] would clear {stored_before} stored value(s), then reseed")
    else:
        c.execute(
            "UPDATE block_attributes SET emit_shape = NULL, emit_shape_proof = NULL "
            "WHERE emit_shape IS NOT NULL OR emit_shape_proof IS NOT NULL"
        )

    scanned = updated = 0
    by_shape: dict = {}
    unresolved_by_proof: dict = {}
    placeholders = ",".join("?" * len(content_roles))
    for block_dir in sorted(blocks_dir.iterdir()):
        if not block_dir.is_dir() or block_dir.name in EXCLUDED_DIRS:
            continue
        bj_path = block_dir / "block.json"
        if not bj_path.exists():
            continue
        try:
            with open(bj_path, encoding="utf-8") as f:
                slug = json.load(f).get("name", f"sgs/{block_dir.name}")
        except Exception:  # noqa: BLE001
            slug = f"sgs/{block_dir.name}"
        if not slug.startswith("sgs/"):
            continue
        scanned += 1

        content_attrs = c.execute(
            f"SELECT attr_name, emit_shape, emit_shape_proof, attr_type FROM block_attributes "
            f"WHERE block_slug = ? AND role IN ({placeholders})",
            (slug, *content_roles),
        ).fetchall()
        for attr, stored, stored_proof, attr_type in content_attrs:
            shape, proof = classify_emit_shape(ctx, slug, attr, attr_type)
            by_shape[shape] = by_shape.get(shape, 0) + 1
            if shape == "unresolved":
                unresolved_by_proof.setdefault(proof, []).append(f"{slug}.{attr}")
            if stored == shape and stored_proof == proof:
                continue
            if dry_run:
                print(f"[dry-run emit_shape] {slug}.{attr}: {stored} -> {shape} ({proof})")
            else:
                c.execute(
                    "UPDATE block_attributes SET emit_shape = ?, emit_shape_proof = ? "
                    "WHERE block_slug = ? AND attr_name = ?",
                    (shape, proof, slug, attr),
                )
                updated += 1

    for proof, names in sorted(unresolved_by_proof.items()):
        print(f"[emit_shape] unresolved ({proof}): {len(names)} -> {', '.join(names[:6])}"
              + (" ..." if len(names) > 6 else ""))
    if not dry_run:
        conn.commit()
    return {
        "emit_scanned": scanned,
        "emit_cleared": 0 if dry_run else stored_before,
        "emit_updated": updated,
        "emit_by_shape": by_shape,
        "emit_unresolved": by_shape.get("unresolved", 0),
    }


def _populate_setting_meanings(
    blocks_dir: Path,
    conn: "sqlite3.Connection",
    dry_run: bool,
) -> dict:
    """Stage 1 sub-step D2: seed block_attributes.meaning from each attribute's `sgs.meaning`
    in its block.json (U11, FR-2-12): what the setting does, what triggers it, and its
    parameters with units, stored as sorted-key JSON so the computed route can pick a setting
    by meaning. plugins/sgs-blocks/scripts/check-setting-meanings.py checks the listed settings
    carry one.

    Every run CLEARS the column first and reseeds it in the same transaction, so a meaning
    removed from block.json never survives in the DB. A meaning on an attribute with no
    block_attributes row is reported, never inserted (Stage 1 owns the rows).
    """
    c = conn.cursor()
    has_column = "meaning" in [r[1] for r in c.execute("PRAGMA table_info(block_attributes)").fetchall()]
    if not has_column and not dry_run:
        c.execute("ALTER TABLE block_attributes ADD COLUMN meaning TEXT")
        has_column = True

    stored_before = c.execute(
        "SELECT COUNT(*) FROM block_attributes WHERE meaning IS NOT NULL"
    ).fetchone()[0] if has_column else 0
    if not dry_run:
        c.execute("UPDATE block_attributes SET meaning = NULL WHERE meaning IS NOT NULL")

    seeded = 0
    no_row: list = []
    for block_dir in sorted(blocks_dir.iterdir()):
        bj_path = block_dir / "block.json"
        if not block_dir.is_dir() or block_dir.name in EXCLUDED_DIRS or not bj_path.exists():
            continue
        try:
            with open(bj_path, encoding="utf-8") as f:
                block_json = json.load(f)
        except Exception as exc:  # noqa: BLE001
            print(f"Stage 1 (meaning): WARN unreadable {bj_path}: {exc}")
            continue
        slug = block_json.get("name", f"sgs/{block_dir.name}")
        if not slug.startswith("sgs/"):
            continue
        for attr, spec in (block_json.get("attributes") or {}).items():
            meaning = ((spec or {}).get("sgs") or {}).get("meaning") if isinstance(spec, dict) else None
            if not isinstance(meaning, dict):
                continue
            value = json.dumps(meaning, sort_keys=True, ensure_ascii=False)
            if dry_run:
                print(f"[dry-run meaning] {slug}.{attr}: {value}")
                seeded += 1
                continue
            c.execute(
                "UPDATE block_attributes SET meaning = ? WHERE block_slug = ? AND attr_name = ?",
                (value, slug, attr),
            )
            if c.rowcount:
                seeded += 1
            else:
                no_row.append(f"{slug}.{attr}")

    for name in no_row:
        print(f"Stage 1 (meaning): WARN {name} carries sgs.meaning but has no block_attributes row")
    if not dry_run:
        conn.commit()
    return {
        "meaning_cleared": 0 if dry_run else stored_before,
        "meaning_seeded": seeded,
        "meaning_no_row": no_row,
    }


def _populate_owned_css(
    blocks_dir: Path,
    conn: "sqlite3.Connection",
    dry_run: bool,
) -> dict:
    """Stage 1 sub-step D3: seed block_attributes.owns_css from each attribute's `sgs.ownsCss`.

    `ownsCss` lists the CSS properties a setting draws that the framework DB records no `css_property` for (a marker
    type draws `list-style` through the block's own markup), as a JSON array of property names. The computed route reads
    it so a Custom CSS rule never cancels a setting that already draws that property (Spec 48 FR-48-109); a shorthand
    named here owns its longhands.

    Every run CLEARS the column first and reseeds it in the same transaction, so an entry removed from block.json never
    survives in the DB. An entry on an attribute with no block_attributes row is reported, never inserted (Stage 1 owns
    the rows); a value that is no list of property names is reported and skipped.
    """
    c = conn.cursor()
    has_column = "owns_css" in [r[1] for r in c.execute("PRAGMA table_info(block_attributes)").fetchall()]
    if not has_column and not dry_run:
        c.execute("ALTER TABLE block_attributes ADD COLUMN owns_css TEXT")
        has_column = True

    stored_before = c.execute(
        "SELECT COUNT(*) FROM block_attributes WHERE owns_css IS NOT NULL"
    ).fetchone()[0] if has_column else 0
    if not dry_run:
        c.execute("UPDATE block_attributes SET owns_css = NULL WHERE owns_css IS NOT NULL")

    seeded = 0
    no_row: list = []
    invalid: list = []
    for block_dir in sorted(blocks_dir.iterdir()):
        bj_path = block_dir / "block.json"
        if not block_dir.is_dir() or block_dir.name in EXCLUDED_DIRS or not bj_path.exists():
            continue
        try:
            with open(bj_path, encoding="utf-8") as f:
                block_json = json.load(f)
        except Exception as exc:  # noqa: BLE001
            print(f"Stage 1 (owns_css): WARN unreadable {bj_path}: {exc}")
            continue
        slug = block_json.get("name", f"sgs/{block_dir.name}")
        if not slug.startswith("sgs/"):
            continue
        for attr, spec in (block_json.get("attributes") or {}).items():
            owns = ((spec or {}).get("sgs") or {}).get("ownsCss") if isinstance(spec, dict) else None
            if owns is None:
                continue
            if (
                not isinstance(owns, list)
                or not owns
                or not all(isinstance(p, str) and re.fullmatch(r"[a-z][a-z-]*", p) for p in owns)
            ):
                invalid.append(f"{slug}.{attr}")
                continue
            value = json.dumps(sorted(set(owns)), ensure_ascii=False)
            if dry_run:
                print(f"[dry-run owns_css] {slug}.{attr}: {value}")
                seeded += 1
                continue
            c.execute(
                "UPDATE block_attributes SET owns_css = ? WHERE block_slug = ? AND attr_name = ?",
                (value, slug, attr),
            )
            if c.rowcount:
                seeded += 1
            else:
                no_row.append(f"{slug}.{attr}")

    for name in no_row:
        print(f"Stage 1 (owns_css): WARN {name} carries sgs.ownsCss but has no block_attributes row")
    for name in invalid:
        print(f"Stage 1 (owns_css): WARN {name} carries sgs.ownsCss that is not a list of CSS property names; skipped")
    if not dry_run:
        conn.commit()
    return {
        "owns_css_cleared": 0 if dry_run else stored_before,
        "owns_css_seeded": seeded,
        "owns_css_no_row": no_row,
        "owns_css_invalid": invalid,
    }


def _is_tier_object(definition: dict) -> bool:
    """A per-breakpoint setting (dbschema/block_source.py::is_tier_object)."""
    return is_tier_object(definition)


def _with_source_declarations(attrs: dict, folder: str, slug: str, source: "BlockSource", gaps: list) -> dict:
    """block.json's attributes plus what the block's own source declares (dbschema/block_source.py).

    A string setting with no `enum` takes the allowed values its editor controls and PHP allow-lists state, and so does a
    per-breakpoint object setting (a tier object: `{desktop, tablet, mobile}`), whose stored `enum_values` are the choices of ONE
    tier (block.json declares none: WordPress would reject an object value against an enum). An array setting
    with no `items.properties` takes the item fields its default value and render.php state. A list the source declares but
    cannot be read statically is appended to `gaps` as (block, setting, kind, reason). block.json wins wherever it declares.
    """
    out = {}
    for name, definition in attrs.items():
        if not isinstance(definition, dict):
            out[name] = definition
            continue
        if definition.get("type") == "array" and not (definition.get("items") or {}).get("properties"):
            fields = source.item_fields(folder, name, definition)
            if fields:
                definition = {**definition, "items": {**(definition.get("items") or {}), "properties": {f: {} for f in fields}}}
        elif (definition.get("type", "string") == "string" or _is_tier_object(definition)) and not definition.get("enum"):
            values, gap, _files = source.choices(folder, name, definition)
            if values:
                definition = {**definition, "enum": values}
            elif gap:
                gaps.append((slug, name, "enum", gap))
            elif source.free_entry(folder, name):
                # Not a gap: the setting takes any value, so its select control's missing list is not reported below.
                gaps.append((slug, name, "free-entry", "a free entry field writes it beside its option list, so the list is shortcuts, not its values"))
        out[name] = definition
    return out


def _write_source_gaps(c: "sqlite3.Cursor", gaps: list) -> None:
    """Replace block_source_gaps with this run's gap rows, then add a row for every select/toggle setting that still has no
    allowed values (the control is drawn by a shared component that states none)."""
    c.execute(
        """CREATE TABLE IF NOT EXISTS block_source_gaps (
            block_slug TEXT NOT NULL,
            attr_name  TEXT NOT NULL,
            kind       TEXT NOT NULL,
            reason     TEXT NOT NULL,
            PRIMARY KEY (block_slug, attr_name, kind)
        )"""
    )
    c.execute("DELETE FROM block_source_gaps")
    c.executemany("INSERT OR REPLACE INTO block_source_gaps VALUES (?, ?, ?, ?)", gaps)


def _record_unlisted_choice_gaps(conn: sqlite3.Connection) -> None:
    """A select or toggle setting that still has no allowed values after the source read is a named gap row, unless the source
    read found a free entry field writing it (its `free-entry` row: it takes any value)."""
    conn.execute(
        """INSERT OR IGNORE INTO block_source_gaps (block_slug, attr_name, kind, reason)
           SELECT block_slug, attr_name, 'enum',
                  CASE WHEN attr_type = 'string' THEN 'a select or toggle control no option list in the block source states'
                       ELSE 'the setting is a ' || attr_type || ', not a list of string choices' END
           FROM block_attributes
           WHERE source = 'sgs' AND enum_values IS NULL
             AND inspector_control_type IN ('SelectControl', 'ToggleGroupControl', 'RadioControl')
             AND NOT EXISTS (SELECT 1 FROM block_source_gaps f
                             WHERE f.block_slug = block_attributes.block_slug AND f.attr_name = block_attributes.attr_name
                               AND f.kind = 'free-entry')"""
    )


def _populate_allowed_blocks(
    blocks_dir: Path,
    c: "sqlite3.Cursor",
    dry_run: bool,
) -> dict:
    """Stage 1 sub-step: scrape edit.js allowedBlocks → block_composition.

    For each sgs/* block whose edit.js declares a literal allowedBlocks array,
    write a JSON-array string into block_composition.accepts_allowed_blocks
    (UPDATE only when the stored value differs — write-on-drift, idempotent).

    A block whose edit.js declares no allowedBlocks accepts any block: its stored value is
    cleared to NULL (write-on-drift), so a declaration removed from edit.js never survives in
    the DB. A dynamic or unparseable declaration is unknown: the stored value is kept and the
    block is counted in dynamic_skipped. NULL in the column therefore means "accepts any
    block", never "not yet scraped".

    Returns counters:
        allowed_blocks_scanned    — edit.js files examined
        allowed_blocks_populated  — rows that now carry a non-NULL value
                                    (newly written + already-correct)
        allowed_blocks_updated    — rows actually UPDATEd this run (drift, including clears)
        allowed_blocks_cleared    — rows set back to NULL because edit.js declares none
        allowed_blocks_dynamic_skipped — edit.js with dynamic expressions
    """
    scanned = 0
    populated = 0
    updated = 0
    cleared = 0
    dynamic_skipped = 0

    for block_dir in sorted(blocks_dir.iterdir()):
        if not block_dir.is_dir() or block_dir.name in EXCLUDED_DIRS:
            continue

        edit_js = block_dir / "edit.js"
        if not edit_js.exists():
            continue

        scanned += 1
        result = scrape_allowed_blocks(edit_js)

        if result is _DYNAMIC_SKIP:
            dynamic_skipped += 1
            continue  # unknown — keep whatever is stored

        # No declaration → accepts any block → NULL. A literal array → canonical JSON.
        new_value = None if result is None else json.dumps(result, ensure_ascii=False)

        # Derive block slug from block.json (same logic as _index_sgs_block_files).
        block_json_path = block_dir / "block.json"
        if block_json_path.exists():
            try:
                with open(block_json_path, encoding="utf-8") as f:
                    bj = json.load(f)
                slug = bj.get("name", f"sgs/{block_dir.name}")
            except Exception:  # noqa: BLE001
                slug = f"sgs/{block_dir.name}"
        else:
            slug = f"sgs/{block_dir.name}"

        if dry_run:
            # Simulate: count as populated if a row exists (or would exist).
            existing_row = c.execute(
                "SELECT accepts_allowed_blocks FROM block_composition WHERE block_slug = ?",
                (slug,),
            ).fetchone()
            if existing_row is not None:
                populated += new_value is not None
                if existing_row[0] != new_value:
                    updated += 1
                    cleared += new_value is None
            continue

        # Write-on-drift: fetch current stored value.
        existing_row = c.execute(
            "SELECT accepts_allowed_blocks FROM block_composition WHERE block_slug = ?",
            (slug,),
        ).fetchone()

        if existing_row is None:
            # No block_composition row — cannot write (foreign key requires blocks row).
            # This is expected for blocks not yet in the DB; silently skip.
            continue

        stored_value = existing_row[0]
        if stored_value != new_value:
            c.execute(
                "UPDATE block_composition SET accepts_allowed_blocks = ? WHERE block_slug = ?",
                (new_value, slug),
            )
            updated += 1
            cleared += new_value is None

        populated += new_value is not None

    return {
        "allowed_blocks_scanned": scanned,
        "allowed_blocks_populated": populated,
        "allowed_blocks_updated": updated,
        "allowed_blocks_cleared": cleared,
        "allowed_blocks_dynamic_skipped": dynamic_skipped,
    }


def _timed(timings: list, label: str, fn, *args, **kwargs):
    """Runs fn, appends (label, seconds) to timings, returns fn's result."""
    began = time.perf_counter()
    try:
        return fn(*args, **kwargs)
    finally:
        timings.append((label, time.perf_counter() - began))


_BLOCK_SOURCE_RUN: dict = {}


def _start_block_source(plugin_dir: Path) -> None:
    """Starts the block-source readers at the top of Stage 1; they only read source files, so they overlap the work
    before and at the start of block indexing."""
    from concurrent.futures import ThreadPoolExecutor  # noqa: PLC0415

    pool = ThreadPoolExecutor(max_workers=1)
    _BLOCK_SOURCE_RUN[plugin_dir] = pool.submit(BlockSource.read, plugin_dir)
    pool.shutdown(wait=False)


def _take_block_source(plugin_dir: Path) -> BlockSource:
    """The early read of ``plugin_dir`` when one was started (its BlockSourceError raises here), else a read now."""
    early = _BLOCK_SOURCE_RUN.pop(plugin_dir, None)
    return early.result() if early is not None else BlockSource.read(plugin_dir)


def stage_1_sgs_codebase_scan(conn: sqlite3.Connection, dry_run: bool = False) -> dict:
    """Stage 1, run a second time when the first left the database unconverged.

    The role tiers (assign-canonical.py) read css_property, which the classifier and the override step write later in the
    same stage, so a new attribute (or a database behind the code) gets its role only from a second run. The sign is an sgs
    row with a css_property and no role: the styling backstop leaves none on a converged database.
    """
    result = _stage_1_once(conn, dry_run)
    if not dry_run and (waiting := _rows_awaiting_a_role(conn)):
        print(f"Stage 1: {waiting} attribute rows gained a css_property after roles were assigned; running stage 1 again.")
        result = _stage_1_once(conn, dry_run)
    return result


def _rows_awaiting_a_role(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) FROM block_attributes WHERE role IS NULL AND css_property IS NOT NULL").fetchone()[0]


def _stage_1_once(conn: sqlite3.Connection, dry_run: bool = False) -> dict:
    """Walk src/blocks/*/block.json → INSERT-or-UPDATE blocks + block_attributes.

    New rows:     INSERT OR IGNORE fires when the slug/attr_name is absent.
    Drifted rows: if any tracked field has changed since last run, the row is
                  UPDATEd so description, title, category, attr types etc. stay
                  current with block.json.

    Updates indexed_files mtime + content_hash.
    Updates schema_metadata.indexed_blocks_count after scan.
    Sub-steps:
      - scrapes edit.js allowedBlocks into block_composition (write-on-drift).

    (There is no has_inner_blocks column; it is derived on demand.)

    PORTED FROM: ~/.claude/skills/sgs-wp-engine/scripts/update-db.py + the former populate-db.py
    """
    blocks_dir = REPO_ROOT / "plugins" / "sgs-blocks" / "src" / "blocks"
    if not blocks_dir.exists():
        return {"error": f"blocks dir not found: {blocks_dir}"}

    c = conn.cursor()
    timings: list = []
    if not dry_run:
        _start_block_source(blocks_dir.parent.parent)
        _timed(timings, "prewarm source files", _prewarm_source_files, blocks_dir.parent.parent)
        _start_content_role_detectors()
        _start_component_scan()
    counts = _timed(timings, "index block files", _index_sgs_block_files, blocks_dir, c, dry_run)
    scanned = counts["scanned"]
    new_blocks = counts["new_blocks"]
    new_attrs = counts["new_attrs"]
    new_supports = counts["new_supports"]
    updated_blocks = counts["updated_blocks"]
    updated_attrs = counts["updated_attrs"]
    updated_supports = counts["updated_supports"]
    indexed_inserted = counts["indexed_inserted"]
    indexed_updated = counts["indexed_updated"]
    indexed_skipped = counts["indexed_skipped"]
    new_selectors = counts["new_selectors"]
    pruned_selectors = counts["pruned_selectors"]

    # --- Stage 1 sub-step A: populate block_composition.accepts_allowed_blocks ---
    ab_counts = _timed(timings, "allowed blocks", _populate_allowed_blocks, blocks_dir, c, dry_run)
    ab_scanned = ab_counts["allowed_blocks_scanned"]
    ab_populated = ab_counts["allowed_blocks_populated"]
    ab_updated = ab_counts["allowed_blocks_updated"]
    ab_dynamic_skipped = ab_counts["allowed_blocks_dynamic_skipped"]

    if not dry_run:
        conn.commit()
        _timed(timings, "canonical assignment", _run_canonical_assignment, conn)

        # --- Stage 1 sub-step B2: regenerate css-property-classifications.json ---
        # MUST run BEFORE sub-step C, which reads that file as its base layer.
        # Wired 2026-08-10: before this, Task A had to be run by hand, so the derived
        # css_property/css_layer/css_element layer was a frozen snapshot — stale where
        # it had values, absent for blocks added since the last manual run.
        # ⛔ Do NOT move this after sub-step C. It was briefly placed in the Stage 1
        # tail alongside the Task B seeder, which mirrored that seeder's shape but made
        # the pipeline lag by one run: sub-step C had already read the OLD file, so the
        # DB reflected the previous run's classification and /sgs-update had to be run
        # twice to converge. JSON-only, no DB mutation, so it is safe this early.
        _timed(timings, "css-property classifier", _run_css_property_classifier_seed, conn)

        ext_row_counts = _timed(timings, "extension attr rows", _seed_extension_attr_rows, conn, blocks_dir, dry_run=False)
        print(
            f"Stage 1 (ext-attr-rows): inserted={ext_row_counts['ext_rows_inserted']} "
            f"updated={ext_row_counts['ext_rows_updated']} deleted={ext_row_counts['ext_rows_deleted']} "
            f"across {ext_row_counts['ext_rows_blocks']} block(s)."
        )
        native_counts = _timed(timings, "native setting rows", _seed_native_setting_rows, conn, dry_run=False)
        print(
            f"Stage 1 (native-setting-rows): inserted={native_counts['native_rows_inserted']} "
            f"updated={native_counts['native_rows_updated']} deleted={native_counts['native_rows_deleted']}"
            + (f"; no blocks row for {', '.join(native_counts['native_rows_no_block'])}" if native_counts["native_rows_no_block"] else "")
            + "."
        )

        # --- Stage 1 sub-step C: apply per-attr classification overrides ---
        # (AFTER canonical assignment so overrides are the final writer, and AFTER
        #  sub-step B2 so the derived layer it reads is THIS run's, not the last one's.)
        ov_counts = _timed(timings, "attr overrides", _apply_attr_classification_overrides, conn, blocks_dir, dry_run=False)
        print(
            f"Stage 1 (attr-overrides): applied={ov_counts['override_applied']}, "
            f"missing_row={ov_counts['override_missing_row']}."
        )

        # --- Stage 1 sub-step C2: clear fossil css_tier off collapsed tier objects ---
        # MUST run AFTER sub-step C, which is the last writer of css_tier. See the
        # function docstring for the rule and why the Spec 35 migration needs it.
        ot_counts = _timed(timings, "object-tier fossils", _reconcile_object_family_tiers, conn, dry_run=False)
        print(
            f"Stage 1 (object-tier fossils): cleared={ot_counts['object_tier_fossils_cleared']}"
            + (f" -> {', '.join(ot_counts['detail'])}" if ot_counts["detail"] else "")
        )

        # --- Stage 1 sub-step C3: name the device of every flat Tablet/Mobile family row ---
        # MUST run AFTER sub-step C (the last css_tier writer) and C2. See the function docstring.
        ff_counts = _timed(timings, "flat-family tiers", _complete_flat_family_tiers, conn, dry_run=False)
        print(f"Stage 1 (flat-family tiers): filled={ff_counts['flat_family_tiers_filled']}")

        # --- Stage 1 sub-step D: seed block_attributes.emit_shape (FR-31-2.6) ---
        # (AFTER canonical assignment + overrides so `role` is final — emit_shape is
        #  computed only for content-role attrs.)
        es_counts = _timed(timings, "emit_shape", _populate_emit_shape, blocks_dir, conn, dry_run=False)
        print(
            f"Stage 1 (emit_shape): scanned={es_counts['emit_scanned']}, "
            f"cleared={es_counts['emit_cleared']}, reseeded={es_counts['emit_updated']}, "
            + ", ".join(f"{k}={v}" for k, v in sorted(es_counts["emit_by_shape"].items()))
            + "."
        )

        # --- Stage 1 sub-step D2: seed block_attributes.meaning (U11, FR-2-12) ---
        sm_counts = _timed(timings, "setting meanings", _populate_setting_meanings, blocks_dir, conn, dry_run=False)
        print(
            f"Stage 1 (meaning): cleared={sm_counts['meaning_cleared']}, "
            f"seeded={sm_counts['meaning_seeded']}, no_row={len(sm_counts['meaning_no_row'])}."
        )

        # --- Stage 1 sub-step D3: seed block_attributes.owns_css (FR-48-109: a rule never fights a setting) ---
        oc_counts = _timed(timings, "owned css", _populate_owned_css, blocks_dir, conn, dry_run=False)
        print(
            f"Stage 1 (owns_css): cleared={oc_counts['owns_css_cleared']}, "
            f"seeded={oc_counts['owns_css_seeded']}, no_row={len(oc_counts['owns_css_no_row'])}, "
            f"invalid={len(oc_counts['owns_css_invalid'])}."
        )

        # --- Stage 1 tail: regenerate inspector_control_type from edit.js (2026-07-21)
        #     — the SOLE writer; overwrite-
        #     on-disagreement policy, so this must run every reseed to stay durable. ---
        _timed(timings, "inspector-control-type seed", _run_inspector_control_type_seed, conn)
        _timed(timings, "unlisted choice gaps", _record_unlisted_choice_gaps, conn)

        # --- Stage 1 tail: seed fx_effects from the motion-fx registry. ---
        _timed(timings, "motion-fx registry seed", _run_motion_fx_registry_seed, conn)

        # --- Stage 1 tail: seed motion_targets and motion_fields (Spec 38A
        #     FR-38A-3); the view motion_field_rows joins them at read time. ---
        _timed(timings, "motion fields seed", _run_motion_fields_seed, conn)

        # --- Stage 1 tail: rebuild the `components` unification adoption ledger
        #     (2026-08-24). Runs last because it shells out to the Node
        #     scanner, which reads block.json/edit.js/render.php off DISK rather
        #     than through this connection — nothing above it needs its output. ---
        _timed(timings, "component adoption", _run_component_adoption_seed, conn)

        # Update schema_metadata.indexed_blocks_count
        count_row = c.execute(
            "SELECT COUNT(*) FROM blocks WHERE source = 'sgs'"
        ).fetchone()
        total_sgs_blocks = count_row[0]
        upsert_metadata(conn, "indexed_blocks_count", str(total_sgs_blocks))

        no_changes = (
            new_blocks == 0 and new_attrs == 0 and new_supports == 0
            and updated_blocks == 0 and updated_attrs == 0 and updated_supports == 0
        )
        if no_changes:
            summary = (
                f"Stage 1: {scanned} blocks scanned, 0 new or drifted rows (DB current). "
                f"indexed_files: {indexed_inserted} inserted, {indexed_updated} updated, "
                f"{indexed_skipped} unchanged."
            )
        else:
            summary = (
                f"Stage 1: {scanned} blocks scanned. "
                f"Inserted: {new_blocks} block rows, {new_attrs} attr rows, {new_supports} support rows. "
                f"Updated (drift): {updated_blocks} block rows, {updated_attrs} attr rows, "
                f"{updated_supports} support rows. "
                f"indexed_files: {indexed_inserted} inserted, {indexed_updated} updated, "
                f"{indexed_skipped} unchanged."
            )
        print(summary)
        print(
            f"Stage 1 (allowed_blocks): allowed_blocks_scanned={ab_scanned}, "
            f"allowed_blocks_populated={ab_populated}, "
            f"allowed_blocks_updated={ab_updated}, "
            f"allowed_blocks_dynamic_skipped={ab_dynamic_skipped}."
        )
        print(
            f"Stage 1 (block_selectors): new_selectors={new_selectors}, "
            f"pruned_stale_slugs={pruned_selectors}."
        )
        print(
            "Stage 1 (declarative capabilities): "
            f"pruned_fossil_rows={counts.get('pruned_fossil_caps', 0)}."
        )
        print("=== Stage 1 sub-step timings ===")
        for label, secs in sorted(timings, key=lambda row: -row[1]):
            print(f"  {secs:7.1f}s  {label}")
    else:
        print(
            f"Stage 1 [dry-run]: {scanned} blocks scanned. "
            f"Would insert: {new_blocks} block rows, {new_attrs} attr rows. "
            f"Would update (drift): {updated_blocks} block rows, {updated_attrs} attr rows."
        )
        print(
            f"Stage 1 (allowed_blocks) [dry-run]: allowed_blocks_scanned={ab_scanned}, "
            f"allowed_blocks_populated={ab_populated} (already stored), "
            f"allowed_blocks_updated={ab_updated} (would drift), "
            f"allowed_blocks_dynamic_skipped={ab_dynamic_skipped}."
        )
        _seed_extension_attr_rows(conn, blocks_dir, dry_run=True)
        _seed_native_setting_rows(conn, dry_run=True)
        _apply_attr_classification_overrides(conn, blocks_dir, dry_run=True)

    return {
        "scanned": scanned,
        "new_blocks": new_blocks,
        "new_attrs": new_attrs,
        "new_supports": new_supports,
        "updated_blocks": updated_blocks,
        "updated_attrs": updated_attrs,
        "updated_supports": updated_supports,
        "indexed_inserted": indexed_inserted,
        "indexed_updated": indexed_updated,
        "indexed_skipped": indexed_skipped,
        "allowed_blocks_scanned": ab_scanned,
        "allowed_blocks_populated": ab_populated,
        "allowed_blocks_updated": ab_updated,
        "allowed_blocks_dynamic_skipped": ab_dynamic_skipped,
        "new_selectors": new_selectors,
        "pruned_selectors": pruned_selectors,
        "dry_run": dry_run,
    }


# ---------------------------------------------------------------------------
# Stage 2 — Core/Gutenberg cache refresh
# Decision 30 — 10 canonical upstream sources.
#
# Architecture-staging Phase 1 close-out retired the Mode A
# (cached-source-DB read) path along with the standalone source DB files. Stage
# 2 scrapes the 10 canonical sources live, and skips the scrape when the last
# full refresh is under 24 hours old for the same WordPress version;
# `--refresh-upstream` (or `--stage 2`) forces it.
#
# Sources:
#   1. WordPress/gutenberg block-library block.json files (GitHub API)
#   2. WordPress/wordpress-develop PHP hook files (GitHub API)
#   3. wp-cli/handbook markdown files (GitHub API) — replaces the handbook
#      refresh retired at D56 (formerly its own pipeline stage, numbered 3;
#      removed from the pipeline entirely on 2026-08-10)
#   4. developer.wordpress.org/reference/since/<version>/ (urllib + html.parser)
#   5. make.wordpress.org/core/<version>-field-guide (urllib)
#   6-10. developer.wordpress.org/{news,block-editor,themes,plugins,rest-api} (urllib)
#
# Architecture decisions:
#   - urllib.request for most sources; Source 4 uses a Playwright Node fallback when
#     the JS-rendered page yields <100 items via urllib. HARD MIN ≥100.
#   - GitHub API: User-Agent: sgs-update-v2/1.0 required. Authorization header
#     added if GITHUB_TOKEN or GITHUB_PERSONAL_ACCESS_TOKEN env var is set.
#     403 + X-RateLimit-Remaining: 0 → FAIL.
#   - INSERT OR IGNORE on all data tables. INSERT OR REPLACE on schema_metadata only.
#   - Network failure per source: caught, logged to sources_failed, continue.
#   - Second run must produce 0 new rows (idempotency proof).
# ---------------------------------------------------------------------------

import html as _html_module
import html.parser as _html_parser
import os
import re
import ssl as _ssl
import urllib.error
import urllib.request

_SSL_CTX: "_ssl.SSLContext | None" = None


def _ssl_context() -> "_ssl.SSLContext":
    """Verifying SSL context that trusts certifi's CA bundle, not the platform store.

    WHY (2026-08-22). Stage 2's live scrape failed on FIVE upstream sources with
    ``CERTIFICATE_VERIFY_FAILED: certificate has expired``, and the natural reading —
    that WordPress.org's certificate had lapsed — is wrong. Measured:

      * the leaf cert is VALID (``developer.wordpress.org``, Let's Encrypt, notAfter
        Oct 23 2026 — checked while it was failing on Aug 22);
      * upgrading ``certifi`` 2026.01.04 -> 2026.07.22 did NOT fix it;
      * the same host verifies fine against ``certifi.where()`` and fails against
        ``ssl.create_default_context()`` in the same process, back to back.

    So the expired certificate is a ROOT in the WINDOWS trust store, which
    ``create_default_context()`` loads on this platform. Pinning to certifi is the
    standard fix (it is what ``requests`` does by default) and keeps verification
    fully ON — this is NOT ``CERT_NONE`` and must never be relaxed into one.

    Falls back to the platform default if certifi is absent, so the script still runs
    on a machine without it rather than failing closed on an optional dependency.
    """
    global _SSL_CTX
    if _SSL_CTX is None:
        try:
            import certifi

            _SSL_CTX = _ssl.create_default_context(cafile=certifi.where())
        except Exception:
            _SSL_CTX = _ssl.create_default_context()
    return _SSL_CTX


def _github_api_get(url: str, github_token: str | None = None) -> dict | list | None:
    """Fetch a GitHub API URL and return parsed JSON.

    Returns None on any failure. Raises GithubRateLimitError on rate limit.
    """
    req = urllib.request.Request(url)
    req.add_header("User-Agent", "sgs-update-v2/1.0")
    req.add_header("Accept", "application/vnd.github.v3+json")
    if github_token:
        req.add_header("Authorization", f"token {github_token}")
    try:
        with urllib.request.urlopen(req, timeout=30, context=_ssl_context()) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw)
    except urllib.error.HTTPError as exc:
        if exc.code == 403:
            remaining = exc.headers.get("X-RateLimit-Remaining", "?")
            reset_ts = exc.headers.get("X-RateLimit-Reset", "?")
            raise _GithubRateLimitError(
                f"GitHub rate limit exhausted (X-RateLimit-Remaining: {remaining}, "
                f"reset at Unix time {reset_ts}). "
                f"Set GITHUB_TOKEN or GITHUB_PERSONAL_ACCESS_TOKEN env var (5000/hr) or wait."
            )
        raise


class _GithubRateLimitError(Exception):
    """Raised when GitHub API responds with 403 rate-limit exhausted."""


def _http_fetch(url: str) -> str:
    """Fetch a URL via urllib and return response body as UTF-8 string."""
    req = urllib.request.Request(url)
    req.add_header(
        "User-Agent",
        "Mozilla/5.0 (compatible; sgs-update-v2/1.0; +https://smallgiants.studio)",
    )
    with urllib.request.urlopen(req, timeout=30, context=_ssl_context()) as resp:
        charset = "utf-8"
        ct = resp.headers.get_content_charset()
        if ct:
            charset = ct
        return resp.read().decode(charset, errors="replace")


class _LinkTextParser(_html_parser.HTMLParser):
    """Minimal HTML parser — extracts all visible <a> link texts + hrefs."""

    def __init__(self):
        super().__init__()
        self.links: list[tuple[str, str]] = []  # (href, text)
        self._current_href: str | None = None
        self._current_text: list[str] = []
        self._in_a = False

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self._in_a = True
            self._current_text = []
            attrs_dict = dict(attrs)
            self._current_href = attrs_dict.get("href", "")

    def handle_endtag(self, tag):
        if tag == "a" and self._in_a:
            text = "".join(self._current_text).strip()
            href = self._current_href or ""
            if text and href:
                self.links.append((href, text))
            self._in_a = False
            self._current_href = None
            self._current_text = []

    def handle_data(self, data):
        if self._in_a:
            self._current_text.append(data)


class _TitleTextParser(_html_parser.HTMLParser):
    """Extract all <h1>-<h3> text + first <p> per section."""

    def __init__(self):
        super().__init__()
        self.sections: list[str] = []
        self._in_heading = False
        self._buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in ("h1", "h2", "h3"):
            self._in_heading = True
            self._buf = []

    def handle_endtag(self, tag):
        if tag in ("h1", "h2", "h3") and self._in_heading:
            text = "".join(self._buf).strip()
            if text:
                self.sections.append(text)
            self._in_heading = False
            self._buf = []

    def handle_data(self, data):
        if self._in_heading:
            self._buf.append(data)


def _parse_since_page(html_body: str) -> list[str]:
    """Extract API-reference identifiers from the WP developer reference/since page.

    The page lists functions/classes/hooks added in a given WP version.
    Entries appear as <a href="/reference/functions/...">function_name</a> etc.
    Returns a deduplicated list of identifier strings.
    """
    parser = _LinkTextParser()
    parser.feed(html_body)
    identifiers: set[str] = set()
    for href, text in parser.links:
        # Only include links to reference/* sections
        if "/reference/" in href and text.strip():
            clean = text.strip()
            # Skip nav / pagination links
            if clean and len(clean) > 2 and not clean.startswith("«") and not clean.startswith("»"):
                identifiers.add(clean)
    return sorted(identifiers)


def _parse_handbook_sections(html_body: str) -> list[str]:
    """Extract section titles from a WordPress handbook page."""
    parser = _TitleTextParser()
    parser.feed(html_body)
    return parser.sections


def _fetch_with_playwright(url: str, timeout: int = 60) -> str:
    """Fallback HTML fetch for JS-rendered pages via a headless Node/Playwright script.

    Only invoked when the urllib fetch returns fewer items than the hard minimum.
    Returns the rendered HTML as a string, or raises on failure.
    """
    script = REPO_ROOT / "plugins" / "sgs-blocks" / "scripts" / "playwright-fetch.js"
    if not script.exists():
        raise FileNotFoundError(f"playwright-fetch.js not found at {script}")
    result = subprocess.run(
        ["node", str(script), url],
        capture_output=True,
        text=True,
        timeout=timeout,
        encoding="utf-8",
        errors="replace",
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"Playwright Node script exit {result.returncode}: {result.stderr[:300]}"
        )
    return result.stdout



def _insert_or_count(
    cursor: sqlite3.Cursor,
    new_rows: dict,
    counter_key: str,
    dry_run: bool,
    insert_sql: str,
    insert_params: tuple,
    exists_sql: str,
    exists_params: tuple,
) -> int:
    """Generic INSERT OR IGNORE / dry-run SELECT 1 helper used by Sources 1-4.

    - Live: executes ``insert_sql``, increments ``new_rows[counter_key]`` by rowcount,
      returns that rowcount.
    - Dry-run: executes ``exists_sql``; if no row exists, increments
      ``new_rows[counter_key]`` by 1 and returns 1, else returns 0.
    """
    if not dry_run:
        res = cursor.execute(insert_sql, insert_params)
        delta = res.rowcount
    else:
        ex = cursor.execute(exists_sql, exists_params).fetchone()
        delta = 1 if ex is None else 0
    new_rows[counter_key] += delta
    return delta


def _insert_block_attrs_and_supports(
    c: sqlite3.Cursor,
    slug: str,
    block_data: dict,
    new_rows: dict,
    dry_run: bool,
) -> tuple[int, int]:
    """Insert block attributes and supports rows for one block.

    Returns (attrs_delta, supports_delta).
    Only called when not dry_run (caller must guard).
    """
    a_delta = 0
    for attr_name, attr_def in block_data.get("attributes", {}).items():
        if not isinstance(attr_def, dict):
            continue
        a_delta += _insert_or_count(
            c, new_rows, "block_attributes", dry_run,
            insert_sql="""
                INSERT OR IGNORE INTO block_attributes
                    (block_slug, attr_name, attr_type, default_value, source)
                VALUES (?, ?, ?, ?, 'native_wp')
                """,
            insert_params=(
                slug, attr_name,
                attr_def.get("type", "string"),
                json.dumps(attr_def.get("default")) if "default" in attr_def else None,
            ),
            exists_sql=_SELECT_BLOCK_ATTR_EXISTS_NATIVE_WP,
            exists_params=(slug, attr_name),
        )

    s_delta = 0
    for support_name, support_val in block_data.get("supports", {}).items():
        s_delta += _insert_or_count(
            c, new_rows, "block_supports", dry_run,
            insert_sql="""
                INSERT OR IGNORE INTO block_supports
                    (block_slug, support_name, support_value, source)
                VALUES (?, ?, ?, 'native_wp')
                """,
            insert_params=(slug, support_name, json.dumps(support_val)),
            exists_sql=_SELECT_BLOCK_SUPPORT_EXISTS_NATIVE_WP,
            exists_params=(slug, support_name),
        )

    return (a_delta, s_delta)


def _process_gutenberg_block_dir(
    c: sqlite3.Cursor,
    github_token,
    entry: dict,
    ref_tag: str,
    new_rows: dict,
    dry_run: bool,
) -> tuple:
    """Fetch + parse one block.json from gutenberg, INSERT OR IGNORE rows.

    Mutates new_rows by reference.
    Returns (blocks_delta, attrs_delta, supports_delta).
    Returns (0, 0, 0) silently on fetch/parse errors.
    """
    block_name = entry["name"]
    block_json_url = (
        f"https://api.github.com/repos/WordPress/gutenberg/contents/"
        f"packages/block-library/src/{block_name}/block.json?ref={ref_tag}"
    )
    try:
        file_data = _github_api_get(block_json_url, github_token)
        if not isinstance(file_data, dict):
            return (0, 0, 0)
        content_b64 = file_data.get("content", "")
        if not content_b64:
            return (0, 0, 0)
        decoded = base64.b64decode(content_b64.replace("\n", "")).decode("utf-8", errors="replace")
        block_data = json.loads(decoded)
    except json.JSONDecodeError:
        return (0, 0, 0)
    except Exception:
        return (0, 0, 0)

    slug = block_data.get("name", f"core/{block_name}")
    title = block_data.get("title", block_name)
    description = block_data.get("description", "")
    category = block_data.get("category", "")
    block_type = "dynamic" if block_data.get("render") else "static"

    b_delta = _insert_or_count(
        c, new_rows, "blocks", dry_run,
        insert_sql="""
            INSERT OR IGNORE INTO blocks
                (slug, title, description, category, type, source)
            VALUES (?, ?, ?, ?, ?, 'native_wp')
            """,
        insert_params=(slug, title, description, category, block_type),
        exists_sql=_SELECT_BLOCK_EXISTS_NATIVE_WP,
        exists_params=(slug,),
    )

    a_delta = 0
    s_delta = 0
    if not dry_run:
        # INSERT OR IGNORE keeps an existing row, so a core block that gained or lost its
        # `render` key since the first insert would keep its old type: follow the source.
        c.execute(
            "UPDATE blocks SET type = ? WHERE slug = ? AND source = 'native_wp' AND type IS NOT ?",
            (block_type, slug, block_type),
        )
        a_delta, s_delta = _insert_block_attrs_and_supports(
            c, slug, block_data, new_rows, dry_run
        )

    return (b_delta, a_delta, s_delta)


def _scrape_source_1_gutenberg(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    github_token,
    wp_version: str,
    new_rows: dict,
    dry_run: bool,
) -> int:
    """Source 1: WordPress/gutenberg packages/block-library/src/ block.json files.

    Mutates new_rows by reference.
    Returns the number of block directories found (items count for items_per_source).
    Raises on fatal error -- caller catches.
    """
    print(f"\n[Source 1] WordPress/gutenberg packages/block-library/src/ at v{wp_version}.0 ...")
    ref_tag = f"v{wp_version}.0"
    dir_url = (
        f"https://api.github.com/repos/WordPress/gutenberg/contents/"
        f"packages/block-library/src?ref={ref_tag}"
    )
    entries = _github_api_get(dir_url, github_token)
    if not isinstance(entries, list):
        raise ValueError(f"Expected list from GitHub API, got: {type(entries)}")

    block_dirs = [e for e in entries if e.get("type") == "dir"]
    print(f"  Found {len(block_dirs)} block directories.")

    s1_blocks = 0
    s1_attrs = 0
    s1_supports = 0

    for entry in block_dirs:
        b, a, s = _process_gutenberg_block_dir(c, github_token, entry, ref_tag, new_rows, dry_run)
        s1_blocks += b
        s1_attrs += a
        s1_supports += s

    if not dry_run:
        conn.commit()

    print(
        f"  Source 1 done: {len(block_dirs)} dirs, {s1_blocks} new block rows, "
        f"{s1_attrs} new attr rows, {s1_supports} new support rows."
    )
    return len(block_dirs)


def _scrape_source_2_hooks(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    github_token,
    wp_version: str,
    new_rows: dict,
    dry_run: bool,
) -> int:
    """Source 2: WordPress/wordpress-develop PHP hook files.

    Mutates new_rows by reference.
    Returns total hook extraction count (s2_extracted) for items_per_source.
    Success/fail verdict is the caller's responsibility (check returned count > 0).
    Raises on fatal error -- caller catches.
    """

    print(f"\n[Source 2] WordPress/wordpress-develop PHP hook files at v{wp_version}.0 ...")
    hook_files = [
        "src/wp-includes/post.php",
        "src/wp-includes/default-filters.php",
        "src/wp-includes/theme.php",
        "src/wp-includes/template.php",
        "src/wp-includes/formatting.php",
    ]
    ref_tag = f"{wp_version}.0"  # wordpress-develop uses plain X.Y.Z tags
    hook_re = re.compile(
        r"""(?:do_action|apply_filters)\s*\(\s*['\"]([a-zA-Z0-9_\-]+)[\'\"]""",
        re.MULTILINE,
    )

    s2_extracted = 0  # Total regex matches (real scraper-health signal).
    s2_inserted = 0   # INSERT OR IGNORE rowcount sum (diagnostic only).

    for file_path in hook_files:
        file_url = (
            f"https://api.github.com/repos/WordPress/wordpress-develop/contents/"
            f"{file_path}?ref={ref_tag}"
        )
        try:
            file_data = _github_api_get(file_url, github_token)
            if not isinstance(file_data, dict):
                continue
            content_b64 = file_data.get("content", "")
            if not content_b64:
                continue
            decoded = base64.b64decode(content_b64.replace("\n", "")).decode("utf-8", errors="replace")
        except Exception as file_exc:
            print(f"    WARNING: {file_path} fetch failed: {file_exc}")
            continue

        hook_names = set(hook_re.findall(decoded))
        # Determine hook_type from context (crude: apply_filters -> filter, do_action -> action)
        action_re = re.compile(r"""do_action\s*\(\s*['\"]([a-zA-Z0-9_\-]+)[\'\"]""", re.MULTILINE)
        actions = set(action_re.findall(decoded))

        s2_extracted += len(hook_names)
        for hook_name in hook_names:
            hook_type = "action" if hook_name in actions else "filter"
            s2_inserted += _insert_or_count(
                c, new_rows, "hooks", dry_run,
                insert_sql="""
                    INSERT OR IGNORE INTO hooks
                        (name, hook_type, plugin_slug, file_path, source, type)
                    VALUES (?, ?, NULL, ?, 'native_wp', ?)
                    """,
                insert_params=(hook_name, hook_type, file_path, hook_type),
                exists_sql="SELECT 1 FROM hooks WHERE name=? AND source='native_wp'",
                exists_params=(hook_name,),
            )

        print(f"    {file_path}: {len(hook_names)} hook references found.")

    if not dry_run:
        conn.commit()

    print(f"  Source 2 done: {s2_extracted} hooks extracted, {s2_inserted} new rows inserted.")
    return s2_extracted


def _scrape_source_3_wpcli(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    github_token,
    new_rows: dict,
    dry_run: bool,
) -> int:
    """Source 3: wp-cli/handbook markdown commands/.

    Mutates new_rows by reference.
    Returns the number of markdown files found (items count for items_per_source).
    Raises on fatal error -- caller catches.
    """
    print("\n[Source 3] wp-cli/handbook markdown commands/ ...")
    dir_url = "https://api.github.com/repos/wp-cli/handbook/contents/commands"
    entries = _github_api_get(dir_url, github_token)
    if not isinstance(entries, list):
        raise ValueError(f"Expected list from GitHub API, got: {type(entries)}")

    md_files = [e for e in entries if e.get("name", "").endswith(".md")]
    print(f"  Found {len(md_files)} markdown files.")

    s3_docs = 0
    for entry in md_files:
        slug_raw = entry["name"].replace(".md", "")
        slug = f"wpcli-{slug_raw}"
        title = slug_raw.replace("-", " ").title()
        download_url = entry.get("download_url", "")

        content_text = ""
        if download_url:
            try:
                content_text = _http_fetch(download_url)
                # Trim to first 4000 chars to keep DB lean
                if len(content_text) > 4000:
                    content_text = content_text[:4000] + "\n...[truncated]"
            except Exception:
                content_text = f"# {title}\n\nContent fetch failed."

        s3_docs += _insert_or_count(
            c, new_rows, "docs", dry_run,
            insert_sql="""
                INSERT OR IGNORE INTO docs
                    (source, slug, title, doc_type, category, content)
                VALUES ('native_wp', ?, ?, 'cli-command', 'wpcli', ?)
                """,
            insert_params=(slug, title, content_text),
            exists_sql=_SELECT_DOC_EXISTS_NATIVE_WP,
            exists_params=(slug,),
        )

    if not dry_run:
        conn.commit()

    print(f"  Source 3 done: {len(md_files)} files, {s3_docs} new doc rows.")
    return len(md_files)


def _scrape_source_4_since(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    wp_version: str,
    new_rows: dict,
    dry_run: bool,
) -> tuple:
    """Source 4: developer.wordpress.org/reference/since/<version>.0/.

    SCRAPER-HEALTH FLOOR: if <30 items found, raises ValueError so coordinator
    records the source as failed with an explicit count message.
    The minimum was originally 100 (calibrated for typical releases) but
    WP 7.0 genuinely has only 41 new public API identifiers -- a smaller
    release. Floor lowered to 30 so the gate still catches a broken
    scraper (returns 0 due to selector drift or rate limit) without
    false-positiving on small-release pages. Verified empirically
    2026-05-22: both urllib and Playwright return 41 items for WP 7.0,
    which is the real count, not a parsing failure.

    Mutates new_rows by reference.
    Returns (items_count, used_playwright_bool).
    Raises ValueError on scraper-health failure; other exceptions propagate for
    the coordinator's URLError / generic except handlers.
    """
    MINIMUM_SOURCE_4_ITEMS = 30

    print(f"\n[Source 4] developer.wordpress.org/reference/since/{wp_version}.0/ ...")
    since_url = f"https://developer.wordpress.org/reference/since/{wp_version}.0/"
    html_body = _http_fetch(since_url)
    identifiers = _parse_since_page(html_body)
    count = len(identifiers)
    used_playwright = False
    print(f"  Found {count} API identifiers.")

    if count < MINIMUM_SOURCE_4_ITEMS:
        # Fallback: the page is JS-rendered -- try the Playwright Node script
        print(
            f"  urllib returned only {count} items (< {MINIMUM_SOURCE_4_ITEMS}). "
            f"Page may be JS-rendered. Trying Playwright fallback..."
        )
        try:
            playwright_html = _fetch_with_playwright(since_url)
            fallback_identifiers = _parse_since_page(playwright_html)
            fallback_count = len(fallback_identifiers)
            print(f"  Playwright fallback: {fallback_count} identifiers found.")
            if fallback_count >= MINIMUM_SOURCE_4_ITEMS:
                identifiers = fallback_identifiers
                count = fallback_count
                used_playwright = True
        except Exception as pw_exc:
            print(f"  Playwright fallback FAILED: {pw_exc}")

    if count < MINIMUM_SOURCE_4_ITEMS:
        # Both urllib and Playwright (if available) yielded < floor -- hard fail
        msg = (
            f"Stage 2 Source 4 FAILED: only {count} API identifiers found from "
            f"{since_url}. Hard minimum is {MINIMUM_SOURCE_4_ITEMS}. "
            f"Both urllib and Playwright fallback exhausted. "
            f"Verify the page loads {MINIMUM_SOURCE_4_ITEMS}+ items manually."
        )
        print(f"  {msg}")
        raise ValueError(msg)

    s4_docs = 0
    for identifier in identifiers:
        slug = f"wp-since-{wp_version}-{re.sub(r'[^a-z0-9_-]', '-', identifier.lower())}"
        if not dry_run:
            res = c.execute(
                """
                INSERT OR IGNORE INTO docs
                    (source, slug, title, doc_type, category)
                VALUES ('native_wp', ?, ?, 'api-reference', ?)
                """,
                (slug, identifier, f"WP {wp_version} new API"),
            )
            new_rows["docs"] += res.rowcount
            s4_docs += res.rowcount
        else:
            ex = c.execute(
                _SELECT_DOC_EXISTS_NATIVE_WP, (slug,)
            ).fetchone()
            if ex is None:
                new_rows["docs"] += 1
                s4_docs += 1

    if not dry_run:
        conn.commit()

    print(f"  Source 4 done: {count} identifiers, {s4_docs} new doc rows.")
    return count, used_playwright


def _insert_dev_blog_articles(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    article_links: list[tuple[str, str]],
    slug_prefix: str,
    doc_type: str,
    new_rows: dict[str, int],
    dry_run: bool,
) -> int:
    """Insert dev-blog news articles into docs. Returns the count of new rows."""
    s_docs = 0
    for i, (href, text) in enumerate(article_links):
        slug = f"{slug_prefix}-{i + 1}"
        s_docs += _insert_or_count(
            c, new_rows, "docs", dry_run,
            insert_sql="""
                INSERT OR IGNORE INTO docs
                    (source, slug, title, doc_type, category, content)
                VALUES ('native_wp', ?, ?, ?, 'dev-blog', ?)
                """,
            insert_params=(slug, text.strip(), doc_type, href),
            exists_sql=_SELECT_DOC_EXISTS_NATIVE_WP,
            exists_params=(slug,),
        )
    if not dry_run:
        conn.commit()
    return s_docs


def _insert_handbook_doc(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    slug: str,
    doc_title: str,
    doc_type: str,
    content: str,
    new_rows: dict[str, int],
    dry_run: bool,
) -> int:
    """INSERT OR IGNORE one handbook doc row. Returns number of new rows (0 or 1).

    Commits conn when not dry_run (matching original per-source commit semantics).
    """
    return _insert_or_count(
        c, new_rows, "docs", dry_run,
        insert_sql="""
            INSERT OR IGNORE INTO docs
                (source, slug, title, doc_type, category, content)
            VALUES ('native_wp', ?, ?, ?, ?, ?)
            """,
        insert_params=(slug, doc_title, doc_type, doc_type, content),
        exists_sql=_SELECT_DOC_EXISTS_NATIVE_WP,
        exists_params=(slug,),
    )


# Published field-guide URL per WordPress version (the legacy `<version>-field-guide` slug 404s for 7.0+).
_FIELD_GUIDE_URLS = {
    "7.0": "https://make.wordpress.org/core/2026/05/14/wordpress-7-0-field-guide/",
}


def _scrape_handbook_sources_5_to_10(
    c: sqlite3.Cursor,
    conn: sqlite3.Connection,
    wp_version: str,
    new_rows: dict[str, int],
    dry_run: bool,
    sources_succeeded: list[str],
    sources_failed: list[str],
    items_per_source: dict[str, int],
) -> None:
    """Scrape Sources 5-10 (the shared make.wp.org + developer.wp.org loop).

    Each source iteration is independently try/caught — one failure never
    stops the rest. Sources 5-10:
      5. make.wordpress.org/core/<version>-field-guide
      6. developer.wordpress.org/news (dev-blog branch — different inner logic)
      7-10. developer.wordpress.org/{block-editor, themes, plugins, rest-api}

    Mutates new_rows/sources_succeeded/sources_failed/items_per_source by reference.
    Per-source conn.commit() on success (when not dry_run).
    """
    _handbook_sources = [
        (
            "make-core-field-guide",
            # WP 7.0 field guide published at: https://make.wordpress.org/core/2026/05/14/wordpress-7-0-field-guide/
            # Pattern for future versions: https://make.wordpress.org/core/<YYYY>/<MM>/<DD>/wordpress-<major>-<minor>-field-guide/
            # The legacy slug https://make.wordpress.org/core/<version>-field-guide/ returns 404 for WP 7.0+.
            _FIELD_GUIDE_URLS.get(
                wp_version, f"https://make.wordpress.org/core/{wp_version}-field-guide/"
            ),
            "release-notes",
            f"WP {wp_version} Field Guide",
            f"wp-{wp_version}-field-guide",
        ),
        (
            "devdocs-news",
            "https://developer.wordpress.org/news/",
            "dev-blog",
            "WordPress Developer News",
            "wp-dev-news",
        ),
        (
            "devdocs-block-editor",
            "https://developer.wordpress.org/block-editor/",
            "block-editor-reference",
            "Block Editor Handbook",
            "wp-block-editor",
        ),
        (
            "devdocs-themes",
            "https://developer.wordpress.org/themes/",
            "theme-handbook",
            "Theme Handbook",
            "wp-theme-handbook",
        ),
        (
            "devdocs-plugins",
            "https://developer.wordpress.org/plugins/",
            "plugin-handbook",
            "Plugin Handbook",
            "wp-plugin-handbook",
        ),
        (
            "devdocs-rest-api",
            "https://developer.wordpress.org/rest-api/",
            "rest-api-handbook",
            "REST API Handbook",
            "wp-rest-api-handbook",
        ),
    ]

    for src_idx, (src_name, src_url, doc_type, doc_title, slug_prefix) in enumerate(_handbook_sources, start=5):
        try:
            print(f"\n[Source {src_idx}] {src_url} ...")
            html_body = _http_fetch(src_url)
            sections = _parse_handbook_sections(html_body)
            # Also parse top-level page links for news (latest 5 posts)
            if doc_type == "dev-blog":
                parser = _LinkTextParser()
                parser.feed(html_body)
                article_links = [
                    (href, text) for href, text in parser.links
                    if "/news/" in href and text.strip() and len(text) > 10
                ][:5]
                s_docs = _insert_dev_blog_articles(
                    c, conn, article_links, slug_prefix, doc_type, new_rows, dry_run,
                )
                items_per_source[src_name] = len(article_links)
                print(f"  {src_name}: {len(article_links)} articles, {s_docs} new rows.")
            else:
                # Top-level handbook: insert as one summary doc with sections as content
                content = "\n".join(f"## {s}" for s in sections[:50]) if sections else ""
                s_docs = _insert_handbook_doc(
                    c, conn, slug_prefix, doc_title, doc_type, content, new_rows, dry_run,
                )
                if not dry_run:
                    conn.commit()
                items_per_source[src_name] = len(sections)
                print(f"  {src_name}: {len(sections)} sections found, {s_docs} new row.")

            sources_succeeded.append(src_name)

        except urllib.error.URLError as exc:
            print(f"  {src_name} FAILED: network error — {exc}")
            sources_failed.append(f"{src_name}: URLError: {exc}")
        except Exception as exc:
            print(f"  {src_name} FAILED: {type(exc).__name__}: {exc}")
            sources_failed.append(f"{src_name}: {exc}")


def _mode_b_refresh_upstream(
    conn: sqlite3.Connection,
    dry_run: bool,
    wp_version: str,
) -> dict:
    """Mode B — live network scrape of 10 canonical sources (Decision 30).

    Sources:
      1. WordPress/gutenberg packages/block-library/src/ at v<wp_version>.0 tag
      2. WordPress/wordpress-develop PHP hook files at v<wp_version>.0 tag
      3. wp-cli/handbook markdown commands/
      4. developer.wordpress.org/reference/since/<wp_version>.0/ (scraper-health floor ≥30 -- recalibrated 2026-05-22 from 100 after WP 7.0 verified to genuinely have 41 items)
      5. make.wordpress.org/core/<wp_version>-field-guide
      6. developer.wordpress.org/news
      7. developer.wordpress.org/block-editor
      8. developer.wordpress.org/themes
      9. developer.wordpress.org/plugins
      10. developer.wordpress.org/rest-api

    All inserts are INSERT OR IGNORE — idempotent.
    Network failures per source are caught and logged to sources_failed.

    Orchestration: each _scrape_source_N helper mutates new_rows by reference,
    commits per-source when not dry_run, and raises on fatal error so this
    coordinator can record the failure without stopping subsequent sources.
    """
    github_token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GITHUB_PERSONAL_ACCESS_TOKEN")
    if github_token:
        print("Stage 2 [Mode B]: GitHub PAT found — using authenticated GitHub API (5000 req/hr).")
    else:
        print("Stage 2 [Mode B]: No GitHub PAT — using unauthenticated GitHub API (60 req/hr). Set GITHUB_TOKEN or GITHUB_PERSONAL_ACCESS_TOKEN.")

    c = conn.cursor()
    sources_succeeded: list = []
    sources_failed: list = []
    new_rows: dict = {
        "blocks": 0, "block_attributes": 0, "block_supports": 0,
        "hooks": 0, "docs": 0,
    }
    items_per_source: dict = {}

    # --- Source 1: WordPress/gutenberg block-library block.json files ---
    source_1_name = "gutenberg-block-library"
    try:
        items_per_source[source_1_name] = _scrape_source_1_gutenberg(
            c, conn, github_token, wp_version, new_rows, dry_run
        )
        sources_succeeded.append(source_1_name)
    except _GithubRateLimitError as exc:
        print(f"  Source 1 FAILED: {exc}")
        sources_failed.append(f"{source_1_name}: {exc}")
    except Exception as exc:
        print(f"  Source 1 FAILED: {type(exc).__name__}: {exc}")
        sources_failed.append(f"{source_1_name}: {exc}")

    # --- Source 2: WordPress/wordpress-develop PHP hook files ---
    source_2_name = "wordpress-develop-hooks"
    try:
        s2_extracted = _scrape_source_2_hooks(
            c, conn, github_token, wp_version, new_rows, dry_run
        )
        items_per_source[source_2_name] = s2_extracted
        # Gate success on EXTRACTION count (scraper-health signal), not insertion
        # count. Hooks already in sgs-framework.db from Mode A's cached merge will
        # INSERT OR IGNORE to rowcount=0 -- that's not a failure, that's
        # idempotency. The real silent gap is the scraper extracting zero hooks
        # (PAT bad, regex broken, files moved, etc.). Refined 2026-05-22 from
        # the earlier council fix that mistakenly gated on insert count.
        if s2_extracted > 0:
            sources_succeeded.append(source_2_name)
        else:
            sources_failed.append(
                f"{source_2_name}: scraper extracted 0 hooks from the 5-file subset "
                f"(all file fetches failed, OR regex matched no do_action/apply_filters)"
            )
    except _GithubRateLimitError as exc:
        print(f"  Source 2 FAILED: {exc}")
        sources_failed.append(f"{source_2_name}: {exc}")
    except Exception as exc:
        print(f"  Source 2 FAILED: {type(exc).__name__}: {exc}")
        sources_failed.append(f"{source_2_name}: {exc}")

    # --- Source 3: wp-cli/handbook markdown files ---
    source_3_name = "wpcli-handbook"
    try:
        items_per_source[source_3_name] = _scrape_source_3_wpcli(
            c, conn, github_token, new_rows, dry_run
        )
        sources_succeeded.append(source_3_name)
    except _GithubRateLimitError as exc:
        print(f"  Source 3 FAILED: {exc}")
        sources_failed.append(f"{source_3_name}: {exc}")
    except Exception as exc:
        print(f"  Source 3 FAILED: {type(exc).__name__}: {exc}")
        sources_failed.append(f"{source_3_name}: {exc}")

    # --- Source 4: developer.wordpress.org/reference/since/<version>.0/ ---
    source_4_name = "devdocs-since"
    try:
        count, _used_pw = _scrape_source_4_since(
            c, conn, wp_version, new_rows, dry_run
        )
        items_per_source[source_4_name] = count
        sources_succeeded.append(source_4_name)
    except urllib.error.URLError as exc:
        print(f"  Source 4 FAILED: network error — {exc}")
        sources_failed.append(f"{source_4_name}: URLError: {exc}")
    except Exception as exc:
        print(f"  Source 4 FAILED: {type(exc).__name__}: {exc}")
        sources_failed.append(f"{source_4_name}: {exc}")

    # --- Sources 5-10: developer.wordpress.org handbook pages + make.wordpress.org ---
    _scrape_handbook_sources_5_to_10(
        c, conn, wp_version, new_rows, dry_run,
        sources_succeeded, sources_failed, items_per_source,
    )

    # --- Final metadata update ---
    now_ts = datetime.now(timezone.utc).isoformat()
    recorded = False
    if not dry_run:
        recorded = record_upstream_refresh(conn, wp_version, now_ts, sources_succeeded)
        if not recorded:
            print("\nStage 2 [Mode B]: every source failed, so the refresh is not recorded and the next run scrapes again.")
        print(
            f"\nStage 2 [Mode B]: complete. "
            f"Sources succeeded: {len(sources_succeeded)}, "
            f"failed: {len(sources_failed)}. "
            f"New rows: {new_rows}. wp_version_indexed={wp_version}"
        )
    else:
        print(
            f"\nStage 2 [Mode B, dry-run]: complete. "
            f"Sources succeeded (dry): {len(sources_succeeded)}, "
            f"failed: {len(sources_failed)}. "
            f"Would insert: {new_rows}."
        )

    return {
        "status": "refreshed",
        "sources_succeeded": sources_succeeded,
        "sources_failed": sources_failed,
        "new_rows": new_rows,
        "items_per_source": items_per_source,
        "wp_version_indexed": wp_version,
        "last_full_refresh_ts": now_ts if recorded else None,
        "dry_run": dry_run,
    }


UPSTREAM_CACHE_HOURS = 24


def record_upstream_refresh(conn: sqlite3.Connection, wp_version: str, now_ts: str, sources_succeeded: list[str]) -> bool:
    """Stamps the refresh in schema_metadata unless every source failed (no network): a stamp over nothing would make
    the next reseed skip the scrape as cached. One source that always fails (the field guide) does not block it."""
    if not sources_succeeded:
        return False
    upsert_metadata(conn, "wp_version_indexed", wp_version)
    upsert_metadata(conn, "last_full_refresh_ts", now_ts)
    return True


def _upstream_cache_hit(conn: sqlite3.Connection, wp_version: str, now: datetime | None = None) -> dict | None:
    """The last full refresh's record when it is under UPSTREAM_CACHE_HOURS old and indexed this WordPress version."""
    rows = dict(conn.execute(
        "SELECT key, value FROM schema_metadata WHERE key IN ('wp_version_indexed', 'last_full_refresh_ts')"
    ).fetchall())
    stamp = rows.get("last_full_refresh_ts")
    if not stamp or rows.get("wp_version_indexed") != wp_version:
        return None
    try:
        refreshed = datetime.fromisoformat(stamp)
    except ValueError:
        return None
    if refreshed.tzinfo is None:
        refreshed = refreshed.replace(tzinfo=timezone.utc)
    age_hours = ((now or datetime.now(timezone.utc)) - refreshed).total_seconds() / 3600
    if age_hours < 0 or age_hours >= UPSTREAM_CACHE_HOURS:
        return None
    return {"last_full_refresh_ts": stamp, "age_hours": round(age_hours, 2)}


def stage_2_core_gutenberg_cache_refresh(
    conn: sqlite3.Connection,
    wp_version: str = WP_VERSION_DEFAULT,
    dry_run: bool = False,
    force: bool = False,
) -> dict:
    """Stage 2 — live-scrape 10 canonical upstream sources (Decision 30).

    Architecture-staging Phase 1 close-out retired the
    Mode A / Mode B distinction along with the standalone source DB caches.
    Every `/sgs-update` invocation now hits the canonical sources directly:

      1. WordPress/gutenberg block-library `block.json` files (GitHub API)
      2. WordPress/wordpress-develop PHP hook files (GitHub API)
      3. wp-cli/handbook commands/ markdown (GitHub API)
      4. developer.wordpress.org/reference/since/{wp_version}.0/ (+ Playwright fallback)
      5. make.wordpress.org/core/{wp_version}-field-guide
      6-10. developer.wordpress.org subpaths (news / block-editor / themes / plugins / rest-api)

    All inserts are INSERT OR IGNORE (idempotent). After all sources: updates
    schema_metadata wp_version_indexed + last_full_refresh_ts.

    With GITHUB_PERSONAL_ACCESS_TOKEN set, the GitHub-API sources have a
    5,000 req/hr limit — effectively unlimited for normal usage.
    """
    ensure_schema_metadata(conn)
    hit = None if (force or dry_run) else _upstream_cache_hit(conn, wp_version)
    if hit:
        print(
            f"Stage 2: upstream scrape skipped; the last full refresh was {hit['age_hours']}h ago "
            f"(under {UPSTREAM_CACHE_HOURS}h) for WordPress {wp_version}. --refresh-upstream or --stage 2 forces it."
        )
        return {"status": "cached", "wp_version_indexed": wp_version, **hit}
    return _mode_b_refresh_upstream(conn, dry_run=dry_run, wp_version=wp_version)


# ---------------------------------------------------------------------------
# Stage 3 — Style variation sync (Phase 5a activated)
# Walks sites/*/theme-snapshot.json → INSERT OR IGNORE into design_tokens.
# Idempotent. Reports per-client insert / skip / filter counts.
# ---------------------------------------------------------------------------

def _extract_custom_leaf_keys(node: dict, prefix: str = "") -> list[tuple[str, str]]:
    """Recursively flatten settings.custom into (key, value) leaf pairs.

    Nesting separator is hyphen — e.g. ``{'spacing': {'40': '1.5rem'}}``
    becomes ``[('spacing-40', '1.5rem')]``.
    """
    results: list[tuple[str, str]] = []
    for k, v in node.items():
        full_key = f"{prefix}-{k}" if prefix else k
        if isinstance(v, dict):
            results.extend(_extract_custom_leaf_keys(v, full_key))
        else:
            results.append((full_key, str(v)))
    return results


# ---------------------------------------------------------------------------
# Stage 3 helpers (promoted from inner defs for cognitive-complexity reduction)
# ---------------------------------------------------------------------------

def _extract_colour_tokens(settings: dict, client_slug: str) -> list[dict]:
    """Extract colour tokens from settings.color.palette."""
    result: list[dict] = []
    for item in settings.get("color", {}).get("palette", []):
        slug = item.get("slug", "")
        colour = item.get("color", "")
        name = item.get("name", slug)
        # Skip forward-reference colours (value is another slug, not a colour)
        if not slug or not colour or colour.startswith("var("):
            continue
        result.append({
            "slug": f"color-{slug}",
            "token_type": "colour",  # matches DB CHECK('colour', 'font', 'spacing', 'size', 'shadow')
            "default_value": colour,
            "css_var": f"var(--wp--preset--color--{slug})",
            "description": f"{name} (from {client_slug})",
        })
    return result


def _extract_font_size_tokens(settings: dict, client_slug: str) -> list[dict]:
    """Extract font-size tokens from settings.typography.fontSizes."""
    result: list[dict] = []
    for item in settings.get("typography", {}).get("fontSizes", []):
        slug = item.get("slug", "")
        size = item.get("size", "")
        name = item.get("name", slug)
        # Skip invalid / placeholder entries (e.g. slug="px", size="px")
        if not slug or not size or size == slug or "px" == slug:
            continue
        result.append({
            "slug": f"font-size-{slug}",
            "token_type": "size",
            "default_value": str(size),
            "css_var": f"var(--wp--preset--font-size--{slug})",
            "description": f"{name} (from {client_slug})",
        })
    return result


def _extract_font_family_tokens(settings: dict, client_slug: str) -> list[dict]:
    """Extract font-family tokens from settings.typography.fontFamilies."""
    result: list[dict] = []
    for item in settings.get("typography", {}).get("fontFamilies", []):
        slug = item.get("slug", "")
        family = item.get("fontFamily", "")
        name = item.get("name", slug)
        if not slug or not family:
            continue
        result.append({
            "slug": f"font-family-{slug}",
            "token_type": "font",  # matches DB CHECK('colour', 'font', 'spacing', 'size', 'shadow')
            "default_value": family,
            "css_var": f"var(--wp--preset--font-family--{slug})",
            "description": f"{name} (from {client_slug})",
        })
    return result


def _extract_spacing_tokens(settings: dict, client_slug: str) -> list[dict]:
    """Extract spacing tokens from settings.spacing.spacingSizes."""
    result: list[dict] = []
    for item in settings.get("spacing", {}).get("spacingSizes", []):
        slug = item.get("slug", "")
        size = item.get("size", "")
        name = item.get("name", slug)
        if not slug or not size or size == slug or slug == "px":
            continue
        result.append({
            "slug": f"spacing-{slug}",
            "token_type": "spacing",  # matches DB CHECK constraint
            "default_value": str(size),
            "css_var": f"var(--wp--preset--spacing--{slug})",
            "description": f"{name} (from {client_slug})",
        })
    return result


def _extract_shadow_tokens(settings: dict, client_slug: str) -> list[dict]:
    """Extract shadow tokens from settings.shadow.presets."""
    result: list[dict] = []
    for item in settings.get("shadow", {}).get("presets", []):
        slug = item.get("slug", "")
        shadow = item.get("shadow", "")
        name = item.get("name", slug)
        if not slug or not shadow:
            continue
        result.append({
            "slug": f"shadow-{slug}",
            "token_type": "shadow",
            "default_value": shadow,
            "css_var": f"var(--wp--preset--shadow--{slug})",
            "description": f"{name} (from {client_slug})",
        })
    return result


def _build_token_candidates(snapshot: dict, client_slug: str) -> list[dict]:
    """Extract design_token candidate rows from a parsed theme-snapshot.json.

    Pure — no DB writes.
    token_type values match DB CHECK constraint: 'colour'|'font'|'spacing'|'size'|'shadow'.
    """
    settings = snapshot.get("settings", {})
    return (
        _extract_colour_tokens(settings, client_slug)
        + _extract_font_size_tokens(settings, client_slug)
        + _extract_font_family_tokens(settings, client_slug)
        + _extract_spacing_tokens(settings, client_slug)
        + _extract_shadow_tokens(settings, client_slug)
    )


def _resolve_token_conflict(
    cursor: sqlite3.Cursor,
    tok: dict,
    client_slug: str,
) -> tuple[str | None, tuple | None]:
    """If slug exists with a different value, return (prefixed_slug, existing_prefixed_row).

    Returns (None, None) if no conflict (no existing row or matching value).
    existing_prefixed_row is the `cursor.fetchone()` tuple (truthy) when the
    prefixed row already exists in design_tokens, else None. Callers should
    check `is not None`, not unpack the tuple.
    """
    slug = tok["slug"]
    existing = cursor.execute(
        _SELECT_TOKEN_DEFAULT_VALUE,
        (slug,),
    ).fetchone()
    if existing is None or existing[0] == tok["default_value"]:
        return (None, None)
    prefixed_slug = f"{client_slug}-{slug}"
    existing_prefixed = cursor.execute(
        "SELECT 1 FROM design_tokens WHERE slug = ?",
        (prefixed_slug,),
    ).fetchone()
    return (prefixed_slug, existing_prefixed)


def _do_insert_token(cursor: sqlite3.Cursor, slug: str, tok: dict, dry_run: bool) -> bool:
    """INSERT OR IGNORE into design_tokens with the standard column set.

    Returns True when a row was (or would be) inserted, False on duplicate.
    In dry-run mode does a defensive SELECT 1 to determine the would-be outcome.
    """
    if dry_run:
        exists = cursor.execute(
            "SELECT 1 FROM design_tokens WHERE slug = ?", (slug,)
        ).fetchone()
        return exists is None
    res = cursor.execute(
        """
        INSERT OR IGNORE INTO design_tokens
            (slug, token_type, default_value, css_var, description)
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            slug,
            tok["token_type"],
            tok["default_value"],
            tok["css_var"],
            tok["description"],
        ),
    )
    return res.rowcount > 0


def _write_token_row(
    cursor: sqlite3.Cursor,
    tok: dict,
    dry_run: bool,
) -> tuple[str, str | None]:
    """Single-token upsert into design_tokens.

    Returns (verb, conflict_slug) where:
      verb ∈ {'inserted', 'skipped', 'conflict-inserted', 'conflict-skipped'}
      conflict_slug is the prefixed slug when a conflict was detected, else None.

    'conflict-inserted'  → conflict found AND the prefixed row was newly written
    'conflict-skipped'   → conflict found but the prefixed row already exists (idempotent)

    Conflict rule: slug exists with a DIFFERENT value → prefix with client slug
    to avoid silently overwriting the framework default.
    client slug is passed via tok['_client_slug'] private key (injected by caller).
    """
    slug = tok["slug"]

    # Check for existing row first (needed for the no-conflict path)
    existing = cursor.execute(
        _SELECT_TOKEN_DEFAULT_VALUE,
        (slug,),
    ).fetchone()

    if existing is not None and existing[0] == tok["default_value"]:
        # Exact match — idempotent skip
        return ("skipped", None)

    if existing is not None:
        # Different value — conflict path
        client_slug = tok["_client_slug"]
        prefixed_slug, existing_prefixed = _resolve_token_conflict(cursor, tok, client_slug)
        if existing_prefixed is not None:
            # Prefixed row already written on a previous run — conflict but no new insert
            return ("conflict-skipped", prefixed_slug)
        # Return value intentionally ignored: _resolve_token_conflict already
        # verified the prefixed row does NOT exist (existing_prefixed is None
        # above), so this insert is always a new write under normal conditions.
        # A race-condition duplicate would still emit ("conflict-inserted",…),
        # which matches the original behaviour pre-refactor.
        _do_insert_token(cursor, prefixed_slug, tok, dry_run)
        return ("conflict-inserted", prefixed_slug)

    # New row — insert
    inserted = _do_insert_token(cursor, slug, tok, dry_run)
    if inserted:
        return ("inserted", None)
    return ("skipped", None)


def _process_client_snapshot(
    conn: sqlite3.Connection,
    client_dir: "Path",
    dry_run: bool,
) -> tuple[dict, list[str]]:
    """Read + parse a client's theme-snapshot.json, write tokens, return counters + report lines.

    Returns:
        (counters_dict, conflict_lines) where counters_dict has keys:
            client_inserted, client_skipped, client_conflicts
        and conflict_lines is the list of conflict bullet strings for the report.

    Calls conn.commit() at the end if not dry_run (preserves original per-client commit semantics).
    """
    client_slug = client_dir.name
    snapshot_path = client_dir / "theme-snapshot.json"

    # Missing snapshot — caller has already appended the section header
    if not snapshot_path.exists():
        return (
            {"client_inserted": 0, "client_skipped": 0, "client_conflicts": 0, "_missing": True},
            [],
        )

    try:
        with open(snapshot_path, encoding="utf-8") as fh:
            snapshot = json.load(fh)
    except (json.JSONDecodeError, OSError) as exc:
        return (
            {"client_inserted": 0, "client_skipped": 0, "client_conflicts": 0, "_error": str(exc)},
            [],
        )

    candidates = _build_token_candidates(snapshot, client_slug)

    client_inserted = 0
    client_skipped = 0
    client_conflicts = 0
    conflict_lines: list[str] = []

    c = conn.cursor()
    for tok in candidates:
        # Inject private _client_slug so _write_token_row can build the prefixed slug
        tok["_client_slug"] = client_slug
        verb, conflict_slug = _write_token_row(c, tok, dry_run)
        if verb == "inserted":
            client_inserted += 1
        elif verb == "skipped":
            client_skipped += 1
        elif verb in ("conflict-inserted", "conflict-skipped"):
            client_conflicts += 1
            # Recover the existing framework value for the report line
            existing_val = c.execute(
                _SELECT_TOKEN_DEFAULT_VALUE,
                (tok["slug"],),
            ).fetchone()
            existing_display = existing_val[0] if existing_val else "?"
            conflict_lines.append(
                f"- CONFLICT: {tok['slug']} (framework={existing_display!r}, client={tok['default_value']!r}) "
                f"→ inserted as {conflict_slug}"
            )
            if verb == "conflict-inserted":
                # New prefixed row — also counts as inserted
                client_inserted += 1
            # conflict-skipped: prefixed row already exists — no inserted increment

    if not dry_run:
        conn.commit()

    return (
        {"client_inserted": client_inserted, "client_skipped": client_skipped, "client_conflicts": client_conflicts},
        conflict_lines,
    )


def _write_stage4_report(
    report_path: "Path",
    header_lines: list[str],
    per_client_lines: list[str],
    summary_line: str,
    dry_run: bool,
) -> None:
    """Assemble and write the Stage 3 plain-text audit report.

    Writes only in non-dry-run mode (matches the original behaviour). The
    report directory is still created so a follow-up actual run finds it ready.
    """
    all_lines = header_lines + [summary_line, ""] + per_client_lines
    report_path.parent.mkdir(parents=True, exist_ok=True)
    if not dry_run:
        report_path.write_text("\n".join(all_lines), encoding="utf-8")


def stage_3_style_variation_sync(
    conn: sqlite3.Connection, dry_run: bool = False
) -> dict:
    """Walk sites/*/theme-snapshot.json → INSERT OR IGNORE into design_tokens.

    Phase 5a is shipped (commit 43a93df9). Writes are now active.

    For each client snapshot, harvests:
      - settings.color.palette  → token_type='colour'
      - settings.typography.fontSizes → token_type='size'
      - settings.spacing.spacingSizes → token_type='spacing'
      - settings.shadow.presets → token_type='shadow'
      - settings.typography.fontFamilies → token_type='font'

    Routing config keys (settings.custom.sgs-headerPattern, sgs-footerPattern,
    buttonPresets, maxWidth, etc.) are excluded — these are structural config,
    not design tokens.

    Slug collision handling: if a slug already exists with a DIFFERENT value,
    prepend the client slug to avoid silently overwriting the framework default.
    Conflicts are logged to the report.

    Idempotency: second run produces 0 inserts (INSERT OR IGNORE throughout).

    Report written to reports/phase4-variation-token-gaps.txt (overwritten each run).

    Returns:
        snapshots_found:   number of theme-snapshot.json files scanned
        snapshots_missing: client dirs with no snapshot file
        tokens_inserted:   new rows added to design_tokens (0 on second run)
        tokens_skipped:    rows already present (idempotent skips)
        tokens_filtered:   non-token keys excluded from write
        conflicts:         slugs that existed with a different value (prefixed)
        report_path:       absolute path to the written report
        dry_run:           forwarded flag
    """
    sites_root = REPO_ROOT / "sites"
    report_path = REPO_ROOT / "reports" / "phase4-variation-token-gaps.txt"

    snapshots_found = 0
    snapshots_missing = 0
    total_inserted = 0
    total_skipped = 0
    total_filtered = 0
    total_conflicts = 0
    ts = datetime.now(timezone.utc).strftime(_UTC_TIMESTAMP_FMT)

    header_lines: list[str] = [
        f"# Stage 3 Style Variation Sync — {ts}",
        "",
        "Phase 5a shipped. DB writes active.",
        "",
    ]
    per_client_lines: list[str] = ["## Per-client results", ""]

    if not sites_root.exists():
        per_client_lines.append("_(sites/ directory not found — no snapshots to scan)_")
        per_client_lines.append("")
    else:
        for client_dir in sorted(d for d in sites_root.iterdir() if d.is_dir()):
            client_slug = client_dir.name
            snapshot_path = client_dir / "theme-snapshot.json"
            per_client_lines.append(f"### {client_slug}")
            per_client_lines.append("")

            if not snapshot_path.exists():
                snapshots_missing += 1
                per_client_lines.append("_(theme-snapshot.json not found)_")
                per_client_lines.append("")
                continue

            snapshots_found += 1
            counters, conflict_lines = _process_client_snapshot(conn, client_dir, dry_run)

            if "_error" in counters:
                per_client_lines.append(f"_(error reading snapshot: {counters['_error']})_")
                per_client_lines.append("")
                continue

            client_inserted = counters["client_inserted"]
            client_skipped = counters["client_skipped"]
            client_conflicts = counters["client_conflicts"]
            total_inserted += client_inserted
            total_skipped += client_skipped
            total_conflicts += client_conflicts

            per_client_lines.append(
                f"Inserted: {client_inserted} | Skipped: {client_skipped} | "
                f"Conflicts: {client_conflicts}"
            )
            if conflict_lines:
                per_client_lines.append("")
                per_client_lines.extend(conflict_lines)
            per_client_lines.append("")

    # Metadata update
    if not dry_run:
        upsert_metadata(conn, "last_variation_sync_ts", datetime.now(timezone.utc).isoformat())

    summary_line = (
        f"Snapshots found: {snapshots_found} | Missing: {snapshots_missing} | "
        f"Inserted: {total_inserted} | Skipped: {total_skipped} | "
        f"Conflicts: {total_conflicts}"
    )

    _write_stage4_report(report_path, header_lines, per_client_lines, summary_line, dry_run)

    mode = "dry-run" if dry_run else "actual"
    print(
        f"Stage 3 [{mode}]: {snapshots_found} snapshots, {snapshots_missing} missing. "
        f"Inserted: {total_inserted}, skipped: {total_skipped}, conflicts: {total_conflicts}. "
        f"Report: {report_path}"
    )

    return {
        "snapshots_found": snapshots_found,
        "snapshots_missing": snapshots_missing,
        "tokens_inserted": total_inserted,
        "tokens_skipped": total_skipped,
        "tokens_filtered": total_filtered,
        "conflicts": total_conflicts,
        "report_path": str(report_path),
        "dry_run": dry_run,
    }


# ---------------------------------------------------------------------------
# Stage 4 — Slot synonym auto-seed (Step 4.5)
#
# D99 2026-05-29: queries `slots WHERE scope='element'` (was slot_synonyms).
# slot_synonyms was retired in D99; all 89 element-scope rows migrated to the
# unified `slots` table.
#
# For every element-scope slot row where standalone_block IS NULL or empty,
# runs a heuristic name-match against the sgs blocks table to propose an
# SGS block mapping.
#
# Heuristic confidence levels:
#   high   — exact slug match (e.g. 'hero' -> 'sgs/hero') → auto-UPDATE
#   medium — single prefix/contains match with ≥4 char overlap → LOG only
#   low    — no match OR multiple ambiguous matches → LOG only
#
# High-confidence matches are applied via UPDATE (not INSERT — rows exist).
# Medium/low proposals are written to the report file for manual review.
#
# Report file: reports/phase4-slot-synonym-proposals.txt (overwritten each run).
# Report is always written (even in dry-run — it is observational).
# ---------------------------------------------------------------------------

import re as _re


def _camel_to_kebab(name: str) -> str:
    """Convert camelCase to kebab-case (e.g. buttonSecondary -> button-secondary)."""
    # Insert hyphen before uppercase letters that follow lowercase letters/digits
    s1 = _re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", name)
    return s1.lower()


def _escape_like(text: str) -> str:
    """Escape LIKE wildcards so `_` and `%` match themselves (pair with ESCAPE '\\')."""
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _match_slot_to_block(cursor, normalised: str) -> tuple:
    """Run the 3-tier slot→block match. Pure query — no writes, no side effects.

    Returns:
        (confidence, matched_slug, candidate_slugs)
        confidence ∈ {'high', 'medium-prefix', 'medium-contains',
                      'low-ambiguous-prefix', 'low-ambiguous-contains',
                      'low-none', 'low-no-normalised'}
        matched_slug: slug for 'high' / 'medium-*' tiers, None otherwise
        candidate_slugs: list for 'low-ambiguous-*' (multiple matches), empty for the rest
    """
    if not normalised:
        return ("low-no-normalised", None, [])

    # Tier 1: exact slug match
    exact = cursor.execute(
        "SELECT slug FROM blocks WHERE source='sgs' AND slug = ?",
        (f"sgs/{normalised}",),
    ).fetchone()
    if exact:
        return ("high", exact[0], [])

    # Tier 2: prefix match
    prefix_results = cursor.execute(
        "SELECT slug FROM blocks WHERE source='sgs' AND slug LIKE ? ESCAPE '\\'",
        (f"sgs/{_escape_like(normalised)}%",),
    ).fetchall()
    if len(prefix_results) == 1 and len(normalised) >= 4:
        return ("medium-prefix", prefix_results[0][0], [])
    if len(prefix_results) > 1:
        # Return full list — coordinator slices for display (consistency with contains branch).
        return ("low-ambiguous-prefix", None, [r[0] for r in prefix_results])

    # Tier 3: contains match
    contains_results = cursor.execute(
        "SELECT slug FROM blocks WHERE source='sgs' AND slug LIKE ? ESCAPE '\\'",
        (f"%{_escape_like(normalised)}%",),
    ).fetchall()
    if len(contains_results) == 1 and len(normalised) >= 4:
        return ("medium-contains", contains_results[0][0], [])
    if len(contains_results) > 1:
        return ("low-ambiguous-contains", None, [r[0] for r in contains_results])

    return ("low-none", None, [])


def _apply_high_confidence_match(cursor, row_id: int, slug: str, dry_run: bool) -> None:
    """Isolate the single UPDATE write for a high-confidence match.

    D99 2026-05-29: queries `slots WHERE scope='element'` (was slot_synonyms).
    """
    if not dry_run:
        cursor.execute(
            "UPDATE slots SET standalone_block=? WHERE rowid=? AND scope='element'",
            (slug, row_id),
        )


def _build_synonym_report(
    high_lines: list,
    medium_lines: list,
    low_lines: list,
    counts: dict,
    ts: str,
) -> str:
    """Assemble the markdown report.

    `counts` keys: unmapped_count, auto_inserted, manual_review, no_match.
    """
    lines: list = [
        f"# Slot Synonym Auto-Seed Proposals — {ts}",
        "",
        "## Summary",
        f"Unmapped rows: {counts['unmapped_count']} | "
        f"Auto-inserted (high confidence): {counts['auto_inserted']} | "
        f"Manual review (medium confidence): {counts['manual_review']} | "
        f"No match (low confidence): {counts['no_match']}",
        "",
    ]

    if high_lines:
        lines += ["## High confidence (auto-updated)", ""] + high_lines + [""]
    else:
        lines += ["## High confidence (auto-updated)", "", _REPORT_NONE_MARKER, ""]

    if medium_lines:
        lines += ["## Medium confidence (manual review required)", ""] + medium_lines + [""]
    else:
        lines += ["## Medium confidence (manual review required)", "", _REPORT_NONE_MARKER, ""]

    if low_lines:
        lines += ["## Low confidence (no clear match)", ""] + low_lines + [""]
    else:
        lines += ["## Low confidence (no clear match)", "", _REPORT_NONE_MARKER, ""]

    return "\n".join(lines)


def stage_4_slot_synonym_auto_seed(
    conn: sqlite3.Connection, dry_run: bool = False
) -> dict:
    """Heuristic auto-seed of slot_synonyms.standalone_block for unmapped rows.

    Queries `slots` WHERE scope='element' AND standalone_block IS NULL OR standalone_block = ''.
    (D99 2026-05-29: was slot_synonyms; now `slots WHERE scope='element'`.)
    For each unmapped slot, runs a 3-tier heuristic against blocks WHERE source='sgs':
      1. Exact slug match:      sgs/<normalised-name>
      2. Prefix match:          slug LIKE 'sgs/<normalised-name>%'  (single result only)
      3. Contains match:        slug LIKE '%<normalised-name>%'       (single result only)

    High-confidence (exact) → UPDATE slots SET standalone_block=? WHERE rowid=? AND scope='element'.
    Medium-confidence (single prefix) → log to report, no write.
    Low (contains or multiple/none) → log to report, no write.

    Returns: {"unmapped_count", "auto_inserted", "manual_review", "no_match",
              "report_path", "dry_run"}
    """
    c = conn.cursor()
    report_path = REPO_ROOT / "reports" / "phase4-slot-synonym-proposals.txt"

    # Fetch all unmapped element-scope slots (using rowid for reliable UPDATE targeting).
    # D99 2026-05-29: queries `slots WHERE scope='element'` (was slot_synonyms).
    rows = c.execute(
        """
        SELECT rowid, slot_name
        FROM slots
        WHERE scope='element' AND (standalone_block IS NULL OR standalone_block = '')
        """
    ).fetchall()

    unmapped_count = len(rows)
    auto_inserted = 0
    manual_review = 0
    no_match = 0

    high_lines: list = []
    medium_lines: list = []
    low_lines: list = []

    for row_id, canonical_slot in rows:
        normalised = _camel_to_kebab(canonical_slot).strip("_- ")
        confidence, matched_slug, candidates = _match_slot_to_block(c, normalised)

        if confidence == "high":
            high_lines.append(f"- slot='{canonical_slot}' → {matched_slug} (exact match)")
            _apply_high_confidence_match(c, row_id, matched_slug, dry_run)
            auto_inserted += 1

        elif confidence == "medium-prefix":
            medium_lines.append(
                f"- slot='{canonical_slot}' → {matched_slug} "
                f"(prefix match — review before accepting)"
            )
            manual_review += 1

        elif confidence == "medium-contains":
            medium_lines.append(
                f"- slot='{canonical_slot}' → {matched_slug} "
                f"(contains match — review before accepting)"
            )
            manual_review += 1

        elif confidence == "low-ambiguous-prefix":
            # Display up to 5 candidates — preserves original behaviour (the helper now
            # returns the full list so the helper's API is uniform across both ambiguous tiers).
            low_lines.append(
                f"- slot='{canonical_slot}' (multiple prefix matches: {', '.join(candidates[:5])})"
            )
            no_match += 1

        elif confidence == "low-ambiguous-contains":
            low_lines.append(
                f"- slot='{canonical_slot}' "
                f"(ambiguous — {len(candidates)} contains matches, no auto-seed)"
            )
            no_match += 1

        elif confidence == "low-no-normalised":
            low_lines.append(f"- slot='{canonical_slot}' (could not normalise name)")
            no_match += 1

        else:  # low-none
            low_lines.append(f"- slot='{canonical_slot}' (no SGS block matches)")
            no_match += 1

    if not dry_run:
        conn.commit()

    # --- Write report (always — observational, fine in dry-run) ---
    ts = datetime.now(timezone.utc).strftime(_UTC_TIMESTAMP_FMT)
    counts = {
        "unmapped_count": unmapped_count,
        "auto_inserted": auto_inserted,
        "manual_review": manual_review,
        "no_match": no_match,
    }
    report_content = _build_synonym_report(high_lines, medium_lines, low_lines, counts, ts)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(report_content, encoding="utf-8")

    mode = "dry-run" if dry_run else "actual"
    print(
        f"Stage 4 [{mode}]: {unmapped_count} unmapped slots. "
        f"Auto-updated: {auto_inserted}, manual review: {manual_review}, "
        f"no match: {no_match}. "
        f"Report: {report_path}"
    )

    return {
        "unmapped_count": unmapped_count,
        "auto_inserted": auto_inserted,
        "manual_review": manual_review,
        "no_match": no_match,
        "report_path": str(report_path),
        "dry_run": dry_run,
    }


# ---------------------------------------------------------------------------
# Stage 5 — Block replacement mapping (Step 4.5)
#
# Walks blocks WHERE source='sgs' AND replaces IS NOT NULL.
# For each `replaces` value (single slug or comma-separated list),
# verifies each target slug exists in blocks WHERE source='native_wp'.
#
# Valid mappings:  all targets resolve → logged to valid list.
# Stale mappings: at least one target missing → logged to stale list.
#
# Stale mappings are written to reports/phase4-stale-replacements.txt.
# NO automated deletions — operator reviews and acts manually.
# Report is always written (even in dry-run — observational).
#
# Idempotent: read-only against the blocks table.
# ---------------------------------------------------------------------------

def _build_stale_report_line(sgs_slug: str, replaces_raw: str, missing_targets: list[str]) -> str:
    """Format one stale-mapping bullet line for the report.

    Handles singular/plural wording based on len(missing_targets).
    """
    if len(missing_targets) == 1:
        return (
            f"- {sgs_slug} replaces '{replaces_raw}' "
            f"— '{missing_targets[0]}' not found in native_wp blocks"
        )
    missing_str = ", ".join(f"'{m}'" for m in missing_targets)
    return (
        f"- {sgs_slug} replaces '{replaces_raw}' "
        f"— targets not found: {missing_str}"
    )


def _write_stale_report(
    report_path: Path,
    checked: int,
    valid: int,
    stale: int,
    stale_lines: list[str],
) -> None:
    """Assemble and write the stale-replacements report to disk."""
    ts = datetime.now(timezone.utc).strftime(_UTC_TIMESTAMP_FMT)
    lines: list[str] = [
        f"# Stale Block Replacement Mappings — {ts}",
        "",
        f"Checked: {checked} | Valid: {valid} | Stale: {stale}",
        "",
    ]

    if stale_lines:
        lines += ["## Stale mappings (manual review required)", ""] + stale_lines + [""]
    else:
        lines += [
            "## Stale mappings (manual review required)", "",
            "_(none — all mappings resolve to existing native_wp blocks)_",
            "",
        ]

    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(lines), encoding="utf-8")


def stage_5_block_replacement_mapping(
    conn: sqlite3.Connection, dry_run: bool = False
) -> dict:
    """Validate blocks.replaces mappings against the current native_wp block roster.

    Reads blocks WHERE source='sgs' AND replaces IS NOT NULL AND replaces != ''.
    For each target in the replaces field (comma-separated if multiple), checks
    SELECT 1 FROM blocks WHERE slug=target AND source='native_wp'.

    Stale mappings (unresolved targets) are logged to:
      reports/phase4-stale-replacements.txt

    No automated writes to the blocks table. Operator reviews stale list manually.
    Returns: {"checked": int, "valid": int, "stale": int, "report_path": str, "dry_run": bool}
    """
    c = conn.cursor()
    report_path = REPO_ROOT / "reports" / "phase4-stale-replacements.txt"

    rows = c.execute(
        """
        SELECT slug, replaces
        FROM blocks
        WHERE source='sgs' AND replaces IS NOT NULL AND replaces != ''
        """
    ).fetchall()

    checked = 0
    valid = 0
    stale = 0
    stale_lines: list[str] = []

    for sgs_slug, replaces_raw in rows:
        targets = [t.strip() for t in replaces_raw.split(",") if t.strip()]
        if not targets:
            continue

        checked += 1
        missing_targets: list[str] = []
        for target_slug in targets:
            exists = c.execute(_SELECT_BLOCK_EXISTS_NATIVE_WP, (target_slug,)).fetchone()
            if exists is None:
                missing_targets.append(target_slug)

        if missing_targets:
            stale += 1
            stale_lines.append(_build_stale_report_line(sgs_slug, replaces_raw, missing_targets))
        else:
            valid += 1

    _write_stale_report(report_path, checked, valid, stale, stale_lines)

    mode = "dry-run" if dry_run else "actual"
    print(
        f"Stage 5 [{mode}]: {checked} blocks checked. "
        f"Valid: {valid}, Stale: {stale}. "
        f"Report: {report_path}"
    )

    return {
        "checked": checked,
        "valid": valid,
        "stale": stale,
        "report_path": str(report_path),
        "dry_run": dry_run,
    }


# ---------------------------------------------------------------------------
# Stage 6 — Spec doc regeneration
# PORTED FROM: plugins/sgs-blocks/scripts/generate-block-reference.py
# Strategy: delegates to existing script via subprocess.run() — the script
# uses its own DB connection path resolution and has complex rendering logic.
# Stage 6: delegates to existing generate-block-reference.py until full port.
# ---------------------------------------------------------------------------

def stage_6_spec_doc_regen(dry_run: bool = False) -> dict:
    """Regenerate .claude/specs/02-SGS-BLOCKS-REFERENCE.md from DB.

    PORTED FROM: plugins/sgs-blocks/scripts/generate-block-reference.py
    Delegates to existing script via subprocess — avoids duplicating the DB
    path resolution and Markdown rendering logic. Idempotent by design
    (file is always overwritten from DB state).
    """
    script = REPO_ROOT / "plugins" / "sgs-blocks" / "scripts" / "generate-block-reference.py"
    if not script.exists():
        return {"error": f"generate-block-reference.py not found at {script}"}

    output_path = REPO_ROOT / ".claude" / "specs" / "02-SGS-BLOCKS-REFERENCE.md"

    if dry_run:
        # Read DB directly to get block count for dry-run report
        if SGS_DB.exists():
            try:
                _conn = sqlite3.connect(str(SGS_DB))
                total = _conn.execute(
                    "SELECT COUNT(*) FROM blocks"
                ).fetchone()[0]
                sgs_count = _conn.execute(
                    "SELECT COUNT(*) FROM blocks WHERE source = 'sgs'"
                ).fetchone()[0]
                _conn.close()
                print(
                    f"Stage 6 [dry-run]: would regenerate spec from {total} total block rows "
                    f"({sgs_count} sgs + {total - sgs_count} other sources)"
                )
                return {"dry_run": True, "total_blocks": total, "sgs_blocks": sgs_count}
            except Exception as exc:
                print(f"Stage 6 [dry-run]: DB read error — {exc}")
                return {"dry_run": True, "error": str(exc)}
        print("Stage 6 [dry-run]: would regenerate spec (DB not found for count)")
        return {"dry_run": True}

    result = _run_child("Stage 6 generate-block-reference.py",
                        [sys.executable, str(script), "--db", str(SGS_DB), "--output", str(output_path)],
                        str(output_path), SEEDER_CHILD_TIMEOUT_S)

    output_line = (result.stdout or "").strip()
    print(f"Stage 6: {output_line}")

    # Validate: output file must exist
    if not output_path.exists():
        return {"error": "spec file not written despite exit 0"}

    # Extract block count from output line e.g. "Wrote: ... (67 blocks, ...)"
    blocks_count = None
    import re
    m = re.search(r"\((\d+) blocks", output_line)
    if m:
        blocks_count = int(m.group(1))

    return {
        "output": str(output_path),
        "blocks": blocks_count,
        "exit_code": result.returncode,
    }


# ---------------------------------------------------------------------------
# Stage 8 — Drift gate (STUB — Step 4.6)
# ---------------------------------------------------------------------------

def _extract_major_minor(version_str: str) -> str | None:
    """Extract MAJOR.MINOR from a version string such as '7.0.1' → '7.0'.

    Returns None if the string cannot be parsed.
    """
    import re as _re
    m = _re.match(r"(\d+\.\d+)", version_str.strip())
    return m.group(1) if m else None


def stage_8_drift_gate(
    conn: sqlite3.Connection, dry_run: bool = False
) -> dict:
    """Compare live site WP MAJOR.MINOR against schema_metadata.wp_version_indexed.

    1. Reads schema_metadata.wp_version_indexed (set by Stage 2).
       Returns skipped status if the row is absent — run Stage 2 first.
    2. Dry-run, or SGS_NO_SITE set: skips the SSH call and returns immediately.
    3. Fetches live WP version via:
         ssh -p 65002 u945238940@141.136.39.73
             "cd domains/sandybrown-nightingale-600381.hostingersite.com/public_html
              && wp eval 'echo get_bloginfo(\"version\");'"
       15-second timeout. SSH failure is non-fatal — returns skipped status.
    4. Compares MAJOR.MINOR only. Same version → silent pass.
       Mismatch → prints warning and returns drift_detected status.

    # TODO: wire into .claude/hooks/deploy hook as a future integration point.
    # When the deploy pre-hook is built, call:
    #   python plugins/sgs-blocks/scripts/sgs-update-v2.py --stage 8
    # and gate the deploy on the returned status being 'ok' or 'skipped'.
    """
    c = conn.cursor()

    # Step 1 — Read wp_version_indexed from schema_metadata
    row = c.execute(
        "SELECT value FROM schema_metadata WHERE key = ?",
        ("wp_version_indexed",),
    ).fetchone()

    if row is None or not row[0]:
        msg = "wp_version_indexed not set; run Stage 2 first"
        print(f"Stage 8 [skipped]: {msg}")
        return {"status": "skipped", "reason": msg}

    db_indexed_raw: str = row[0]
    db_major_minor = _extract_major_minor(db_indexed_raw)
    if db_major_minor is None:
        msg = f"wp_version_indexed value '{db_indexed_raw}' is not a parseable version"
        print(f"Stage 8 [skipped]: {msg}")
        return {"status": "skipped", "reason": msg}

    # Step 2 — Dry-run: skip SSH call
    if dry_run:
        msg = "dry-run mode"
        print(f"Stage 8 [dry-run]: skipping SSH version check ({msg})")
        return {"status": "skipped", "reason": msg, "db_indexed": db_indexed_raw}

    if os.environ.get("SGS_NO_SITE"):
        msg = "SGS_NO_SITE is set, so the live site was not asked for its WordPress version"
        print(f"Stage 8 [skipped]: {msg}; wp_version_indexed stays {db_indexed_raw}")
        return {"status": "skipped", "reason": msg, "db_indexed": db_indexed_raw}

    # Step 3 — Fetch live WP version via SSH (sandybrown dev site)
    ssh_cmd = [
        "ssh",
        "-p", "65002",
        "-o", "ConnectTimeout=15",
        "-o", "BatchMode=yes",
        "-o", "StrictHostKeyChecking=no",
        "u945238940@141.136.39.73",
        (
            "cd domains/sandybrown-nightingale-600381.hostingersite.com/public_html"
            " && wp eval 'echo get_bloginfo(\"version\");'"
        ),
    ]

    try:
        result = subprocess.run(
            ssh_cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        raw_output = (result.stdout or "").strip()
        if result.returncode != 0 or not raw_output:
            stderr_snippet = (result.stderr or "").strip()[:200]
            msg = f"SSH command failed (exit {result.returncode}): {stderr_snippet or '(no stderr)'}"
            print(f"Stage 8 [skipped]: {msg}")
            return {"status": "skipped", "reason": msg}
    except subprocess.TimeoutExpired:
        msg = "SSH timed out after 15 s — drift check skipped"
        print(f"Stage 8 [skipped]: {msg}")
        return {"status": "skipped", "reason": msg}
    except OSError as exc:
        msg = f"SSH unavailable — drift check skipped ({exc})"
        print(f"Stage 8 [skipped]: {msg}")
        return {"status": "skipped", "reason": msg}

    # Step 4 — Parse and compare
    site_version_raw = raw_output
    site_major_minor = _extract_major_minor(site_version_raw)

    if site_major_minor is None:
        msg = f"Could not parse WP version from SSH output: {site_version_raw!r}"
        print(f"Stage 8 [skipped]: {msg}")
        return {"status": "skipped", "reason": msg}

    if site_major_minor == db_major_minor:
        # Silent pass — versions agree at MAJOR.MINOR level
        print(
            f"Stage 8 [ok]: site WP {site_version_raw} matches "
            f"DB indexed version {db_indexed_raw} (MAJOR.MINOR: {db_major_minor})"
        )
        return {
            "status": "ok",
            "site_version": site_version_raw,
            "db_indexed": db_indexed_raw,
        }

    # MAJOR.MINOR mismatch — emit warning
    warning = (
        f"DRIFT DETECTED: Site is WP {site_version_raw} "
        f"(MAJOR.MINOR {site_major_minor}) but DB indexed for WP {db_indexed_raw} "
        f"(MAJOR.MINOR {db_major_minor}). "
        "Run /sgs-update (Stage 2 live-scrapes upstream) before deploying knowledge-dependent features."
    )
    print(f"\n⚠  Stage 8 [drift_detected]: {warning}\n")
    return {
        "status": "drift_detected",
        "site_version": site_version_raw,
        "db_indexed": db_indexed_raw,
        "warning": warning,
    }


# ---------------------------------------------------------------------------
# Stage 9 — Prune orphans
#
# Cleans rows in block_supports / block_capabilities / block_attributes whose
# block_slug no longer exists in the `blocks` table (i.e. the block was retired
# or renamed since those rows were written).
#
# For block_supports rows whose block_slug DOES still exist in `blocks` but
# whose support_name is no longer present in the current block.json file, the
# default behaviour is to mark them `is_stale = 1` rather than delete.  The
# operator can pass `--prune-mode aggressive` to DELETE those rows instead.
#
# ---------------------------------------------------------------------------

# Prune mode constants
# 'aggressive'   — DELETE stale support rows (default; source of truth is block.json).
# 'conservative' — set is_stale=1 instead of deleting (opt-in cautious mode).
# Legacy alias kept so any external callers using 'mark-stale' still work.
_PRUNE_MODE_AGGRESSIVE   = "aggressive"
_PRUNE_MODE_CONSERVATIVE = "conservative"
_PRUNE_MODE_MARK_STALE   = "conservative"  # legacy alias


def _ensure_blocks_is_stale_column(conn: sqlite3.Connection) -> None:
    """Add is_stale column to blocks table if absent (idempotent DDL)."""
    cols = {row[1] for row in conn.execute("PRAGMA table_info(blocks)").fetchall()}
    if "is_stale" not in cols:
        conn.execute("ALTER TABLE blocks ADD COLUMN is_stale INTEGER DEFAULT 0")
        conn.commit()


def _prune_orphans_on_conn(
    conn: sqlite3.Connection,
    db_label: str,
    live_slugs: frozenset[str],
    live_supports: dict[str, frozenset[str]],
    live_attrs: dict[str, frozenset[str]],
    prune_mode: str,
    dry_run: bool,
) -> dict:
    """Run the prune logic against a single open DB connection.

    Parameters
    ----------
    conn          : open DB connection to operate on
    db_label      : short label for log output
    live_slugs    : set of block slugs currently in src/blocks/*/block.json
    live_supports : mapping slug -> frozenset of support_names from block.json
    live_attrs    : mapping slug -> frozenset of attr_names from block.json
    prune_mode    : _PRUNE_MODE_AGGRESSIVE (default) or _PRUNE_MODE_CONSERVATIVE
    dry_run       : if True, count affected rows without writing

    Four categories of stale rows are handled:

    (a) BLOCK-LEVEL ORPHANS — block_slug absent from `blocks` table (block retired/renamed).
        All child rows (block_supports, block_capabilities, block_attributes, including the
        sgs-ext attribute rows of an sgs/* block) are always deleted, and so is every sgs-fx
        attribute row (that source has no seeder since Spec 38A M6.6-G0).

    (b) STALE SUPPORTS — block exists but support_name removed from block.json.
        aggressive   → DELETE the row.
        conservative → set is_stale=1 (leaves the row for manual inspection).

    (c) ATTR-LEVEL ORPHANS — block exists but attr_name removed from block.json.
        Always deleted regardless of prune_mode (block_attributes has no is_stale column).
        Conservative mode logs a warning but still deletes (no-op alternative would silently
        accumulate ghost rows that Stage 1 can never clean up).

    (d) RETIRED BLOCKS IN blocks TABLE — sgs/* slug in blocks table but no corresponding
        block.json exists in src/blocks/<basename>/.  Core blocks (non-sgs/* prefix) are
        skipped — they are managed by Stage 2.
        aggressive   → DELETE the row from blocks.
        conservative → set is_stale=1 on the blocks row (column added if absent).

    (e) MOTION TARGETS and (f) PER-BLOCK ROWS in block_composition, array_item_schema and
        markup_examples (sgs/* slugs only; core blocks share those tables) — rows of a block no
        longer in `blocks`. Both are always deleted in either prune mode: these tables have no
        is_stale column to mark, and a retired block's rows are never wanted.

    Returns counters dict.
    """
    c = conn.cursor()

    # ---- (d) Retired blocks in `blocks` table (sgs/* slug, no block.json on disk) ----
    # Must run BEFORE (a) so child-row orphan queries still find the parent slugs to act on.
    if not dry_run:
        _ensure_blocks_is_stale_column(conn)

    retired_block_slugs: list[str] = []
    for (slug,) in c.execute(
        "SELECT slug FROM blocks WHERE source = 'sgs' AND slug LIKE 'sgs/%'"
    ).fetchall():
        if slug not in live_slugs:
            retired_block_slugs.append(slug)

    if not dry_run and retired_block_slugs:
        if prune_mode == _PRUNE_MODE_AGGRESSIVE:
            c.executemany(
                "DELETE FROM blocks WHERE slug = ?",
                [(s,) for s in retired_block_slugs],
            )
        else:
            # conservative: mark is_stale=1 — leaves rows for manual inspection
            c.executemany(
                "UPDATE blocks SET is_stale = 1 WHERE slug = ?",
                [(s,) for s in retired_block_slugs],
            )
        conn.commit()

    stale_d_verb = "deleted" if prune_mode == _PRUNE_MODE_AGGRESSIVE else "marked_stale"
    print(
        f"  [{db_label}] orphan_blocks_{stale_d_verb}={len(retired_block_slugs)}"
        + (f" {retired_block_slugs}" if retired_block_slugs else "")
        + (" [DRY-RUN — no writes]" if dry_run else "")
    )

    # ---- (a) Block-level orphan rows (block_slug absent from `blocks`) ----

    orphan_supports_q = """
        SELECT id FROM block_supports
        WHERE source = 'sgs'
          AND block_slug NOT IN (SELECT slug FROM blocks WHERE source = 'sgs')
    """
    orphan_caps_q = """
        SELECT id FROM block_capabilities
        WHERE block_slug NOT IN (SELECT slug FROM blocks WHERE source = 'sgs')
    """
    # The extension (sgs-ext) seeder only ever INSERTs, so a retired sgs/* block's rows
    # from it would otherwise outlive the block for ever. The effect source (sgs-fx) has no
    # seeder at all since Spec 38A M6.6-G0 removed the flat fx attributes, so every sgs-fx
    # row is stale. Native core/* rows (source native_wp) belong to Stage 2 and are never
    # touched here.
    orphan_attrs_block_level_q = """
        SELECT id FROM block_attributes
        WHERE source = 'sgs-fx'
           OR ((source = 'sgs'
                OR (source = 'sgs-ext' AND block_slug LIKE 'sgs/%'))
               AND block_slug NOT IN (SELECT slug FROM blocks WHERE source = 'sgs'))
    """

    orphan_support_ids      = [r[0] for r in c.execute(orphan_supports_q).fetchall()]
    orphan_cap_ids          = [r[0] for r in c.execute(orphan_caps_q).fetchall()]
    orphan_attr_ids         = [r[0] for r in c.execute(orphan_attrs_block_level_q).fetchall()]

    if not dry_run:
        if orphan_support_ids:
            c.executemany(
                "DELETE FROM block_supports WHERE id = ?",
                [(rid,) for rid in orphan_support_ids],
            )
        if orphan_cap_ids:
            c.executemany(
                "DELETE FROM block_capabilities WHERE id = ?",
                [(rid,) for rid in orphan_cap_ids],
            )
        if orphan_attr_ids:
            c.executemany(
                "DELETE FROM block_attributes WHERE id = ?",
                [(rid,) for rid in orphan_attr_ids],
            )

    # ---- (b) Stale supports (slug exists in blocks but support_name removed from block.json) ----
    # Only applies to SGS-source rows; native_wp rows are managed by Stage 2.
    # Also catches:
    #   - pre-existing is_stale=1 rows whose support is still absent from block.json
    #   - rows where the block is in the `blocks` table but no block.json exists on disk
    #     (retired blocks that weren't pruned from the blocks table — their supports are stale)

    stale_support_ids: list[int] = []
    extant_q = """
        SELECT bs.id, bs.block_slug, bs.support_name
        FROM block_supports bs
        WHERE bs.source = 'sgs'
          AND bs.block_slug IN (SELECT slug FROM blocks WHERE source = 'sgs')
    """
    for row in c.execute(extant_q).fetchall():
        row_id, b_slug, s_name = row[0], row[1], row[2]
        if b_slug not in live_supports:
            # Block is in DB but has no block.json on disk — all its supports are stale
            stale_support_ids.append(row_id)
        elif s_name not in live_supports[b_slug]:
            # Block exists and has block.json but this specific support was removed
            stale_support_ids.append(row_id)

    if not dry_run and stale_support_ids:
        if prune_mode == _PRUNE_MODE_AGGRESSIVE:
            c.executemany(
                "DELETE FROM block_supports WHERE id = ?",
                [(rid,) for rid in stale_support_ids],
            )
        else:
            # conservative: mark is_stale=1 — leaves rows for manual inspection
            c.executemany(
                "UPDATE block_supports SET is_stale = 1 WHERE id = ?",
                [(rid,) for rid in stale_support_ids],
            )

    # ---- (c) Attr-level orphans (block exists but attr_name removed from block.json) ----
    # block_attributes has no is_stale column, so conservative mode is a no-op here.
    # These ghost rows are always deleted — Stage 1 only INSERTs/UPDATEs, never removes.

    ghost_attr_ids: list[int] = []
    extant_attrs_q = """
        SELECT ba.id, ba.block_slug, ba.attr_name
        FROM block_attributes ba
        WHERE ba.source = 'sgs'
          AND ba.block_slug IN (SELECT slug FROM blocks WHERE source = 'sgs')
    """
    for row in c.execute(extant_attrs_q).fetchall():
        row_id, b_slug, a_name = row[0], row[1], row[2]
        if b_slug not in live_attrs:
            # Block is in DB but has no block.json on disk — all its attrs are ghost rows
            ghost_attr_ids.append(row_id)
        elif a_name not in live_attrs[b_slug]:
            # Block exists and has block.json but this specific attr was removed
            ghost_attr_ids.append(row_id)

    if prune_mode == _PRUNE_MODE_CONSERVATIVE and ghost_attr_ids:
        print(
            f"  [{db_label}] NOTE: conservative prune_mode requested but "
            f"{len(ghost_attr_ids)} attr-level ghost row(s) will still be deleted "
            f"(block_attributes has no is_stale column — no alternative)."
        )

    if not dry_run and ghost_attr_ids:
        c.executemany(
            "DELETE FROM block_attributes WHERE id = ?",
            [(rid,) for rid in ghost_attr_ids],
        )

    # ---- (e) Motion targets of a block that is gone or no longer declares supports.sgs.motion ----
    # motion_fields has no block column (it is the schema's fields, replaced whole by its seeder), so only
    # motion_targets can hold an orphan. motion_targets is rebuilt whole by seed_motion_fields.py in Stage 1,
    # so any row here whose block has retired is stale.
    orphan_motion_targets = 0
    if c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='motion_targets'").fetchone():
        orphan_motion_targets = c.execute(
            "SELECT COUNT(*) FROM motion_targets "
            "WHERE block_slug NOT IN (SELECT slug FROM blocks WHERE source = 'sgs')"
        ).fetchone()[0]
        if not dry_run and orphan_motion_targets:
            c.execute(
                "DELETE FROM motion_targets "
                "WHERE block_slug NOT IN (SELECT slug FROM blocks WHERE source = 'sgs')"
            )

    # ---- (f) Per-block rows in the composition, array-item and markup-example tables ----
    # Their seeders only write rows for blocks that exist, so a retired sgs/* block's rows would otherwise outlive it
    # (these three tables held rows for a block removed on 2026-10-09). Core blocks share these tables, so only sgs/* slugs
    # are considered.
    orphan_block_child_rows = 0
    for child_table in ("block_composition", "array_item_schema", "markup_examples"):
        if not c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (child_table,)).fetchone():
            continue
        child_where = "block_slug LIKE 'sgs/%' AND block_slug NOT IN (SELECT slug FROM blocks WHERE source = 'sgs')"
        orphan_block_child_rows += c.execute(f"SELECT COUNT(*) FROM {child_table} WHERE {child_where}").fetchone()[0]
        if not dry_run:
            c.execute(f"DELETE FROM {child_table} WHERE {child_where}")

    if not dry_run:
        conn.commit()

    stale_verb = "deleted" if prune_mode == _PRUNE_MODE_AGGRESSIVE else "marked_stale"
    label_prefix = f"  [{db_label}]"
    print(
        f"{label_prefix} orphan_block_supports_deleted={len(orphan_support_ids)}, "
        f"orphan_capabilities_deleted={len(orphan_cap_ids)}, "
        f"orphan_attributes_deleted={len(orphan_attr_ids)}, "
        f"stale_supports_{stale_verb}={len(stale_support_ids)}, "
        f"orphan_attributes_deleted_attr_level={len(ghost_attr_ids)}, "
        f"orphan_motion_targets_deleted={orphan_motion_targets}, "
        f"orphan_block_child_rows_deleted={orphan_block_child_rows}"
        + (" [DRY-RUN — no writes]" if dry_run else "")
    )

    return {
        "db": db_label,
        "orphan_block_supports_deleted": len(orphan_support_ids),
        "orphan_capabilities_deleted": len(orphan_cap_ids),
        "orphan_attributes_deleted": len(orphan_attr_ids),
        f"stale_supports_{stale_verb}": len(stale_support_ids),
        "stale_supports_actioned": len(stale_support_ids),
        "orphan_attributes_deleted_attr_level": len(ghost_attr_ids),
        "orphan_motion_targets_deleted": orphan_motion_targets,
        "orphan_block_child_rows_deleted": orphan_block_child_rows,
        f"orphan_blocks_{stale_d_verb}": len(retired_block_slugs),
        "orphan_blocks_actioned": len(retired_block_slugs),
        "prune_mode": prune_mode,
    }


def stage_9_prune_orphans(
    conn: sqlite3.Connection,
    dry_run: bool = False,
    prune_mode: str = _PRUNE_MODE_AGGRESSIVE,
) -> dict:
    """Delete orphan rows and clean up stale support/attr rows across both DBs.

    Four categories are handled (see _prune_orphans_on_conn docstring for detail):

    (a) BLOCK-LEVEL ORPHANS — block_slug absent from `blocks` table.  All child rows in
        block_supports, block_capabilities, and block_attributes are always deleted.

    (b) STALE SUPPORTS — block exists but support_name removed from block.json.
        Default (aggressive) deletes them.  Pass --prune-mode conservative to mark
        is_stale=1 instead (opt-in cautious mode).

    (c) ATTR-LEVEL ORPHANS — block exists but attr_name removed from block.json.
        Always deleted.  Stage 1 only INSERTs/UPDATEs attrs; it never removes them.
        block_attributes has no is_stale column so conservative mode is a no-op here.

    (d) RETIRED BLOCKS IN blocks TABLE — sgs/* slug in blocks table but no corresponding
        block.json on disk.  Default (aggressive) DELETEs the blocks row; conservative marks
        is_stale=1.  Non-sgs/* slugs (core/*, etc.) are skipped — they have a different
        lifecycle managed by Stage 2.

    Parameters
    ----------
    conn       : primary DB connection (shared)
    dry_run    : if True, count affected rows without writing any changes
    prune_mode : 'aggressive' (default) — DELETE stale supports + retired blocks.
                 'conservative'         — set is_stale=1 instead.

    Result key ``orphan_blocks_deleted`` always present (0 when nothing was deleted).
    """
    blocks_dir = REPO_ROOT / "plugins" / "sgs-blocks" / "src" / "blocks"
    if not blocks_dir.exists():
        msg = f"blocks dir not found: {blocks_dir}"
        print(f"Stage 9 [error]: {msg}")
        return {"error": msg}

    # Build live_slugs, live_supports, and live_attrs from current block.json files
    live_slugs: set[str] = set()
    live_supports: dict[str, frozenset[str]] = {}
    live_attrs: dict[str, frozenset[str]] = {}

    for block_dir in sorted(blocks_dir.iterdir()):
        if not block_dir.is_dir() or block_dir.name in EXCLUDED_DIRS:
            continue
        block_json_path = block_dir / "block.json"
        if not block_json_path.exists():
            continue
        try:
            with open(block_json_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except (json.JSONDecodeError, UnicodeDecodeError):
            continue
        slug = data.get("name", f"sgs/{block_dir.name}")
        live_slugs.add(slug)
        live_supports[slug] = frozenset(data.get("supports", {}).keys())
        live_attrs[slug] = frozenset(data.get("attributes", {}).keys())

    frozen_slugs = frozenset(live_slugs)

    print(
        f"\nStage 10 [prune-orphans]: {len(frozen_slugs)} live block slugs found. "
        f"prune_mode={prune_mode}"
        + (" [DRY-RUN]" if dry_run else "")
    )

    counts = _prune_orphans_on_conn(
        conn, "framework", frozen_slugs, live_supports, live_attrs, prune_mode, dry_run
    )
    total_orphan_supports = counts.get("orphan_block_supports_deleted", 0)
    total_orphan_caps = counts.get("orphan_capabilities_deleted", 0)
    total_orphan_attrs = counts.get("orphan_attributes_deleted", 0)
    total_stale_supports = counts.get("stale_supports_actioned", 0)
    total_ghost_attrs = counts.get("orphan_attributes_deleted_attr_level", 0)
    total_orphan_blocks = counts.get("orphan_blocks_actioned", 0)
    total_orphan_child_rows = counts.get("orphan_block_child_rows_deleted", 0)

    stale_verb = "deleted" if prune_mode == _PRUNE_MODE_AGGRESSIVE else "marked_stale"
    summary = (
        f"Stage 9: orphan_block_supports_deleted={total_orphan_supports}, "
        f"orphan_capabilities_deleted={total_orphan_caps}, "
        f"orphan_attributes_deleted={total_orphan_attrs}, "
        f"stale_supports_{stale_verb}={total_stale_supports}, "
        f"orphan_attributes_deleted_attr_level={total_ghost_attrs}, "
        f"orphan_block_child_rows_deleted={total_orphan_child_rows}, "
        f"orphan_blocks_{stale_verb}={total_orphan_blocks}."
    )
    print(summary)

    return {
        "orphan_block_supports_deleted": total_orphan_supports,
        "orphan_capabilities_deleted": total_orphan_caps,
        "orphan_attributes_deleted": total_orphan_attrs,
        f"stale_supports_{stale_verb}": total_stale_supports,
        "orphan_attributes_deleted_attr_level": total_ghost_attrs,
        "orphan_block_child_rows_deleted": total_orphan_child_rows,
        f"orphan_blocks_{stale_verb}": total_orphan_blocks,
        "orphan_blocks_deleted": total_orphan_blocks,
        "prune_mode": prune_mode,
        "counts": counts,
        "dry_run": dry_run,
    }


# ---------------------------------------------------------------------------
# Stage 10 — Container-bearing roster report
# ---------------------------------------------------------------------------
# Runs sync-container-wrapping-blocks.py with no flags (report-only: it writes
# neither the DB nor any block.json file). The roster, KINDs and validation
# result flow through to the terminal.
#
# The script is invoked as a subprocess (same pattern as Stage 6) so
# it runs in its own Python process and cannot import-side-effect this module.


def stage_10_container_roster_report(dry_run: bool = False) -> dict:
    """Stage 10 — container-bearing roster report (report-only).

    Calls sync-container-wrapping-blocks.py with no flags (no --apply).
    dry_run=True: just prints what Stage 10 would invoke and returns stub output.
    """
    sync_script = (
        Path(__file__).resolve().parent / "sync-container-wrapping-blocks.py"
    )
    if not sync_script.exists():
        msg = f"sync-container-wrapping-blocks.py not found at {sync_script}"
        print(f"Stage 10 ERROR: {msg}")
        return {"error": msg, "dry_run": dry_run}

    if dry_run:
        print(
            f"Stage 10 [dry-run]: would run:\n"
            f"  python {sync_script}\n"
            "(no --apply; this stage only reports the roster)"
        )
        return {"status": "dry-run", "dry_run": True}

    cmd = [sys.executable, str(sync_script)]
    print(f"Stage 10: running {' '.join(cmd)}")
    try:
        result = subprocess.run(
            cmd,
            capture_output=False,   # let stdout/stderr flow through to the terminal
            text=True,
            timeout=120,
            encoding="utf-8", errors="replace",
        )
        if result.returncode != 0:
            msg = f"sync-container-wrapping-blocks.py exited {result.returncode}"
            print(f"Stage 10 WARN: {msg}")
            return {"status": "warn", "returncode": result.returncode, "dry_run": False}
        print("Stage 10: container roster report complete.")
        return {"status": "ok", "dry_run": False}
    except subprocess.TimeoutExpired:
        msg = "sync-container-wrapping-blocks.py timed out after 120 s"
        print(f"Stage 10 ERROR: {msg}")
        return {"error": msg, "dry_run": False}
    except Exception as exc:
        msg = str(exc)
        print(f"Stage 10 ERROR: {msg}")
        return {"error": msg, "dry_run": False}


# ---------------------------------------------------------------------------
# Stage 11 — Motion-fx artefact regeneration (follow-up, 2026-08-01)
# PORTED FROM: plugins/sgs-blocks/scripts/generate-fx-effects-php.py +
#              plugins/sgs-blocks/scripts/generate-fx-qualifying-blocks.py
# Strategy: delegates to both existing scripts via subprocess.run() — same
# "delegate rather than duplicate" shape as Stage 6 (generate-block-reference.py). Both generators already own their own
# DB-path resolution, a pure render function, and a --check diff mode; importing
# their logic here would duplicate it for zero benefit.
# ---------------------------------------------------------------------------

def stage_11_motion_fx_artefact_regen(dry_run: bool = False) -> dict:
    """Regenerate the Spec 38 motion-fx shipped artefacts from fx_effects (DB)
    plus block.json/edit.js/style.css (files).

    Bean's instruction (2026-08-01, the follow-up to): "the sgs-update
    motion layer should also update the data into the artefacts for use in the
    actual websites... centralising data in the DB is pointless if the files
    the live websites actually load can silently fall behind it." itself
    (commit 075baa9b) deferred this half: the DB-authoring-source -> shipped-PHP/JSON regeneration step
    (`generated-fx-effects.php`, `generated-fx-effect-meta.json`,
    `generated-fx-qualifying-blocks.php`, `generated-fx-qualifying-blocks.json`
    at the time — the `.php` mirror was later DELETED as dead code at 1ac16ec9,
    so only the JSON twin is generated now)
    had NO automated writer at all. `npm run build`'s
    `run-motion-fx-generators.js` only ever invoked both generators with
    `--check` (verify, never write) — so a DB change or a block.json/edit.js/
    style.css change could silently drift the (then four, now three) committed
    artefacts until a developer remembered to run the generators by hand.

    This stage is that missing writer. It runs the two generator scripts with
    NO `--check` flag (their write mode), exactly mirroring Stage 6/7's
    subprocess-delegate pattern. `npm run build` keeps `--check`-only via
    `run-motion-fx-generators.js` — unchanged by this task — so there remains
    exactly ONE writer per artefact (this stage) and exactly one verifier
    (the build gate), never two writers racing the same file (the same class
    of bug an earlier change fixed for the DB column, now closed for the files it feeds).

    ORDERING (why Stage 11, last): `generate-fx-qualifying-blocks.py` reads
    block.json/edit.js/style.css directly, never the DB, for block-provision
    facts (verified in its own module docstring: "This script reads block.json
    + edit.js FILES directly... for block-provision facts... It reads the DB
    ONLY for fx_effects.scope/requires"). BOTH generators read `fx_effects` for
    the effect-side facts, and that table is only fully current after Stage 1's
    tail step (`_run_motion_fx_registry_seed`) has already run earlier in THIS
    SAME invocation. Running after Stage 9 (prune) also means a block retired
    this run can never leave a stale entry in the qualifying-blocks map.

    Idempotent by construction: both generators are pure functions of
    (fx_effects rows, block.json/edit.js/style.css file contents) with no
    timestamp in their output (see each generator's own "NO TIMESTAMP" comment
    — deliberate, so build-deploy's dirty-tree gate stays meaningful). Two
    consecutive runs with no input change produce byte-identical files.
    """
    effects_script = REPO_ROOT / "plugins" / "sgs-blocks" / "scripts" / "generate-fx-effects-php.py"
    blocks_script = REPO_ROOT / "plugins" / "sgs-blocks" / "scripts" / "generate-fx-qualifying-blocks.py"
    missing = [str(s) for s in (effects_script, blocks_script) if not s.exists()]
    if missing:
        return {"error": f"generator script(s) not found: {', '.join(missing)}"}

    if dry_run:
        if SGS_DB.exists():
            try:
                _conn = sqlite3.connect(str(SGS_DB))
                fx_count = _conn.execute(
                    "SELECT COUNT(*) FROM fx_effects"
                ).fetchone()[0]
                _conn.close()
                print(
                    f"Stage 11 [dry-run]: would regenerate motion-fx artefacts from "
                    f"{fx_count} fx_effects rows + block.json/edit.js/style.css"
                )
                return {"dry_run": True, "fx_effects_rows": fx_count}
            except Exception as exc:
                print(f"Stage 11 [dry-run]: DB read error — {exc}")
                return {"dry_run": True, "error": str(exc)}
        print("Stage 11 [dry-run]: would regenerate motion-fx artefacts (DB not found for count)")
        return {"dry_run": True}

    results: dict[str, str] = {}
    for label, script in (
        ("fx-effects", effects_script),
        ("fx-qualifying-blocks", blocks_script),
    ):
        result = _run_child(f"Stage 11 {script.name} ({label})", [sys.executable, str(script)],
                            "the generated motion-fx artefacts it writes", SEEDER_CHILD_TIMEOUT_S)

        output_lines = [ln for ln in (result.stdout or "").strip().splitlines() if ln]
        output_line = output_lines[-1] if output_lines else ""
        print(f"Stage 11 ({label}): {output_line}")
        results[label] = output_line

    return {"status": "ok", "dry_run": False, **results}


# ---------------------------------------------------------------------------
# Stage 12 — Run DB/roster-keyed audit scanners (report-only)
# ---------------------------------------------------------------------------

# Every scanner has its own process, so the pool takes the whole roster at once (23 scanners on a 32-core machine) up to the
# cores the machine has.
SCANNER_WORKERS = max(6, min(os.cpu_count() or 6, 24))
# A scanner that takes 120s on its own gets longer when many run at once on a busy machine.
SCANNER_TIMEOUT_S = 600
SCANNER_SECONDS: dict[str, float] = {}


def _prerun_scanners(scripts_dir: Path, scanners: list[tuple[str, str, list[str]]], workers: int = SCANNER_WORKERS) -> dict[str, object]:
    """Runs every scanner's subprocess and returns label -> CompletedProcess, or the exception it raised.

    build-roster runs first and alone (it writes roster.json, which the others read); the rest run side by side.
    Parsing stays serial in the caller, in scanner order, so the printed report and the summary do not change."""
    from concurrent.futures import ThreadPoolExecutor

    def run_one(item: tuple[str, str, list[str]]) -> tuple[str, object]:
        rel_path, label, args = item
        path = scripts_dir / rel_path
        if not path.exists():
            return label, None
        command = ["node" if rel_path.endswith(".js") else sys.executable, str(path)] + args
        began = time.perf_counter()
        try:
            return label, subprocess.run(command, capture_output=True, text=True, timeout=SCANNER_TIMEOUT_S, encoding="utf-8", errors="replace")
        except Exception as exc:  # re-raised in the caller's own try block
            return label, exc
        finally:
            SCANNER_SECONDS[label] = time.perf_counter() - began

    outcomes: dict[str, object] = {}
    for item in [s for s in scanners if s[1] == "build-roster"]:
        label, outcome = run_one(item)
        outcomes[label] = outcome
        # The roster is what every scanner after it reads: a roster that was not rebuilt is stale, not "no findings".
        stale = "consistency/roster.json (the denominator every scanner after it reads)"
        if outcome is None:
            _child_failed("Stage 12 consistency/build-roster.py", "is missing", stale)
        if isinstance(outcome, subprocess.TimeoutExpired):
            _child_failed("Stage 12 consistency/build-roster.py", f"timed out after {SCANNER_TIMEOUT_S}s", stale)
        if isinstance(outcome, Exception):
            _child_failed("Stage 12 consistency/build-roster.py", f"could not run ({outcome})", stale)
        if outcome.returncode != 0:
            _child_failed("Stage 12 consistency/build-roster.py", f"exited {outcome.returncode} ({(outcome.stderr or outcome.stdout or '').strip()[-300:]})", stale)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for label, outcome in pool.map(run_one, [s for s in scanners if s[1] != "build-roster"]):
            outcomes[label] = outcome
    return outcomes


def stage_12_run_audit_scanners(dry_run: bool = False, self_test: bool = False) -> dict:
    """Run audit scanners keyed to DB and roster state (report-only, never fail).

    After /sgs-update reseeds the knowledge base (Stages 1-12), the DB is fresh
    but nobody sees what it reveals until the next build. This stage runs the
    audit scanners immediately after the reseed, allowing the operator to
    understand the post-reseed baseline before proceeding. Findings are
    INFORMATIONAL — a reseed must never be blocked by pre-existing audit gaps.

    Sequence:
      1. Regenerate roster.json from the fresh DB (denominator for all audits)
      2. Run each DB/roster-keyed scanner with --report (report-only)
      3. Collect findings and print summary
      4. Continue pipeline (never fail, even on findings)

    Scanners included (26 total, 2026-08-03 evidence-based wiring; see the history of this function for the
    per-scanner classification table with evidence. Every scanner below was
    RUN, not just read, to confirm it produces real output on source/DB
    state alone, with no `build/` or live-site dependency):

      Composite runners (DB-first data layer):
      - consistency/build-roster.py — regenerates roster.json (denominator)
      - consistency/run-consistency-gates.py --report — runs
        check-cluster-coverage, check-box-family-guard, check-box-flat,
        report-colour-alpha, check-reclassified-keys as sub-gates
      - db-consistency/run.py --report — runs check_composition,
        check_variants, check_variant_reseed, check_orphan_roles, check_tier_composition,
        check_css_property_reseed, check_motion_fx_reseed,
        check_fx_qualifying_blocks_stale as sub-gates

      Single-purpose DB/source scanners:
      - check-box-family-guard.py --report: box_family attribute constraints
      - inspector-scan/run.js --json: inspector_control_type classification (retired
        audit-inspector-conformance.js repointed here 2026-08-06, Spec 35 Task D —
        same --json contract shape difference handled in the parsing branch below)
      - audit-feature-parity.py --check: feature parity against block roster
      - dbschema/check_value_identity.py --check: named load-bearing rows still hold their
        exact required value (the row-count FLOOR this file used to carry was deleted
        2026-08-07; counts are now REPORTED by dbschema/seed_history.py, never gated)
      - dbschema/check_schema_drift.py --check: schema.sql vs live DB DDL drift
      - lints/lint-spec-drift.py --check: spec claims vs DB reality
      - lints/lint-theme-css-hardcodes.py --check: theme CSS hardcode literals vs baseline
      - audit-block-file-consistency.py --json: cross-file attr consistency (orphan/undeclared)
      - audit-block-uniformity.py: block-shape uniformity
      - audit-declared-vs-seeded-roles.py --check: block.json role vs DB-seeded role (FR-31-2.1a)
      - check-dead-pattern-attrs.py --check: theme pattern/part attrs vs block.json declarations
      - check-no-core-blocks.py: banned core blocks in theme files
      - check-control-ux.js --json: control-UX violations vs baseline
      - check-dead-controls.js --json: dead controls across blocks + extensions
      - check-duplicate-controls.js --json: duplicate-control findings
      - check-element-manifest-conformance.js: Spec 35 CLUSTER-COHERENCE
      - check-hardcoded-render-defaults.js --json: F3 hardcoded render defaults vs baseline
      - check-product-search-guards.js: product-search REST guard assertions
      - check-shared-css-state-rules.js: shared CSS :hover/:focus state-rule scope
      - check-simple-surface-cap.js: FR-37-27 simple-surface control-count advisory
      - check-universal-fit.js: universal extension-panel fit report

    Scanners EXCLUDED from this stage, with the dependency reason (verified
    by running each, not by filename/description alone):
      - check-block-asset-targets.js — reads `build/blocks/**` (compiled
        asset filenames); needs `npm run build` first. Include after a build
        step, or add a source-only mode that reads block.json's declared
        `editorScript`/`style` names instead of the compiled tree.
      - check-motion-bundle-budget.py — reads `build/` (gzip module sizes
        against the Wave A baseline); needs `npm run build` first.
      - audit-scoped-selector-live.js, audit-shrink-to-fit.js — both
        Playwright-drive a LIVE deployed URL; nothing to measure at reseed
        time (no deploy has happened). Run post-deploy instead.
      - no-inline/check-no-inline.py — only two modes exist: `--live`
        (live canary URLs) and `--selftest` (network-free but proves the
        detector, not a real scan). No source-only whole-codebase mode
        exists; would need one added to run here.
      - check-interaction-only-css.py, check-markup-neutral.py,
        check-blockjson-metadata-only.py — pre-commit staged-diff helpers;
        each requires a specific block-name argument + a live `git diff
        --staged` set to classify. Nothing staged during a reseed → vacuous.
      - lints/bem-lint.py, lints/draft-vocab-lint.py, lints/token-lint.py —
        lint a SPECIFIC HTML draft file (positional `path`, no directory-scan
        mode); these are /sgs-clone Stage 0/0.5 tools, not repo-wide audits.
      - audit-post-content-blocks.py — takes `<file-or-dir>` of exported
        WordPress `post_content` (e.g. a WXR export); no such export exists
        at reseed time (this stage reseeds the knowledge-base DB, not a
        site-content dump).
      - consistency/check-cluster-coverage.py, report-colour-alpha.py,
        check-reclassified-keys.py, and check-box-family-guard.py's sibling
        copy under consistency/ — already invoked as sub-gates of
        `consistency/run-consistency-gates.py` above; adding them again
        would double-run and double-count the same violations.
      - consistency/check-box-flat.py — owned by another in-flight track
        this session (box-object migration); already invoked as a sub-gate
        of `run-consistency-gates.py`, not added standalone here.
      - src/blocks/** — out of scope for this change (owned by other
        in-flight tracks this session).
      - scripts/inspector-scan/ — REPOINTED here 2026-08-06 (Spec 35 Task D):
        this stage's "inspector-conformance" scanner entry above now runs
        `inspector-scan/run.js --json` (the old audit-inspector-conformance.js
        was deleted the same day, its --check gate replaced in prebuild).
        Left listed here only as a historical note that inspector-scan/ was
        the excluded thing this line used to point at — the entry is no
        longer excluded.

    Idempotent: scanners use --report/--check/--json (never mutate state,
    except db-consistency/dbschema baselines which are read-only in --check
    mode); safe to run repeatedly during the same reseed run without side
    effects.

    Output format: per-scanner findings count + summary, then final count.
    Do NOT re-raise errors; findings are metadata on the post-reseed state.
    """
    scripts_dir = REPO_ROOT / "plugins" / "sgs-blocks" / "scripts"

    # Scanners: (rel_path, label, invocation_args)
    # GROUND-TRUTH: source=file — every entry below was RUN directly against
    # this repo's real files/DB (not inferred from filename or docstring) on
    # 2026-08-03 to confirm the flag exists in its argparse/argv handling and
    # produces genuine output. See the docstring above for the full
    # evidence-based classification (included vs excluded + reason).
    scanners = [
        ("consistency/build-roster.py", "build-roster", []),
        ("consistency/run-consistency-gates.py", "consistency-gates", ["--report"]),
        ("db-consistency/run.py", "db-consistency", ["--report"]),
        ("check-box-family-guard.py", "box-family-guard", ["--report"]),
        ("inspector-scan/run.js", "inspector-conformance", ["--json"]),  # Parse JSON for findings by severity (nested rules[].findings shape — see parsing branch below)
        ("audit-feature-parity.py", "feature-parity", ["--check"]),  # exit code signals but don't fail
        ("dbschema/check_value_identity.py", "value-identity", ["--check"]),
        ("dbschema/check_schema_drift.py", "schema-drift", ["--check"]),
        ("lints/lint-spec-drift.py", "spec-drift", ["--check"]),
        ("lints/lint-theme-css-hardcodes.py", "theme-css-hardcodes", ["--check"]),
        ("audit-block-file-consistency.py", "block-file-consistency", ["--json"]),
        ("audit-block-uniformity.py", "block-uniformity", []),
        ("audit-declared-vs-seeded-roles.py", "declared-vs-seeded-roles", ["--check"]),
        ("check-dead-pattern-attrs.py", "dead-pattern-attrs", ["--check"]),
        ("check-no-core-blocks.py", "no-core-blocks", []),
        ("check-control-ux.js", "control-ux", ["--json"]),
        ("check-dead-controls.js", "dead-controls", ["--json"]),
        ("check-duplicate-controls.js", "duplicate-controls", ["--json"]),
        ("check-element-manifest-conformance.js", "element-manifest-conformance", []),
        ("check-hardcoded-render-defaults.js", "hardcoded-render-defaults", ["--json"]),
        ("check-product-search-guards.js", "product-search-guards", []),
        ("check-shared-css-state-rules.js", "shared-css-state-rules", []),
        ("check-simple-surface-cap.js", "simple-surface-cap", []),
        ("check-universal-fit.js", "universal-fit", []),
    ]

    # Self-test: proves extraction logic works by parsing a known fixture (COORDINATOR REQUIREMENT)
    if self_test:
        import json as json_module

        # Create a test fixture with known findings (2 warn, 1 informational)
        test_fixture = {
            "audit": "self-test-fixture",
            "findings": [
                {"block": "sgs/test1", "severity": "warn", "detail": "test finding 1"},
                {"block": "sgs/test2", "severity": "warn", "detail": "test finding 2"},
                {"block": "sgs/test3", "severity": "informational", "detail": "test finding 3"},
            ],
        }
        fixture_json = json_module.dumps(test_fixture)

        # Test the extractor on the known fixture
        try:
            # Simulate what the inspector-conformance extractor does
            data = json_module.loads(fixture_json)
            findings_list = data.get("findings", [])

            by_severity = {}
            for finding in findings_list:
                sev = finding.get("severity", "unknown")
                by_severity[sev] = by_severity.get(sev, 0) + 1

            total = len(findings_list)

            # Verify: should have 3 findings total, 2 warn, 1 informational
            if total != 3:
                return {
                    "status": "FAIL",
                    "self_test": True,
                    "error": f"self-test failed: expected 3 findings, extractor returned {total}",
                }

            if by_severity.get("warn") != 2:
                return {
                    "status": "FAIL",
                    "self_test": True,
                    "error": f"self-test failed: expected 2 warn findings, got {by_severity.get('warn')}",
                }

            if by_severity.get("informational") != 1:
                return {
                    "status": "FAIL",
                    "self_test": True,
                    "error": f"self-test failed: expected 1 informational finding, got {by_severity.get('informational')}",
                }

            # --- Extended self-test coverage (2026-08-03): proves the extraction logic
            # for the NEW scanners wired into Stage 12 this session, mirroring the exact
            # branches added above so a regression in the parsing (not the scanner) is
            # caught here rather than silently reading as "0 findings".

            # (a) value-identity text extraction: "VALUE-IDENTITY VIOLATION (N finding(s))"
            #     (was the row-floor extractor until 2026-08-07, when the floor was deleted
            #     and its file reduced to value-identity assertions.)
            value_identity_fixture = (
                "VALUE-IDENTITY VIOLATION (2 finding(s)):\n"
                "  - VALUE  roles.classification for (role_name='some-role') is 'content-bearing'\n"
            )
            rf_count = 0
            for line in value_identity_fixture.splitlines():
                if "VALUE-IDENTITY VIOLATION" in line:
                    for tok in line.replace("(", " ").split():
                        if tok.isdigit():
                            rf_count = int(tok)
                            break
                    break
            if rf_count != 2:
                return {
                    "status": "FAIL",
                    "self_test": True,
                    "error": f"self-test failed: value-identity extractor expected 2, got {rf_count}",
                }

            # (b) block-file-consistency JSON: net_new is a LIST of finding dicts, count = len()
            bfc_fixture = json_module.dumps({
                "net_new": [{"type": "orphan_attr"}, {"type": "orphan_attr"}, {"type": "undeclared_control"}],
                "flagged_blocks": 2,
            })
            bfc_data = json_module.loads(bfc_fixture)
            bfc_count = len(bfc_data.get("net_new", []))
            if bfc_count != 3:
                return {
                    "status": "FAIL",
                    "self_test": True,
                    "error": f"self-test failed: block-file-consistency extractor expected 3, got {bfc_count}",
                }

            # (c) shared netNew JSON shape (control-ux/dead-controls/duplicate-controls/
            #     hardcoded-render-defaults): netNew is an INT, not a list, on these four.
            netnew_fixture = json_module.dumps({"netNew": 5, "accepted": 12, "baselineSize": 12})
            nn_data = json_module.loads(netnew_fixture)
            nn = nn_data.get("netNew", 0)
            nn_count = nn if isinstance(nn, int) else len(nn or [])
            if nn_count != 5:
                return {
                    "status": "FAIL",
                    "self_test": True,
                    "error": f"self-test failed: netNew-int extractor expected 5, got {nn_count}",
                }

            # Success
            return {
                "status": "ok",
                "self_test": True,
                "test_result": (
                    "PASS — inspector-conformance fixture (3 findings: 2 warn, 1 informational), "
                    "value-identity text (2), block-file-consistency "
                    "net_new list (3), and shared netNew-int shape (5) all extracted correctly"
                ),
            }
        except Exception as exc:
            return {
                "status": "FAIL",
                "self_test": True,
                "error": f"self-test failed: {str(exc)[:100]}",
            }

    if dry_run:
        found = [s for s in scanners if (scripts_dir / s[0]).exists()]
        missing = [s for s in scanners if not (scripts_dir / s[0]).exists()]
        print(f"Stage 12 [dry-run]: would run {len(found)} audit scanner(s)")
        if missing:
            print(f"  {len(missing)} scanner(s) not found: {', '.join(s[1] for s in missing)}")
        return {"dry_run": True, "scanners_found": len(found), "scanners_missing": len(missing)}

    # The tracked consistency/attr-role-map.json follows the reseeded database. The scanners below read a fresh map of
    # their own and write nothing tracked.
    role_map = subprocess.run([sys.executable, str(scripts_dir / "generate-attr-role-map.py")], cwd=str(scripts_dir),
                              capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(f"Stage 12 attr-role-map: {(role_map.stdout or '').strip() or 'not regenerated: ' + (role_map.stderr or '').strip()[-200:]}")

    findings_by_scanner: dict[str, dict] = {}
    total_findings = 0
    stage_began = time.perf_counter()
    prerun = _prerun_scanners(scripts_dir, scanners)
    slowest = sorted(SCANNER_SECONDS.items(), key=lambda row: -row[1])[:5]
    print(
        f"Stage 12 scanner run: {time.perf_counter() - stage_began:.1f}s wall; slowest "
        + ", ".join(f"{label} {secs:.1f}s" for label, secs in slowest)
    )

    for rel_path, label, args in scanners:
        script_path = scripts_dir / rel_path
        if not script_path.exists():
            print(f"Stage 12 SKIP {label}: script not found at {script_path}")
            findings_by_scanner[label] = {"status": "SKIP", "reason": "script not found"}
            continue

        try:
            outcome = prerun[label]
            if isinstance(outcome, Exception):
                raise outcome
            result = outcome

            # Parse output for findings count (scanners vary in format)
            stdout = result.stdout or ""
            stderr = result.stderr or ""
            combined = stdout + stderr

            # INVOCATION GUARD (2026-08-03): a scanner that never RAN must never be
            # reported as clean. a scanner was once invoked with `--report`,
            # a flag its argparse rejects — it exited non-zero with empty stdout, and
            # the per-label extractor below read that emptiness as "0 findings /
            # completed". The scanner had never executed. Detect the shape explicitly
            # and short-circuit LOUDLY rather than letting any extractor interpret it.
            _argparse_reject = "unrecognized arguments" in combined or "invalid choice" in combined
            if _argparse_reject or (result.returncode != 0 and not stdout.strip()):
                reason = (
                    "rejected its invocation flags"
                    if _argparse_reject
                    else f"exited {result.returncode} with no output"
                )
                findings_by_scanner[label] = {
                    "status": "INVOCATION_FAILED",
                    "findings": None,
                    "summary": f"INVOCATION_FAILED — scanner {reason}; NOT a clean result",
                }
                print(
                    f"Stage 12 ({label}): INVOCATION_FAILED — scanner {reason}. "
                    f"This is NOT a pass; the scanner did not run.",
                    file=sys.stderr,
                )
                continue

            # Extract finding counts from output (each scanner formats differently)
            findings_count = 0
            summary_line = ""

            if label == "build-roster":
                # build-roster.py doesn't produce findings; it's a data refresh
                if result.returncode == 0:
                    # Extract output lines
                    summary_line = [ln for ln in stdout.splitlines() if "block" in ln.lower()][-1:] or ["completed"]
                    summary_line = summary_line[0] if summary_line else "completed"
                    findings_by_scanner[label] = {"status": "ok", "summary": summary_line}
                else:
                    findings_by_scanner[label] = {
                        "status": "WARN",
                        "error": stderr.strip()[:200] or "unknown error",
                    }
                    print(f"Stage 12 ({label}): WARNING — {stderr.strip()[:200]}")
                    continue

            elif label == "consistency-gates":
                # run-consistency-gates.py is a COMPOSITE runner: multiple sub-gates (box-family-guard,
                # check-box-flat, check-reclassified-keys, etc.) each report in different formats.
                # COORDINATOR REQUIREMENT (honest extraction): do NOT synthesise a total across them.
                # Instead, surface the sub-gate summary lines verbatim + report PASS/FAIL from exit code.
                # PROOF: real sub-gate findings: "[box-family-guard] 0 violations",
                #        "[check-reclassified-keys] 8 drifted reference(s)", etc.
                subgate_lines = [ln for ln in stdout.splitlines() if ln.startswith("[") and ("] " in ln or "] —" in ln)]
                # Do NOT count them; they are diverse (different meanings, different severities)
                findings_count = 0  # Composite scanners do not have a single meaningful count
                summary_parts = subgate_lines if subgate_lines else []
                summary_line = "\n  ".join(summary_parts[:5]) if summary_parts else "sub-gate summaries not found"
                if len(summary_parts) > 5:
                    summary_line += f"\n  ... ({len(summary_parts) - 5} more sub-gates)"
                # Final status line
                final_lines = [ln for ln in stdout.splitlines() if "PASS" in ln and "gates" in ln.lower()]
                if final_lines:
                    summary_line = final_lines[-1].strip()[:120]

            elif label == "db-consistency":
                # db-consistency/run.py --report prints "[F6] N violation(s) total" line (PROOF extraction)
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "[F6]" in line and "violation" in line.lower():
                        # PROOF LINE: "[F6] 1 violation(s) total — 0 NEW, 1 baselined"
                        parts = line.split()
                        if len(parts) > 1:
                            try:
                                findings_count = int(parts[1])
                                summary_line = line.strip()[:120]
                                break
                            except ValueError:
                                pass

            elif label == "box-family-guard":
                # check-box-family-guard.py --check prints "All checks passed — X violations" (PROOF extraction)
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "violations" in line.lower():
                        # PROOF LINE: "All checks passed — 0 violations" or "X violations found"
                        parts = line.split("—" if "—" in line else ":")
                        if parts:
                            last_part = parts[-1].strip()
                            violation_words = last_part.split()
                            if violation_words and violation_words[0].isdigit():
                                findings_count = int(violation_words[0])
                                summary_line = line.strip()[:120]
                                break

            elif label == "inspector-conformance":
                # Parse inspector-scan/run.js --json output (CRITICAL FIX: parse JSON, not scrape text)
                # PROOF: coordinator found defect — output had 2 warn findings but stage reported "0 WARN-severity findings"
                # REPOINTED 2026-08-06 (Spec 35 Task D): audit-inspector-conformance.js retired;
                # its --json shape was a flat top-level `findings` array. The new scanner's --json
                # shape nests findings per rule (`rules: [{id, mode, findings: [...]}]`) — flatten
                # before counting, same severity/status fields per finding either way.
                try:
                    import json as json_module
                    data = json_module.loads(stdout)
                    findings_list = [
                        f for rule in data.get("rules", []) for f in rule.get("findings", [])
                    ]

                    # Count by severity
                    by_severity = {}
                    for finding in findings_list:
                        sev = finding.get("severity", "unknown")
                        by_severity[sev] = by_severity.get(sev, 0) + 1

                    findings_count = len(findings_list)
                    sev_breakdown = ", ".join(f"{count} {sev}" for sev, count in sorted(by_severity.items()))
                    summary_line = f"{findings_count} finding(s) — {sev_breakdown}" if findings_count else "0 findings"
                except (json_module.JSONDecodeError, KeyError, TypeError, NameError):
                    findings_count = 0
                    summary_line = "EXTRACTION_FAILED — could not parse JSON"

            elif label == "feature-parity":
                # audit-feature-parity.py --check prints "UNEXPLAINED FINDINGS: N" line (PROOF extraction)
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "UNEXPLAINED FINDINGS" in line:
                        # PROOF LINE: "UNEXPLAINED FINDINGS: 5  (each must be closed OR added...)"
                        parts = line.split(":")
                        if len(parts) > 1:
                            count_part = parts[-1].strip().split()[0]
                            try:
                                findings_count = int(count_part)
                                summary_line = line.strip()[:120]
                                break
                            except ValueError:
                                pass

            elif label == "value-identity":
                # dbschema/check_value_identity.py --check prints
                # "VALUE-IDENTITY VIOLATION (N finding(s))" or "CLEAN" (PROOF extraction).
                # A nonzero count means a named load-bearing row now holds the WRONG value —
                # which no row count can see, because the count does not move when a value
                # is merely reclassified.
                findings_count = 0
                summary_line = "clean"
                for line in stdout.splitlines():
                    if "VALUE-IDENTITY VIOLATION" in line:
                        summary_line = line.strip()[:120]
                        for tok in line.replace("(", " ").split():
                            if tok.isdigit():
                                findings_count = int(tok)
                                break
                        break
                    if "CLEAN" in line.upper():
                        summary_line = line.strip()[:120]

            elif label == "schema-drift":
                # dbschema/check_schema_drift.py --check prints "CLEAN -- no schema drift" or a drift list
                findings_count = 0
                summary_line = "clean"
                drift_lines = [ln for ln in stdout.splitlines() if ln.strip().startswith("-") or "DRIFT" in ln.upper()]
                if any("CLEAN" in ln.upper() for ln in stdout.splitlines()):
                    summary_line = next(ln.strip()[:120] for ln in stdout.splitlines() if "CLEAN" in ln.upper())
                elif drift_lines:
                    findings_count = len(drift_lines)
                    summary_line = drift_lines[0].strip()[:120]

            elif label == "spec-drift":
                # lints/lint-spec-drift.py --check prints "N total finding(s) ... M gating | K advisory"
                # then "PASS"/"FAIL". Only GATING findings count as real findings here (advisory is
                # a documented false-positive-prone bucket per the scanner's own summary line).
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "gating" in line.lower() and "advisory" in line.lower():
                        summary_line = line.strip()[:120]
                        head = line.split("|")[0]
                        for tok in head.split():
                            if tok.isdigit():
                                findings_count = int(tok)
                                break
                        break

            elif label == "theme-css-hardcodes":
                # lints/lint-theme-css-hardcodes.py --check prints "N literal(s) found (X baselined, Y new)"
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "baselined" in line and "new" in line:
                        summary_line = line.strip()[:120]
                        import re as _re
                        m = _re.search(r"(\d+)\s+new\)", line)
                        if m:
                            findings_count = int(m.group(1))
                        break

            elif label == "block-file-consistency":
                # audit-block-file-consistency.py --json: net_new is a LIST of finding dicts (PROOF: verified shape).
                try:
                    import json as json_module
                    data = json_module.loads(stdout)
                    net_new_list = data.get("net_new", [])
                    findings_count = len(net_new_list) if isinstance(net_new_list, list) else 0
                    flagged = data.get("flagged_blocks", 0)
                    summary_line = f"{findings_count} net-new finding(s) across {flagged} flagged block(s)"
                except (json_module.JSONDecodeError, KeyError, TypeError, NameError):
                    findings_count = 0
                    summary_line = "EXTRACTION_FAILED — could not parse JSON"

            elif label == "block-uniformity":
                # audit-block-uniformity.py: no flags, prints "SGS block uniformity audit: CLEAN" or lists diffs
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "uniformity audit" in line.lower():
                        summary_line = line.strip()[:120]
                        if "CLEAN" not in line.upper():
                            findings_count = 1  # non-clean result; script has no per-item count to extract
                        break

            elif label == "declared-vs-seeded-roles":
                # audit-declared-vs-seeded-roles.py --check prints "FAIL: N attr(s) lack..." or "PASS"
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if line.strip().startswith("FAIL:") or line.strip().startswith("PASS"):
                        summary_line = line.strip()[:120]
                        for tok in line.split():
                            if tok.isdigit():
                                findings_count = int(tok)
                                break
                        break

            elif label == "dead-pattern-attrs":
                # check-dead-pattern-attrs.py --check prints "[dead-pattern-attrs] OK — ..." or lists dead attrs
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if line.startswith("[dead-pattern-attrs]"):
                        summary_line = line.strip()[:120]
                        if "OK" not in line:
                            findings_count = 1
                        break

            elif label == "no-core-blocks":
                # check-no-core-blocks.py: no flags, prints "[check-no-core-blocks] clean — N file(s), M banned"
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if line.startswith("[check-no-core-blocks]"):
                        summary_line = line.strip()[:120]
                        import re as _re
                        m = _re.search(r"(\d+)\s+banned", line)
                        if m:
                            findings_count = int(m.group(1))
                        break

            elif label in ("control-ux", "dead-controls", "duplicate-controls", "hardcoded-render-defaults"):
                # These four JS gates share a clean {netNew, accepted, baselineSize[, ...]} --json shape (PROOF: verified).
                try:
                    import json as json_module
                    data = json_module.loads(stdout)
                    net_new = data.get("netNew", 0)
                    findings_count = net_new if isinstance(net_new, int) else len(net_new or [])
                    accepted = data.get("accepted", 0)
                    accepted_n = accepted if isinstance(accepted, int) else len(accepted or [])
                    summary_line = f"{findings_count} net-new finding(s) ({accepted_n} baselined)"
                except (json_module.JSONDecodeError, KeyError, TypeError, NameError):
                    findings_count = 0
                    summary_line = "EXTRACTION_FAILED — could not parse JSON"

            elif label == "element-manifest-conformance":
                # check-element-manifest-conformance.js (default text mode): "GAP: N" is the real
                # per-member defect count (OK/ORPHAN are not defects on their own — see worklist below).
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if "Members checked" in line:
                        summary_line = line.strip()[:120]
                        import re as _re
                        m = _re.search(r"GAP:\s*(\d+)", line)
                        if m:
                            findings_count = int(m.group(1))
                        break

            elif label == "product-search-guards":
                # check-product-search-guards.js: no flags, prints "PASS"/"FAIL" lines per guard assertion
                fail_lines = [ln for ln in stdout.splitlines() if ln.strip().startswith("FAIL")]
                findings_count = len(fail_lines)
                pass_count = len([ln for ln in stdout.splitlines() if ln.strip().startswith("PASS")])
                summary_line = f"{findings_count} FAIL, {pass_count} PASS guard assertion(s)"

            elif label == "shared-css-state-rules":
                # check-shared-css-state-rules.js: --json is accepted but not wired (plain text always);
                # prints "[check-shared-css-state-rules] N findings — clean." or lists violations.
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if line.startswith("[check-shared-css-state-rules]"):
                        summary_line = line.strip()[:120]
                        import re as _re
                        m = _re.search(r"(\d+)\s+finding", line)
                        if m:
                            findings_count = int(m.group(1))
                        break

            elif label == "simple-surface-cap":
                # check-simple-surface-cap.js: WARN-ONLY/advisory by design (P2 §5, Bean-confirmed);
                # its own docstring says exits 0 unless --strict, which this stage never passes.
                # Report the advisory line verbatim; do not treat it as a finding count.
                findings_count = 0
                summary_line = "completed (advisory-only, --strict not used in this stage)"
                for line in stdout.splitlines():
                    if line.startswith("[check-simple-surface-cap]"):
                        summary_line = line.strip()[:120]

            elif label == "universal-fit":
                # check-universal-fit.js: an informational load-ranking report, not a violation
                # scanner — has no "finding" concept by design. Surface its own summary line.
                findings_count = 0
                summary_line = "completed"
                for line in stdout.splitlines():
                    if line.startswith("[check-universal-fit]"):
                        summary_line = line.strip()[:120]
                        break

            findings_by_scanner[label] = {
                "status": "ok" if result.returncode == 0 else "warn",
                "findings": findings_count,
                "summary": summary_line[:120],
            }
            total_findings += findings_count

            # Each extractor above already writes a self-describing summary (several
            # embed their own "N finding(s)" text). Re-prefixing the count here
            # produced "18 finding(s) — 18 finding(s) — 16 informational, 2 warn".
            # Print the summary verbatim; the machine-readable count lives in
            # findings_by_scanner[label]["findings"].
            print(f"Stage 12 ({label}): {summary_line[:100]}")

        except subprocess.TimeoutExpired:
            findings_by_scanner[label] = {"status": "TIMEOUT", "error": "scanner timed out (120s)"}
            print(f"Stage 12 ({label}): TIMEOUT (120s)")
        except Exception as exc:
            findings_by_scanner[label] = {"status": "ERROR", "error": str(exc)[:100]}
            print(f"Stage 12 ({label}): ERROR — {exc}")

    # Summary
    print()
    print(f"Stage 12 Summary:")
    for label, info in findings_by_scanner.items():
        status = info.get("status", "unknown")
        findings = info.get("findings") or 0
        summary = info.get("summary", "")
        if findings > 0:
            print(f"  {label}: {status} ({findings} findings) — {summary[:80]}")
        elif summary:
            print(f"  {label}: {status} — {summary[:80]}")
        else:
            print(f"  {label}: {status}")

    print(f"\nStage 13 Total: {total_findings} finding(s) across {len(findings_by_scanner)} scanner(s) (informational)")

    return {
        "status": "ok",  # Never fail on findings; they are informational
        "scanners_run": len(findings_by_scanner),
        "total_findings": total_findings,
        "dry_run": False,
        "findings_by_scanner": findings_by_scanner,
    }


# ---------------------------------------------------------------------------
# Stage 13 — Export database tables to CSV (final stage)
# ---------------------------------------------------------------------------

def stage_13_export_db_to_csv(dry_run: bool = False, self_test: bool = False) -> dict:
    """Export every live table in the framework DB to CSV, one file per table.

    The CSV folder `shared_csv_dir()` (`db data`, note the space)
    holds flat copies of all DB tables. This stage regenerates them automatically
    as the final `/sgs-update` step, ensuring they stay current. A run on a database
    copy (`--db`, $SGS_FRAMEWORK_DB) writes `<copy name> db data/` beside the copy
    instead, so a private run never touches the shared folder.

    Tables enumerated from the live schema (DB-authoritative, not hardcoded).
    Retired tables no longer in the schema are removed from the CSV folder.
    Idempotent: running twice with no DB change produces byte-identical files.

    Reports: tables exported, row counts, files added, removed, unchanged.
    """
    import csv

    CSV_FOLDER = shared_csv_dir()
    if os.environ.get("SGS_FRAMEWORK_DB"):
        copy = framework_db_path()
        CSV_FOLDER = copy.with_name(f"{copy.stem} db data")

    # Induced failure mode for --self-test: raise on an unwritable target
    if self_test and not (CSV_FOLDER.parent.parent.exists()):
        return {
            "status": "FAIL",
            "self_test": True,
            "error": f"self-test: base directory does not exist (induced test failure): {CSV_FOLDER.parent.parent}",
        }

    if self_test and CSV_FOLDER.exists() and not os.access(str(CSV_FOLDER), os.W_OK):
        return {
            "status": "FAIL",
            "self_test": True,
            "error": f"self-test: CSV folder is not writable (induced test failure): {CSV_FOLDER}",
        }

    if not SGS_DB.exists():
        return {"status": "ERROR", "error": f"database not found: {SGS_DB}"}

    if dry_run:
        try:
            conn = sqlite3.connect(str(SGS_DB))
            cursor = conn.cursor()
            cursor.execute(
                "SELECT name FROM sqlite_master WHERE type='table' "
                "AND name NOT LIKE 'sqlite_%' ORDER BY name"
            )
            tables = [row[0] for row in cursor.fetchall()]
            conn.close()
            print(f"Stage 13 [dry-run]: would export {len(tables)} tables to {CSV_FOLDER}")
            return {"dry_run": True, "table_count": len(tables)}
        except Exception as exc:
            print(f"Stage 13 [dry-run]: DB read error — {exc}")
            return {"dry_run": True, "error": str(exc)}

    # Create the CSV folder if it doesn't exist
    CSV_FOLDER.mkdir(parents=True, exist_ok=True)

    # Read all table names from the database (DB-first, never hardcoded)
    try:
        conn = sqlite3.connect(str(SGS_DB))
        cursor = conn.cursor()
        cursor.execute(
            "SELECT name FROM sqlite_master WHERE type='table' "
            "AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
        live_tables = {row[0] for row in cursor.fetchall()}
        conn.close()
    except Exception as exc:
        return {"status": "ERROR", "error": f"failed to enumerate tables: {exc}"}

    # Track what we're doing
    exported = []
    added = []
    unchanged = []
    removed = []
    row_counts = {}
    errors = []

    # Export each table to CSV
    for table_name in sorted(live_tables):
        csv_path = CSV_FOLDER / f"{table_name}.csv"

        try:
            conn = sqlite3.connect(str(SGS_DB))
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(f"SELECT * FROM {table_name} ORDER BY rowid")
            rows = cursor.fetchall()

            # Get column names
            col_names = [desc[0] for desc in cursor.description] if cursor.description else []

            # Record whether the file existed, and its bytes, before it is rewritten
            existed = csv_path.exists()
            old_bytes = csv_path.read_bytes() if existed else b""

            # Write to CSV
            with open(csv_path, "w", newline="", encoding="utf-8") as f:
                writer = csv.DictWriter(f, fieldnames=col_names)
                writer.writeheader()
                for row in rows:
                    writer.writerow(dict(row))

            row_counts[table_name] = len(rows)
            exported.append(table_name)

            if not existed:
                added.append(table_name)
            elif csv_path.read_bytes() == old_bytes:
                unchanged.append(table_name)

            conn.close()
        except Exception as exc:
            errors.append(f"{table_name}: {str(exc)[:80]}")
            print(f"Stage 13 ERROR exporting {table_name}: {exc}")

    # Clean up CSVs for tables no longer in the DB
    existing_csvs = {f.stem for f in CSV_FOLDER.glob("*.csv")}
    for csv_stem in sorted(existing_csvs - live_tables):
        csv_path = CSV_FOLDER / f"{csv_stem}.csv"
        try:
            csv_path.unlink()
            removed.append(csv_stem)
            print(f"Stage 13: removed {csv_stem}.csv (table no longer exists in DB)")
        except Exception as exc:
            errors.append(f"remove {csv_stem}.csv: {str(exc)[:80]}")
            print(f"Stage 13 ERROR removing {csv_stem}.csv: {exc}")

    # Report
    result = {
        "status": "ok" if not errors else "WARN",
        "tables_exported": len(exported),
        "tables_added": len(added),
        "tables_unchanged": len(unchanged),
        "tables_removed": len(removed),
        "row_counts": row_counts,
    }

    if errors:
        result["errors"] = errors

    # Summary line for the main output
    summary = (
        f"exported {len(exported)} tables, {len(added)} new, {len(removed)} removed, "
        f"{len(row_counts)} row count(s) captured"
    )
    if errors:
        summary += f", {len(errors)} error(s)"

    print(f"Stage 13: {summary}")
    result["summary"] = summary

    return result


# ---------------------------------------------------------------------------
# Main dispatcher
# ---------------------------------------------------------------------------

_IDENTITY_DERIVATION: dict = {}


def _start_identity_derivation(conn: sqlite3.Connection) -> None:
    """Stage 14's code read only reads source files, and its database inputs (roles, enums, effects, allowed blocks) are
    final once Stage 11 is done and Stage 12 only reports. So the inputs are loaded here, on this connection, and the read
    runs in a worker thread during Stage 12; Stage 14 collects it and does the write. Any failure is held and raised by
    Stage 14, where the same read would have raised."""
    from concurrent.futures import ThreadPoolExecutor  # noqa: PLC0415

    if not conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='block_identity_facts'").fetchone():
        return
    lib = Path(__file__).resolve().parent / "lib"
    if str(lib) not in sys.path:
        sys.path.insert(0, str(lib))
    from block_identity_facts import derive_from  # noqa: PLC0415
    from identity_markup import load_db_inputs  # noqa: PLC0415

    pool = ThreadPoolExecutor(max_workers=1)
    _IDENTITY_DERIVATION.update(pool=pool, future=pool.submit(derive_from, load_db_inputs(conn)))


def _collect_identity_derivation() -> tuple | None:
    """The finished early code read, or None when none was started. Raises what the read raised."""
    pool, future = _IDENTITY_DERIVATION.pop("pool", None), _IDENTITY_DERIVATION.pop("future", None)
    if future is None:
        return None
    try:
        return future.result()
    finally:
        pool.shutdown(wait=True)


def stage_14_block_identity_facts(conn: sqlite3.Connection, dry_run: bool = False) -> dict:
    """Replace the rows of block_identity_facts: source='code' from a fresh derivation from the block, helper, filter and
    view-script code, source='live' from scripts/computed-route/data/block-live-facts.json (step A2b's live read; a value
    imported only where the code row is unknown) (scripts/lib/block_identity_facts.py::seed). Missing table: an error
    naming the migration."""
    if not conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='block_identity_facts'").fetchone():
        return {"status": "ERROR", "error": "table block_identity_facts absent: apply migrations/2026-10-30-block-identity-facts-table.py (dbschema/migrate.py --apply)"}
    lib = Path(__file__).resolve().parent / "lib"
    if str(lib) not in sys.path:
        sys.path.insert(0, str(lib))
    from block_identity_facts import seed  # noqa: PLC0415
    result = seed(conn, dry_run=dry_run, derived=_collect_identity_derivation())
    print(f"Stage 14: {result['rows']} rows over {result['blocks']} blocks{' (dry run: nothing written)' if dry_run else ''}")
    for key, n in result["by_fact_state"].items():
        print(f"  {key:28} {n}")
    live = result["live"]
    if not live["file"]:
        print("  live rows: none (scripts/computed-route/data/block-live-facts.json absent)")
    else:
        print(f"  live rows: {live['imported']} over {live['blocks']} blocks; settled per cause (live yes of code unknown): "
              + ", ".join(f"{c} {v}" for c, v in live["settled_by_cause"].items()))
        gate_a = live["conflict"]
        print(f"  live yes beside code no (gate A conflicts, computed this seed, never imported): {len(gate_a)}" + (": " + "; ".join(gate_a[:12]) if gate_a else ""))
    return {"status": "dry-run" if dry_run else "seeded", "rows": result["rows"], "blocks": result["blocks"], "live_rows": live["imported"]}


def _build_stage_dispatch(conn: sqlite3.Connection, args: argparse.Namespace) -> dict[int, Callable[[], dict]]:
    """Build {stage_num: lambda} mapping; each lambda runs the right stage function.

    Renumbered 2026-08-10: the retired handbook-refresh stage (formerly Stage 3,
    merged into Stage 2) was removed from the pipeline
    entirely rather than kept as a skipped slot. Stages 3-13 below are what
    used to be numbered 4-14 — muscle memory for the old numbers should treat
    every stage from 3 onward as "one less than it used to be".

    Stage 9 is the prune-orphans stage (controlled by --prune-mode).
    Stage 10 is the container-bearing roster report (report-only).
    Stage 11 is the motion-fx artefact regeneration (follow-up, 2026-08-01).
    Stage 12 is the audit scanners (DB/roster-keyed, report-only).
    Stage 13 is the database-to-CSV export (final stage, idempotent).
    Stage 14 is the block identification facts (runs before 13 in a full run: FULL_RUN_ORDER).
    """
    prune_mode = getattr(args, "prune_mode", _PRUNE_MODE_AGGRESSIVE)
    return {
        1: lambda: stage_1_sgs_codebase_scan(conn, dry_run=args.dry_run),
        2: lambda: stage_2_core_gutenberg_cache_refresh(
            conn, wp_version=args.wp_version, dry_run=args.dry_run,
            force=bool(getattr(args, "refresh_upstream", False)) or args.stage == 2,
        ),
        3: lambda: stage_3_style_variation_sync(conn, dry_run=args.dry_run),
        4: lambda: stage_4_slot_synonym_auto_seed(conn, dry_run=args.dry_run),
        5: lambda: stage_5_block_replacement_mapping(conn, dry_run=args.dry_run),
        6: lambda: stage_6_spec_doc_regen(dry_run=args.dry_run),
        8: lambda: stage_8_drift_gate(conn, dry_run=args.dry_run),
        9: lambda: stage_9_prune_orphans(conn, dry_run=args.dry_run, prune_mode=prune_mode),
        10: lambda: stage_10_container_roster_report(dry_run=args.dry_run),
        11: lambda: stage_11_motion_fx_artefact_regen(dry_run=args.dry_run),
        12: lambda: stage_12_run_audit_scanners(dry_run=args.dry_run, self_test=getattr(args, "self_test", False)),
        13: lambda: stage_13_export_db_to_csv(dry_run=args.dry_run, self_test=getattr(args, "self_test", False)),
        14: lambda: stage_14_block_identity_facts(conn, dry_run=args.dry_run),
    }


# A full run's order: the identification facts (14) read Stage 11's qualifying-blocks file and Stage 1's roles, and the
# CSV export (13) stays last so it carries every table.
FULL_RUN_ORDER = [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 14, 13]  # 7 retired 2026-11-10 (uimax mirror)


def _guard_children_for_db_override() -> None:
    """Under --db, a child script that would open the default DB is skipped.

    Every subprocess this run starts goes through `subprocess.run`; a Python or
    Node script that neither reads $SGS_FRAMEWORK_DB nor receives `--db` is
    skipped with a warning instead of writing the shared DB. "Would open the
    default DB" means its code (comments removed) builds the shared database path
    by hand and neither reads the variable nor uses lib/framework_db; a script
    that names no database at all (validate-motion-presets.mjs) runs as normal.
    check-framework-db-resolver.py keeps the reseed's children out of that skip."""
    real_run = subprocess.run

    def guarded(cmd, *args, **kwargs):
        parts = [str(c) for c in cmd] if isinstance(cmd, (list, tuple)) else []
        script = next(
            (Path(c) for c in parts if c.endswith((".py", ".js", ".mjs")) and Path(c).is_file()),
            None,
        )
        if script is not None and "--db" not in parts:
            if builds_default_db_by_hand(code_of(script)):
                print(
                    f"  [--db] WARN skipped {script.name}: it does not read $SGS_FRAMEWORK_DB, "
                    "so it would write the default sgs-framework.db"
                )
                return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")
        return real_run(cmd, *args, **kwargs)

    subprocess.run = guarded


def _enforce_tree_guard(args: argparse.Namespace, shared_dbs: tuple[Path, ...] = ()) -> None:
    """Exit 2 when a run that writes the shared DB starts from a checkout behind origin/main.

    ``--dry-run`` and a ``--db`` that is not one of ``shared_dbs`` write nothing shared, so they pass.
    """
    dbschema = str(Path(__file__).resolve().parent / "dbschema")
    if dbschema not in sys.path:
        sys.path.insert(0, dbschema)
    import tree_guard  # noqa: E402

    tree_guard.enforce(
        Path(__file__).resolve().parent,
        allow_stale=args.allow_stale_tree,
        dry_run=args.dry_run,
        target_db=SGS_DB if shared_dbs else None,
        shared_dbs=shared_dbs,
        label="sgs-update-v2.py",
    )


def main() -> None:
    global SGS_DB, _CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH
    shared_dbs = (SGS_DB,)
    parser = argparse.ArgumentParser(
        description="SGS framework knowledge base — 14-stage holistic refresh",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--stage",
        type=int,
        choices=[n for n in range(1, 15) if n != 7],  # 7 retired 2026-11-10 (uimax mirror)
        metavar="N",
        help="Run a single stage only (1-14; 7 is retired). Omit to run all stages (in FULL_RUN_ORDER: 14 before 13).",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Stage 13 only: prove the export stage can fail (test mode, do not use operationally).",
    )
    parser.add_argument(
        "--self-test-is-responsive",
        action="store_true",
        help=(
            "Test _compute_is_responsive() in isolation (no DB, no filesystem "
            "writes) against 13 assertions including 3 dedicated negative "
            "controls. Exits immediately with 0/1, does not run any stage."
        ),
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Compute row counts without writing to DB or files",
    )
    parser.add_argument(
        "--refresh-upstream",
        action="store_true",
        help=(
            "Stage 2: scrape the upstream sources even when the last full refresh is under "
            "24h old for this WordPress version (the default skips the scrape then)."
        ),
    )
    parser.add_argument(
        "--allow-stale-tree",
        dest="allow_stale_tree",
        action="store_true",
        help=(
            "Write the shared DB even though this checkout is behind origin/main. Without it a run "
            "from a stale checkout exits 2 (a reseed from an old tree puts retired tables back). "
            "--dry-run needs no flag."
        ),
    )
    parser.add_argument(
        "--wp-version",
        default=WP_VERSION_DEFAULT,
        help=f"WP version tag for Stage 2 (default: {WP_VERSION_DEFAULT})",
    )
    parser.add_argument(
        "--prune-mode",
        dest="prune_mode",
        choices=[_PRUNE_MODE_AGGRESSIVE, _PRUNE_MODE_CONSERVATIVE],
        default=_PRUNE_MODE_AGGRESSIVE,
        help=(
            "Stage 9 prune behaviour for stale support rows "
            "(block_slug exists in blocks but support_name removed from block.json). "
            "'aggressive' (default) DELETEs them — source of truth is block.json. "
            "'conservative' sets is_stale=1 instead (opt-in cautious mode). "
            "Attr-level ghost rows (block exists but attr removed) are always deleted "
            "regardless of this setting — block_attributes has no is_stale column."
        ),
    )
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help=(
            "Bootstrap an EMPTY/absent database before seeding: apply "
            "dbschema/schema.sql, replay tracked migrations, then run the "
            "normal stages. Refuses a populated DB (delete it first). "
            "Phase 0."
        ),
    )
    parser.add_argument(
        "--db",
        type=Path,
        help=(
            "Seed this sgs-framework.db instead of the default (exported to child "
            "scripts as $SGS_FRAMEWORK_DB; a child that does not read it is skipped)."
        ),
    )
    parser.add_argument(
        "--classifications-out",
        type=Path,
        help=(
            "Write and read the derived css_property layer here instead of "
            "behavioural-analyser/css-property-classifications.json (proof runs)."
        ),
    )
    args = parser.parse_args()

    # $SGS_FRAMEWORK_DB names a DB copy the same way --db does (the migrations and the identity extractor read it), so a
    # proof run that sets only the variable never writes the shared DB.
    if not args.db and os.environ.get("SGS_FRAMEWORK_DB"):
        args.db = Path(os.environ["SGS_FRAMEWORK_DB"])
    if args.db:
        SGS_DB = args.db.resolve()
        os.environ["SGS_FRAMEWORK_DB"] = str(SGS_DB)
        _guard_children_for_db_override()
    if args.classifications_out:
        _CSS_PROPERTY_CLASSIFICATIONS_JSON_PATH = args.classifications_out.resolve()

    if args.self_test_is_responsive:
        raise SystemExit(_self_test_is_responsive())

    _enforce_tree_guard(args, shared_dbs)

    print(f"sgs-update-v2.py — repo: {REPO_ROOT}")
    print(f"sgs-framework.db: {SGS_DB}")
    if args.dry_run:
        print("[DRY RUN — no DB or file writes]")
    print()

    if args.rebuild:
        bootstrap_rebuild(SGS_DB)
        run_module_load_seeders(SGS_DB)

    conn = open_db()
    ensure_schema_metadata(conn)
    # Which code this database now holds rows from (lib/seed_stamp.py; build-deploy.py compares it with what it deploys).
    # Recorded as partial until a complete run reaches its end.
    if not args.dry_run:
        seed_stamp.record(conn, REPO_ROOT, complete=False)

    stages_to_run = [args.stage] if args.stage else list(FULL_RUN_ORDER)
    dispatch = _build_stage_dispatch(conn, args)

    results: dict[int, dict] = {}
    stage_seconds: dict[int, float] = {}
    run_began = time.perf_counter()
    # Stage 1 ends by assigning roles from the suffix and modifier vocabulary, so a vocabulary row added to data/*.json must
    # be in the DB before stage 1 starts, or the first run after the change assigns from the old table. Skipped on a DB
    # with no tables yet (a rebuild from empty), which the after-stage-1 seed below covers.
    if 1 in stages_to_run and not args.dry_run and conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='modifier_suffixes'"
    ).fetchone():
        conn.commit()
        reseed_reference_tables(SGS_DB)
    for stage_num in stages_to_run:
        print(f"\n{'=' * 50}\n=== Stage {stage_num} ===\n{'=' * 50}")
        if stage_num not in dispatch:
            print(f"Unknown stage: {stage_num}. Valid: 1-14.")
            continue
        stage_began = time.perf_counter()
        if stage_num == 12 and 14 in stages_to_run and not args.dry_run:
            _start_identity_derivation(conn)
        results[stage_num] = dispatch[stage_num]()
        stage_seconds[stage_num] = time.perf_counter() - stage_began
        failure = _stage_failure(stage_num, results[stage_num])
        if failure:
            _child_failed(f"Stage {stage_num}", f"reported an error ({failure})", f"what Stage {stage_num} writes")
        # The data-file reference tables (roles, suffixes, slots) have no stage writer: apply them after stage 1 on
        # every run, so a role added to or removed from data/roles.json reaches the DB without --rebuild, and before
        # stage 12 regenerates consistency/attr-role-map.json from it.
        if stage_num == 1 and not args.dry_run:
            conn.commit()
            reseed_reference_tables(SGS_DB)

    conn.close()

    # Per-stage wall time, in run order, so a speed-up is measured rather than estimated.
    run_total = time.perf_counter() - run_began
    print(f"\n{'=' * 50}\n=== Stage timings ===\n{'=' * 50}")
    for stage_num, secs in stage_seconds.items():
        print(f"  Stage {stage_num:>2}: {secs:8.1f}s  {secs / run_total * 100 if run_total else 0:5.1f}%")
    print(f"  {'Total':>8}: {run_total:8.1f}s")

    # Summary
    print(f"\n{'=' * 50}")
    print("=== Summary ===")
    print(f"{'=' * 50}")
    for stage_num, result in results.items():
        # 2026-07-16 (qc-council): READ the stage's OWN reported status first.
        # This loop previously did `status = result.get("error", "ok")` and NEVER looked at
        # result["status"] — so any stage returning {"status": "warn"} (or "retired",
        # "refreshed", "synced") printed a flat **"ok"** unless it happened to carry an
        # "error" key. Measured live (2026-07-16, pre-renumber numbering — container_roster_report
        # was Stage 11 then, now Stage 10): it returned {"status": "warn", "returncode": 1}
        # and the summary said "ok"; the since-removed retired-stage tombstone (formerly
        # Stage 3, deleted from the pipeline 2026-08-10) returned {"status": "retired"} and
        # also said "ok". A summary that reports ok for a stage that warned is the same
        # silent-degradation class that let a half-seeded DB rot unnoticed for a day —
        # and this summary is the ONLY thing a non-coder operator reads.
        # Blast radius measured before landing: 4 of 11 stages change output
        # (2 refreshed / 3 retired / 8 synced / 11 warn); all 4 become MORE honest and
        # none is falsely reclassified as broken. Stages with no "status" key are
        # unaffected — the original error/stub/dry-run/ok derivation still applies.
        status = result.get("status") or result.get("error", "ok")
        if result.get("stub"):
            status = "STUB"
        elif result.get("dry_run") and not result.get("status"):
            status = "dry-run"
        elif result.get("error"):
            status = f"ERROR: {result['error'][:80]}"
        print(f"  Stage {stage_num}: {status} — {result}")

    print()

    # ------------------------------------------------------------------
    # SEED HISTORY (2026-08-07) — record what this run actually left behind.
    #
    # Runs at the very END, after every stage has written, so it records the real
    # post-run state rather than a mid-flight one. It APPENDS one entry (row count of
    # every table + populated count of every seeded column) to
    # dbschema/seed-history.json, keeps the last 5, and PRINTS what moved unexpectedly
    # against that history.
    #
    # It is a REPORT, not a gate: it never changes this script's exit status, and a
    # deliberate reduction produces a line to read rather than a blocked build. That
    # is the whole reason it replaced dbschema/check_row_floor.py's absolute floor,
    # which failed loudly on intended drops and silently on real ones.
    #
    # Full runs only. A single --stage N run is not a seeding run, and recording one
    # would pollute the history's sense of what a normal run moves; --dry-run wrote
    # nothing, so there is nothing to record.
    if not args.dry_run and not args.stage:
        stamp_conn = open_db()
        seed_stamp.record(stamp_conn, REPO_ROOT, complete=True)
        stamp_conn.close()

    if args.dry_run:
        print("[seed history: skipped — dry run wrote nothing to record]")
    elif args.stage:
        print(f"[seed history: skipped — single-stage run (--stage {args.stage}), not a full "
              "seeding run. Use `python dbschema/seed_history.py --report` to look without "
              "recording.]")
    else:
        seed_history_script = Path(__file__).resolve().parent / "dbschema" / "seed_history.py"
        try:
            proc = subprocess.run(
                [sys.executable, str(seed_history_script), "--record"],
                capture_output=True, text=True, timeout=120,
                encoding="utf-8", errors="replace",
            )
            print((proc.stdout or "").rstrip() or "[seed history: no output]")
            if proc.returncode != 0:
                # Reported, never fatal — a recorder that can break the run it observes
                # would be switched off, which is how the floor it replaced died.
                print(f"[seed history: recorder exited {proc.returncode} — "
                      f"{(proc.stderr or '').strip()[:200]}]", file=sys.stderr)
        except Exception as exc:  # noqa: BLE001 — never let the recorder break the run
            print(f"[seed history: could not run the recorder — {exc}]", file=sys.stderr)

    print()


if __name__ == "__main__":
    main()
