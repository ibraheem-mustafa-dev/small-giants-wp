#!/usr/bin/env python3
"""Border-settings detector: does every border setting group have the target shape?

WHAT IT CHECKS. A border group is the set of attributes one SgsBorderControl edits for one element, sharing a
prefix: {prefix}BorderWidth, {prefix}BorderStyle, {prefix}BorderColour, {prefix}BorderColourHover,
{prefix}BorderColourGradient, {prefix}BorderColourHoverGradient, {prefix}BorderRadius (prefix may be empty:
borderWidth). Groups are found by name (ROLES below, which also reads the irregular spellings in use) and by the
SgsBorderControl call sites (which attributes each passes); the two are reconciled and any disagreement is reported.

THE TARGET SHAPE (.claude/plans/2026-12-04-border-settings-responsive.md, "Target shape"), one rule id per line:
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
    composite-border        a {prefix}Border object / edge border is not the target shape: needs a decision
    site-hover              a call site that edits a group with a Hover colour passes the hover (colourStates)
    site-style-options      a call site that edits a style passes styleOptions (the nine styles)
    render-not-assembler    a group painted by hand or by another helper, not sgs_border_element_decls
                            (a reasoned entry in border-settings/exceptions.json clears it)
    render-hover-unmapped   the assembler paints the colour but its colour map does not name the Hover attribute
BORDER UI THAT IS NOT SgsBorderControl (Bean, 4 December: every block's border panel looks and works the same).
Each is a finding per file and block, with the attributes it edits and how; --check fails while any of a-d exists:
    ui-a  a standalone <BorderStyleControl> outside the colour popover (the popover's own parts are INTERNAL_UI)
    ui-b  a native BorderBoxControl / BorderControl element, or native border support in a block.json
    ui-c  a block that holds border attributes, with no SgsBorderControl (or wrapper of it) in its folder, no call
          site editing one of its groups, and no shared kit (KIT_EDITORS: button kit, media panel, carousel
          package) that mounts one; the kits the block's generated attributes come from are named
    ui-d  a width, style or colour (or a custom *Border* control) edited by SelectControl, BoxControl,
          ToggleGroupControl, a colour picker or another D_TAGS control directly
    radius  a radius edited by a control other than SgsBorderControl: reported in the census, not part of --check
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
import glob
import importlib.util
import io
import json
import os
import re
import sqlite3
import sys
from datetime import datetime, timezone

if sys.stdout.encoding is None or sys.stdout.encoding.lower() != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except (AttributeError, ValueError):
        pass

HERE = os.path.dirname(os.path.abspath(__file__))
PLUGIN = os.path.dirname(os.path.dirname(HERE))


def _repo_root():
    d = PLUGIN
    while True:
        if os.path.exists(os.path.join(d, '.git')):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            raise SystemExit('repo root not found: no .git above ' + PLUGIN)
        d = parent


REPO = _repo_root()
EXCEPTIONS = os.path.join(HERE, 'exceptions.json')
DB_PATH = os.path.expanduser('~/.claude/skills/sgs-wp-engine/sgs-framework.db')
EXT_BLOCK = '(extensions)'


def _load_element_census():
    """scripts/migrate-border-element.py as a module (its parsing is reused, not copied)."""
    path = os.path.join(PLUGIN, 'scripts', 'migrate-border-element.py')
    spec = importlib.util.spec_from_file_location('migrate_border_element', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


BE = _load_element_census()

# ---------------------------------------------------------------------------------------------------------------
# Names: attribute -> (prefix, role). Applied to the name with its first letter capitalised, longest suffix first.
# ---------------------------------------------------------------------------------------------------------------
EDGE = r'(?:Top|Right|Bottom|Left)'
ROLES = [
    ('hoverGradient', r'(?:Border(?:Colou?r)?HoverGradient|BorderHoverGradient|BorderGradientHover|'
                      r'BorderColou?rGradientHover|ColourBorderHoverGradient|ColourBorderGradientHover)'),
    ('gradient', r'(?:Border(?:Colou?r)?Gradient|ColourBorderGradient)'),
    ('colourHover', r'(?:Border(?:Colou?r)?Hover|ColourBorderHover|BorderHoverColou?r)'),
    ('colour', r'(?:BorderColou?r|ColourBorder)'),
    ('width', r'Border' + EDGE + r'?Width'),
    ('style', r'Border' + EDGE + r'?Style'),
    ('edgeColour', r'Border' + EDGE + r'Colou?r'),
    ('radiusHover', r'(?:BorderRadiusHover|RadiusHover)'),
    ('radius', r'(?:BorderRadius|Radius)'),
    ('extra', r'(?:Border(?:Colou?r)?(?:Open|Current|Focus|Chosen|Selected|Active|Checked)|BorderHoverTreatment|BorderScope)'),
    ('composite', r'Border' + EDGE + r'?'),
]
ROLE_RE = [(role, re.compile(r'^(?P<prefix>.*?)(?P<suffix>' + pat + r')$')) for role, pat in ROLES]
# A state word at the end of the prefix (sgsSortHoverBorderColour) says the attribute is a state of the group before it.
STATE_WORDS = {'Hover': 'hover', 'Focus': 'extra', 'Chosen': 'extra', 'Open': 'extra', 'Current': 'extra',
               'Selected': 'extra', 'Active': 'extra', 'Checked': 'extra'}
REGULAR = re.compile(r'^(?:[a-z]\w*?)??(?:[Bb]order(?:Width|Style|Colour|ColourHover|ColourGradient|ColourHoverGradient|Radius))$')
MENTIONS = re.compile(r'border|radius', re.I)

# Attributes that name a border or a radius and are not a corner or edge setting. Each needs a reason, and the
# reason is asserted (the attribute must still exist in its block), so a rename cannot hide a real border.
EXCLUDED = {
    ('nav-bar-menu', 'triggerMagnetRadius'): 'the pointer pull distance in pixels of the burger magnet effect, not a corner radius',
    ('nav-bar-menu', 'triggerDetachRadius'): 'the detach distance of the burger magnet effect (9999px = never), not a corner radius',
}

TYPE_BOTH = frozenset(('string', 'object'))
SHAPE_RULES = {
    # role -> (rule id, predicate over the attribute definition, what the target is)
    'width': ('width-shape', lambda d: 'object' in d['types'], 'type includes object (a box or tier object)'),
    'style': ('style-shape', lambda d: d['types'] == TYPE_BOTH, 'type ["string","object"]'),
    'colour': ('colour-shape', lambda d: d['types'] == TYPE_BOTH, 'type ["string","object"]'),
    'colourHover': ('colour-hover-shape', lambda d: d['types'] == TYPE_BOTH, 'type ["string","object"]'),
    'gradient': ('gradient-shape', lambda d: d['types'] == TYPE_BOTH, 'type ["string","object"]'),
    'hoverGradient': ('hover-gradient-shape', lambda d: d['types'] == TYPE_BOTH, 'type ["string","object"]'),
    'radius': ('radius-shape', lambda d: 'object' in d['types'], 'type includes object (per-corner tier object)'),
    'radiusHover': ('radius-shape', lambda d: 'object' in d['types'], 'type includes object (per-corner tier object)'),
}
ALL_RULES = ['width-shape', 'style-shape', 'style-enum', 'colour-shape', 'colour-hover-missing', 'colour-hover-shape',
             'gradient-shape', 'hover-gradient-missing', 'hover-gradient-shape', 'radius-shape', 'composite-border',
             'site-hover', 'site-style-options', 'render-not-assembler', 'render-hover-unmapped']


def classify_name(name):
    """(prefix, role) for an attribute name, or None when it fits no group role. state: 'hover' or 'extra' or None."""
    cap = name[0].upper() + name[1:]
    for role, rx in ROLE_RE:
        m = rx.match(cap)
        if not m:
            continue
        prefix = m.group('prefix')
        prefix = prefix[0].lower() + prefix[1:] if prefix else ''
        if role in ('width', 'style', 'edgeColour') and re.search(EDGE + r'(?:Width|Style|Colou?r)$', m.group('suffix')):
            # actionsBorderTopWidth: the edge is part of the element, so it is its own group (actionsTop).
            edge = re.search(EDGE, m.group('suffix')).group(0)
            prefix = prefix + edge
            if role == 'edgeColour':
                role = 'colour'
        elif role == 'edgeColour':
            return None
        for word, kind in STATE_WORDS.items():
            if role in ('colour', 'gradient', 'colourHover') and prefix.endswith(word) and len(prefix) > len(word):
                prefix = prefix[:-len(word)]
                if kind == 'hover':
                    role = {'colour': 'colourHover', 'gradient': 'hoverGradient'}.get(role, role)
                else:
                    role = 'extra'
                break
        return prefix, role
    return None


def is_regular(name):
    return bool(REGULAR.match(name))


# ---------------------------------------------------------------------------------------------------------------
# Reading blocks
# ---------------------------------------------------------------------------------------------------------------
def read(path):
    with io.open(path, encoding='utf-8', newline='') as fh:
        return fh.read()


def rel(path):
    return os.path.relpath(path, PLUGIN).replace('\\', '/')


def attr_def(raw):
    types = raw.get('type')
    types = frozenset(types if isinstance(types, list) else ([types] if types else []))
    return {'types': types, 'enum': raw.get('enum'), 'default': raw.get('default'), 'generated': raw.get('_generated')}


def load_blocks(blocks_dir=None):
    """{block: {'attrs': {name: def}, 'native': bool, 'path': rel path}} from src/blocks/*/block.json."""
    blocks_dir = blocks_dir or os.path.join(PLUGIN, 'src', 'blocks')
    out = {}
    for path in sorted(glob.glob(os.path.join(blocks_dir, '*', 'block.json'))):
        meta = json.loads(read(path))
        supports = meta.get('supports', {})
        out[os.path.basename(os.path.dirname(path))] = {
            'attrs': {k: attr_def(v) for k, v in meta.get('attributes', {}).items() if isinstance(v, dict)},
            'native': bool(supports.get('border') or supports.get('__experimentalBorder')),
            'path': rel(path),
        }
    return out


EXT_DIR = os.path.join(PLUGIN, 'src', 'blocks', 'extensions')
EXT_ATTR = re.compile(r'\b(sgs[A-Za-z0-9]*)\s*:\s*\{([^}]*)\}')
EXT_TYPE = re.compile(r'\btype\s*:\s*(?:["\'](\w+)["\']|\[\s*((?:["\']\w+["\']\s*,?\s*)+)\])')


def load_extension_attrs(ext_dir=None):
    """{sgs* attribute: def} from the extension JS (the generator's own source of truth)."""
    ext_dir = ext_dir or EXT_DIR
    out = {}
    for dirpath, _, files in os.walk(ext_dir):
        for f in sorted(files):
            if not f.endswith('.js'):
                continue
            for m in EXT_ATTR.finditer(read(os.path.join(dirpath, f))):
                name, body = m.groups()
                if not MENTIONS.search(name):
                    continue
                t = EXT_TYPE.search(body)
                types = [t.group(1)] if t and t.group(1) else re.findall(r'\w+', t.group(2)) if t else []
                enum = re.search(r'\benum\s*:', body)
                default = re.search(r'\bdefault\s*:\s*([^,}]+)', body)
                out[name] = {'types': frozenset(types), 'enum': ['...'] if enum else None,
                             'default': default.group(1).strip() if default else None}
    return out


# ---------------------------------------------------------------------------------------------------------------
# Groups and the shape rules
# ---------------------------------------------------------------------------------------------------------------
def build_groups(block, attrs):
    """([group], [unrecognised attribute names]) for one block's attributes.

    A group is {block, prefix, roles: {role: {name, ...def}}, extras: [name], composites: [name]}."""
    groups, unrecognised = {}, []
    for name, d in attrs.items():
        if not MENTIONS.search(name):
            continue
        if (block, name) in EXCLUDED:
            continue
        hit = classify_name(name)
        if hit is None:
            unrecognised.append(name)
            continue
        prefix, role = hit
        g = groups.setdefault(prefix, {'block': block, 'prefix': prefix, 'roles': {}, 'extras': [], 'composites': []})
        if role == 'extra':
            g['extras'].append(name)
        elif role == 'composite':
            g['composites'].append(name)
        elif role in g['roles']:
            unrecognised.append(name + ' (second ' + role + ' for prefix ' + repr(prefix) + ')')
        else:
            g['roles'][role] = dict(d, name=name)
    return sorted(groups.values(), key=lambda g: g['prefix']), unrecognised


def shape_misses(group):
    """[{rule, attr, detail}] for one group against the target shape (block.json layer only)."""
    out = []
    roles = group['roles']
    for role, d in roles.items():
        rule, ok, target = SHAPE_RULES[role]
        if not ok(d):
            out.append({'rule': rule, 'attr': d['name'],
                        'detail': 'type %s; target: %s' % (sorted(d['types']) or 'none', target)})
    if 'style' in roles and roles['style']['enum']:
        out.append({'rule': 'style-enum', 'attr': roles['style']['name'], 'detail': 'declares an enum; target: none'})
    if 'colour' in roles and 'colourHover' not in roles:
        out.append({'rule': 'colour-hover-missing', 'attr': roles['colour']['name'], 'detail': 'no Hover colour sibling'})
    if 'gradient' in roles and 'hoverGradient' not in roles:
        out.append({'rule': 'hover-gradient-missing', 'attr': roles['gradient']['name'], 'detail': 'no hover gradient sibling'})
    for name in group['composites']:
        out.append({'rule': 'composite-border', 'attr': name, 'detail': 'a border object / edge, not the width, style, colour shape'})
    return out


def call_site_misses(group, sites):
    """Call-site rules for one group: the sites that edit it and what they pass."""
    out = []
    roles = group['roles']
    for s in sites:
        if 'colourHover' in roles and not s['passes_hover']:
            out.append({'rule': 'site-hover', 'attr': roles['colourHover']['name'],
                        'detail': '%s passes no hover (no colourStates)' % s['file']})
        if 'style' in roles and s['passes_style'] and not s['passes_style_options']:
            out.append({'rule': 'site-style-options', 'attr': roles['style']['name'],
                        'detail': '%s passes no styleOptions (nine styles)' % s['file']})
    return out


# ---------------------------------------------------------------------------------------------------------------
# SgsBorderControl call sites
# ---------------------------------------------------------------------------------------------------------------
PROP_ROLE = {
    'widthValues': 'width', 'onWidthChange': 'width', 'styleValue': 'style', 'onStyleChange': 'style',
    'colourValue': 'colour', 'onColourChange': 'colour', 'colourGradientValue': 'gradient',
    'onColourGradientChange': 'gradient', 'radiusValues': 'radius', 'onRadiusChange': 'radius',
    'colourStates': 'states',
}
IDENT = re.compile(r'[A-Za-z_$][\w$]*')


def element_props(text, i):
    """{prop: expression text} of the JSX element whose tag name ends at offset i."""
    n, depth, quote, start = len(text), 0, None, i
    while i < n:
        c = text[i]
        if quote:
            if c == '\\':
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in '"\'`':
            quote = c
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
        elif c == '>' and depth == 0:
            break
        i += 1
    return parse_props(text[start:i].rstrip('/'))


def jsx_elements(text, tag='SgsBorderControl'):
    """[(offset, props)] for each <tag ... /> element in a JS file; tag None reads every capitalised tag as
    [(offset, props, tag)]."""
    out = []
    pattern = r'<' + tag + r'(?![\w.])' if tag else r'<([A-Z_][\w.]*)(?![\w.])'
    for m in re.finditer(pattern, text):
        props = element_props(text, m.end())
        out.append((m.start(), props) if tag else (m.start(), props, m.group(1)))
    return out


def strip_js_comments(text):
    """The text with every JS comment blanked to spaces (newlines kept, so line numbers survive). A quote ends at
    the line end unless it is a template literal, so an apostrophe in JSX text cannot hide a later comment."""
    out, i, n, quote = [], 0, len(text), None
    while i < n:
        c = text[i]
        if quote:
            out.append(c)
            if c == '\\' and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if c == quote or (c == '\n' and quote != '`'):
                quote = None
            i += 1
            continue
        if text.startswith('/*', i):
            j = text.find('*/', i + 2)
            j = n if j == -1 else j + 2
            out.append(re.sub(r'[^\n]', ' ', text[i:j]))
            i = j
            continue
        if text.startswith('//', i) and (i == 0 or text[i - 1] in ' \t\n;{}(),'):
            j = text.find('\n', i)
            j = n if j == -1 else j
            out.append(' ' * (j - i))
            i = j
            continue
        if c in '"\'`':
            quote = c
        out.append(c)
        i += 1
    return ''.join(out)


def parse_props(s):
    """{prop: expression text} from the text between the tag name and the closing '>'."""
    props, i, n = {}, 0, len(s)
    while i < n:
        m = re.compile(r'\s*([A-Za-z_][\w-]*)').match(s, i)
        if not m:
            break
        name, i = m.group(1), m.end()
        if i < n and s[i] == '=':
            i += 1
            if s[i] == '{':
                depth, j, quote = 0, i, None
                while j < n:
                    c = s[j]
                    if quote:
                        if c == '\\':
                            j += 2
                            continue
                        if c == quote:
                            quote = None
                    elif c in '"\'`':
                        quote = c
                    elif c == '{':
                        depth += 1
                    elif c == '}':
                        depth -= 1
                        if depth == 0:
                            break
                    j += 1
                props[name] = s[i + 1:j]
                i = j + 1
            else:
                q = s[i]
                j = s.index(q, i + 1)
                props[name] = "'" + s[i + 1:j] + "'"
                i = j + 1
        else:
            props[name] = 'true'
    return props


def call_site_record(file, line, props, attr_names):
    """What one call site edits and passes. attr_names: the attribute names its scope can resolve."""
    edits = []  # (prop, role from the prop, attribute name)
    for prop, expr in props.items():
        role = PROP_ROLE.get(prop)
        if role is None:
            continue
        for tok in sorted(set(IDENT.findall(expr))):
            if tok in attr_names and MENTIONS.search(tok):
                edits.append((prop, role, tok))
    return {
        'file': file, 'line': line, 'props': sorted(props),
        'passes_hover': 'colourStates' in props,
        'passes_style': 'styleValue' in props or 'onStyleChange' in props,
        'passes_style_options': 'styleOptions' in props,
        'edits': edits,
    }


_JS = {}


def js_sources():
    """{rel path: comment-stripped text} for every editor source file (tests excluded), read once."""
    if not _JS:
        for dirpath, dirnames, files in os.walk(os.path.join(PLUGIN, 'src')):
            dirnames[:] = [d for d in dirnames if d not in ('node_modules', 'test', 'tests', '__tests__')]
            for f in sorted(files):
                if f.endswith(('.js', '.jsx')) and '.test.' not in f:
                    path = os.path.join(dirpath, f)
                    _JS[rel(path)] = strip_js_comments(read(path))
    return _JS


_EL = []


def js_elements():
    """[(file, line, tag, props)] for every capitalised JSX element in the editor source, read once."""
    if not _EL:
        for r, text in js_sources().items():
            for off, props, tag in jsx_elements(text, None):
                _EL.append((r, text.count('\n', 0, off) + 1, tag, props))
    return _EL


def block_of_path(r, blocks):
    m = re.match(r'src/blocks/([^/]+)/', r)
    return m.group(1) if m and m.group(1) in blocks else EXT_BLOCK


def scope_names(block, blocks, ext_attrs):
    names = set(blocks[block]['attrs']) if block in blocks else set()
    return names | set(ext_attrs)


def find_call_sites(blocks, ext_attrs, elements=None):
    """One record per <SgsBorderControl> element."""
    out = []
    for r, line, tag, props in (elements if elements is not None else js_elements()):
        if tag != 'SgsBorderControl' or r == 'src/components/SgsBorderControl.js':
            continue
        block = block_of_path(r, blocks)
        rec = call_site_record(r, line, props, scope_names(block, blocks, ext_attrs))
        rec['block'] = block
        out.append(rec)
    return out


NOT_VALUE_PROPS = {'label', 'help', 'hasValue', 'resetAll', 'onDeselect', 'style', 'name', 'title', 'className', 'id',
                   'key', 'description', 'placeholder', 'aria-label', 'isShownByDefault', 'reason', 'tooltip', 'text'}


def attr_tokens(props, names):
    """The attribute names a JSX element's value-bearing props mention (a prop's own name counts: x={ x })."""
    found = set()
    for k, v in props.items():
        if k in NOT_VALUE_PROPS:
            continue
        for tok in set(IDENT.findall(v)) | {k}:
            if tok in names:
                found.add(tok)
    return found


def wrapper_tags_of(elements=None):
    """{tag: file} for each component defined in a file that mounts <SgsBorderControl> (a wrapper around it)."""
    out = {}
    sources = js_sources()
    for r, text in sources.items():
        if '<SgsBorderControl' in text and r != 'src/components/SgsBorderControl.js':
            for name in re.findall(r'(?:function|const|class)\s+([A-Z]\w*)', text):
                out.setdefault(name, r)
    return out


PREFIX_LITERAL = re.compile(r"""\s*['"](\w*)['"]\s*""")


def groups_named(block, prefix, blocks, ext_attrs):
    """[(owner, prefix, [attrs])] for the border attributes of `prefix` in a block (or the extensions)."""
    out = []
    for owner, names in ((block, set(blocks.get(block, {}).get('attrs', {}))), (EXT_BLOCK, set(ext_attrs))):
        found = sorted(n for n in names if MENTIONS.search(n) and classify_name(n)
                       and classify_name(n)[0] == prefix and classify_name(n)[1] != 'extra')
        if found:
            out.append((owner, prefix, found))
    return out


def resolve_wrappers(sites, blocks, ext_attrs, wrappers, elements=None):
    """A call site that edits no attribute by name is a wrapper component or builds its names from a prefix.
    Read the groups from, in order: the attribute names the elements using the wrapper pass; a literal `prefix`
    they pass (following a wrapper that forwards its own prefix, to depth 3); the attribute names quoted in the
    wrapper's own file. Fills site['groups'] and site['via']."""
    elements = js_elements() if elements is None else elements
    sources = js_sources()
    for s in sites:
        if s['groups']:
            continue
        mine = {t for t, f in wrappers.items() if f == s['file']}
        groups, via = {}, set()

        def add(owner, prefix, attrs, why):
            groups.setdefault((owner, prefix), set()).update(attrs)
            via.add(why)

        for _ in range(3):
            grown = set()
            for r, line, tag, props in elements:
                if tag not in mine:
                    continue
                ublock = block_of_path(r, blocks)
                for tok in attr_tokens(props, scope_names(ublock, blocks, ext_attrs)):
                    hit = classify_name(tok)
                    if hit is None or hit[1] == 'extra':
                        continue
                    owner = EXT_BLOCK if tok in ext_attrs and tok not in blocks.get(ublock, {}).get('attrs', {}) else ublock
                    add(owner, hit[0], {tok}, '%s in %s' % (tag, r))
                lit = PREFIX_LITERAL.fullmatch(props.get('prefix', '')) if 'prefix' in props else None
                if lit:
                    for owner, prefix, attrs in groups_named(ublock, lit.group(1), blocks, ext_attrs):
                        add(owner, prefix, attrs, '%s prefix=%s in %s' % (tag, lit.group(1), r))
                elif 'prefix' in props:
                    grown |= {t for t, f in wrappers.items() if f == r} | {
                        n for n in re.findall(r'(?:function|const|class)\s+([A-Z]\w*)', sources[r])}
            if not grown - mine:
                break
            mine |= grown
        if not groups:
            block = s['block']
            names = scope_names(block, blocks, ext_attrs)
            for tok in set(QUOTED.findall(sources[s['file']])) & names:
                hit = classify_name(tok)
                if hit and hit[1] != 'extra':
                    owner = EXT_BLOCK if tok in ext_attrs and tok not in blocks.get(block, {}).get('attrs', {}) else block
                    add(owner, hit[0], {tok}, 'names quoted in ' + s['file'])
        if groups:
            s['groups'] = [{'block': b, 'prefix': p, 'attrs': sorted(a)} for (b, p), a in sorted(groups.items())]
            s['via'] = sorted(via)
    return sites


def reconcile_call_site(site, blocks, ext_attrs):
    """Attach the groups a call site edits and the disagreements between its props and the name rule."""
    block = site['block']
    groups, disagree = {}, []
    for prop, role, attr in site['edits']:
        hit = classify_name(attr)
        if hit is None:
            disagree.append('%s passes %s, which fits no border role' % (prop, attr))
            continue
        prefix, name_role = hit
        owner = EXT_BLOCK if attr in ext_attrs and attr not in blocks.get(block, {}).get('attrs', {}) else block
        groups.setdefault((owner, prefix), []).append(attr)
        ok = name_role == role or (role == 'states' and name_role in ('colour', 'colourHover', 'gradient', 'hoverGradient', 'extra')) \
            or (role == 'radius' and name_role in ('radius', 'radiusHover'))
        if not ok:
            disagree.append('%s passes %s, which the name rule reads as %s' % (prop, attr, name_role))
    if len(groups) > 1:
        disagree.append('props span %d groups: %s' % (len(groups), ', '.join(sorted(repr(p) for _, p in groups))))
    site['groups'] = [{'block': b, 'prefix': p, 'attrs': sorted(set(a))} for (b, p), a in sorted(groups.items())]
    site['disagreements'] = disagree
    return site


# ---------------------------------------------------------------------------------------------------------------
# Border UI that is not SgsBorderControl (Bean, 4 December: every block's border panel looks and works the same)
# ---------------------------------------------------------------------------------------------------------------
# The colour popover's own parts: the style picker inside it is the target, not a finding.
INTERNAL_UI = {'src/components/SgsBorderControl.js', 'src/components/GradientCapableColourControl.js',
               'src/components/BorderStyleControl.js', 'src/components/DesignTokenPicker.js'}
NATIVE_TAGS = {'BorderBoxControl', 'BorderControl', '__experimentalBorderBoxControl', '__experimentalBorderControl'}
# Controls that edit a width, style or colour (kind d) or a radius directly, instead of through SgsBorderControl.
D_TAGS = {'SelectControl', 'BoxControl', 'SgsBoxControl', 'ResponsiveBoxControl', 'ToggleGroupControl',
          'ToggleGroupControlOption', 'ColorPicker', 'ColorPalette', 'DesignTokenPicker', 'SgsColourPanel',
          'GradientCapableColourControl', 'SgsColourStateControl', 'ColourField', 'TextControl', 'UnitControl',
          'NumberControl', 'RangeControl', 'SgsLengthControl', 'ResponsiveBorderRadiusControl'}
RADIUS_ROLES = {'radius', 'radiusHover'}
DIRECT_ROLES = {'width', 'style', 'colour', 'colourHover', 'gradient', 'hoverGradient', 'composite'}
# The shared editors that edit a generated attribute family, by the generator's marker.
KIT_EDITORS = {
    'button-kit': ('src/components/button-kit/',),
    'carousel-dots': ('src/components/CarouselControls.js',),
    'media-atoms': ('src/components/MediaElementPanel.js', 'src/components/media/'),
}


def role_of(attr):
    hit = classify_name(attr)
    return 'composite' if hit and hit[1] == 'composite' else (hit[1] if hit else None)


def ui_findings(blocks, ext_attrs, sites, wrappers, elements=None):
    """The border UI not built on SgsBorderControl, as [{kind, file, line, block, tag, attrs, how}].

    a: a <BorderStyleControl> mounted outside the colour popover.
    b: a native BorderBoxControl / BorderControl element, or native border support in a block.json.
    c: a block that holds border attributes and has no SgsBorderControl in its folder, no site that edits one of
       its groups, and no shared kit (button kit, media panel, carousel package) that mounts one.
    d: a width, style or colour (or a custom border control) edited by another control directly.
    radius: a radius edited by a control other than SgsBorderControl (reported, not part of kind d)."""
    elements = js_elements() if elements is None else elements
    out = []
    for r, line, tag, props in elements:
        if r in INTERNAL_UI or tag == 'SgsBorderControl' or tag in wrappers:
            continue
        block = block_of_path(r, blocks)
        names = scope_names(block, blocks, ext_attrs)
        attrs = sorted(a for a in attr_tokens(props, names) if role_of(a))
        if tag == 'BorderStyleControl':
            out.append({'kind': 'a', 'file': r, 'line': line, 'block': block, 'tag': tag, 'attrs': attrs,
                        'how': 'a style picker mounted on its own, not inside the colour popover'})
        elif tag in NATIVE_TAGS:
            out.append({'kind': 'b', 'file': r, 'line': line, 'block': block, 'tag': tag, 'attrs': attrs,
                        'how': 'WordPress core border control'})
        elif tag in D_TAGS or (re.search('Border', tag) and tag not in wrappers):
            direct = [a for a in attrs if role_of(a) in DIRECT_ROLES]
            radius = [a for a in attrs if role_of(a) in RADIUS_ROLES]
            if direct:
                out.append({'kind': 'd', 'file': r, 'line': line, 'block': block, 'tag': tag, 'attrs': direct,
                            'how': 'edited by %s' % tag})
            if radius:
                out.append({'kind': 'radius', 'file': r, 'line': line, 'block': block, 'tag': tag, 'attrs': radius,
                            'how': 'edited by %s' % tag})
    for b, data in sorted(blocks.items()):
        if data['native']:
            out.append({'kind': 'b', 'file': data['path'], 'line': 0, 'block': b, 'tag': 'supports.border',
                        'attrs': [], 'how': 'native border support: the WordPress border panel in the inspector'})

    kit_uses = {}
    for pkg, paths in KIT_EDITORS.items():
        kit_uses[pkg] = any(r.startswith(paths) and (tag == 'SgsBorderControl' or tag in wrappers)
                            for r, _, tag, _ in elements)
    edited = {(g['block'], g['prefix']) for s in sites for g in s['groups']}
    for b, data in sorted(blocks.items()):
        groups, _ = build_groups(b, data['attrs'])
        groups = [g for g in groups if g['roles'] or g['composites']]
        if not groups:
            continue
        prefix = 'src/blocks/%s/' % b
        in_folder = any(r.startswith(prefix) and (tag == 'SgsBorderControl' or tag in wrappers)
                        for r, _, tag, _ in elements)
        pkgs = sorted({d['generated'] for g in groups for d in g['roles'].values() if d.get('generated') in KIT_EDITORS})
        if in_folder or any((b, g['prefix']) in edited for g in groups) or any(kit_uses[p] for p in pkgs):
            continue
        tags = sorted({tag for r, _, tag, props in elements if r.startswith(prefix) and tag in D_TAGS
                       and any(role_of(a) for a in attr_tokens(props, set(data['attrs'])))})
        out.append({'kind': 'c', 'file': prefix, 'line': 0, 'block': b, 'tag': '(none)',
                    'attrs': sorted(d['name'] for g in groups for d in g['roles'].values()),
                    'how': 'no SgsBorderControl in the folder; shared kits: %s; controls found on its border attributes: %s'
                           % (', '.join('%s (%s)' % (p, 'mounts SgsBorderControl' if kit_uses[p] else 'no SgsBorderControl')
                                        for p in pkgs) or 'none', ', '.join(tags) or 'none')})
    return out


UI_KINDS = ('a', 'b', 'c', 'd')


# ---------------------------------------------------------------------------------------------------------------
# Render paths
# ---------------------------------------------------------------------------------------------------------------
SHARED_DESCRIPTORS = {'border-box-decls', 'states-css', 'gradient-ring', 'native-style-engine', 'button-style',
                      'keyword-helper', 'corner-shorthand', 'corner-longhands', 'serialise-corners',
                      'serialise-box-sides', 'style-engine', 'custom-property', 'none', 'native'}


def assembler_calls(text):
    """[{prefix, radius, colour: {base, hover, gradient, hover_gradient}}] for each assembler call in PHP text."""
    clean = BE.blank_definitions(BE.blank_comments(text))
    out = []
    for args, _ in BE.calls(clean, BE.ASSEMBLER):
        if len(args) < 2:
            continue
        m = re.fullmatch(r"'(\w*)'", args[1].strip())
        if not m:
            out.append({'prefix': None})
            continue
        options = args[3] if len(args) > 3 else ''
        rm = BE.RADIUS_ENTRY.search(options)
        colour = {}
        for key, name in re.findall(r"'(base|hover|gradient|hover_gradient)'\s*=>\s*'(\w+)'", options):
            colour[key] = name
        out.append({'prefix': m.group(1), 'radius': rm.group(1).strip("'") if rm else 'true', 'colour': colour})
    return out


def php_files_for(block):
    """The PHP files that can paint a block's borders: its own folder (partials included) and includes/."""
    files = []
    roots = [os.path.join(PLUGIN, 'includes')]
    if block != EXT_BLOCK:
        roots.append(os.path.join(PLUGIN, 'src', 'blocks', block))
    else:
        roots.append(os.path.join(PLUGIN, 'src', 'blocks'))
    for root in roots:
        for dirpath, dirnames, fnames in os.walk(root):
            dirnames[:] = sorted(d for d in dirnames if 'fixture' not in d.lower() and d != 'extensions')
            files += [os.path.join(dirpath, f) for f in sorted(fnames) if f.endswith('.php')]
    return files


class RenderIndex:
    """Reads each PHP file once and parses it only when a group's attribute names, or the assembler, appear in it."""

    def __init__(self):
        self._raw, self._clean, self._calls, self._els, self._q, self._cq = {}, {}, {}, {}, {}, {}

    def raw(self, path):
        if path not in self._raw:
            self._raw[path] = read(path)
        return self._raw[path]

    def clean(self, path):
        if path not in self._clean:
            self._clean[path] = BE.blank_definitions(BE.blank_comments(self.raw(path)))
        return self._clean[path]

    def names(self, path):
        """The quoted identifiers in the raw text (comments included): a cheap test before the file is parsed."""
        if path not in self._q:
            self._q[path] = set(QUOTED.findall(self.raw(path)))
        return self._q[path]

    def code_names(self, path):
        """The quoted identifiers in the code (comments blanked)."""
        if path not in self._cq:
            self._cq[path] = set(QUOTED.findall(self.clean(path)))
        return self._cq[path]

    def calls(self, path):
        if path not in self._calls:
            self._calls[path] = assembler_calls(self.raw(path)) if BE.ASSEMBLER in self.raw(path) else []
        return self._calls[path]

    def elements(self, path):
        if path not in self._els:
            self._els[path] = BE.analyse(self.raw(path), rel(path))
        return self._els[path]


# The assembler's own file names every attribute it can read; it paints for no block by itself.
NOT_A_PAINTER = {'includes/helpers-border-style.php'}
QUOTED = re.compile(r"""['"](\w+)['"]""")


def render_path(group, index, php_files=None):
    """How the group is painted: {kind, assembler_covers, not_in_assembler, how, hover_unmapped, elements, mentioned_in}.

    kind: assembler (every painted part goes through sgs_border_element_decls), generated (the rest is a shared
    package's generated family: button kit, media atoms, carousel dots), assembler-partial, other, or
    no-painted-roles. how, for the last two: hand-built, other-shared-helper, unclear (a recogniser could not
    read a part), read-by-name-only (PHP reads the attribute but no recogniser matched the code around it) or
    not-found (no PHP file names an attribute of the group)."""
    block, prefix, roles = group['block'], group['prefix'], group['roles']
    names = {r: d['name'] for r, d in roles.items()}
    gen = {r: d['generated'] for r, d in roles.items() if d.get('generated')}
    wanted = set(names.values())
    covered, mention_files, descriptors = {}, set(), {}
    for path in (php_files if php_files is not None else php_files_for(block)):
        if BE.ASSEMBLER not in index.raw(path) and not wanted & index.names(path):
            continue
        if wanted & index.code_names(path):
            mention_files.add(rel(path))
        for call in index.calls(path):
            if call.get('prefix') != prefix:
                continue
            for role in ('width', 'style'):
                if role in names:
                    covered[role] = rel(path)
            if 'radius' in names and call['radius'] in ('true', names['radius']):
                covered['radius'] = rel(path)
            for key, role in (('base', 'colour'), ('hover', 'colourHover'), ('gradient', 'gradient'),
                              ('hover_gradient', 'hoverGradient')):
                if role in names and call['colour'].get(key) == names[role]:
                    covered[role] = rel(path)
        if rel(path) in mention_files and rel(path) not in NOT_A_PAINTER:
            for el in index.elements(path):
                if el['prefix'] == prefix:
                    descriptors.setdefault(rel(path), el)
    painted = [r for r in ('width', 'style', 'colour', 'gradient', 'radius') if r in names]
    outside = [r for r in painted if r not in covered]
    hover_unmapped = []
    if 'colour' in covered and 'colourHover' in names and 'colourHover' not in covered:
        hover_unmapped.append(names['colourHover'])
    if 'gradient' in covered and 'hoverGradient' in names and 'hoverGradient' not in covered:
        hover_unmapped.append(names['hoverGradient'])
    how = None
    if not painted:
        kind = 'no-painted-roles'
    elif not outside:
        kind = 'assembler'
    elif all(r in gen for r in outside):
        kind = 'generated'
        how = 'shared-package:' + '+'.join(sorted({gen[r] for r in outside}))
    else:
        kind = 'assembler-partial' if covered else 'other'
        vals = set()
        for el in descriptors.values():
            for k in ('width', 'style', 'colour', 'radius_base'):
                vals |= set(el[k].split('+'))
        if not descriptors:
            how = 'read-by-name-only' if mention_files else 'not-found'
        elif vals - SHARED_DESCRIPTORS - {'unclear'}:
            how = 'hand-built'
        elif 'unclear' in vals:
            how = 'unclear'
        else:
            how = 'other-shared-helper'
    desc = {p: {k: el[k] for k in ('width', 'style', 'colour', 'radius_base', 'radius_tiers', 'sink')}
            for p, el in descriptors.items()}
    return {'kind': kind, 'assembler_covers': dict(sorted(covered.items())), 'not_in_assembler': outside,
            'shared_includes_attribution': any(p.startswith('includes/') for p in desc), 'how': how, 'hover_unmapped': hover_unmapped, 'elements': desc, 'mentioned_in': sorted(mention_files)}


def render_misses(group, render, exceptions):
    out = []
    ex = {(e['block'], e['prefix']) for e in exceptions.get('render_path', [])}
    if render['kind'] in ('assembler-partial', 'other', 'generated') and (group['block'], group['prefix']) not in ex:
        out.append({'rule': 'render-not-assembler', 'attr': ', '.join(render['not_in_assembler']),
                    'detail': '%s (%s)' % (render['kind'], render['how'])})
    for name in render['hover_unmapped']:
        out.append({'rule': 'render-hover-unmapped', 'attr': name, 'detail': 'the assembler colour map does not name it'})
    return out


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
        con = sqlite3.connect('file:%s?mode=ro' % DB_PATH.replace('\\', '/'), uri=True)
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
        if a not in blocks.get(b, {}).get('attrs', {}):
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
    ui = ui_findings(blocks, ext, sites, wrappers, elements)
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
        g['misses'] = shape_misses(g) + call_site_misses(g, g['call_sites']) + render_misses(g, g['render'], exceptions)
        g['shape_on_target'] = not shape_misses(g)
        g['on_target'] = not g['misses']
        g['has_hover_sibling'] = 'colourHover' in g['roles']
        attrs = {d['name'] for d in g['roles'].values()} | set(g['composites'])
        other = sorted({f['tag'] for f in ui if f['kind'] in ('a', 'b', 'd', 'radius') and attrs & set(f['attrs'])})
        gens = sorted({d['generated'] for d in g['roles'].values() if d.get('generated')})
        g['editor'] = {'sgs_border_control_sites': len(g['call_sites']), 'other_controls': other, 'generated_by': gens}
        g['irregular_names'] = sorted([d['name'] for d in g['roles'].values() if not is_regular(d['name'])]
                                      + g['extras'] + g['composites'])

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
        'ui_findings_by_kind': {k: sum(1 for f in c['ui'] if f['kind'] == k) for k in UI_KINDS + ('radius',)},
        'ui_files_by_kind': {k: len({f['file'] for f in c['ui'] if f['kind'] == k}) for k in UI_KINDS + ('radius',)},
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
        '%s %d/%d' % (k, t['ui_findings_by_kind'][k], t['ui_files_by_kind'][k]) for k in UI_KINDS + ('radius',)))
    print('  a standalone BorderStyleControl, b native border control or support, c block with border attributes and no '
          'SgsBorderControl, d width/style/colour on another control, radius (reported only) radius on another control')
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


# ---------------------------------------------------------------------------------------------------------------
# Self-test: every rule fails on a seeded wrong shape, and a right shape passes.
# ---------------------------------------------------------------------------------------------------------------
def _d(*types, enum=None, default=None):
    return {'types': frozenset(types), 'enum': enum, 'default': default}


GOOD = {
    'xBorderWidth': _d('object'),
    'xBorderStyle': _d('string', 'object'),
    'xBorderColour': _d('string', 'object'),
    'xBorderColourHover': _d('string', 'object'),
    'xBorderColourGradient': _d('string', 'object'),
    'xBorderColourHoverGradient': _d('string', 'object'),
    'xBorderRadius': _d('object'),
}


def _misses(attrs, block='b'):
    groups, unr = build_groups(block, attrs)
    return [m['rule'] for g in groups for m in shape_misses(g)], unr


def _php_assembler(prefix, colour):
    return ("<?php $b = sgs_border_element_decls( $attributes, '%s', '.x', array( 'colour' => array( %s ) ) );"
            % (prefix, colour))


def self_test():
    failed = 0

    def expect(label, cond):
        nonlocal failed
        print(('ok    ' if cond else 'FAIL  ') + label)
        if not cond:
            failed += 1

    rules, unr = _misses(GOOD)
    expect('a group on the target shape has no miss and nothing unrecognised', rules == [] and unr == [])
    seeded = {
        'width-shape': ('xBorderWidth', _d('string')),
        'style-shape': ('xBorderStyle', _d('string')),
        'style-enum': ('xBorderStyle', _d('string', 'object', enum=['solid', 'dashed'])),
        'colour-shape': ('xBorderColour', _d('string')),
        'colour-hover-shape': ('xBorderColourHover', _d('string')),
        'gradient-shape': ('xBorderColourGradient', _d('string')),
        'hover-gradient-shape': ('xBorderColourHoverGradient', _d('string')),
        'radius-shape': ('xBorderRadius', _d('string')),
    }
    for rule, (attr, wrong) in seeded.items():
        rules, _ = _misses(dict(GOOD, **{attr: wrong}))
        expect('%s fails on a seeded wrong shape' % rule, rule in rules)
    no_hover = {k: v for k, v in GOOD.items() if not k.endswith('ColourHover')}
    expect('colour-hover-missing fails when the Hover sibling is absent', 'colour-hover-missing' in _misses(no_hover)[0])
    no_hover_grad = {k: v for k, v in GOOD.items() if not k.endswith('HoverGradient')}
    expect('hover-gradient-missing fails when the hover gradient is absent',
           'hover-gradient-missing' in _misses(no_hover_grad)[0])
    expect('composite-border fails on a {prefix}Border object',
           'composite-border' in _misses({'badgeBorder': _d('object')})[0])
    expect('radius-shape fails on a bare scalar Radius', _misses({'cardRadius': _d('string')})[0] == ['radius-shape'])

    # names: each irregular spelling in use lands in the group it belongs to
    cases = {
        'borderWidth': ('', 'width'), 'borderRadius': ('', 'radius'), 'radius': ('', 'radius'),
        'addToCartColourBorderHover': ('addToCart', 'colourHover'), 'cardRadius': ('card', 'radius'),
        'gridItemBorderGradientHover': ('gridItem', 'hoverGradient'), 'itemBorderHoverGradient': ('item', 'hoverGradient'),
        'actionsBorderTopWidth': ('actionsTop', 'width'), 'sgsSortHoverBorderColour': ('sgsSort', 'colourHover'),
        'itemBorderColourCurrent': ('item', 'extra'), 'featuredRadiusHover': ('featured', 'radiusHover'),
        'groupBorderColourGradientHover': ('group', 'hoverGradient'), 'sgsOptionChosenBorderColour': ('sgsOption', 'extra'),
    }
    for name, want in cases.items():
        expect('name rule: %s -> %s' % (name, want), classify_name(name) == want)
    expect('name rule: an unrelated word is not a border', classify_name('boardMember') is None)
    expect('regular spelling is recognised, ColourBorder is irregular', is_regular('ctaBorderColourHover') and not is_regular('ctaColourBorder'))

    # the corpus control: a border or radius attribute that fits no group is reported, never dropped
    expect('an unrecognised border attribute is reported', _misses({'borderlineThing': _d('string')})[1] == ['borderlineThing'])
    expect('an excluded attribute is skipped only for its own block',
           build_groups('nav-bar-menu', {'triggerMagnetRadius': _d('number')})[1] == []
           and build_groups('other', {'triggerMagnetRadius': _d('number')})[0][0]['roles']['radius']['name'] == 'triggerMagnetRadius')

    # call sites
    jsx = ("<SgsBorderControl widthValues={ a.xBorderWidth ?? {} } onWidthChange={ ( n ) => setAttributes( { xBorderWidth: n } ) }"
           " styleValue={ xBorderStyle } onStyleChange={ ( v ) => setAttributes( { xBorderStyle: v } ) }"
           " colourValue={ xBorderColour } onColourChange={ ( v ) => setAttributes( { xBorderColour: v } ) } />")
    el = jsx_elements(jsx)
    expect('the call-site parser reads one element and its props', len(el) == 1 and 'styleValue' in el[0][1])
    rec = call_site_record('f.js', 1, el[0][1], set(GOOD))
    expect('the call site edits width, style and colour attributes',
           {a for _, _, a in rec['edits']} == {'xBorderWidth', 'xBorderStyle', 'xBorderColour'})
    expect('a call site without colourStates passes no hover', rec['passes_hover'] is False)
    groups, _ = build_groups('b', GOOD)
    expect('site-hover fails on a site that passes no hover', [m['rule'] for m in call_site_misses(groups[0], [rec])].count('site-hover') == 1)
    expect('site-style-options fails on a site that passes style without styleOptions',
           'site-style-options' in [m['rule'] for m in call_site_misses(groups[0], [rec])])
    full = call_site_record('f.js', 1, dict(el[0][1], colourStates='[]', styleOptions='ALL'), set(GOOD))
    expect('a site passing colourStates and styleOptions has no site miss', call_site_misses(groups[0], [full]) == [])
    two = ("<SgsBorderControl widthValues={ aBorderWidth } colourValue={ bBorderColour } onColourChange={ f } />")
    rec2 = reconcile_call_site(call_site_record('g.js', 1, jsx_elements(two)[0][1], {'aBorderWidth', 'bBorderColour'}) | {'block': 'b'}, {'b': {'attrs': {}}}, {})
    expect('a call site spanning two prefixes is reported', any('span 2 groups' in d for d in rec2['disagreements']))
    rec3 = reconcile_call_site(call_site_record('g.js', 1, jsx_elements("<SgsBorderControl widthValues={ aBorderColour } />")[0][1], {'aBorderColour'}) | {'block': 'b'}, {'b': {'attrs': {}}}, {})
    expect('a prop given an attribute of another role is a disagreement', any('reads as colour' in d for d in rec3['disagreements']))

    # render paths
    calls_ = assembler_calls(_php_assembler('cta', "'base' => 'ctaBorderColour', 'gradient' => 'ctaBorderColourGradient'"))
    expect('the assembler call is read with its prefix and colour map',
           calls_ == [{'prefix': 'cta', 'radius': 'true', 'colour': {'base': 'ctaBorderColour', 'gradient': 'ctaBorderColourGradient'}}])
    g = {'block': 'b', 'prefix': 'cta', 'roles': {k: dict(v, name=k) for k, v in {'colour': GOOD['xBorderColour'], 'colourHover': GOOD['xBorderColourHover']}.items()}, 'extras': [], 'composites': []}
    idx = RenderIndex()
    idx._raw['p'] = idx._clean['p'] = BE.ASSEMBLER
    idx._calls['p'] = assembler_calls(_php_assembler('cta', "'base' => 'colour'"))
    idx._q['p'] = set()
    r = render_path(g, idx, php_files=['p'])
    expect('render-hover-unmapped fails when the colour map omits the Hover attribute',
           [m['rule'] for m in render_misses(g, r, {})] == ['render-hover-unmapped'])
    expect('render-not-assembler fails for a group painted outside the assembler and an exception clears it',
           [m['rule'] for m in render_misses(g, dict(r, kind='other', how='hand-built', not_in_assembler=['colour'], hover_unmapped=[]), {})] == ['render-not-assembler']
           and render_misses(g, dict(r, kind='other', how='hand-built', not_in_assembler=['colour'], hover_unmapped=[]),
                             {'render_path': [{'block': 'b', 'prefix': 'cta', 'reason': 'x'}]}) == [])

    # border UI that is not SgsBorderControl: one seeded case of each kind
    blk = {'x': {'attrs': {'xBorderStyle': _d('string'), 'xBorderWidth': _d('object'), 'xRadius': _d('string')},
                 'native': False, 'path': 'src/blocks/x/block.json'}}
    covered = [('src/blocks/x/edit.js', 1, 'SgsBorderControl', {'styleValue': 'xBorderStyle'})]

    def ui(elements, blocks=blk, sites=(), wrappers=None):
        return ui_findings(blocks, {}, list(sites), wrappers or {}, elements)

    def kinds(found):
        return sorted(f['kind'] for f in found)

    expect('ui-a fails on a BorderStyleControl mounted outside the colour popover',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'BorderStyleControl', {'value': 'xBorderStyle'})])) == ['a'])
    expect('ui-a ignores the colour popover internals',
           ui(covered + [('src/components/DesignTokenPicker.js', 9, 'BorderStyleControl', {'value': 'borderStyle'})]) == [])
    expect('ui-b fails on a native BorderBoxControl element',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'BorderBoxControl', {'value': 'xBorderWidth'})])) == ['b'])
    expect('ui-b fails on native border support in block.json',
           kinds(ui(covered, dict(blk, x=dict(blk['x'], native=True)))) == ['b'])
    expect('ui-c fails on a block with border attributes and no SgsBorderControl', kinds(ui([])) == ['c'])
    expect('ui-c is cleared by an SgsBorderControl in the block folder', ui(covered) == [])
    gen = {'y': {'attrs': {'yBorderWidth': dict(_d('object'), generated='media-atoms')}, 'native': False, 'path': 'y'}}
    expect('ui-c names a shared kit that mounts no SgsBorderControl',
           [f['kind'] for f in ui([], gen)] == ['c'] and 'media-atoms (no SgsBorderControl)' in ui([], gen)[0]['how'])
    kit = [('src/components/MediaElementPanel.js', 1, 'SgsBorderControl', {})]
    expect('ui-c is cleared by a shared kit that mounts SgsBorderControl', ui(kit, gen) == [])
    expect('ui-d fails on a SelectControl editing a border style',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'SelectControl', {'value': 'xBorderStyle', 'label': 'xBorderWidth'})])) == ['d'])
    expect('a radius on another control is reported as radius, not d',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'SgsLengthControl', {'value': 'xRadius'})])) == ['radius'])
    expect('a wrapper around SgsBorderControl is not a finding',
           ui(covered + [('src/blocks/x/edit.js', 9, 'PillBorder', {'xBorderStyle': 'xBorderStyle'})], wrappers={'PillBorder': 'f'}) == [])
    expect('a commented-out element is not read',
           'BorderStyleControl' not in strip_js_comments('a /* <BorderStyleControl value={ x } /> */ b // <BorderBoxControl />'))
    expect('a quoted prefix literal is marked as a string prop', parse_props(' prefix="cta" label={ x }')['prefix'] == "'cta'")
    fake = {'groups': [], 'blocks': {}, 'sites': [], 'unrecognised': [], 'excluded_missing': [], 'ui': ui(covered + [('f.js', 1, 'BorderStyleControl', {'value': 'xBorderStyle'})])}
    expect('--check fails while a border UI that is not SgsBorderControl exists', any('ui-a' in p for p in problems(fake)))
    expect('--check passes on a clean census', problems(dict(fake, ui=[])) == [])

    # the real tree: every exclusion still names an attribute, and the corpus reconciles
    blocks = load_blocks()
    expect('every EXCLUDED attribute still exists', all(a in blocks.get(b, {}).get('attrs', {}) for b, a in EXCLUDED))
    expect('block.json files were found', len(blocks) > 50)
    wide = sum(1 for d in blocks.values() for a in d['attrs'] if MENTIONS.search(a))
    placed = 0
    for block, data in blocks.items():
        gs, unr = build_groups(block, data['attrs'])
        placed += sum(len(g['roles']) + len(g['extras']) + len(g['composites']) for g in gs) + len(unr)
    placed += sum(1 for (b, a) in EXCLUDED if a in blocks.get(b, {}).get('attrs', {}))
    expect('every attribute that mentions border or radius is in a group, unrecognised or excluded (%d)' % wide, placed == wide)
    print('self-test: %s' % ('FAILED (%d)' % failed if failed else 'passed'))
    return 1 if failed else 0


def main():
    ap = argparse.ArgumentParser(description='Border-settings detector: survey, check, self-test.')
    ap.add_argument('--survey', action='store_true')
    ap.add_argument('--json', metavar='PATH', help='write the census as JSON to PATH (- for stdout); implies --survey')
    ap.add_argument('--check', action='store_true', help='exit 1 while any group misses the target shape')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    if a.check:
        return check()
    if a.survey or a.json:
        survey(a.json)
        return 0
    ap.print_help()
    return 2


if __name__ == '__main__':
    sys.exit(main())
