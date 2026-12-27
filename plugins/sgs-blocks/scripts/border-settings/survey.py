#!/usr/bin/env python3
"""Border-settings detector: does every border setting group have the target shape?

WHAT IT CHECKS. A border group is the set of attributes one SgsBorderControl edits for one element, sharing a
prefix: {prefix}BorderWidth, {prefix}BorderStyle, {prefix}BorderColour, {prefix}BorderColourHover,
{prefix}BorderColourGradient, {prefix}BorderColourHoverGradient, {prefix}BorderRadius (prefix may be empty:
borderWidth). Groups are found by name (ROLES below, which also reads the irregular spellings in use) and by the
SgsBorderControl call sites (which attributes each passes); the two are reconciled and any disagreement is reported.

THE TARGET SHAPE, one rule id per line:
    width-shape             width takes the box / tier-object shape: type includes "object" (a scalar width misses)
    style-shape             style type is exactly ["string","object"]
    style-enum              style carries no enum (an enum cannot hold an object)
    colour-shape            colour type is exactly ["string","object"]
    colour-hover-missing    a colour has a Hover sibling attribute
    colour-hover-shape      the Hover colour type is exactly ["string","object"]
    gradient-shape          gradient type is exactly ["string","object"] (a string or a tier object)
    hover-gradient-missing  a gradient has a hover-gradient sibling
    hover-gradient-shape    the hover gradient type is exactly ["string","object"]
    radius-shape            radius (and its Hover) takes the per-corner tier object: type includes "object"
    composite-border        a {prefix}Border object / edge border is not the target shape: needs a decision (a reasoned
                            entry {block, attr, reason} under "composite_border" in border-settings/exceptions.json clears
                            it; an entry with no reason, or naming an attribute that is no longer a composite, fails)
    site-hover              a call site that edits a group with a Hover colour passes the hover (colourStates)
    site-style-options      a call site that edits a style passes styleOptions (the nine styles)
    render-not-assembler    a group painted by hand or by another helper, not sgs_border_element_decls
                            (a reasoned entry in border-settings/exceptions.json clears it)
    render-hover-unmapped   the assembler paints the colour but its colour map does not name the Hover attribute
BORDER UI THAT IS NOT SgsBorderControl (Bean, 4 December: every block's border panel looks and works the same).
Each is a finding per file and block, with the attributes it edits and how; --check fails while any of them exists:
    ui-a  a standalone <BorderStyleControl> outside the colour popover (the popover's own parts are INTERNAL_UI)
    ui-b  a native BorderBoxControl / BorderControl element, or native border support in a block.json
    ui-c  a block that holds border attributes, with no SgsBorderControl (or wrapper of it) in its folder, no call
          site editing one of its groups, and no shared kit (KIT_EDITORS: button kit, media panel, carousel
          package) that mounts one; the kits the block's generated attributes come from are named
    ui-d  a width, style or colour (or a custom *Border* control) edited by SelectControl, BoxControl,
          ToggleGroupControl, a colour picker or another D_TAGS control directly
    ui-radius  a radius edited by SgsLengthControl, ResponsiveBorderRadiusControl, RangeControl or another D_TAGS
          control instead of SgsBorderControl's radius row (Bean, 4 December: every border panel the same)
A wrapper component that mounts SgsBorderControl (PillBorderControl, ItemsPanel, BuiltinButtonPanelBody) is read
through its callers (their attribute props, or a literal prefix="...") to find the groups it edits.

Attributes that mention border or radius but fit no group are `unrecognised` and fail --check, unless they are in
EXCLUDED with a reason that is itself asserted (the corpus control).

Sources read: src/blocks/*/block.json (types, enums, defaults: the source of truth), the editor extension attributes
(src/blocks/extensions/**.js + includes/extension-attributes.generated.php), every .js file's <SgsBorderControl>
elements, and the PHP in each block's folder plus includes/ for how each group is painted (reusing the parsing of
scripts/migrate-border-element.py). The framework DB (read-only) is cross-checked for the block.json attribute
names; a mismatch is reported as a finding (FP-1).

Usage (from plugins/sgs-blocks):
    python scripts/border-settings/survey.py --survey              summary to stdout
    python scripts/border-settings/survey.py --json PATH           also write the census (PATH or - for stdout)
    python scripts/border-settings/survey.py --check               exit 1 while any group misses the target
    python scripts/border-settings/survey.py --self-test           each rule fails on a seeded wrong shape

Method: .claude/skills/migration-method/SKILL.md (step 2, the detector). No --fix: the migration is Task 4 of the plan.
"""
import argparse
import io
import json
import os
import sqlite3
import sys
from datetime import datetime, timezone
from names import (
    ALL_RULES,
    DB_PATH,
    EXCEPTIONS,
    EXCLUDED,
    EXT_BLOCK,
    MENTIONS,
    build_groups,
    is_regular,
    load_blocks,
    load_extension_attrs,
    read,
    exception_problems,
    one_part_apply,
    shape_misses,
)
from render import RenderIndex, render_misses, render_path
from calls import (
    UI_KINDS,
    call_site_misses,
    find_call_sites,
    js_elements,
    reconcile_call_site,
    resolve_wrappers,
    ui_exceptions_apply,
    ui_findings,
    wrapper_tags_of,
)
from selftest import self_test

if sys.stdout.encoding is None or sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass


# ---------------------------------------------------------------------------------------------------------------
# The census
# ---------------------------------------------------------------------------------------------------------------
def load_exceptions(path=None):
    path = path or EXCEPTIONS
    if not os.path.isfile(path):
        return {}
    return json.loads(read(path))


def db_names(block):
    try:
        con = sqlite3.connect('file:%s?mode=ro' % str(DB_PATH).replace('\\', '/'), uri=True)
        rows = con.execute("select attr_name from block_attributes where block_slug=? and source='sgs'", ('sgs/' + block,)).fetchall()
        con.close()
        return {r[0] for r in rows if MENTIONS.search(r[0])}
    except sqlite3.Error:
        return None


def census():
    blocks = load_blocks()
    ext = load_extension_attrs()
    all_groups, unrecognised, excluded_missing = [], [], []
    for (b, a), why in EXCLUDED.items():
        if a not in (ext if b == EXT_BLOCK else blocks.get(b, {}).get('attrs', {})):
            excluded_missing.append('%s.%s' % (b, a))
    for block, data in blocks.items():
        gs, unr = build_groups(block, data['attrs'])
        all_groups += [dict(g, source='block.json') for g in gs]
        unrecognised += ['%s.%s' % (block, n) for n in unr]
    gs, unr = build_groups(EXT_BLOCK, ext)
    all_groups += [dict(g, source='extension') for g in gs]
    unrecognised += ['%s.%s' % (EXT_BLOCK, n) for n in unr]

    # A prefix whose only attributes are state extras (itemBorderColourCurrent with no itemBorder... of its own)
    # is not a group: it is listed so the extra is not lost.
    orphans = [g for g in all_groups if not g['roles'] and not g['composites']]
    all_groups = [g for g in all_groups if g['roles'] or g['composites']]
    elements = js_elements()
    wrappers = wrapper_tags_of()
    sites = [reconcile_call_site(s, blocks, ext) for s in find_call_sites(blocks, ext, elements)]
    sites = resolve_wrappers(sites, blocks, ext, wrappers, elements)
    ui, ui_problems = ui_exceptions_apply(ui_findings(blocks, ext, sites, wrappers, elements), load_exceptions())
    by_group = {}
    for s in sites:
        for g in s['groups']:
            by_group.setdefault((g['block'], g['prefix']), []).append(s)

    exceptions = load_exceptions()
    index = RenderIndex()
    for g in all_groups:
        g['call_sites'] = [{k: s[k] for k in ('file', 'line', 'passes_hover', 'passes_style', 'passes_style_options')}
                           for s in by_group.get((g['block'], g['prefix']), [])]
        g['render'] = render_path(g, index)
        g['misses'] = shape_misses(g, exceptions) + call_site_misses(g, g['call_sites']) + render_misses(g, g['render'], exceptions)
        g['shape_on_target'] = not shape_misses(g, exceptions)
        g['on_target'] = not g['misses']
        g['has_hover_sibling'] = 'colourHover' in g['roles']
        attrs = {d['name'] for d in g['roles'].values()} | set(g['composites'])
        other = sorted({f['tag'] for f in ui if f['kind'] in ('a', 'b', 'd', 'radius') and attrs & set(f['attrs'])})
        gens = sorted({d['generated'] for d in g['roles'].values() if d.get('generated')})
        g['editor'] = {'sgs_border_control_sites': len(g['call_sites']), 'other_controls': other, 'generated_by': gens}
        g['irregular_names'] = sorted([d['name'] for d in g['roles'].values() if not is_regular(d['name'])]
                                      + g['extras'] + g['composites'])

    ui, one_part_problems = one_part_apply(exceptions, all_groups, ui)
    for g in all_groups:
        g['on_target'] = not g['misses']

    db_findings = []
    for block, data in blocks.items():
        dn = db_names(block)
        if dn is None:
            db_findings.append('framework DB unreadable')
            break
        disk = {a for a in data['attrs'] if MENTIONS.search(a)}
        if dn != disk:
            db_findings.append('%s: only in block.json %s; only in DB %s' % (block, sorted(disk - dn), sorted(dn - disk)))
    return {
        'exception_problems': exception_problems(exceptions, all_groups) + ui_problems + one_part_problems,
        'blocks': blocks, 'groups': all_groups, 'sites': sites, 'unrecognised': sorted(unrecognised),
        'excluded_missing': excluded_missing, 'db_findings': db_findings, 'extension_attrs': len(ext), 'ui': ui,
        'extras_only': ['%s.%s (%s)' % (g['block'], g['prefix'], ', '.join(g['extras'])) for g in orphans],
    }


def rule_counts(groups):
    counts = {r: 0 for r in ALL_RULES}
    for g in groups:
        for m in g['misses']:
            counts[m['rule']] += 1
    return counts


def totals(c):
    groups = c['groups']
    return {
        'blocks_scanned': len(c['blocks']),
        'blocks_with_groups': len({g['block'] for g in groups if g['block'] != EXT_BLOCK}),
        'groups': len(groups),
        'groups_shape_on_target': sum(1 for g in groups if g['shape_on_target']),
        'groups_fully_on_target': sum(1 for g in groups if g['on_target']),
        'groups_with_hover_sibling': sum(1 for g in groups if g['has_hover_sibling']),
        'groups_with_colour': sum(1 for g in groups if 'colour' in g['roles']),
        'misses_by_rule': rule_counts(groups),
        'groups_by_render_kind': {k: sum(1 for g in groups if g['render']['kind'] == k)
                                  for k in sorted({g['render']['kind'] for g in groups})},
        'call_sites': len(c['sites']),
        'call_sites_no_group': sum(1 for s in c['sites'] if not s['groups']),
        'call_sites_several_groups': sum(1 for s in c['sites'] if len(s['groups']) > 1),
        'call_sites_disagreeing': sum(1 for s in c['sites'] if s['disagreements']),
        'unrecognised': len(c['unrecognised']),
        'ui_findings_by_kind': {k: sum(1 for f in c['ui'] if f['kind'] == k) for k in UI_KINDS},
        'ui_files_by_kind': {k: len({f['file'] for f in c['ui'] if f['kind'] == k}) for k in UI_KINDS},
        'native_border_blocks': sorted(b for b, d in c['blocks'].items() if d['native']),
    }


def jsonable(o):
    if isinstance(o, frozenset):
        return sorted(o)
    raise TypeError(type(o))


def survey(json_path):
    c = census()
    t = totals(c)
    print('Border-settings census')
    print('blocks scanned %d (with a group: %d)   groups %d   shape on target %d   fully on target %d'
          % (t['blocks_scanned'], t['blocks_with_groups'], t['groups'], t['groups_shape_on_target'], t['groups_fully_on_target']))
    print('groups with a colour %d, of which with a Hover sibling %d' % (t['groups_with_colour'], t['groups_with_hover_sibling']))
    print()
    print('Misses by rule (one per attribute or group):')
    for rule, n in t['misses_by_rule'].items():
        print('%5d  %s' % (n, rule))
    print()
    print('Render path by group: %s' % t['groups_by_render_kind'])
    print('Call sites: %d   edit no group: %d   edit several groups: %d   disagree with the name rule: %d'
          % (t['call_sites'], t['call_sites_no_group'], t['call_sites_several_groups'], t['call_sites_disagreeing']))
    print('Border UI not built on SgsBorderControl (findings / files): ' + ', '.join(
        '%s %d/%d' % (k, t['ui_findings_by_kind'][k], t['ui_files_by_kind'][k]) for k in UI_KINDS))
    print('  a standalone BorderStyleControl, b native border control or support, c block with border attributes and no '
          'SgsBorderControl, d width/style/colour on another control, radius a radius on another control (all five fail --check)')
    print('Unrecognised border or radius attributes: %d' % t['unrecognised'])
    for u in c['unrecognised']:
        print('  ' + u)
    if c['excluded_missing']:
        print('EXCLUDED entries whose attribute no longer exists: ' + ', '.join(c['excluded_missing']))
    print('DB cross-check findings: %d' % len(c['db_findings']))
    for f in c['db_findings']:
        print('  ' + f)
    if json_path:
        doc = {'generated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
               'tool': 'plugins/sgs-blocks/scripts/border-settings/survey.py', 'totals': t,
               'groups': c['groups'], 'call_sites': c['sites'], 'unrecognised': c['unrecognised'],
               'db_findings': c['db_findings'], 'extras_only_prefixes': c['extras_only'], 'ui_findings': c['ui'], 'excluded': {'%s.%s' % k: v for k, v in EXCLUDED.items()}}
        text = json.dumps(doc, indent=2, ensure_ascii=False, default=jsonable) + '\n'
        if json_path == '-':
            sys.stdout.write(text)
        else:
            os.makedirs(os.path.dirname(os.path.abspath(json_path)), exist_ok=True)
            with io.open(json_path + '.tmp', 'w', encoding='utf-8', newline='\n') as fh:
                fh.write(text)
            os.replace(json_path + '.tmp', json_path)
            print('wrote ' + json_path)
    return c


def problems(c):
    """[str] one line per kind of thing that fails the check, from a census."""
    t = totals(c)
    out = ['%d  %s' % (n, rule) for rule, n in t['misses_by_rule'].items() if n]
    out += ['%d  ui-%s (%d files)' % (t['ui_findings_by_kind'][k], k, t['ui_files_by_kind'][k])
            for k in UI_KINDS if t['ui_findings_by_kind'][k]]
    out += ['unrecognised: ' + u for u in c['unrecognised']]
    out += ['exceptions.json: ' + e for e in c.get('exception_problems', [])]
    out += ['EXCLUDED attribute is gone (re-judge it): ' + e for e in c['excluded_missing']]
    return out


def check():
    c = census()
    t = totals(c)
    found = problems(c)
    for line in found:
        print('  ' + line)
    if found:
        print('CHECK FAILED: %d of %d groups miss the target shape (%d on target); %d border UI findings are not '
              'SgsBorderControl.' % (t['groups'] - t['groups_fully_on_target'], t['groups'], t['groups_fully_on_target'],
                                     sum(t['ui_findings_by_kind'][k] for k in UI_KINDS)))
        return 1
    print('CHECK OK: all %d groups are on the target shape and every border UI is SgsBorderControl.' % t['groups'])
    return 0


def main():
    ap = argparse.ArgumentParser(description='Border-settings detector: survey, check, self-test.')
    ap.add_argument('--survey', action='store_true')
    ap.add_argument('--json', metavar='PATH', help='write the census as JSON to PATH (- for stdout); implies --survey')
    ap.add_argument('--check', action='store_true', help='exit 1 while any group misses the target shape')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test(problems)
    if a.check:
        return check()
    if a.survey or a.json:
        survey(a.json)
        return 0
    ap.print_help()
    return 2


if __name__ == '__main__':
    sys.exit(main())
