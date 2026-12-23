"""The reseed runs no audit: each one it used to print is a blocking gate in scripts/gates.json."""
import json
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]

AUDITS = (
    "consistency/run-consistency-gates.py", "db-consistency/run.py", "check-box-family-guard.py", "inspector-scan/run.js",
    "audit-feature-parity.py", "dbschema/check_value_identity.py", "dbschema/check_schema_drift.py", "lints/lint-spec-drift.py",
    "lints/lint-theme-css-hardcodes.py", "audit-block-file-consistency.py", "audit-block-uniformity.py",
    "audit-declared-vs-seeded-roles.py", "check-dead-pattern-attrs.py", "check-no-core-blocks.py", "check-control-ux.js",
    "check-dead-controls.js", "check-duplicate-controls.js", "check-element-manifest-conformance.js",
    "check-hardcoded-render-defaults.js", "check-product-search-guards.js", "check-shared-css-state-rules.js",
    "check-simple-surface-cap.js", "check-universal-fit.js",
)


def gated() -> set:
    """The scripts a fast or full gate runs over the whole repository (not a self-test, not one narrowed by a flag)."""
    out = set()
    for gate in json.loads((SCRIPTS / "gates.json").read_text(encoding="utf-8")):
        words = gate["cmd"].split()
        if gate["tier"] in ("fast", "full") and not set(words) & {"--self-test", "--ghost-only", "--spec"}:
            out.add(words[1].removeprefix("scripts/"))
    return out


def test_every_audit_the_reseed_printed_is_a_blocking_gate():
    assert [a for a in AUDITS if a not in gated()] == []


def test_the_reseed_starts_none_of_them():
    source = (SCRIPTS / "sgs-update-v2.py").read_text(encoding="utf-8")
    start = source.index("def stage_12_regenerate_roster")
    stage = source[start:source.index("def stage_13_export_db_to_csv")]
    assert [a for a in AUDITS if Path(a).name in stage and Path(a).name != "run.py"] == []
