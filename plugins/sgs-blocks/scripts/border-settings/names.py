"""Border settings, part 1: the names, the groups and the target-shape rules.

Paths, the attribute name rule (ROLES, classify_name), the block.json and editor-extension readers, the group builder
and the block.json-layer shape rules. Used by survey.py; see its docstring for what the detector checks.
"""
import glob
import io
import json
import os
import re
import sys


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
sys.path.insert(0, os.path.join(PLUGIN, 'scripts', 'lib'))
import framework_db  # noqa: E402

DB_PATH = framework_db.framework_db_path()
EXT_BLOCK = '(extensions)'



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
    ('edgeColourHover', r'Border' + EDGE + r'Colou?rHover'),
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
    ('nav-bar-menu', 'burgerBar1BorderRadius'): 'rounds bar 1 of the burger icon (a glyph part), not a box border',
    ('nav-bar-menu', 'burgerBar2BorderRadius'): 'rounds bar 2 of the burger icon (a glyph part), not a box border',
    ('nav-bar-menu', 'burgerBar3BorderRadius'): 'rounds bar 3 of the burger icon (a glyph part), not a box border',
    ('nav-bar-menu', 'itemBorderOffset'): 'how far the current and hover line sits off the edge of the item (a distance), not an edge of a box',
    (EXT_BLOCK, 'sgsShopListBoxBorderWidth'): 'the outline thickness of the shop filter list tick box (a 10 to 24px form glyph, read beside its size by css.php::sgs_shop_set_list_css as one length), not a box border: the site-wide tick box look (theme-snapshot settings.custom.choiceControls) owns tick boxes',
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
        if role == 'edgeColourHover':
            # actionsBorderTopColourHover: the hover colour of the edge group actionsTop.
            prefix = prefix + re.search(EDGE, m.group('suffix')).group(0)
            role = 'colourHover'
        elif role in ('width', 'style', 'edgeColour') and re.search(EDGE + r'(?:Width|Style|Colou?r)$', m.group('suffix')):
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


def composite_exceptions(exceptions):
    """{(block, attr): reason} for the reasoned entries of exceptions['composite_border'] (an entry with no reason counts for nothing)."""
    out = {}
    for e in (exceptions or {}).get('composite_border', []):
        if str(e.get('reason', '')).strip():
            out[(e.get('block'), e.get('attr'))] = e['reason']
    return out


ONE_PART_RULES = {'width-shape', 'colour-shape', 'colour-hover-shape', 'colour-hover-missing', 'render-not-assembler'}


def one_part(group):
    """True when a group sets one thing about a line the block draws itself: only its colour (with Hover), or only its width."""
    roles = set(group['roles'])
    return not group['composites'] and (roles in ({'colour'}, {'colour', 'colourHover'}, {'width'}))


def one_part_apply(exceptions, groups, ui):
    """(kept ui findings, [problem]) after the reasoned entries of exceptions['one_part'] ({block, prefix, reason}) clear
    their group's shape and render misses (group['misses'] is edited) and the editor findings that name only its settings.

    An entry holds only while its group stays one part: a group that gains a style, a radius or a second part is a
    border and must meet the full shape. An entry with no reason, or whose group misses nothing, is a problem."""
    problems, cleared = [], set()
    by_key = {(g['block'], g['prefix']): g for g in groups}
    for e in (exceptions or {}).get('one_part', []):
        key = (e.get('block'), e.get('prefix'))
        g = by_key.get(key)
        if not str(e.get('reason', '')).strip():
            problems.append('one_part exception %s.%s has no reason' % key)
        elif g is None:
            problems.append('one_part exception %s.%s names no group (stale: remove it)' % key)
        elif not one_part(g):
            problems.append('one_part exception %s.%s: the group sets more than one part of its line now, so it needs the full border shape' % key)
        elif not any(m['rule'] in ONE_PART_RULES for m in g['misses']):
            problems.append('one_part exception %s.%s clears nothing (stale: remove it)' % key)
        else:
            g['misses'] = [m for m in g['misses'] if m['rule'] not in ONE_PART_RULES]
            cleared |= {(g['block'], d['name']) for d in g['roles'].values()}
    kept = [f for f in ui if not (f['kind'] == 'd' and f['attrs'] and all((f['block'], a) in cleared for a in f['attrs']))]
    return kept, problems


def exception_problems(exceptions, groups):
    """[str] for composite_border entries that lack a reason or no longer name a composite attribute of their block."""
    live = {(g['block'], name) for g in groups for name in g['composites']}
    out = []
    for e in (exceptions or {}).get('composite_border', []):
        key = (e.get('block'), e.get('attr'))
        if not str(e.get('reason', '')).strip():
            out.append('composite_border exception %s.%s has no reason' % key)
        if key not in live:
            out.append('composite_border exception %s.%s names no composite border attribute (stale: remove it)' % key)
    return out


def shape_misses(group, exceptions=None):
    """[{rule, attr, detail}] for one group against the target shape (block.json layer only).

    A composite border attribute is cleared only by a reasoned entry in exceptions['composite_border'] ({block, attr, reason})."""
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
    excused = composite_exceptions(exceptions)
    for name in group['composites']:
        if (group['block'], name) in excused:
            continue
        out.append({'rule': 'composite-border', 'attr': name, 'detail': 'a border object / edge, not the width, style, colour shape'})
    return out


QUOTED = re.compile(r"""['"](\w+)['"]""")
