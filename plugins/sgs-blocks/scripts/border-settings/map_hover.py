#!/usr/bin/env python3
"""Border settings: map a hover attribute into its block's supports.sgs.elements manifest by a text edit (no re-serialise).

The element whose attrMap holds the base attribute (the attribute without its Hover / HoverGradient suffix) gets
states.hover.attrMap[<same css property>] = <hover attribute>, so the framework DB reads the hover attribute's css_element
and css_property. An element that already has a states block without a hover entry is reported for a hand edit.

Usage (from plugins/sgs-blocks): python scripts/border-settings/map_hover.py [--write] block:attr [block:attr ...]
       python scripts/border-settings/map_hover.py --self-test
Without --write it only prints what it would do. Exit 1 when an attribute could not be mapped.
"""
import json
import os
import re
import sys

PLUGIN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def match_brace(text, i):
    depth, instr = 0, False
    j = i
    while True:
        c = text[j]
        if instr:
            if c == chr(92):
                j += 2
                continue
            if c == '"':
                instr = False
        elif c == '"':
            instr = True
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return j
        j += 1


def base_of(attr):
    if attr.endswith('HoverGradient'):
        return attr[:-len('HoverGradient')] + 'Gradient'
    return attr[:-len('Hover')]


def map_one(text, attr):
    """Return (new_text, status, detail). status is one of ok, already, no-base, hand-edit."""
    data = json.loads(text)
    els = data['supports']['sgs']['elements']
    base = base_of(attr)
    hit = None
    for k, el in els.items():
        for prop, name in el.get('attrMap', {}).items():
            if name == base:
                hit = (k, prop)
    if not hit:
        return text, 'no-base', base
    k, prop = hit
    el = els[k]
    if el.get('states', {}).get('hover', {}).get('attrMap', {}).get(prop) == attr:
        return text, 'already', k
    es = re.search(r'\n[ \t]+"elements": \{\n', text).end() - 2
    ee = match_brace(text, es)
    m = re.compile(r'\n([ \t]+)"%s": \{' % re.escape(k)).search(text, es, ee)
    ks = text.index('{', m.start())
    ke = match_brace(text, ks)
    seg = text[ks:ke + 1]
    ind = m.group(1)
    first = re.search(r'\n([ \t]+)"', seg)
    unit = first.group(1)[len(ind):] if first else ('\t' if ind.startswith('\t') else '  ')
    entry = '"%s": "%s"' % (prop, attr)
    hm = re.search(r'\n([ \t]+)"hover": \{\s*\n([ \t]+)"attrMap": \{\n', seg)
    if hm:
        ins = hm.end()
        e_ind = re.match(r'[ \t]+', seg[ins:]).group(0)
        seg2 = seg[:ins] + e_ind + entry + ',\n' + seg[ins:]
    else:
        am = re.search(r'\n%s%s"attrMap": \{' % (ind, re.escape(unit)), seg)
        if am is None:
            return text, 'hand-edit', k
        ae = match_brace(seg, am.end() - 1)
        if '"states"' in seg:
            return text, 'hand-edit', k
        u = unit
        block_txt = ('\n' + ind + u + '"states": {\n' + ind + u * 2 + '"hover": {\n' + ind + u * 3 + '"attrMap": {\n'
                     + ind + u * 4 + entry + '\n' + ind + u * 3 + '}\n' + ind + u * 2 + '}\n' + ind + u + '}')
        seg2 = seg[:ae + 1] + ',' + block_txt + seg[ae + 1:]
    new = text[:ks] + seg2 + text[ke + 1:]
    json.loads(new)
    return new, 'ok', '%s %s' % (k, prop)


def run(specs, write):
    by_block = {}
    for s in specs:
        b, a = s.split(':')
        by_block.setdefault(b, []).append(a)
    bad = 0
    for block, attrs in by_block.items():
        p = os.path.join(PLUGIN, 'src', 'blocks', block, 'block.json')
        raw = open(p, encoding='utf8', newline='').read()
        crlf = '\r\n' in raw
        text = raw.replace('\r\n', '\n')
        for attr in attrs:
            text, status, detail = map_one(text, attr)
            print(block, attr, status, detail)
            if status in ('no-base', 'hand-edit'):
                bad += 1
        if write:
            open(p, 'w', encoding='utf8', newline='').write(text.replace('\n', '\r\n') if crlf else text)
    return bad


def self_test():
    plain = ('{\n  "supports": {\n    "sgs": {\n      "elements": {\n        "card": {\n          "selector": ".c",\n'
             '          "attrMap": {\n            "border-color": "cardBorderColour"\n          }\n        }\n      }\n    }\n  }\n}\n')
    out, st, _ = map_one(plain, 'cardBorderColourHover')
    ok = st == 'ok' and json.loads(out)['supports']['sgs']['elements']['card']['states']['hover']['attrMap'] == {'border-color': 'cardBorderColourHover'}
    again = map_one(out, 'cardBorderColourHover')[1] == 'already'
    # a second hover attribute joins the existing hover map
    both = ('{\n  "supports": {\n    "sgs": {\n      "elements": {\n        "card": {\n          "attrMap": {\n'
            '            "border-color": "cardBorderColour",\n            "background-image": "cardBorderColourGradient"\n          },\n'
            '          "states": {\n            "hover": {\n              "attrMap": {\n                "border-color": "cardBorderColourHover"\n'
            '              }\n            }\n          }\n        }\n      }\n    }\n  }\n}\n')
    out2, st2, _ = map_one(both, 'cardBorderColourHoverGradient')
    joined = st2 == 'ok' and json.loads(out2)['supports']['sgs']['elements']['card']['states']['hover']['attrMap']['background-image'] == 'cardBorderColourHoverGradient'
    nobase = map_one(plain, 'ghostBorderColourHover')[1] == 'no-base'
    states_no_hover = plain.replace('"attrMap": {\n            "border-color": "cardBorderColour"\n          }',
                                    '"attrMap": {\n            "border-color": "cardBorderColour"\n          },\n          "states": {\n            "focus": {\n              "attrMap": {}\n            }\n          }')
    hand = map_one(states_no_hover, 'cardBorderColourHover')[1] == 'hand-edit'
    results = {'maps a hover attribute': ok, 'idempotent': again, 'joins an existing hover map': joined,
               'reports a missing base': nobase, 'reports states without hover': hand}
    for name, good in results.items():
        print(('ok   ' if good else 'FAIL ') + name)
    return 0 if all(results.values()) else 1


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print(__doc__)
        sys.exit(2)
    sys.exit(1 if run(args, '--write' in sys.argv) else 0)
