#!/usr/bin/env python3
"""Detector and fixer: every theme reader of a shop setting the owner block carries reads the block's value first.

  python plugins/sgs-blocks/scripts/shop-settings-readers.py --check       # exit 1 while a literal get_theme_mod( 'sgs_shop_<id>' ) of a block-read setting remains
  python plugins/sgs-blocks/scripts/shop-settings-readers.py --fix         # rewrite those reads to shop_block_setting( ... ) and add the require
  python plugins/sgs-blocks/scripts/shop-settings-readers.py --self-test   # prove --check and --fix on a planted file

A shop setting the theme must read before or outside its owner block's render (the query hooks, the script data, the drawer's
media queries, the body classes, the render filters) is marked "read": "R" (or "also_read": true) in
plugins/sgs-blocks/includes/woocommerce/shop-settings/settings.json. The theme reads those through
theme/sgs-theme/inc/shop-block-settings.php::shop_block_setting(), which answers with the owner block's saved attribute and
falls back to the theme mod, so a site whose template carries none of the attributes reads what it read before. This script
finds each remaining literal `get_theme_mod( '<id>'` read of such an id in theme/sgs-theme/inc/shop-*.php and rewrites it. A read
whose id is a variable is listed for a hand edit: only the author knows which ids the loop names.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TABLE = ROOT / 'plugins' / 'sgs-blocks' / 'includes' / 'woocommerce' / 'shop-settings' / 'settings.json'
INC = ROOT / 'theme' / 'sgs-theme' / 'inc'
REQUIRE = "require_once __DIR__ . '/shop-block-settings.php';"
EXEMPT = {'shop-block-settings.php'}


def block_read_ids(table: dict) -> set[str]:
    ids: set[str] = set()
    for row in table.get('settings', []):
        if row.get('read') == 'R' or row.get('also_read'):
            ids.update(row.get('ids', {}))
    return ids


def pattern(ids: set[str]) -> re.Pattern:
    names = '|'.join(re.escape(i) for i in sorted(ids, key=len, reverse=True))
    return re.compile(r"\bget_theme_mod\(\s*'(" + names + r")'")


def files(inc: Path) -> list[Path]:
    return sorted(p for p in inc.glob('shop-*.php') if p.name not in EXEMPT)


def scan(inc: Path, ids: set[str]) -> list[tuple[str, int, str]]:
    pat = pattern(ids)
    rows = []
    for path in files(inc):
        text = path.read_text(encoding='utf-8')
        for m in pat.finditer(text):
            rows.append((path.name, text.count('\n', 0, m.start()) + 1, m.group(1)))
    return rows


def fix(inc: Path, ids: set[str]) -> list[str]:
    pat = pattern(ids)
    changed = []
    for path in files(inc):
        raw = path.read_bytes().decode('utf-8')
        new, n = pat.subn(lambda m: "shop_block_setting( '" + m.group(1) + "'", raw)
        if not n:
            continue
        if REQUIRE not in new:
            guard = re.search(r"defined\( 'ABSPATH' \) \|\| exit;(\r?\n)", new)
            if not guard:
                raise SystemExit(f'{path.name}: no ABSPATH guard to put the require after')
            eol = guard.group(1)
            new = new[:guard.end()] + eol + REQUIRE + eol + new[guard.end():]
        path.write_bytes(new.encode('utf-8'))
        changed.append(f'{path.name}: {n} read(s)')
    return changed


def variable_reads(inc: Path) -> list[tuple[str, int]]:
    rows = []
    for path in files(inc):
        text = path.read_text(encoding='utf-8')
        if 'sgs_shop_' not in text:
            continue
        for m in re.finditer(r"\bget_theme_mod\(\s*\$", text):
            rows.append((path.name, text.count('\n', 0, m.start()) + 1))
    return rows


def self_test() -> int:
    ids = {'sgs_shop_a', 'sgs_shop_ab'}
    failed = 0
    with tempfile.TemporaryDirectory() as tmp:
        inc = Path(tmp)
        (inc / 'shop-x.php').write_text("<?php\nnamespace T;\n\ndefined( 'ABSPATH' ) || exit;\n\nfunction f() {\n\treturn get_theme_mod( 'sgs_shop_ab', 1 ) . get_theme_mod( 'sgs_shop_a' ) . get_theme_mod( 'sgs_shop_kept', 2 );\n}\n", encoding='utf-8')
        (inc / 'shop-block-settings.php').write_text("<?php\nreturn get_theme_mod( 'sgs_shop_a', 1 );\n", encoding='utf-8')
        checks = []
        checks.append(('check finds both literal reads and not the exempt file or the other id', len(scan(inc, ids)) == 2))
        fix(inc, ids)
        out = (inc / 'shop-x.php').read_text(encoding='utf-8')
        checks.append(('fix rewrites the longer id whole and the shorter one', "shop_block_setting( 'sgs_shop_ab', 1 )" in out and "shop_block_setting( 'sgs_shop_a' )" in out))
        checks.append(('fix leaves an id that is not block-read', "get_theme_mod( 'sgs_shop_kept', 2 )" in out))
        checks.append(('fix adds the require once, after the guard', out.count(REQUIRE) == 1 and out.index(REQUIRE) > out.index('exit;')))
        checks.append(('check is clean after the fix', scan(inc, ids) == []))
        fix(inc, ids)
        checks.append(('a second fix changes nothing', (inc / 'shop-x.php').read_text(encoding='utf-8') == out))
        (inc / 'shop-y.php').write_text("<?php\n// sgs_shop_\nfunction g( $id ) { return get_theme_mod( $id, '' ); }\n", encoding='utf-8')
        checks.append(('a variable-id read is listed for a hand edit', variable_reads(inc) == [('shop-y.php', 3)]))
        for label, ok in checks:
            print(('ok   ' if ok else 'FAIL ') + label)
            failed += 0 if ok else 1
    return 1 if failed else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--fix', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    ids = block_read_ids(json.loads(TABLE.read_text(encoding='utf-8')))
    if args.fix:
        for line in fix(INC, ids) or ['nothing to rewrite']:
            print(line)
    rows = scan(INC, ids)
    for name, line, sid in rows:
        print(f'{name}:{line}: get_theme_mod( {sid!r} ) of a setting its owner block carries')
    for name, line in variable_reads(INC):
        print(f'{name}:{line}: variable-id get_theme_mod(): edit by hand if the ids it names include a block-read setting')
    if args.check or args.fix:
        return 1 if rows else 0
    return 0


if __name__ == '__main__':
    sys.exit(main())
