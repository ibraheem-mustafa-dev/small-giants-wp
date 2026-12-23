#!/usr/bin/env python3
"""check-line-centred.py - a box whose text is centred by a line height equal to its height must also centre with flex or grid.

A rule that centres by `line-height: <the box's height>` breaks the moment a saved line-height setting replaces it. Such a
selector (or its `--visible` form) has to declare `display: flex` or `grid` with `align-items: center` (or `place-items:
center`), which no line height moves.

    python scripts/check-line-centred.py --check [--root <repo>]
    python scripts/check-line-centred.py --self-test

UK English throughout.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

SHEETS = ('plugins/sgs-blocks/src/**/*.css', 'plugins/sgs-blocks/assets/**/*.css', 'theme/sgs-theme/assets/css/**/*.css')
RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')
HEIGHTS = ('height', 'block-size', 'min-height')


def findings(css: str) -> list[str]:
    """Selectors that centre by line height alone."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    rules: dict[str, list[dict[str, str]]] = {}
    for selector, body in RULE.findall(css):
        decls = {k.strip().lower(): v.strip() for k, v in (d.split(':', 1) for d in body.split(';') if ':' in d)}
        for one in re.split(r',(?![^()]*\))', selector):
            rules.setdefault(' '.join(one.split()), []).append(decls)
    out = []
    for selector, blocks in rules.items():
        lined = any(
            d.get('line-height') and re.search(r'px|em|var\(', d['line-height'])
            and any(d.get(h) == d['line-height'] for h in HEIGHTS)
            for d in blocks
        )
        if not lined:
            continue
        every = blocks + rules.get(selector + '--visible', [])
        boxed = any(re.match(r'(inline-)?(flex|grid)\b', d.get('display', '')) for d in every)
        centred = any(d.get('align-items') == 'center' or d.get('place-items', '').startswith('center') for d in every)
        if not (boxed and centred):
            out.append(selector)
    return out


def check(root: Path) -> list[str]:
    return [
        f'{path.relative_to(root).as_posix()}: {selector} centres its text by line height alone'
        for pattern in SHEETS
        for path in sorted(root.glob(pattern))
        for selector in findings(path.read_text(encoding='utf-8', errors='replace'))
    ]


def self_test() -> int:
    cases = [
        ('line height alone', '.a{height:18px;line-height:18px}', 1),
        ('a token size', '.a{height:var(--s, 18px);line-height:var(--s, 18px)}', 1),
        ('flex on the same rule', '.a{display:inline-flex;align-items:center;height:18px;line-height:18px}', 0),
        ('flex on the shown form', '.a{height:18px;line-height:18px}.a--visible{display:flex;align-items:center}', 0),
        ('flex with no centring', '.a{display:flex;height:18px;line-height:18px}', 1),
        ('a unitless line height', '.a{height:18px;line-height:1}', 0),
        ('different values', '.a{height:40px;line-height:20px}', 0),
    ]
    bad = 0
    for name, css, want in cases:
        ok = len(findings(css)) == want
        bad += 0 if ok else 1
        print(f"{'ok  ' if ok else 'FAIL'} {name}")
    print(f'{len(cases) - bad}/{len(cases)} passed')
    return 1 if bad else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    ap.add_argument('--root', default=str(Path(__file__).resolve().parents[3]))
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    found = check(Path(args.root))
    for line in found:
        print(line)
    print(f'{len(found)} finding(s)')
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
