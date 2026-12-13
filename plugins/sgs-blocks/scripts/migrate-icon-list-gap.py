#!/usr/bin/env python3
"""Move sgs/icon-list's stored `gap` string onto the shared per-device gap shape in source files (patterns and build trees).

WHAT THIS DOES
    wp:sgs/icon-list {"gap":"11px"}           ->  {"gap":{"desktop":"11px"}}      (a block comment in a pattern or template)
    "name": "sgs/icon-list", "attributes": {"gap": "11px"}   ->  {"gap": {"desktop": "11px"}}   (a build tree under sites/)

    sgs/icon-list's `gap` is the shared gap setting now (a per-device object, sgs/container's shape), and its separate `rowGap` is
    gone (a row gap is the first part of a "row column" pair). Saved content in a database is rewritten by the WP-CLI sweep
    `wp sgs icon-list-gap-migrate`; this script rewrites the files that hold the block's attributes in source.

    A `rowGap` on an icon list in a source file is reported as unrecognised and left (none exists today; fold it by hand with the
    sweep's rule: `<row> <gap>` as the device's pair).

    python migrate-icon-list-gap.py --survey | --fix [--apply] | --check | --self-test
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile

if sys.stdout.encoding is None or sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
TEXT_EXT = ('.php', '.html', '.json')
EXCLUDE_PREFIX = (
    'plugins/sgs-blocks/scripts/migrate-icon-list-gap.py',
    'plugins/sgs-blocks/scripts/migrate-theme-tier-scalars.py',
    'plugins/sgs-blocks/tests/fixtures/close-standard/',
    'plugins/sgs-blocks/tests/php/run-icon-list-gap',
    'plugins/sgs-blocks/scripts/data/setting-records/',
    'plugins/sgs-blocks/build/',
    'reports/',
    '.claude/reports/',
    '.claude/archive/',
    '.claude/plans/archive/',
    '.claude/backups/',
)
EXCLUDE_PARTS = ('/backups/', '/handoff/')

COMMENT = re.compile(r'<!--\s+wp:sgs/icon-list\s+(\{)')
TREE = re.compile(r'"name"\s*:\s*"sgs/icon-list"\s*,\s*"(?:attributes|attrs)"\s*:\s*(\{)')


def object_end(text, start):
    """Index just past the object that opens at text[start] ('{'), or -1."""
    depth = 0
    i = start
    in_string = False
    while i < len(text):
        ch = text[i]
        if in_string:
            if ch == '\\':
                i += 1
            elif ch == '"':
                in_string = False
        elif ch == '"':
            in_string = True
        elif ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return -1


def top_level_keys(obj):
    """[(key, value_start, value_end)] for the depth-1 keys of the object text."""
    out = []
    depth = 0
    i = 0
    n = len(obj)
    while i < n:
        ch = obj[i]
        if ch == '"':
            j = i + 1
            while j < n and obj[j] != '"':
                j += 2 if obj[j] == '\\' else 1
            if depth == 1:
                k = j + 1
                while k < n and obj[k] in ' \t\r\n':
                    k += 1
                if k < n and obj[k] == ':':
                    k += 1
                    while k < n and obj[k] in ' \t\r\n':
                        k += 1
                    key = obj[i + 1:j]
                    if obj[k] == '"':
                        e = k + 1
                        while e < n and obj[e] != '"':
                            e += 2 if obj[e] == '\\' else 1
                        out.append((key, k, e + 1))
                    elif obj[k] in '{[':
                        out.append((key, k, object_end(obj, k) if obj[k] == '{' else -2))
                    else:
                        e = k
                        while e < n and obj[e] not in ',}\n':
                            e += 1
                        out.append((key, k, e))
            i = j + 1
            continue
        if ch in '{[':
            depth += 1
        elif ch in '}]':
            depth -= 1
        i += 1
    return out


def fix_object(obj):
    """(new object text, status) where status is 'fixed', 'clean' or 'unrecognised'."""
    keys = {k: (s, e) for k, s, e in top_level_keys(obj)}
    if 'rowGap' in keys:
        return obj, 'unrecognised'
    if 'gap' not in keys:
        return obj, 'clean'
    s, e = keys['gap']
    value = obj[s:e]
    if not value.startswith('"'):
        return obj, 'clean'
    spaced = ' ' in obj[:s] and re.search(r'"gap"\s*:\s+"', obj) is not None
    inner = '{"desktop": %s}' % value if spaced else '{"desktop":%s}' % value
    return obj[:s] + inner + obj[e:], 'fixed'


def transform(text):
    """(new text, fixed count, unrecognised count)."""
    fixed = 0
    bad = 0
    for pattern in (COMMENT, TREE):
        pos = 0
        while True:
            m = pattern.search(text, pos)
            if not m:
                break
            start = m.start(1)
            end = object_end(text, start)
            if end < 0:
                break
            new, status = fix_object(text[start:end])
            if status == 'fixed':
                text = text[:start] + new + text[end:]
                fixed += 1
                end = start + len(new)
            elif status == 'unrecognised':
                bad += 1
            pos = end
    return text, fixed, bad


def tracked_files(root):
    out = subprocess.run(['git', '-C', root, 'ls-files', '-z'], capture_output=True, text=True).stdout
    for rel in out.split('\0'):
        if rel and rel.endswith(TEXT_EXT) and not rel.startswith(EXCLUDE_PREFIX) and not any(p in rel for p in EXCLUDE_PARTS):
            yield rel


def read(path):
    with open(path, encoding='utf-8', newline='') as handle:
        return handle.read()


def survey(root):
    found = {}
    for rel in tracked_files(root):
        try:
            text = read(os.path.join(root, rel))
        except (OSError, UnicodeDecodeError):
            continue
        if 'sgs/icon-list' not in text:
            continue
        _, fixed, bad = transform(text)
        if fixed or bad:
            found[rel] = (fixed, bad)
    return found


def self_test():
    new, f, b = transform('<!-- wp:sgs/icon-list {"gap":"8px","iconSize":"small"} /-->')
    assert new == '<!-- wp:sgs/icon-list {"gap":{"desktop":"8px"},"iconSize":"small"} /-->' and (f, b) == (1, 0), new
    assert transform(new) == (new, 0, 0), 'idempotent'
    tree = '{\n  "name": "sgs/icon-list",\n  "attributes": {\n    "markerType": "none",\n    "gap": "11px",\n    "items": [{"gap": "2px"}]\n  }\n}'
    new, f, b = transform(tree)
    assert '"gap": {"desktop": "11px"}' in new and '"items": [{"gap": "2px"}]' in new and f == 1, new
    json.loads(new)
    other = '<!-- wp:sgs/container {"gap":"40"} /-->'
    assert transform(other) == (other, 0, 0), 'another block is untouched'
    assert transform('<!-- wp:sgs/icon-list {"gap":"1px","rowGap":{"desktop":"2px"}} /-->')[2] == 1, 'a rowGap is reported'
    assert transform('<!-- wp:sgs/icon-list {"gap":{"desktop":"1px"}} /-->')[1:] == (0, 0), 'the new shape is clean'
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['git', 'init', '-q', tmp], check=True)
        with open(os.path.join(tmp, 'p.php'), 'w', encoding='utf-8', newline='') as handle:
            handle.write('<!-- wp:sgs/icon-list {"gap":"8px"} /-->')
        subprocess.run(['git', '-C', tmp, 'add', '-A'], check=True)
        assert list(survey(tmp)) == ['p.php']
    print('self-test ok')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--survey', action='store_true')
    parser.add_argument('--fix', action='store_true')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--self-test', action='store_true')
    parser.add_argument('--root', default=ROOT)
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return 0
    found = survey(args.root) if (args.survey or args.fix or args.check) else {}
    if args.survey:
        for rel, (fixed, bad) in sorted(found.items()):
            print('%s: %d to fix, %d unrecognised' % (rel, fixed, bad))
        print('%d file(s); %d unrecognised.' % (len(found), sum(b for _, b in found.values())))
        return 0
    if args.fix:
        for rel in found:
            path = os.path.join(args.root, rel)
            new, fixed, _ = transform(read(path))
            print(('rewrote ' if args.apply else 'would rewrite ') + rel + ' (%d)' % fixed)
            if args.apply and fixed:
                tmp = path + '.tmp'
                with open(tmp, 'w', encoding='utf-8', newline='') as handle:
                    handle.write(new)
                os.replace(tmp, path)
        return 0
    if args.check:
        for rel, (fixed, bad) in sorted(found.items()):
            print('OLD SHAPE %s: %d to fix, %d unrecognised' % (rel, fixed, bad))
        return 1 if found else 0
    parser.print_help()
    return 2


if __name__ == '__main__':
    sys.exit(main())
