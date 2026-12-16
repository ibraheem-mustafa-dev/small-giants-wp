#!/usr/bin/env python3
"""Move sgs/mega-panel's stored drawer type settings onto the shared typography group shape in source files (patterns and build trees).

WHAT THIS DOES
    The drawer's link and card type moved onto sgs_typography_css_rule() and TypographyControls (R258): each part has a
    group (drawerLinkNum, drawerLinkLabel, drawerLinkDesc, drawerCardTag, drawerCardTitle, drawerCardLink) whose size,
    line height and letter spacing are a number and a unit, and the old single-length strings are gone:

        drawerLinkNumSize "12px"            ->  drawerLinkNumFontSize 12, drawerLinkNumFontSizeUnit "px"
        drawerLinkNumWeight "600"           ->  drawerLinkNumFontWeight "600"
        drawerLinkLabelSize, drawerLinkDescSize, drawerCardTagSize, drawerCardTitleSize, drawerCardLinkSize
                                            ->  <group>FontSize and <group>FontSizeUnit
        drawerCardTagLetterSpacing "-0.02em" ->  drawerCardTagLetterSpacing -0.02, drawerCardTagLetterSpacingUnit "em"
        drawerCardTitleLineHeight "22.5px"   ->  drawerCardTitleLineHeight 22.5, drawerCardTitleLineHeightUnit "px"

    A bare number was a pixel length (sgs_css_length_value), so it takes the unit px. A value that is not a number with a
    unit (calc(), clamp(), var()) cannot be a number: it is reported as unrecognised and left, for a person to decide.
    The drawer's font family keys keep their names. The table of renames is includes/data/mega-panel-drawer-type-map.json, the
    same file `wp sgs mega-panel-drawer-type-migrate` reads to convert saved content in a database (posts, template parts,
    navigation); this script rewrites the files that hold the block's attributes in source (a pattern's block comment, a
    build tree under sites/ or scripts/).

    python migrate-mega-panel-drawer-type.py --survey | --fix [--apply] | --check | --self-test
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
    'plugins/sgs-blocks/scripts/migrate-mega-panel-drawer-type.py',
    'plugins/sgs-blocks/scripts/data/setting-records/',
    'plugins/sgs-blocks/scripts/migrate-media-system/mapping-frozen.json',
    'plugins/sgs-blocks/build/',
    'reports/',
    '.claude/reports/',
    '.claude/archive/',
    '.claude/plans/archive/',
    '.claude/backups/',
)
EXCLUDE_PARTS = ('/backups/', '/handoff/')

COMMENT = re.compile(r'<!--\s+wp:sgs/mega-panel\s+(\{)')
TREE = re.compile(r'"name"\s*:\s*"sgs/mega-panel"\s*,\s*"(?:attributes|attrs)"\s*:\s*(\{)')

# The one table (includes/data/mega-panel-drawer-type-map.json) is shared with the saved-content sweep,
# `wp sgs mega-panel-drawer-type-migrate` (includes/class-sgs-mega-panel-drawer-type-folder.php).
with open(os.path.join(ROOT, 'plugins', 'sgs-blocks', 'includes', 'data', 'mega-panel-drawer-type-map.json'), encoding='utf-8') as _map_file:
    _MAP = json.load(_map_file)
RENAMES = {old: (spec['to'], spec['kind']) for old, spec in _MAP['renames'].items()}
BARE_UNIT = _MAP['bare_unit']
LENGTH = re.compile(_MAP['length_pattern'], re.I)


def number_and_unit(raw):
    """(number, unit) for a number with an optional unit; None for anything else. A bare number is a pixel length."""
    if not isinstance(raw, str):
        return None
    m = LENGTH.match(raw)
    if not m:
        return None
    text, unit = m.group(1), (m.group(2) or BARE_UNIT).lower()
    number = float(text)
    return (int(number) if number == int(number) else number), unit


def convert(attrs):
    """(new attribute dict, converted count, unrecognised count) for one mega panel's attribute object."""
    out = {}
    done = 0
    bad = 0
    for key, value in attrs.items():
        if key not in RENAMES:
            out[key] = value
            continue
        new_key, kind = RENAMES[key]
        if value == '' or value is None:
            done += 1  # an empty value stored nothing: the undeclared key leaves with it
            continue
        if 'same' == kind:
            if new_key not in attrs:
                out[new_key] = value
            done += 1
            continue
        if new_key == key and isinstance(value, (int, float)) and not isinstance(value, bool):
            out[key] = value  # a number under its own key is the new shape already
            continue
        if new_key in attrs and new_key != key:
            bad += 1
            out[key] = value
            continue
        parsed = number_and_unit(value)
        if parsed is None:
            bad += 1
            out[key] = value
            continue
        out[new_key] = parsed[0]
        out[new_key + 'Unit'] = parsed[1]
        done += 1
    return out, done, bad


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
    """(new text, converted count, unrecognised count)."""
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
        if 'sgs/mega-panel' not in text:
            continue
        _, fixed, bad = transform(text)
        if fixed or bad:
            found[rel] = (fixed, bad)
    return found


def self_test():
    new, f, b = transform('<!-- wp:sgs/mega-panel {"drawerLinkNumSize":"12px","drawerLinkNumWeight":"600","style":"cards"} /-->')
    assert new == '<!-- wp:sgs/mega-panel {"drawerLinkNumFontSize":12,"drawerLinkNumFontSizeUnit":"px","drawerLinkNumFontWeight":"600","style":"cards"} /-->' and (f, b) == (2, 0), new
    assert transform(new) == (new, 0, 0), 'idempotent'
    new, f, b = transform('<!-- wp:sgs/mega-panel {"drawerCardTagLetterSpacing":"-0.02em","drawerCardTitleLineHeight":"22.5px","drawerCardLinkSize":"0.9rem"} /-->')
    assert '"drawerCardTagLetterSpacing":-0.02,"drawerCardTagLetterSpacingUnit":"em"' in new, new
    assert '"drawerCardTitleLineHeight":22.5,"drawerCardTitleLineHeightUnit":"px"' in new, new
    assert '"drawerCardLinkFontSize":0.9,"drawerCardLinkFontSizeUnit":"rem"' in new and f == 3, new
    new, f, b = transform('<!-- wp:sgs/mega-panel {"drawerLinkLabelSize":"14"} /-->')
    assert '"drawerLinkLabelFontSize":14,"drawerLinkLabelFontSizeUnit":"px"' in new, 'a bare number is pixels'
    new, f, b = transform('<!-- wp:sgs/mega-panel {"drawerLinkDescSize":"clamp(12px,1vw,14px)"} /-->')
    assert (f, b) == (0, 1) and 'clamp(12px,1vw,14px)' in new and 'drawerLinkDescSize' in new, 'a function value is reported and left'
    assert transform('<!-- wp:sgs/mega-panel {"drawerLinkNumSize":""} /-->')[0] == '<!-- wp:sgs/mega-panel {} /-->', 'an empty value stored nothing'
    other = '<!-- wp:sgs/container {"drawerLinkNumSize":"12px"} /-->'
    assert transform(other) == (other, 0, 0), 'another block is untouched'
    tree = '{\n  "name": "sgs/mega-panel",\n  "attributes": {\n    "style": "columns",\n    "drawerLinkNumSize": "12px",\n    "drawerCardTagPadding": {"top": "3px"}\n  }\n}'
    new, f, b = transform(tree)
    parsed = json.loads(new)
    assert parsed['attributes']['drawerLinkNumFontSize'] == 12 and parsed['attributes']['drawerLinkNumFontSizeUnit'] == 'px', new
    assert parsed['attributes']['drawerCardTagPadding'] == {'top': '3px'} and 'drawerLinkNumSize' not in parsed['attributes'], new
    assert f == 1 and transform(new)[1:] == (0, 0), 'idempotent on a tree'
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['git', 'init', '-q', tmp], check=True)
        with open(os.path.join(tmp, 'p.php'), 'w', encoding='utf-8', newline='') as handle:
            handle.write('<!-- wp:sgs/mega-panel {"drawerLinkNumSize":"12px"} /-->')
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
