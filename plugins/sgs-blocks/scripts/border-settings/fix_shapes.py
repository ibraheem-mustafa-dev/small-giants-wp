#!/usr/bin/env python3
"""Border-settings fixer: puts every block.json border attribute on the target shape (the survey.py block.json rules).

THE TARGET SHAPE (.claude/plans/2026-12-04-border-settings-responsive.md, "Target shape"):
    style, colour, colour Hover, gradient, hover gradient   type ["string","object"], no enum, default kept as it is
    a scalar width or radius                                type ["string","object"] (a saved string still accepted), default kept
    a colour with no Hover sibling                          gains {colour}Hover  {"type":["string","object"],"default":""}
    a gradient with no hover gradient                       gains {gradient minus "Gradient"}HoverGradient, same type and default

HOW IT RUNS. It reads each group the same way survey.py does (names.build_groups, names.shape_misses), so the two cannot
disagree about what a group is, then edits the block.json TEXT: only the attribute entries it changes are re-written
(multi-line entries stay multi-line, a one-line entry stays on one line, the file's tabs stay), so the compact
`_generated` lines the generators write are never touched. Attributes carrying `_generated` (button-kit, media-atoms,
carousel-dots) are skipped: change the generator and its source data, then re-run the generator. A group that holds any
generated attribute gets no new sibling from this script for the same reason.

    python scripts/border-settings/fix_shapes.py                 dry run: lists every change, writes nothing
    python scripts/border-settings/fix_shapes.py --write         applies them
    python scripts/border-settings/fix_shapes.py --json PATH     also writes {block: [attribute names added]}
    python scripts/border-settings/fix_shapes.py --self-test     proves the text edit on seeded block.json text

Only block.json files under src/blocks/*/ are edited. The editor-extension attributes (names.EXT_BLOCK) live in
extension JS and the extension roster, and the composite-border rule needs a decision per attribute: both are reported
here and left alone. Method: .claude/skills/migration-method/SKILL.md (step 3, the fixer).
"""
import argparse
import glob
import io
import json
import os
import sys

from names import (
    PLUGIN,
    TYPE_BOTH,
    attr_def,
    build_groups,
    classify_name,
    read,
)

BOTH = ['string', 'object']
TYPE_ROLES = ('style', 'colour', 'colourHover', 'gradient', 'hoverGradient')
BOX_ROLES = ('width', 'radius', 'radiusHover')


# ---------------------------------------------------------------------------------------------------------------
# Text editing: the entries of the top-level "attributes" object, by offset
# ---------------------------------------------------------------------------------------------------------------
def _skip_string(text, i):
    """Index just after the JSON string that starts at text[i] == '"'."""
    i += 1
    while text[i] != '"':
        i += 2 if text[i] == '\\' else 1
    return i + 1


def _skip_value(text, i):
    """Index just after the JSON value that starts at text[i]."""
    c = text[i]
    if c == '"':
        return _skip_string(text, i)
    if c in '{[':
        close = '}' if c == '{' else ']'
        depth = 0
        while True:
            ch = text[i]
            if ch == '"':
                i = _skip_string(text, i)
                continue
            if ch in '{[':
                depth += 1
            elif ch in '}]':
                depth -= 1
                if depth == 0:
                    return i + 1
            i += 1
    while text[i] not in ',}] \t\r\n':
        i += 1
    return i


def top_level_value_start(text, wanted):
    """Index of the value of top-level key `wanted` in the JSON object text, or -1."""
    i = text.index('{') + 1
    while True:
        while text[i] in ' \t\r\n,':
            i += 1
        if text[i] == '}':
            return -1
        start = i
        i = _skip_string(text, i)
        name = json.loads(text[start:i])
        while text[i] in ' \t\r\n:':
            i += 1
        if name == wanted:
            return i
        i = _skip_value(text, i)


def attribute_entries(text):
    """{name: (start, end)} of each `"name": value` in the top-level "attributes" object."""
    i = top_level_value_start(text, 'attributes')
    if i < 0:
        return {}
    entries, i = {}, i + 1
    while True:
        while text[i] in ' \t\r\n,':
            i += 1
        if text[i] == '}':
            return entries
        if text[i] != '"':
            raise ValueError('unexpected character %r in the attributes object' % text[i])
        start = i
        i = _skip_string(text, i)
        name = json.loads(text[start:i])
        while text[i] in ' \t\r\n:':
            i += 1
        end = _skip_value(text, i)
        entries[name] = (start, end)
        i = end


def line_indent(text, pos):
    """The whitespace that starts the line holding text[pos]."""
    s = text.rfind('\n', 0, pos) + 1
    j = s
    while text[j] in ' \t':
        j += 1
    return text[s:j]


def render_entry(name, value, indent, compact):
    """`"name": value` as the file would hold it: one line, or tab-indented lines at `indent`."""
    if compact:
        body = json.dumps(value, ensure_ascii=False, separators=(',', ':'))
        return '"%s": %s' % (name, body)
    body = json.dumps(value, indent='\t', ensure_ascii=False).replace('\n', '\n' + indent)
    return '"%s": %s' % (name, body)


def apply_edits(text, edits):
    """Edits are (start, end, replacement); applied from the end so offsets stay valid."""
    for start, end, new in sorted(edits, key=lambda e: e[0], reverse=True):
        text = text[:start] + new + text[end:]
    return text


# ---------------------------------------------------------------------------------------------------------------
# The plan for one block.json
# ---------------------------------------------------------------------------------------------------------------
def hover_gradient_name(gradient_name):
    base = gradient_name[:-len('Gradient')] if gradient_name.endswith('Gradient') else gradient_name
    return base + 'HoverGradient'


def plan_block(block, text):
    """([(start, end, replacement)], {'changed': [names], 'added': [names], 'skipped': [reasons]}) for one block.json."""
    meta = json.loads(text)
    raw = {k: v for k, v in meta.get('attributes', {}).items() if isinstance(v, dict)}
    groups, _ = build_groups(block, {k: attr_def(v) for k, v in raw.items()})
    entries = attribute_entries(text)
    edits, report = [], {'changed': [], 'added': [], 'skipped': []}
    inserts = {}  # after-attribute name -> [(new name, value)]

    def new_value():
        return {'type': list(BOTH), 'default': ''}

    for g in groups:
        generated = any(d.get('generated') for d in g['roles'].values())
        for role, d in g['roles'].items():
            name = d['name']
            if d.get('generated'):
                report['skipped'].append('%s (generated: %s)' % (name, d['generated']))
                continue
            value = raw[name]
            want = None
            if role in TYPE_ROLES:
                if d['types'] != TYPE_BOTH or 'enum' in value:
                    want = dict(value)
                    want.pop('enum', None)
            elif role in BOX_ROLES:
                if 'object' not in d['types']:
                    want = dict(value)
            if want is None:
                continue
            want['type'] = list(BOTH)
            if want != value or list(value.get('type', [])) != BOTH:
                start, end = entries[name]
                compact = '\n' not in text[start:end]
                edits.append((start, end, render_entry(name, want, line_indent(text, start), compact)))
                report['changed'].append(name)
        if generated:
            continue
        roles = g['roles']
        for have, hover_role, hover_name in (
            ('colour', 'colourHover', lambda n: n + 'Hover'),
            ('gradient', 'hoverGradient', hover_gradient_name),
        ):
            if have not in roles or hover_role in roles:
                continue
            after = roles[have]['name']
            new = hover_name(after)
            if new in raw:
                report['skipped'].append('%s: %s already exists but is not read as its hover' % (after, new))
                continue
            hit = classify_name(new)
            want_prefix = g['prefix']
            if hit is None or hit[1] != hover_role or hit[0] != want_prefix:
                report['skipped'].append('%s: %s would read as %s, not the %s of prefix %r' % (after, new, hit, hover_role, want_prefix))
                continue
            inserts.setdefault(after, []).append((new, new_value()))
    for after, news in inserts.items():
        start, end = entries[after]
        compact = '\n' not in text[start:end]
        indent = line_indent(text, start)
        # One insert per attribute is the rule (a colour or a gradient has one hover); several would be chained here.
        chunk = ''
        for new, value in news:
            chunk += ',\n' + indent + render_entry(new, value, indent, compact)
            report['added'].append(new)
        edits.append((end, end, chunk))
    return edits, report


def run(write, json_path):
    blocks_dir = os.path.join(PLUGIN, 'src', 'blocks')
    summary = {'changed': 0, 'added': 0, 'files': 0, 'skipped': []}
    added = {}
    for path in sorted(glob.glob(os.path.join(blocks_dir, '*', 'block.json'))):
        block = os.path.basename(os.path.dirname(path))
        text = read(path)
        edits, rep = plan_block(block, text)
        for s in rep['skipped']:
            summary['skipped'].append('%s: %s' % (block, s))
        if not edits:
            continue
        new = apply_edits(text, edits)
        json.loads(new)  # the result must still be JSON
        summary['files'] += 1
        summary['changed'] += len(rep['changed'])
        summary['added'] += len(rep['added'])
        if rep['added']:
            added[block] = rep['added']
        print('%s: changed %d, added %d%s' % (block, len(rep['changed']), len(rep['added']),
                                              (' (' + ', '.join(rep['added']) + ')') if rep['added'] else ''))
        if write:
            with io.open(path, 'w', encoding='utf-8', newline='') as fh:
                fh.write(new)
    print('%s: %d block.json files, %d attributes retyped, %d added' % (
        'WROTE' if write else 'DRY RUN', summary['files'], summary['changed'], summary['added']))
    for s in summary['skipped']:
        print('  skipped ' + s)
    if json_path:
        os.makedirs(os.path.dirname(os.path.abspath(json_path)), exist_ok=True)
        with io.open(json_path, 'w', encoding='utf-8', newline='\n') as fh:
            fh.write(json.dumps(added, indent=2, ensure_ascii=False) + '\n')
        print('wrote ' + json_path)
    return 0


# ---------------------------------------------------------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------------------------------------------------------
SEED = '''{
\t"name": "sgs/seed",
\t"attributes": {
\t\t"borderStyle": {
\t\t\t"type": "string",
\t\t\t"enum": [
\t\t\t\t"none",
\t\t\t\t"solid"
\t\t\t],
\t\t\t"default": "solid"
\t\t},
\t\t"borderColour": {
\t\t\t"type": "string",
\t\t\t"default": ""
\t\t},
\t\t"borderColourGradient": {"type":"string","default":""},
\t\t"borderWidth": {
\t\t\t"type": "string",
\t\t\t"default": ""
\t\t},
\t\t"thumbBorderColour": {
\t\t\t"type": "string"
\t\t},
\t\t"cardBorderColour": {"type":"string","_generated":"button-kit"},
\t\t"borderRadius": {
\t\t\t"type": "object",
\t\t\t"default": {}
\t\t}
\t},
\t"supports": {"x": {"borderColour": "borderColour"}}
}
'''


def self_test():
    failures = []

    def ck(label, ok):
        print('%s  %s' % ('ok  ' if ok else 'FAIL', label))
        if not ok:
            failures.append(label)

    edits, rep = plan_block('seed', SEED)
    new = apply_edits(SEED, edits)
    meta = json.loads(new)
    a = meta['attributes']
    ck('style: type becomes string+object, enum removed, default kept',
       a['borderStyle'] == {'type': ['string', 'object'], 'default': 'solid'})
    ck('colour: retyped and a Hover sibling follows it', a['borderColour']['type'] == BOTH and a['borderColourHover'] == {'type': BOTH, 'default': ''})
    ck('gradient: a one-line entry stays one line and gains borderColourHoverGradient',
       '"borderColourGradient": {"type":["string","object"],"default":""},\n\t\t"borderColourHoverGradient": {"type":["string","object"],"default":""}' in new)
    ck('scalar width takes the object shape and keeps its default', a['borderWidth'] == {'type': BOTH, 'default': ''})
    ck('a colour with no default gains a Hover with default ""', a['thumbBorderColourHover'] == {'type': BOTH, 'default': ''})
    ck('a radius already an object is not touched', a['borderRadius'] == {'type': 'object', 'default': {}})
    ck('a generated attribute is skipped, and its group gets no sibling from here', a['cardBorderColour'] == {'type': 'string', '_generated': 'button-kit'} and 'cardBorderColourHover' not in a)
    ck('the rest of the file is untouched', new.endswith('\t"supports": {"x": {"borderColour": "borderColour"}}\n}\n') and new.startswith('{\n\t"name": "sgs/seed"'))
    again, rep2 = plan_block('seed', new)
    ck('a second run finds nothing to change (idempotent)', not again and not rep2['changed'] and not rep2['added'])
    ck('the report names what it did', sorted(rep['added']) == ['borderColourHover', 'borderColourHoverGradient', 'thumbBorderColourHover'])
    return 1 if failures else 0


def main():
    ap = argparse.ArgumentParser(description='Border-settings fixer: block.json border attributes to the target shape.')
    ap.add_argument('--write', action='store_true', help='apply the changes (default: dry run)')
    ap.add_argument('--dry-run', action='store_true', help='list the changes, write nothing (the default)')
    ap.add_argument('--json', metavar='PATH', help='write {block: [attribute names added]} to PATH')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    return run(a.write and not a.dry_run, a.json)


if __name__ == '__main__':
    sys.exit(main())
