"""The reseed and its scanners do each piece of work once: one read per file, one write per changed table."""
from __future__ import annotations

import importlib.util
import re
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]


def load(rel: str, name: str):
    sys.path.insert(0, str((SCRIPTS / rel).parent))
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / rel)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def test_block_file_consistency_word_lookup_matches_the_regex():
    audit = load("audit-block-file-consistency.py", "block_file_consistency")
    shared = "\nshared gapTablet $titlePrefix sgs_x( $a, 'cta' )\n"
    audit._set_shared_tail(shared)
    corpus = "own gap-mobile x_gap Own\u00e9" + shared
    for name in ("gap", "gapTablet", "x_gap", "Own", "Own\u00e9", "titlePrefix", "shared", "nothing", "gap-mobile"):
        assert audit.word_present(name, corpus) == bool(re.search(r"\b" + re.escape(name) + r"\b", corpus)), name
    pattern = re.compile(r"sgs_x\s*\(\s*[^,]+,\s*['\"]([a-z]*)['\"]")
    for text in (corpus, "sgs_x( sgs_x( $a, 'one' ) sgs_x($b, 'two')" + shared, "no call"):
        assert [m.span() for m in audit._find_iter(pattern, "sgs_x", text)] == [m.span() for m in pattern.finditer(text)]
    audit._set_shared_tail("")
