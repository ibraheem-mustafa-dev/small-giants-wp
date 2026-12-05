#!/usr/bin/env python3
"""Shop-setting detector: which shop settings does the theme still register in the Customizer, who reads them, and which
block should own each one?

WHAT IT CHECKS (.claude/plans/2026-12-04-shop-settings-to-blocks.md, Task 1; method .claude/skills/migration-method/SKILL.md).
A shop setting is a Customizer setting whose id starts `sgs_shop_` or that sits in the `sgs_shop_filters` section. The
check has two rules, one id per finding:
    customizer-registration  the theme registers a shop setting in the Customizer (found by RUNNING the theme's own
                             customize_register callbacks against a recording stand-in, scripts/shop-settings/recorder.php)
    theme-mod-reader         PHP in the theme or a plugin reads a shop setting with get_theme_mod() (or the theme's two
                             wrappers of it), by literal id or by a variable in a file that names shop ids: the readers go
                             in the same release as the registrations (FP-14)
    owner-missing            a registered shop setting has no entry in owners.json (an unclassified setting)
It is red today by design: every shop setting is still in the Customizer. It goes green when Task 3 deletes the
registrations and the readers.

THE CENSUS (--survey / --json): per setting the id, control type, default, sanitiser, label; every reader (function,
the hook that runs it, what it does: CSS custom properties printed, body classes, script-data keys, render filters,
query hooks) and the stylesheet rules and scripts that read what it prints; the cloning step's writer
(scripts/computed-route/data/shop-options.json and the catalogue toggle); every tracked file naming the id; the proposed
owner block, attribute and control (owners.json: the decisions); and the saved value on each local mirror (read-only,
through each mirror's own WP-CLI in WSL; a mirror that does not answer is recorded and skipped).

Usage (from the repo root):
    python scripts/shop-settings/survey.py --survey            summary to stdout
    python scripts/shop-settings/survey.py --json PATH         also write the census as JSON
    python scripts/shop-settings/survey.py --report PATH       write the setting-to-owner table as Markdown
    python scripts/shop-settings/survey.py --no-mirrors        skip the WP-CLI reads
    python scripts/shop-settings/survey.py --check             exit 1 while any shop setting is registered or read
    python scripts/shop-settings/survey.py --self-test         each rule fails on a seeded registration and a seeded reader

No --fix: the move is Tasks 2 and 3 of the plan.
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import assets  # noqa: E402
import mirrors as mirror_reads  # noqa: E402
import phpscan  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
THEME = os.path.join(ROOT, 'theme', 'sgs-theme')
PLUGINS = os.path.join(ROOT, 'plugins')
OWNERS = os.path.join(HERE, 'owners.json')
SHOP_SECTION = 'sgs_shop_filters'
STATUSES = ('clear', 'anchored', 'none')

if sys.stdout.encoding is None or sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass


def is_shop(setting):
    return str(setting.get('id', '')).startswith('sgs_shop_') or setting.get('section') == SHOP_SECTION


def load_owners(path=OWNERS):
    with open(path, encoding='utf-8') as f:
        return json.load(f)['owners']


def scan_php(roots, rel_to):
    """The PHP files under the roots that name a shop id or register a Customizer setting (the only ones that matter)."""
    keep = []
    for root in roots:
        for pf in phpscan.php_files(root, rel_to, needles=('sgs_shop_', 'customize_register')):
            keep.append(pf)
    return keep


def findings(theme_dir, php_roots, rel_to, owners):
    """The check's findings: [{rule, id, where}]."""
    reg = phpscan.record_registrations(theme_dir)
    shop = [s for s in reg['settings'] if is_shop(s)]
    out = []
    for s in shop:
        out.append({'rule': 'customizer-registration', 'id': s['id'], 'where': '%s::%s' % (s.get('file'), s.get('function'))})
        if s['id'] not in owners:
            out.append({'rule': 'owner-missing', 'id': s['id'], 'where': 'scripts/shop-settings/owners.json'})
    for rel, fn, sid in phpscan.literal_reads(scan_php(php_roots, rel_to)):
        out.append({'rule': 'theme-mod-reader', 'id': sid, 'where': '%s::%s' % (rel, fn)})
    out.sort(key=lambda f: (f['rule'], f['id'], f['where']))
    return out, reg


def census(with_mirrors=True):
    owners = load_owners()
    files = scan_php([THEME, PLUGINS], ROOT)
    reg = phpscan.record_registrations(THEME)
    settings = [s for s in reg['settings'] if is_shop(s)]
    ids = [s['id'] for s in settings]
    readers = phpscan.find_readers(files, ids)
    css = assets.css_index(os.path.join(THEME, 'assets', 'css'))
    clone = assets.clone_options(ROOT)
    named = assets.mentions(ROOT)
    saved = mirror_reads.read_all() if with_mirrors else {}
    rows = []
    for s in settings:
        sid = s['id']
        props = sorted({p for r in readers[sid] for p in r['css_properties']})
        classes = sorted({c for r in readers[sid] for c in r['body_classes']})
        keys = sorted({k for r in readers[sid] for k in r['script_keys']})
        o = owners.get(sid)
        rows.append({
            'id': sid, 'control': s.get('control'), 'default': s.get('default'), 'sanitiser': s.get('sanitiser'),
            'label': s.get('label'), 'choices': s.get('choices'), 'input_attrs': s.get('input_attrs'),
            'registered_in': '%s::%s' % (s.get('file'), s.get('function')),
            'readers': readers[sid],
            'painted_by': {
                'css': {p: assets.painted_by_property(css, p) for p in props},
                'body_classes': {c: assets.painted_by_class(css, c) for c in classes},
                'scripts': assets.scripts_reading(os.path.join(THEME, 'assets', 'js'), keys, classes),
            },
            'clone': clone.get(sid) or {'written_by': None, 'evidence': None, 'why_not_written': 'not listed in shop-options.json'},
            'named_in': named.get(sid, {}),
            'owner': o,
            'saved': {m: (d['mods'].get(sid) if d.get('ok') and sid in d['mods'] else None) for m, d in saved.items()},
        })
    reads = phpscan.literal_reads(files)
    unregistered = sorted({sid for _, _, sid in reads if sid.startswith('sgs_')} - set(ids))
    extra_saved = {m: sorted(k for k in d['mods'] if k.startswith('sgs_shop_') and k not in ids) for m, d in saved.items() if d.get('ok')}
    found, _ = findings(THEME, [THEME, PLUGINS], ROOT, owners)
    return {
        'generated': 'scripts/shop-settings/survey.py',
        'theme_files_registering': reg['files'], 'recorder_errors': reg['errors'],
        'other_registrations': [s['id'] for s in reg['settings'] if not is_shop(s)],
        'count': len(rows), 'settings': rows,
        'owner_status_counts': {k: sum(1 for r in rows if (r['owner'] or {}).get('owner_status') == k) for k in STATUSES},
        'unregistered_reads': unregistered,
        'owner_entries_without_registration': sorted(set(owners) - set(ids)),
        'clone_options_not_registered': sorted(set(clone) - set(ids)),
        'mirrors': {m: ({'ok': True, 'theme': d['theme'], 'sgs_mods_not_registered': extra_saved[m], 'all_mods': sorted(d['mods'])} if d.get('ok') else d) for m, d in saved.items()},
        'findings': found,
    }


def say_summary(c):
    print('shop settings registered in the Customizer: %d' % c['count'])
    print('owner status: ' + ', '.join('%s %d' % (k, v) for k, v in c['owner_status_counts'].items()))
    print('findings: %d' % len(c['findings']))
    by_rule = {}
    for f in c['findings']:
        by_rule[f['rule']] = by_rule.get(f['rule'], 0) + 1
    for k, v in sorted(by_rule.items()):
        print('  %-24s %d' % (k, v))
    for k in ('unregistered_reads', 'owner_entries_without_registration', 'clone_options_not_registered'):
        print('%s: %s' % (k, c[k] or 'none'))
    for m, d in c['mirrors'].items():
        print('mirror %-16s %s' % (m, 'answered (theme %s)' % d['theme'] if d.get('ok') else 'DID NOT ANSWER: ' + str(d.get('error'))))
    if c['recorder_errors']:
        print('recorder errors: %s' % c['recorder_errors'])


def cell(v):
    return ('' if v is None else str(v)).replace('|', '/').replace('\n', ' ')


def report(c, path):
    rows = c['settings']
    lines = ['# Shop settings and the block that should own each', '',
             'Generated by `python scripts/shop-settings/survey.py --report`. Owners are proposals from `scripts/shop-settings/owners.json`; the census behind this table is `shop-census.json`.', '',
             '%d settings are registered in the Customizer. Owner status: %s.' % (c['count'], ', '.join('%s %d' % (k, v) for k, v in c['owner_status_counts'].items())), '']
    lines += ['| Setting | Type | Default | Readers | Element painted | Owner block | Attribute and control | Saved on mirrors |', '|---|---|---|---|---|---|---|---|']
    for r in rows:
        o = r['owner'] or {}
        rd = '; '.join('%s [%s]' % (x['function'], ', '.join(x['kind'])) for x in r['readers']) or 'none found'
        saved = ', '.join('%s: %s' % (m.replace('local-', ''), json.dumps(v, ensure_ascii=False)) for m, v in r['saved'].items() if v is not None) or 'unset everywhere'
        lines.append('| `%s` | %s | %s | %s | %s | %s | %s | %s |' % (
            r['id'], cell(r['control']), cell(json.dumps(r['default'], ensure_ascii=False)), cell(rd), cell(o.get('element')),
            cell(('%s (%s)' % (o.get('owner_block'), o.get('owner_status'))) if o.get('owner_block') else 'none (%s)' % o.get('owner_status')),
            cell(('`%s`: %s' % (o.get('attribute'), o.get('control'))) if o.get('attribute') else 'no attribute proposed'), cell(saved)))
    lines += ['', '## Settings with no clear owner block', '']
    for status, head in (('none', 'No block draws or contains the element'), ('anchored', 'The element is made by theme PHP or JavaScript; the owner is the block that contains it')):
        lines += ['### %s' % head, '']
        for r in rows:
            o = r['owner'] or {}
            if o.get('owner_status') == status:
                lines.append('- `%s`: %s%s' % (r['id'], o.get('element'), (' Found: ' + o['note']) if o.get('note') else ''))
        lines.append('')
    lines += ['## Mirrors', '']
    for m, d in c['mirrors'].items():
        lines.append('- `%s`: %s' % (m, ('answered; theme `%s`; shop mods saved that are not registered: %s' % (d['theme'], ', '.join(d['sgs_mods_not_registered']) or 'none')) if d.get('ok') else 'WP-CLI did not answer: ' + str(d.get('error'))))
    lines.append('')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--survey', action='store_true')
    ap.add_argument('--json', metavar='PATH')
    ap.add_argument('--report', metavar='PATH')
    ap.add_argument('--no-mirrors', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        from selftest import run
        return run()
    if a.check:
        found, _ = findings(THEME, [THEME, PLUGINS], ROOT, load_owners())
        for f in found:
            print('%-24s %-40s %s' % (f['rule'], f['id'], f['where']))
        print('shop-settings --check: %d finding(s)' % len(found))
        return 1 if found else 0
    c = census(with_mirrors=not a.no_mirrors)
    if a.json:
        text = json.dumps(c, indent=1, ensure_ascii=False, default=list)
        if a.json == '-':
            print(text)
        else:
            with open(a.json, 'w', encoding='utf-8', newline='\n') as f:
                f.write(text)
    if a.report:
        report(c, a.report)
    if a.survey or not (a.json or a.report):
        say_summary(c)
    return 0


if __name__ == '__main__':
    sys.exit(main())
