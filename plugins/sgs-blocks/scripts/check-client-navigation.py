#!/usr/bin/env python3
"""Every SGS block states whether it is safe to swap in when a product list changes in place.

WooCommerce changes a product list's products without a page load only while every block inside the list declares
`supports.interactivity` as `true` or `{ "clientNavigation": true }`. A block that declares neither switches instant
filtering off for the whole page, and nothing else says so until a shopper presses a filter.

A block states one of:
    "interactivity": true
    "interactivity": { "clientNavigation": true }
    "interactivity": { "clientNavigation": false, "why": "<why a swapped-in copy would not work>" }

State true only for a block that works when its markup arrives after the page has loaded: no script of its own, or a
script proven in a swapped-in list.

    --survey            every block and what it states
    --check             exit 1 for a block that states nothing, states `false` with no reason, or states something else
    --fix [--apply]     write `true` on the blocks with no script of their own that state nothing (a block with a script
                        needs a person's answer, and is named)
    --self-test         prove the check and the fix on planted blocks
"""
import argparse
import difflib
import json
import os
import re
import sys
import tempfile
from pathlib import Path

BLOCKS = Path(__file__).resolve().parent.parent / 'src' / 'blocks'
SCRIPT_KEYS = ('viewScript', 'viewScriptModule', 'script')
REFUSED = ('missing', 'no reason', 'unreadable')


def state_of(meta):
    """'yes', 'no', 'no reason', 'missing' or 'unreadable' for one parsed block.json."""
    stated = meta.get('supports', {}).get('interactivity')
    if stated is None:
        return 'missing'
    if stated is True:
        return 'yes'
    if not isinstance(stated, dict) or not isinstance(stated.get('clientNavigation'), bool):
        return 'unreadable'
    if stated['clientNavigation']:
        return 'yes'
    why = stated.get('why')
    return 'no' if isinstance(why, str) and why.strip() else 'no reason'


def survey(root):
    rows = []
    for path in sorted(root.rglob('block.json')):
        meta = json.loads(path.read_text(encoding='utf-8'))
        rows.append({
            'path': path,
            'name': meta.get('name', path.parent.name),
            'state': state_of(meta),
            'script': any(key in meta for key in SCRIPT_KEYS),
        })
    return rows


def with_statement(text, value):
    """block.json text with `interactivity` written first inside its top-level `supports`, in the file's own indent."""
    newline = '\r\n' if '\r\n' in text else '\n'
    unit = re.search(r'^([ \t]+)"name"\s*:', text, re.M).group(1)
    written = json.dumps(value, ensure_ascii=False)
    written = '{ ' + written[1:-1] + ' }' if written.startswith('{') else written
    line = f'{unit * 2}"interactivity": {written}'
    opened = re.search(rf'^{unit}"supports"\s*:\s*\{{', text, re.M)
    if not opened:
        end = text.rstrip().rfind('}')
        head = text[:end].rstrip()
        return f'{head},{newline}{unit}"supports": {{{newline}{line}{newline}{unit}}}{newline}{text[end:]}'
    rest = text[opened.end():]
    if rest.lstrip().startswith('}'):
        return f'{text[:opened.end()]}{newline}{line}{newline}{unit}{rest.lstrip()}'
    return f'{text[:opened.end()]}{newline}{line},{rest}'


def write(path, text):
    temp = path.with_suffix('.json.tmp')
    temp.write_bytes(text.encode('utf-8'))
    os.replace(temp, path)


def fix(root, apply):
    left = []
    for row in survey(root):
        if row['state'] != 'missing':
            continue
        if row['script']:
            left.append(row['name'])
            continue
        before = row['path'].read_bytes().decode('utf-8')
        after = with_statement(before, {'clientNavigation': True})
        if apply:
            write(row['path'], after)
        else:
            sys.stdout.writelines(difflib.unified_diff(before.splitlines(True), after.splitlines(True), row['name'], row['name']))
    if left:
        print(f'{len(left)} block(s) with a script of their own need a person\'s answer: {", ".join(left)}')
    return 0


def check(root):
    rows = survey(root)
    if not rows:
        print(f'check-client-navigation: no block.json under {root}', file=sys.stderr)
        return 1
    bad = [row for row in rows if row['state'] in REFUSED]
    for row in bad:
        print(f'{row["name"]}: {row["state"]} - supports.interactivity must say whether the block is safe to swap in when a product list changes in place')
    print(f'check-client-navigation: {len(rows)} blocks, {len(bad)} refused')
    return 1 if bad else 0


def self_test():
    plain = '{\n\t"name": "sgs/a",\n\t"supports": {\n\t\t"html": false\n\t}\n}\n'
    cases = {
        'missing': plain,
        'yes': '{"name": "sgs/b", "supports": {"interactivity": true}}',
        'no': '{"name": "sgs/c", "supports": {"interactivity": {"clientNavigation": false, "why": "wired once"}}}',
        'no reason': '{"name": "sgs/d", "supports": {"interactivity": {"clientNavigation": false, "why": " "}}}',
        'unreadable': '{"name": "sgs/e", "supports": {"interactivity": {"interactive": true}}}',
    }
    failures = [want for want, text in cases.items() if state_of(json.loads(text)) != want]
    shapes = [
        plain,
        '{\r\n  "name": "sgs/f",\r\n  "supports": {}\r\n}\r\n',
        '{\n    "name": "sgs/g",\n    "attributes": {\n        "supports": { "type": "object" }\n    }\n}\n',
    ]
    for text in shapes:
        meta, out = json.loads(text), with_statement(text, {'clientNavigation': True})
        meta.setdefault('supports', {})['interactivity'] = {'clientNavigation': True}
        if json.loads(out) != meta or ('\r\n' in text) != ('\r\n' in out):
            failures.append(f'fix of {text!r}')
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        for name, extra in (('plain', {}), ('scripted', {'viewScriptModule': 'file:./view.js'})):
            (root / name).mkdir()
            write(root / name / 'block.json', json.dumps({'name': f'sgs/{name}', **extra, 'supports': {}}, indent='\t'))
        if check(root) != 1:
            failures.append('check passes a block that states nothing')
        fix(root, True)
        if [row['state'] for row in survey(root)] != ['yes', 'missing']:
            failures.append('fix must answer the scriptless block only')
    print('self-test FAILED: ' + '; '.join(failures) if failures else 'self-test passed')
    return 1 if failures else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group(required=True)
    for flag in ('--survey', '--check', '--fix', '--self-test'):
        mode.add_argument(flag, action='store_true')
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        return self_test()
    if args.survey:
        rows = survey(BLOCKS)
        for row in rows:
            print(f'{row["state"]:10} {"script" if row["script"] else "      "} {row["name"]}')
        return 0
    return fix(BLOCKS, args.apply) if args.fix else check(BLOCKS)


if __name__ == '__main__':
    sys.exit(main())
