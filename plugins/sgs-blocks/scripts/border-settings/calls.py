"""Border settings, part 2: the editor side.

The JSX reader, the SgsBorderControl call sites and their wrappers, the call-site rules (site-hover,
site-style-options) and the border UI that is not SgsBorderControl (ui-a to ui-d and radius).
"""
import os
import re
from names import EXCLUDED, EXT_BLOCK, MENTIONS, PLUGIN, QUOTED, build_groups, classify_name, read, rel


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
    'colourHoverValue': 'colourHover', 'onColourHoverChange': 'colourHover',
    'colourHoverGradientValue': 'hoverGradient', 'onColourHoverGradientChange': 'hoverGradient',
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


def closing_brace(s, i):
    """The index of the brace that closes the one at `i`, strings skipped; the text's length when none does."""
    depth, j, n, quote = 0, i, len(s), None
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
    return j


def parse_props(s):
    """{prop: expression text} from the text between the tag name and the closing '>'."""
    props, i, n = {}, 0, len(s)
    while i < n:
        spread = re.compile(r'\s*(?=\{)').match(s, i)
        if spread:  # {...props}: what it holds is not named here; the props after it are read
            i = closing_brace(s, spread.end()) + 1
            continue
        m = re.compile(r'\s*([A-Za-z_][\w-]*)').match(s, i)
        if not m:
            break
        name, i = m.group(1), m.end()
        if i < n and s[i] == '=':
            i += 1
            if s[i] == '{':
                j = closing_brace(s, i)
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
        'passes_hover': 'colourStates' in props or 'onColourHoverChange' in props
        or re.sub(r'[\s{}]', '', props.get('showColour', '')) == 'false',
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
    """{tag: file} for each component defined in a file that mounts <SgsBorderControl> or another wrapper (a
    component that mounts a wrapper is a wrapper too: ReviewLineBorder mounts TierBorderControl)."""
    out = {}
    sources = js_sources()
    used = {r: set(re.findall(r'<([A-Z][\w]*)(?![\w.])', text)) for r, text in sources.items()
            if r != 'src/components/SgsBorderControl.js'}
    mounted = {'SgsBorderControl'}
    grown = True
    while grown:
        grown = False
        for r, tags in used.items():
            if not tags & mounted:
                continue
            for name in re.findall(r'(?:function|const|class)\s+([A-Z]\w*)', sources[r]):
                if name not in out:
                    out[name] = r
                    mounted.add(name)
                    grown = True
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
    'carousel-dots': ('src/components/CarouselControls.js', 'src/components/carousel-dots/'),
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
        attrs = sorted(a for a in attr_tokens(props, names) if role_of(a) and (block, a) not in EXCLUDED)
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


UI_KINDS = ('a', 'b', 'c', 'd', 'radius')


def ui_exceptions_apply(findings, exceptions):
    """(kept findings, [problem]) after the reasoned entries of exceptions['ui'] ({kind, file, reason}) clear the
    findings of that kind in that file. An entry with no reason clears nothing and is a problem; an entry that
    clears nothing is stale and is a problem."""
    entries = (exceptions or {}).get('ui', [])
    problems, used, drop = [], set(), set()
    for i, e in enumerate(entries):
        if not str(e.get('reason', '')).strip():
            problems.append('ui exception %s %s has no reason' % (e.get('kind'), e.get('file')))
            continue
        drop.add((e.get('kind'), e.get('file')))
    kept = []
    for f in findings:
        if (f['kind'], f['file']) in drop:
            used.add((f['kind'], f['file']))
        else:
            kept.append(f)
    for key in sorted(drop - used):
        problems.append('ui exception %s %s clears no finding (stale: remove it)' % key)
    return kept, problems
