#!/usr/bin/env python3
"""Move sgs/counter's saved native font size and line height onto the number type group in source files (patterns, build trees, fixtures).

WHAT THIS DOES
    The counter's number has one set of type controls: the group numberFontSize (with numberFontSizeUnit) and numberLineHeight
    (with numberLineHeightUnit), edited by TypographyControls and printed by sgs_typography_css_rule(). The block no longer
    declares the native typography.fontSize and typography.lineHeight supports, so a size or line height saved under the block's
    `style.typography` (or a size slug in the `fontSize` attribute) is moved onto the group:

        style.typography.fontSize "clamp(38px, 4.6vw, 62px)"  ->  numberFontSize {"desktop": "clamp(38px, 4.6vw, 62px)"}
        style.typography.fontSize "62px" (or 62)              ->  numberFontSize {"desktop": 62}, numberFontSizeUnit "px"
        style.typography.fontSize "var:preset|font-size|large" ->  numberFontSize {"desktop": "large"}
        fontSize "large" (the size slug attribute)            ->  numberFontSize {"desktop": "large"}
        style.typography.lineHeight "1" (or 1)                ->  numberLineHeight {"desktop": 1}
        style.typography.lineHeight "22px"                    ->  numberLineHeight {"desktop": 22}, numberLineHeightUnit "px"

    A bare number is a pixel size. A value already set in the group wins: the native one is dropped. A value the group cannot hold
    (a keyword, a line height in a unit the group has no control for) is reported as unrecognised and left, for a person to decide.
    An emptied `style.typography` and `style` are removed. The table is includes/data/counter-number-type-map.json, the same file
    `wp sgs counter-number-type-migrate` reads to convert saved content in a database; this script rewrites the files that hold the
    block's attributes in source (a pattern's block comment, a build tree or fixture under sites/ or scripts/).

    python migrate-counter-number-type.py --survey | --fix [--apply] | --check | --self-test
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
TEXT_EXT = ('.php', '.html', '.json', '.mjs', '.js')
EXCLUDE_PREFIX = (
    'plugins/sgs-blocks/scripts/migrate-counter-number-type.py',
    'plugins/sgs-blocks/scripts/data/setting-records/',
    'plugins/sgs-blocks/scripts/migrate-media-system/mapping-frozen.json',
    'plugins/sgs-blocks/build/',
    'plugins/sgs-blocks/tests/php/CounterNumberTypographyTest.php',
    'plugins/sgs-blocks/tests/php/CounterNumberTypeFoldTest.php',
    'plugins/sgs-blocks/tests/php/run-counter-number-type-fold-standalone.php',
    'plugins/sgs-blocks/tests/php/run-counter-number-type-command-standalone.php',
    'reports/',
    '.claude/reports/',
    '.claude/archive/',
    '.claude/plans/archive/',
    '.claude/backups/',
)
EXCLUDE_PARTS = ('/backups/', '/handoff/')

COMMENT = re.compile(r'<!--\s+wp:sgs/counter\s+(\{)')
TREE = re.compile(r'"name"\s*:\s*"sgs/counter"\s*,\s*"(?:attributes|attrs)"\s*:\s*(\{)')

# The one table (includes/data/counter-number-type-map.json) is shared with the saved-content sweep,
# `wp sgs counter-number-type-migrate` (includes/class-sgs-counter-number-type-folder.php).
with open(os.path.join(ROOT, 'plugins', 'sgs-blocks', 'includes', 'data', 'counter-number-type-map.json'), encoding='utf-8') as _map_file:
    MAP = json.load(_map_file)
LENGTH = re.compile(MAP['length_pattern'], re.I)
PRESET_REF = re.compile(MAP['preset_ref_pattern'])
SLUG = re.compile(MAP['slug_pattern'])
FUNCTION = re.compile(MAP['function_pattern'], re.I)
PLAIN_LENGTH = re.compile(MAP['plain_length_pattern'])
SIZE_TO, SIZE_UNIT_TO = MAP['size_to'], MAP['size_unit_to']
LINE_TO, LINE_UNIT_TO = MAP['line_to'], MAP['line_unit_to']


def number_and_unit(raw):
    """(number, lowercase unit or '') for a number with an optional unit; None for anything else."""
    if isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        return (int(raw) if raw == int(raw) else raw), ''
    if not isinstance(raw, str):
        return None
    m = LENGTH.match(raw)
    if not m:
        return None
    number = float(m.group(1))
    return (int(number) if number == int(number) else number), m.group(2).lower()


def is_set(value):
    """Whether a group setting already holds a value (any device, or a plain scalar)."""
    if isinstance(value, dict):
        return any(v != '' and v is not None and v != {} and v != [] for v in value.values())
    if isinstance(value, list):
        return any(v != '' and v is not None and v != {} and v != [] for v in value)
    return value != '' and value is not None


def size_value(raw, allow_slug):
    """(desktop value, unit or None) for a saved size the group can hold; None for anything else."""
    num = number_and_unit(raw)
    if num is not None and num[0] >= 0:
        unit = MAP['bare_unit'] if num[1] == '' else num[1]
        if unit in MAP['size_units']:
            return num[0], unit
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    m = PRESET_REF.match(text)
    if m:
        return m.group(1), None
    if FUNCTION.match(text) or PLAIN_LENGTH.match(text):
        return text, None
    if allow_slug and SLUG.match(text):
        return text, None
    return None


def line_value(raw):
    """(number, unit or '') for a saved line height the group can hold; None for anything else."""
    num = number_and_unit(raw)
    if num is None or num[0] < 0:
        return None
    return num if (num[1] == '' or num[1] in MAP['line_units']) else None


def convert(attrs):
    """(new attribute dict, moved or dropped count, unrecognised count) for one counter's attribute object."""
    style = attrs.get('style') if isinstance(attrs.get('style'), dict) else {}
    typo = dict(style.get('typography')) if isinstance(style.get('typography'), dict) else {}
    has = {
        'style.typography.fontSize': 'fontSize' in typo,
        'fontSize': 'fontSize' in attrs,
        'style.typography.lineHeight': 'lineHeight' in typo,
    }
    if not any(has.values()):
        return attrs, 0, 0
    out = dict(attrs)
    style = dict(style)
    done = 0
    bad = 0
    size_set = is_set(attrs.get(SIZE_TO))
    for where in ('style.typography.fontSize', 'fontSize'):
        if not has[where]:
            continue
        value = attrs['fontSize'] if where == 'fontSize' else typo['fontSize']
        if value == '' or value is None:
            done += 1
        elif size_set:
            done += 1
        else:
            parsed = size_value(value, where == 'fontSize')
            if parsed is None:
                bad += 1
                continue
            out[SIZE_TO] = {'desktop': parsed[0]}
            if parsed[1] is not None:
                out[SIZE_UNIT_TO] = parsed[1]
            size_set = True
            done += 1
        if where == 'fontSize':
            del out['fontSize']
        else:
            del typo['fontSize']
    if has['style.typography.lineHeight']:
        value = typo['lineHeight']
        if value == '' or value is None or is_set(attrs.get(LINE_TO)):
            done += 1
            del typo['lineHeight']
        else:
            parsed = line_value(value)
            if parsed is None:
                bad += 1
            else:
                out[LINE_TO] = {'desktop': parsed[0]}
                if parsed[1] == '':
                    out.pop(LINE_UNIT_TO, None)
                else:
                    out[LINE_UNIT_TO] = parsed[1]
                done += 1
                del typo['lineHeight']
    if typo:
        style['typography'] = typo
    else:
        style.pop('typography', None)
    if style:
        out['style'] = style
    else:
        out.pop('style', None)
    return (out if done else attrs), done, bad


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


def render(text, start, end, attrs):
    """Print the attribute object in the layout of the text it replaces: compact, spaced, or indented under its line."""
    obj_text = text[start:end]
    if '\n' in obj_text:
        base = re.match(r'[ \t]*', text[text.rfind('\n', 0, start) + 1:]).group(0)
        first = re.search(r'\n([ \t]+)"', obj_text)
        unit = first.group(1)[len(base):] if first else '  '
        return json.dumps(attrs, ensure_ascii=False, indent=unit or '  ').replace('\n', '\n' + base)
    separators = (', ', ': ') if re.search(r'"\s*:\s+', obj_text) else (',', ':')
    return json.dumps(attrs, ensure_ascii=False, separators=separators)


def transform(text):
    """(new text, moved count, unrecognised count)."""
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
            try:
                attrs = json.loads(text[start:end])
            except ValueError:
                pos = end
                continue
            new_attrs, done, unrecognised = convert(attrs)
            bad += unrecognised
            if done:
                new_text = render(text, start, end, new_attrs)
                text = text[:start] + new_text + text[end:]
                fixed += done
                end = start + len(new_text)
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
        if 'sgs/counter' not in text:
            continue
        _, fixed, bad = transform(text)
        if fixed or bad:
            found[rel] = (fixed, bad)
    return found


def self_test():
    new, f, b = transform('<!-- wp:sgs/counter {"number":1962,"style":{"typography":{"fontSize":"clamp(38px, 4.6vw, 62px)","lineHeight":"1"}},"label":"Since"} /-->')
    assert new == '<!-- wp:sgs/counter {"number":1962,"label":"Since","numberFontSize":{"desktop":"clamp(38px, 4.6vw, 62px)"},"numberLineHeight":{"desktop":1}} /-->' and (f, b) == (2, 0), new
    assert transform(new) == (new, 0, 0), 'idempotent'
    new, f, b = transform('<!-- wp:sgs/counter {"style":{"typography":{"fontSize":"62px","lineHeight":"22px"},"spacing":{"padding":"1px"}}} /-->')
    assert '"style":{"spacing":{"padding":"1px"}}' in new, 'the other style keys stay: ' + new
    assert '"numberFontSize":{"desktop":62},"numberFontSizeUnit":"px","numberLineHeight":{"desktop":22},"numberLineHeightUnit":"px"' in new, new
    new, f, b = transform('<!-- wp:sgs/counter {"style":{"typography":{"fontSize":"var:preset|font-size|large","lineHeight":1.5}},"fontSize":"small"} /-->')
    assert '"numberFontSize":{"desktop":"large"}' in new and '"numberLineHeight":{"desktop":1.5}' in new and '"fontSize"' not in new and 'style' not in new, new
    assert (f, b) == (3, 0), (f, b)
    new, f, b = transform('<!-- wp:sgs/counter {"fontSize":"small"} /-->')
    assert new == '<!-- wp:sgs/counter {"numberFontSize":{"desktop":"small"}} /-->', 'a size slug moves'
    new, f, b = transform('<!-- wp:sgs/counter {"style":{"typography":{"fontSize":"14"}}} /-->')
    assert '"numberFontSize":{"desktop":14},"numberFontSizeUnit":"px"' in new, 'a bare number is pixels'
    keep = '<!-- wp:sgs/counter {"style":{"typography":{"fontSize":"large","lineHeight":"normal"}}} /-->'
    new, f, b = transform(keep)
    assert (new, f, b) == (keep, 0, 2), 'a keyword size and line height are reported and left'
    new, f, b = transform('<!-- wp:sgs/counter {"numberFontSize":{"desktop":50},"numberLineHeight":{"desktop":1.2},"style":{"typography":{"fontSize":"20px","lineHeight":"2"}}} /-->')
    assert new == '<!-- wp:sgs/counter {"numberFontSize":{"desktop":50},"numberLineHeight":{"desktop":1.2}} /-->' and (f, b) == (2, 0), 'the group wins: ' + new
    assert transform('<!-- wp:sgs/counter {"style":{"typography":{"fontSize":""}}} /-->')[0] == '<!-- wp:sgs/counter {} /-->', 'an empty value stored nothing'
    other = '<!-- wp:sgs/heading {"style":{"typography":{"fontSize":"20px"}}} /-->'
    assert transform(other) == (other, 0, 0), 'another block is untouched'
    tree = '{\n  "name": "sgs/counter",\n  "attributes": {\n    "number": 5,\n    "style": {"typography": {"fontSize": "62px"}}\n  }\n}'
    new, f, b = transform(tree)
    parsed = json.loads(new)
    assert parsed['attributes']['numberFontSize'] == {'desktop': 62} and 'style' not in parsed['attributes'], new
    assert f == 1 and transform(new)[1:] == (0, 0), 'idempotent on a tree'
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['git', 'init', '-q', tmp], check=True)
        with open(os.path.join(tmp, 'p.php'), 'w', encoding='utf-8', newline='') as handle:
            handle.write('<!-- wp:sgs/counter {"style":{"typography":{"fontSize":"62px"}}} /-->')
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
