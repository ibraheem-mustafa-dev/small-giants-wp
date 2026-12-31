#!/usr/bin/env python3
"""Gate: no single length setting stores a bare number beside a `<name>Unit` attribute.

WHAT THIS CLOSES
    The framework's one length shape (Specs 32 and 35) is a length string per device, e.g.
    {"desktop":"240px","mobile":"80%"}: `SgsLengthControl` saves it through `ResponsiveOverride`, the editor
    preview reads it through `src/utils/css-length.js::cssLengthValue`, render.php prints it through
    `includes/helpers-css-safety.php::sgs_css_length_value`. A setting that stores a number beside a separate
    unit attribute needs its own bridge in edit.js (compose/split the control's string) and its own unit check
    in render.php, holds one unit for every device, and cannot hold a keyword (`none`, `auto`, `max-content`),
    so the cloning route reports the draft's keyword as "cannot be held".

WHAT IT FINDS
    pair     a block.json attribute `<name>Unit` beside `<name>` (or an extension's `<name>Unit` beside
             `<name>Desktop`), outside typography: font size, line height and letter spacing keep their unit
             partner under the TypographyControls standard (plugins/sgs-blocks/CLAUDE.md)
    orphan   a block.json `<name>Unit` outside typography with no `<name>` beside it: the unit of settings
             named otherwise (`attributionMarginUnit` for `attributionMarginTop`); --fix leaves it to a hand edit
    reader   a mention of a pair's unit name (found now, or removed by a migration listed in MIGRATED) in the
             code, tests, scripts, theme patterns or the cloning route: an edit.js bridge, a render.php read, a
             writer that still sets it, a stored pattern that still carries it
    allowed  a mention ALLOW names with its reason (another block's own attribute of the same name)
    runtime  a unit name built while the code runs, which the literal-name search cannot see: a JS/MJS/TS template
             literal ending in `Unit` built from a variable (`${attr}Unit`) or a `+ 'Unit'` concatenation, and PHP's
             `. 'Unit'`. A reader built this way outlives its pair unseen, so each site is either removed or listed in
             ALLOW_RUNTIME with the reason it reads only a name it has checked against the block's schema, or only a
             typography unit

    python check-length-unit-partners.py --survey [--json] [--block <slug>]
    python check-length-unit-partners.py --fix [--apply] --block <slug>   block.json only: <name> becomes
        {"type":"object","default":<old default as lengths>} and <name>Unit is deleted; edit.js, render.php
        and every reader are rewritten by hand (each block's bridge differs)
    python check-length-unit-partners.py --check [--block <slug>]          exit 1 while any pair or reader remains
    python check-length-unit-partners.py --self-test
"""
import argparse
import difflib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

if sys.stdout.encoding is None or sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass

PLUGIN = Path(__file__).resolve().parent.parent
REPO = PLUGIN.parent.parent
TYPOGRAPHY = re.compile(r'(FontSize|LineHeight|LetterSpacing)(Tablet|Mobile)?$', re.I)
TIERS = ('desktop', 'tablet', 'mobile')

# Where a reader can live, relative to the repo root.
SCAN = [
    'plugins/sgs-blocks/src',
    'plugins/sgs-blocks/includes',
    'plugins/sgs-blocks/scripts',
    'plugins/sgs-blocks/tests',
    'theme/sgs-theme',
    'scripts/computed-route',
    'sites',
]
# Under sites/, a client's dated run output (qa/), its draft intake recording (intake/) and its draft handoff (handoff/)
# record what a run saw or what the draft holds; they build nothing, so they are not readers.
SITES_SKIP = {'qa', 'intake', 'handoff'}
SKIP_DIRS = {'node_modules', 'build', 'vendor', 'cache', 'reports', '.git'}
SUFFIXES = {'.js', '.mjs', '.jsx', '.ts', '.tsx', '.php', '.py', '.json', '.md', '.html'}
SELF = {
    'plugins/sgs-blocks/scripts/check-length-unit-partners.py',
}

# Every unit attribute moved off a pair, by block (the census of 2026-10-26
# length-unit-partners-census.json, plus sgs/decorative-image's widthUnit moved the same day): a mention of one is a
# reader left behind, so its absence is asserted after its pair is gone.
MIGRATED = {
    'sgs/before-after': ['heightUnit', 'maxWidthUnit'],
    'sgs/button': ['customWidthUnit', 'minHeightUnit', 'minHeightTabletUnit', 'minHeightMobileUnit'],
    'sgs/container': ['minColumnWidthUnit'],
    'sgs/decorative-image': ['widthUnit'],
    'sgs/feature-grid': ['minItemWidthUnit'],
    'sgs/heading': ['customWidthUnit', 'maxWidthUnit'],
    'sgs/hero': ['splitMediaWidthUnit', 'splitMediaHeightUnit', 'splitMediaMaxWidthUnit', 'splitMediaMaxHeightUnit'],
    'sgs/media': ['maxWidthUnit', 'maxHeightUnit', 'heightUnit'],
    # The box-shape atom builds its prefixed names at runtime from these bases (sgs_media_element_stored_attr(),
    # mediaStoredAttrName()), so the bases themselves are retired too.
    'media-atom': ['HeightUnit', 'WidthUnit', 'MaxWidthUnit', 'MaxHeightUnit'],
    'sgs/modal': ['dialogWidthUnit'],
    'sgs/quote': ['attributionMarginUnit'],
    'sgs/responsive-logo': ['shrinkWidthUnit', 'maxWidthUnit', 'maxHeightUnit'],
    'sgs/separator': ['widthUnit', 'thicknessUnit'],
    'sgs/text': ['maxWidthUnit', 'customWidthUnit'],
    'extension': ['sgsHeightUnit'],
}

# A line naming a WordPress core block's own attribute (`"core/cover::minHeightUnit"` in a role map): core's
# attributes are not SGS settings.
ALLOW_LINE = re.compile(r'core/[a-z0-9-]+::[A-Za-z0-9]+Unit')

# (repo-relative path, unit name) -> (the reason the mention is not a reader of an SGS pair, the text each allowed line
# carries, or None when every line of the file is allowed). A line that carries none of the texts is still a reader, so
# a real reader added to an allowed file later fails the check.
ALLOW = {
    ('plugins/sgs-blocks/scripts/migrate-core-blocks/pairings/cover_pairing.py', 'minHeightUnit'):
        ("core/cover's own attribute: the whole module reads the core block and folds it into the SGS minHeight length",
         None),
    ('plugins/sgs-blocks/scripts/feature-parity-exceptions.json', 'minHeightUnit'):
        ("core/cover's own attribute, the key of sgs/hero's parity exception against core/cover", ('"minHeightUnit": {',)),
    ('plugins/sgs-blocks/scripts/behavioural-analyser/assign-canonical.py', 'widthUnit'):
        ("a synthetic sgs/plant fixture testing the role classifier's Unit-suffix rule, and its assertions",
         ('"sgs/plant", "widthUnit"', 'got.get("widthUnit")', "got.get('widthUnit')")),
    ('plugins/sgs-blocks/scripts/behavioural-analyser/assign-canonical.py', 'thicknessUnit'):
        ("a synthetic sgs/plant fixture testing the role classifier's Unit-suffix rule, and its assertions",
         ('"sgs/plant", "thicknessUnit"', 'got.get("thicknessUnit")', "got.get('thicknessUnit')")),
    ('plugins/sgs-blocks/scripts/inspector-scan/rules.json', 'maxWidthUnit'):
        ("rule 34's dated ratchet record: each lowering keeps the composition it enumerated that day",
         ('"advisoryReason": "RAISED 49 -> 50 (2026-11-03):',)),
    ('plugins/sgs-blocks/scripts/survey-length-control-scale.py', 'maxWidthUnit'):
        ("a synthetic sgs/x self-test source: the survey reads the setting out of a wrapped value expression",
         ('composeUnit( attributes.maxWidth, attributes.maxWidthUnit )',)),
    **{
        (path, unit): ("Spec 49's migration tool names the retired hero split-media unit partners only to delete them "
                       "from saved content (its mapping rows and their self-test fixtures); it reads no setting", None)
        for path in ('plugins/sgs-blocks/scripts/migrate-media-system/mapping.py',
                     'plugins/sgs-blocks/scripts/migrate-media-system/mapping-frozen.json',
                     'plugins/sgs-blocks/scripts/migrate-media-system/selftest.py')
        for unit in ('splitMediaWidthUnit', 'splitMediaHeightUnit', 'splitMediaMaxWidthUnit', 'splitMediaMaxHeightUnit')
    },
}


def allowed(rel, unit, line):
    """Whether ALLOW excuses this mention: its file and name are listed, and the line carries one of the entry's texts
    (or the entry allows the whole file)."""
    entry = ALLOW.get((rel, unit))
    return bool(entry) and (entry[1] is None or any(text in line for text in entry[1]))


# A unit name assembled at run time: `${name}Unit` in a template literal, `+ 'Unit'` in JS, `. 'Unit'` in PHP.
# Interpolation in each scanned language (JS `${x}Unit`, PHP "{$x}Unit", a Python f-string's {x}Unit), a `+`/`.` join
# or `concat()` with a quoted or backticked 'Unit', and a `%sUnit` format. A bare `{x}Unit` is prose (a comment naming
# the pattern), never code, so it is not matched.
RUNTIME_UNIT = re.compile(r"""\$\{[^}]*\}Unit(?![A-Za-z0-9_])|\{\$[^}]*\}Unit(?![A-Za-z0-9_])|\bf(['"])[^'"]*\{[^{}]*\}Unit(?![A-Za-z0-9_])|[+.]\s*['"`]Unit['"`]|concat\(\s*['"`]Unit['"`]|%sUnit(?![A-Za-z0-9_])""")
RUNTIME_SUFFIXES = {'.js', '.mjs', '.jsx', '.ts', '.tsx', '.php', '.py'}

# repo-relative path -> (the reason the runtime-built name is not a reader of a retired pair, the text each allowed line
# carries). A line without one of the texts is still flagged, so a new runtime-built name added to an allowed file later
# fails the check.
ALLOW_RUNTIME = {
    'scripts/computed-route/lib/calibrate-markers.mjs':
        ("the route looks `<attr>Unit` up in the block's own schema and reads it only when the schema declares it",
         ('schema[ `${ attr }Unit` ]', 'schema[ `${ row.attr_name }Unit` ]')),
    'scripts/computed-route/lib/setting-holds.mjs':
        ("the route reads what a saved node holds: `<setting>Unit` is there only where the block declares it (a typography unit), "
         "and a node without one compares its value as written",
         ('attributes?.[ `${ r.setting }Unit` ]',)),
    'scripts/computed-route/lib/skeleton-item-field-slots.mjs':
        ("the route writes `<setting>Unit` beside a font size it reads from the draft, and its `set` drops a name the block's "
         "schema does not declare (a typography unit)",
         ('set( `${ setting }Unit`, ',)),
    'scripts/computed-route/lib/fill-form-parts.mjs':
        ("the route writes the unit beside a line height or letter spacing only after `has` finds that typography setting in the "
         "block's own schema (a typography unit)",
         ('put( `${ prefix }${ attr }Unit`, ',)),
    'scripts/computed-route/lib/fill-resolve-element.mjs':
        ("the route puts an Automatic line height on `<setting>Unit`, the name lib/resolve.mjs found in the block's own schema, and "
         "clears it when a stated line height replaces it (a typography unit)",
         ('attr: `${ w.attr }Unit`, value: ', 'attributes[ `${ w.attr }Unit` ]')),
    'scripts/computed-route/lib/fill-part-pairing.mjs':
        ("the route compares the names of writes already made: a `<setting>Unit` write is judged with its value's write, and "
         "nothing is read from a block",
         ("o.attr + 'Unit' === w.attr",)),
    'scripts/computed-route/lib/resolve.mjs':
        ("the route looks `<attr>Unit` up in the block's own schema and reads it only when the schema declares it; "
         "for a line height it also asks the framework DB for the extension's `<attr>Unit` row, a typography unit "
         "(TypographyControls) read only where the DB declares it",
         ('schema[ `${ attr }Unit` ]', "all( block, `${ r.attr_name }Unit`, 'sgs-ext' )")),
    'scripts/computed-route/tests/resolve-size-keyword.test.mjs':
        ("the test asks the framework DB whether the block declares `<attr>Unit` before expecting a unit-bearing write",
         ('unit.get( r.block_slug, `${ r.attr_name }Unit` )',)),
    'plugins/sgs-blocks/includes/class-sgs-mega-panel-drawer-type-folder.php':
        ("the saved-content fold writes `<group>FontSizeUnit`, `<group>LineHeightUnit` and `<group>LetterSpacingUnit`, typography units the shared TypographyControls group declares",
         ("$out[ $to . 'Unit' ] = $parsed[1];",)),
    'plugins/sgs-blocks/tests/php/MegaPanelDrawerTypeFoldTest.php':
        ("the test checks that each typography unit the fold writes is declared by the block",
         ("$this->assertArrayHasKey( $spec['to'] . 'Unit'",)),
    'plugins/sgs-blocks/scripts/migrate-mega-panel-drawer-type.py':
        ("the migration writes `<group>FontSizeUnit`, `<group>LineHeightUnit` and `<group>LetterSpacingUnit`, typography units the shared TypographyControls group declares",
         ("out[new_key + 'Unit'] = parsed[1]",)),
    'plugins/sgs-blocks/scripts/build-tier-fixture-page.py':
        ("the fixture builder reads `<prop>Unit` only when the block's own declared attributes (blk['attrs']) carry it",
         ("if f'{prop}Unit' in blk['attrs']:", "f'numeric (sibling {prop}Unit attr supplies the CSS unit)'",
          "unit_attr = f'{prop}Unit'")),
    'scripts/computed-route/lib/fill-part-look.mjs':
        ("the part-look pairing returns `<attr>Unit` only when the block's own attribute names (buildLook's `names`) carry it",
         ('names.has( `${ attr }Unit` ) ? `${ attr }Unit` : null',)),
    'plugins/sgs-blocks/scripts/check-hardcoded-render-defaults.js':
        ("the gate looks `<attr>Unit` up in the block's own attributes and composes a default only when the block declares it",
         ('allAttrs[ `${ attrName }Unit` ]',)),
    'plugins/sgs-blocks/scripts/setting-record/instances.py':
        ("the setting check's test-value generator pairs `<attr>Unit` with a value only when the block's own schema declares it",
         ("unit = f'{attr}Unit' if f'{attr}Unit' in schema else None", "unit = f'{name}Unit' if f'{name}Unit' in schema else None")),
    'scripts/computed-route/lib/fill-part-css.mjs':
        ("the route reads what a saved node holds: `<setting>Unit` is there only where the block declares it (a typography unit), "
         "and a node without one compares its value as written",
         ('saves[ `${ n }Unit` ]',)),
    'scripts/computed-route/lib/part-look-fit.mjs':
        ("the line-height word is written on `<attr>Unit` only when the block's own attribute names (`names`) carry it (a typography unit)",
         ('const unit = `${ row.attr_name }Unit`;',)),
}


def runtime_allowed(rel, line):
    """Whether ALLOW_RUNTIME excuses this runtime-built unit name: its file is listed and the line carries one of its texts."""
    entry = ALLOW_RUNTIME.get(rel)
    return bool(entry) and any(text in line for text in entry[1])


def runtime_sites(repo):
    """[(path, line_no, text)] for each line of a scanned JS/MJS/TS/PHP file that builds a unit name at run time and
    ALLOW_RUNTIME does not excuse."""
    out = []
    if (Path(repo) / '.git').exists():
        res = subprocess.run(['git', '-C', str(repo), 'grep', '-n', '-I', '-P', '-e', RUNTIME_UNIT.pattern, '--', *SCAN],
                             capture_output=True)
        if res.returncode not in (0, 1):
            raise RuntimeError(res.stderr.decode('utf-8', 'replace'))
        rows = []
        for raw in res.stdout.decode('utf-8', 'replace').splitlines():
            rel, line_no, text = raw.split(':', 2)
            rows.append((rel, int(line_no), text))
    else:
        rows = [(p.relative_to(repo).as_posix(), i, line) for p in scan_files(repo)
                for i, line in enumerate(p.read_text(encoding='utf-8', errors='replace').splitlines(), 1)
                if RUNTIME_UNIT.search(line)]
    for rel, i, line in rows:
        parts = set(Path(rel).parts)
        skip = SITES_SKIP if rel.startswith('sites/') else SKIP_DIRS
        if Path(rel).suffix in RUNTIME_SUFFIXES and not skip & parts and rel not in SELF \
                and RUNTIME_UNIT.search(line) and not runtime_allowed(rel, line):
            out.append((rel, i, line.strip()[:160]))
    return out


def block_pairs(blocks_dir):
    """[(block, base, unit, base_def, unit_def)] from every block.json under blocks_dir."""
    out = []
    for f in sorted(Path(blocks_dir).glob('*/block.json')):
        data = json.loads(f.read_text(encoding='utf-8'))
        attrs = data.get('attributes', {})
        for name in attrs:
            # A yes/no switch whose name ends in "Unit" (a price "per unit") holds no unit.
            if not name.endswith('Unit') or attrs[name].get('type') == 'boolean':
                continue
            base = name[:-4]
            if TYPOGRAPHY.search(base):
                continue
            if base in attrs:
                out.append((data.get('name', f.parent.name), base, name, attrs[base], attrs[name]))
            else:
                out.append((data.get('name', f.parent.name), base + '*', name, None, attrs[name]))
    return out


def extension_pairs(generated_php):
    """[(extension, base, unit, None, None)]: a registered `<name>Unit` beside `<name>Desktop`."""
    path = Path(generated_php)
    if not path.exists():
        return []
    names = set(re.findall(r"'([A-Za-z0-9]+)'\s*=>\s*array\(", path.read_text(encoding='utf-8')))
    return [('extension', n[:-4], n, None, None) for n in sorted(names)
            if n.endswith('Unit') and not TYPOGRAPHY.search(n[:-4]) and n[:-4] + 'Desktop' in names]


def scan_files(repo):
    """Every file under SCAN that git tracks (run output and generated indexes are ignored), or, outside a git
    checkout (the self-test's tree), every file on disk."""
    if (Path(repo) / '.git').exists():
        listed = subprocess.run(['git', '-C', str(repo), 'ls-files', '-z', '--', *SCAN], capture_output=True, check=True).stdout
        for rel in listed.decode('utf-8').split(chr(0)):
            p = Path(repo) / rel
            if rel and p.suffix in SUFFIXES and not SKIP_DIRS & set(Path(rel).parts) and p.exists():
                yield p
        return
    for rel in SCAN:
        top = Path(repo) / rel
        if not top.exists():
            continue
        for dirpath, dirnames, filenames in os.walk(top):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for fn in filenames:
                p = Path(dirpath) / fn
                if p.suffix in SUFFIXES:
                    yield p


def candidate_lines(repo, units):
    """(path, line_no, text) for each line that may mention a unit name. In a git checkout `git grep` reads the
    tracked files under SCAN (fast enough for the fast gate tier); elsewhere (the self-test's tree) every file on
    disk is read."""
    if (Path(repo) / '.git').exists():
        alternation = '|'.join(sorted(map(re.escape, units)))
        res = subprocess.run(['git', '-C', str(repo), 'grep', '-n', '-I', '-w', '-E', '-e', alternation, '--', *SCAN],
                             capture_output=True)
        if res.returncode not in (0, 1):
            raise RuntimeError(res.stderr.decode('utf-8', 'replace'))
        for raw in res.stdout.decode('utf-8', 'replace').splitlines():
            rel, line_no, text = raw.split(':', 2)
            # A client's sources sit under sites/<client>/build/, so under sites/ only SITES_SKIP applies; elsewhere
            # SKIP_DIRS (the plugin's compiled build/, vendor/, caches and reports).
            parts = set(Path(rel).parts)
            skip = SITES_SKIP if rel.startswith('sites/') else SKIP_DIRS
            if Path(rel).suffix in SUFFIXES and not skip & parts:
                yield rel, int(line_no), text
        return
    for p in scan_files(repo):
        try:
            text = p.read_text(encoding='utf-8')
        except (UnicodeDecodeError, OSError):
            continue
        for i, line in enumerate(text.splitlines(), 1):
            yield p.relative_to(repo).as_posix(), i, line


def readers(repo, units):
    """{unit: [(path, line_no, text)]} for every word-bounded mention of each unit name."""
    if not units:
        return {}
    pattern = re.compile(r'(?<![A-Za-z0-9_])(' + '|'.join(sorted(map(re.escape, units))) + r')(?![A-Za-z0-9_])')
    out = {u: [] for u in units}
    for rel, i, line in candidate_lines(repo, units):
        if rel in SELF:
            continue
        # A block.json key line is the pair's own declaration (counted under pairs), not a reader.
        if rel.endswith('block.json') and re.match(r'\s*"[A-Za-z0-9]+Unit"\s*:', line):
            continue
        if ALLOW_LINE.search(line):
            continue
        for m in pattern.finditer(line):
            if not allowed(rel, m.group(1), line):
                out[m.group(1)].append((rel, i, line.strip()[:160]))
    return out


def survey(repo, block=None, migrated=None):
    plugin = Path(repo) / 'plugins' / 'sgs-blocks'
    pairs = block_pairs(plugin / 'src' / 'blocks') + extension_pairs(plugin / 'includes' / 'extension-attributes.generated.php')
    if block:
        pairs = [p for p in pairs if p[0] == block]
    units = {p[2] for p in pairs}
    for b, names in (MIGRATED if migrated is None else migrated).items():
        if not block or b == block:
            units.update(names)
    found = readers(repo, units)
    return {
        'pairs': [{'block': b, 'setting': base, 'unit': u} for b, base, u, _, _ in pairs],
        'readers': {u: [{'file': f, 'line': n, 'text': t} for f, n, t in rows] for u, rows in sorted(found.items()) if rows},
        'runtime': [{'file': f, 'line': n, 'text': t} for f, n, t in runtime_sites(repo)],
    }


def as_length(value, unit):
    """One stored number (or numeric string) as a length string in its unit; '' stays unset."""
    if value is None or value == '':
        return None
    s = str(value).strip()
    if re.fullmatch(r'-?\d+(\.\d+)?', s):
        return s + (unit or 'px')
    return s


def converted(base_def, unit_def):
    """The attribute definition in the shared shape: an object of length strings per device."""
    old = base_def.get('default')
    unit_default = unit_def.get('default', 'px')
    unit_at = (lambda t: unit_default.get(t, 'px')) if isinstance(unit_default, dict) else (lambda t: unit_default)
    if isinstance(old, dict):
        default = {t: as_length(v, unit_at(t)) for t, v in old.items() if as_length(v, unit_at(t)) is not None}
    else:
        v = as_length(old, unit_at('desktop'))
        default = {'desktop': v} if v is not None else {}
    out = {'type': 'object', 'default': default}
    for k, v in base_def.items():
        if k not in ('type', 'default', 'minimum', 'maximum', 'enum'):
            out[k] = v
    return out


def fix_text(raw, pairs_for_file):
    """block.json text with each pair converted; formatting kept (tab indent, trailing newline)."""
    data = json.loads(raw)
    attrs = data['attributes']
    rebuilt = {}
    for name, d in attrs.items():
        hit = next((p for p in pairs_for_file if p[2] == name), None)
        if hit:
            continue
        hit = next((p for p in pairs_for_file if p[1] == name), None)
        rebuilt[name] = converted(d, attrs[hit[2]]) if hit else d
    data['attributes'] = rebuilt
    return json.dumps(data, indent='\t', ensure_ascii=False) + ('\n' if raw.endswith('\n') else '')


def fix(repo, block, apply):
    blocks = Path(repo) / 'plugins' / 'sgs-blocks' / 'src' / 'blocks'
    changed = 0
    for f in sorted(blocks.glob('*/block.json')):
        raw = f.read_text(encoding='utf-8')
        name = json.loads(raw).get('name')
        if block and name != block:
            continue
        pairs = [p for p in block_pairs(blocks) if p[0] == name and p[3] is not None]
        if not pairs:
            continue
        new = fix_text(raw, pairs)
        if new == raw:
            continue
        changed += 1
        rel = f.relative_to(repo).as_posix()
        sys.stdout.writelines(difflib.unified_diff(raw.splitlines(True), new.splitlines(True), rel, rel))
        if apply:
            tmp = f.with_suffix('.json.tmp')
            with open(tmp, 'w', encoding='utf-8', newline='') as fh:
                fh.write(new)
            os.replace(tmp, f)
    print(f"{'applied' if apply else 'would change'}: {changed} block.json file(s); edit.js, render.php and the readers --survey lists are rewritten by hand")
    return 0


def report(result, as_json):
    if as_json:
        print(json.dumps(result, indent=2))
        return
    print(f"pairs: {len(result['pairs'])}")
    for p in result['pairs']:
        print(f"  {p['block']} {p['setting']} + {p['unit']}")
    total = sum(len(v) for v in result['readers'].values())
    print(f"readers: {total}")
    for u, rows in result['readers'].items():
        for r in rows:
            print(f"  {u}  {r['file']}:{r['line']}  {r['text']}")
    print(f"runtime-built unit names: {len(result['runtime'])}")
    for r in result['runtime']:
        print(f"  {r['file']}:{r['line']}  {r['text']}")


def check(result):
    n = len(result['pairs']) + sum(len(v) for v in result['readers'].values()) + len(result['runtime'])
    if n:
        report(result, False)
        print(f"FAIL: {n} pair(s), reader(s) and runtime-built unit name(s) remain; move each setting to the shared length shape, "
              f"and list a runtime-built name in ALLOW_RUNTIME only with the reason it is not a reader (see --help)")
        return 1
    print('OK: no single length setting stores a number beside a unit attribute')
    return 0


def self_test():
    tmp = Path(tempfile.mkdtemp(prefix='sgs-lup-'))
    try:
        blocks = tmp / 'plugins' / 'sgs-blocks' / 'src' / 'blocks'
        (blocks / 'a').mkdir(parents=True)
        (blocks / 'b').mkdir(parents=True)
        (tmp / 'plugins' / 'sgs-blocks' / 'includes').mkdir(parents=True)
        a = {'name': 'sgs/a', 'attributes': {
            'gap': {'type': 'number', 'default': 240},
            'gapUnit': {'type': 'string', 'default': 'px'},
            'size': {'type': 'object', 'default': {'desktop': 100}},
            'sizeUnit': {'type': 'string', 'enum': ['px', '%'], 'default': '%'},
            'span': {'type': 'object', 'default': {}},
            'spanUnit': {'type': 'object', 'default': {'desktop': 'px', 'mobile': '%'}},
            'cap': {'type': 'string', 'default': '', 'description': 'A cap.'},
            'capUnit': {'type': 'string', 'default': 'px'},
            'fontSize': {'type': 'number'},
            'fontSizeUnit': {'type': 'string', 'default': 'px'},
            'fontSizeTabletUnit': {'type': 'string', 'default': 'px'},
            'edgeTop': {'type': 'object', 'default': {}},
            'edgeUnit': {'type': 'string', 'default': 'px'},
            'hidePerUnit': {'type': 'boolean', 'default': False},
        }}
        b = {'name': 'sgs/b', 'attributes': {'fontSize': {'type': 'number'}, 'fontSizeUnit': {'type': 'string'}}}
        (blocks / 'a' / 'block.json').write_text(json.dumps(a, indent='\t') + '\n', encoding='utf-8')
        b_raw = json.dumps(b, indent='\t') + '\n'
        (blocks / 'b' / 'block.json').write_text(b_raw, encoding='utf-8')
        (blocks / 'a' / 'render.php').write_text("<?php $u = $attributes['gapUnit'] ?? 'px'; $s = $attributes['fontSizeUnit'];\n", encoding='utf-8')
        (tmp / 'plugins' / 'sgs-blocks' / 'includes' / 'extension-attributes.generated.php').write_text(
            "<?php return array( 'sgsHeightDesktop' => array( 'type' => 'number' ), 'sgsHeightUnit' => array( 'type' => 'string' ), 'sgsGapUnit' => array( 'type' => 'string' ) );\n", encoding='utf-8')

        moved = {'sgs/a': ['gapUnit', 'sizeUnit', 'spanUnit', 'capUnit']}
        r = survey(tmp, migrated=moved)
        got = sorted((p['block'], p['unit']) for p in r['pairs'])
        assert got == [('extension', 'sgsHeightUnit'), ('sgs/a', 'capUnit'), ('sgs/a', 'edgeUnit'), ('sgs/a', 'gapUnit'), ('sgs/a', 'sizeUnit'), ('sgs/a', 'spanUnit')], got
        assert 'hidePerUnit' not in {p['unit'] for p in r['pairs']}, 'a yes/no switch ending in "Unit" is not a unit partner'
        assert [x['file'] for x in r['readers']['gapUnit']] == ['plugins/sgs-blocks/src/blocks/a/render.php'], r['readers']
        assert 'fontSizeUnit' not in r['readers'], 'typography partners are out of scope'
        assert check(r) == 1, 'positive: pairs and a reader fail the check'

        fix(tmp, 'sgs/a', True)
        new = json.loads((blocks / 'a' / 'block.json').read_text(encoding='utf-8'))['attributes']
        assert new['gap'] == {'type': 'object', 'default': {'desktop': '240px'}}, new['gap']
        assert new['size'] == {'type': 'object', 'default': {'desktop': '100%'}}, new['size']
        assert new['span'] == {'type': 'object', 'default': {}}, new['span']
        assert new['cap'] == {'type': 'object', 'default': {}, 'description': 'A cap.'}, new['cap']
        assert not {'gapUnit', 'sizeUnit', 'spanUnit', 'capUnit'} & set(new), 'unit partners deleted'
        assert new['edgeUnit'] == {'type': 'string', 'default': 'px'} and new['edgeTop'] == {'type': 'object', 'default': {}}, 'an orphan is left to a hand edit'
        assert new['fontSizeUnit'] == {'type': 'string', 'default': 'px'}, 'typography partner kept'
        assert (blocks / 'b' / 'block.json').read_text(encoding='utf-8') == b_raw, 'negative control: untouched'
        once = (blocks / 'a' / 'block.json').read_text(encoding='utf-8')
        fix(tmp, 'sgs/a', True)
        assert (blocks / 'a' / 'block.json').read_text(encoding='utf-8') == once, 'idempotent'
        assert converted({'type': 'object', 'default': {'desktop': 4, 'mobile': ''}}, {'default': {'desktop': 'rem'}}) == {'type': 'object', 'default': {'desktop': '4rem'}}

        r = survey(tmp, 'sgs/a', moved)
        assert [p['unit'] for p in r['pairs']] == ['edgeUnit'], 'the orphan is still reported'
        assert [x['file'] for x in r['readers'].get('gapUnit', [])] == ['plugins/sgs-blocks/src/blocks/a/render.php'], 'a reader outlives its pair'
        (blocks / 'a' / 'render.php').write_text("<?php $s = $attributes['fontSizeUnit']; $m = 'core/cover::gapUnit';\n", encoding='utf-8')
        a_now = json.loads((blocks / 'a' / 'block.json').read_text(encoding='utf-8'))
        del a_now['attributes']['edgeUnit']
        (blocks / 'a' / 'block.json').write_text(json.dumps(a_now, indent='\t') + '\n', encoding='utf-8')
        assert check(survey(tmp, 'sgs/a', moved)) == 0, 'clean once the reader and the orphan go (a core attribute line is allowed)'
        assert check(survey(tmp, 'sgs/b', moved)) == 0
        ALLOW[('x.py', 'gapUnit')] = ('a test entry', ('fixture: gapUnit',))
        assert allowed('x.py', 'gapUnit', "row = 'fixture: gapUnit'") and not allowed('x.py', 'gapUnit', "a = attrs['gapUnit']"), 'a line-scoped entry allows only its own lines'
        assert not allowed('y.py', 'gapUnit', 'fixture: gapUnit'), 'an entry names its file'
        del ALLOW[('x.py', 'gapUnit')]

        planted = blocks / 'a' / 'edit.js'
        rel = 'plugins/sgs-blocks/src/blocks/a/edit.js'
        planted.write_text("const v = attrs[`${k}Unit`];\nconst w = attrs[`${ name }Unit`];\nconst x = attrs[name + 'Unit'];\nconst fine = `${k}Units`;\n", encoding='utf-8')
        (blocks / 'a' / 'render.php').write_text('<?php $u = $attributes[ $name . "Unit" ];\n', encoding='utf-8')
        found = survey(tmp, 'sgs/b', moved)['runtime']
        assert sorted((r['file'], r['line']) for r in found) == [(rel, 1), (rel, 2), (rel, 3), ('plugins/sgs-blocks/src/blocks/a/render.php', 1)], found
        assert check(survey(tmp, 'sgs/b', moved)) == 1, 'positive: a unit name built at run time fails the check'
        (blocks / 'a' / 'render.php').write_text('<?php echo 1;\n', encoding='utf-8')
        ALLOW_RUNTIME[rel] = ('a test entry: the name is checked against the schema first', ('attrs[`${k}Unit`]', 'attrs[`${ name }Unit`]'))
        assert [r['line'] for r in survey(tmp, 'sgs/b', moved)['runtime']] == [3], 'an allowed line is not flagged; a line outside the entry still is'
        ALLOW_RUNTIME[rel] = ('a test entry', ('attrs[`${k}Unit`]', 'attrs[`${ name }Unit`]', "name + 'Unit'"))
        assert check(survey(tmp, 'sgs/b', moved)) == 0, 'negative control: every runtime-built line allowed'
        del ALLOW_RUNTIME[rel]

        # Every other runtime syntax is seen; prose naming the pattern in a comment is not.
        (blocks / 'a' / 'edit.js').write_text("a[k + `Unit`];\na[name.concat('Unit')];\nsprintf('%sUnit', k);\n// the sibling `{attr}Unit` attribute\n", encoding='utf-8')
        (blocks / 'a' / 'render.php').write_text('<?php $u = $attributes["{$name}Unit"];\n', encoding='utf-8')
        (blocks / 'a' / 'probe.py').write_text("u = attrs[f'{prop}Unit']\n# a `{prop}Unit` sibling\n", encoding='utf-8')
        got = sorted((r['file'].rsplit('/', 1)[1], r['line']) for r in survey(tmp, 'sgs/b', moved)['runtime'])
        assert got == [('edit.js', 1), ('edit.js', 2), ('edit.js', 3), ('probe.py', 1), ('render.php', 1)], got
        print('self-test: OK')
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument('--survey', action='store_true')
    mode.add_argument('--fix', action='store_true')
    mode.add_argument('--check', action='store_true')
    mode.add_argument('--self-test', action='store_true')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--block')
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if args.fix:
        if not args.block:
            ap.error('--fix takes --block <slug> (one block per commit)')
        return fix(REPO, args.block, args.apply)
    result = survey(REPO, args.block)
    if args.check:
        return check(result)
    report(result, args.json)
    return 0


if __name__ == '__main__':
    sys.exit(main())
