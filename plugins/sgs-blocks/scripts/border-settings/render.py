"""Border settings, part 3: how each group is painted in PHP.

The assembler-call reader, the per-file index, render_path (assembler, generated package, other) and the render rules
(render-not-assembler, render-hover-unmapped). Reuses scripts/migrate-border-element.py for the PHP parsing.
"""
import importlib.util
import os
import re
from names import EXT_BLOCK, PLUGIN, QUOTED, read, rel


def _load_element_census():
    """scripts/migrate-border-element.py as a module (its parsing is reused, not copied)."""
    path = os.path.join(PLUGIN, 'scripts', 'migrate-border-element.py')
    spec = importlib.util.spec_from_file_location('migrate_border_element', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


BE = _load_element_census()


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
        options = args[3] if len(args) > 3 else ''
        rm = BE.RADIUS_ENTRY.search(options)
        colour = {}
        for key, name in re.findall(r"'(base|hover|gradient|hover_gradient)'\s*=>\s*'(\w+)'", options):
            colour[key] = name
        # A call with a variable prefix (a shared kit's painter) has no literal prefix to match; its colour map and radius
        # option are still read, so a kit group is covered only for the slots the painter maps.
        out.append({'prefix': m.group(1) if m else None, 'radius': rm.group(1).strip("'") if rm else 'true', 'colour': colour})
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
        self._raw, self._clean, self._calls, self._els, self._q, self._cq, self._kits = {}, {}, {}, {}, {}, {}, {}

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

    def kit_prefixes(self, path, package):
        """The literal prefixes the file passes to the kit's function (read once per file)."""
        key = (path, package)
        if key not in self._kits:
            call = KIT_CALLS[package]
            text = self.raw(path)
            self._kits[key] = set(call.findall(BE.blank_comments(text))) if any(fn in text for fn in KIT_FUNCTIONS[package]) else set()
        return self._kits[key]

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

# A shared kit's painter: it calls the assembler once with the kit's own attribute keys and a variable prefix and
# selector, so no call carries a block's literal prefix. A group whose roles the kit generates is painted through the
# assembler when its package's painter file calls it.
KIT_PAINTERS = {
    'button-kit': 'includes/helpers-button-style.php',
    'carousel-dots': 'includes/helpers-carousel-dots.php',
    'media-atoms': 'includes/media/atoms/shape.php',
}
# A kit function a block calls with the group's literal prefix: the whole group is the kit's, whether or not the generator marked
# each of its attributes (a block that declares one itself keeps it unmarked).
# sgs_button_kit_css() paints a button's whole look and its border through sgs_button_element_style_css().
KIT_FUNCTIONS = {'button-kit': ('sgs_button_element_style_css', 'sgs_button_kit_css')}
KIT_CALLS = {package: re.compile(r"(?:%s)\(\s*(?:[^,()]|\([^()]*\))+,\s*'(\w*)'" % '|'.join(fns)) for package, fns in KIT_FUNCTIONS.items()}
# A role a kit's painter paints itself with the assembler's own value helpers, because its element is a pseudo-element the
# assembler's hover rules cannot address (the carousel dot's hover colour is read per device by sgs_border_value_tiers() and
# printed by sgs_border_colour_decls() on the hover selector). The role counts as painted only while the painter's code still
# holds every marker named here.
KIT_OWN_PAINTED = {'carousel-dots': {'colourHover': ('sgs_border_value_tiers', 'sgs_border_colour_decls', "'BorderColourHover'")}}
# The assembler colour-map slot that paints each role: a kit paints a role only when its painter's call maps that slot.
SLOT_ROLES = {'base': 'colour', 'hover': 'colourHover', 'gradient': 'gradient', 'hover_gradient': 'hoverGradient'}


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
    kit_packages = {package for package in gen.values() if package in KIT_PAINTERS}
    for path in (php_files if php_files is not None else php_files_for(block)):
        for package in KIT_CALLS:
            if prefix in index.kit_prefixes(path, package):
                kit_packages.add(package)
    for package in kit_packages:
        painter = KIT_PAINTERS[package]
        # The kit paints a role only when its painter's assembler call maps it: width and style are read whole by any call, the
        # radius unless the call turns it off, each colour role only through its own slot of the colour map.
        painter_calls = index.calls(os.path.join(PLUGIN, painter))
        mapped = {SLOT_ROLES[slot] for call in painter_calls for slot in call['colour']}
        for role in names:
            if not painter_calls:
                break
            own = KIT_OWN_PAINTED.get(package, {}).get(role)
            own_painted = own is not None and all(marker in index.clean(os.path.join(PLUGIN, painter)) for marker in own)
            if role in ('width', 'style') or (role == 'radius' and any(c['radius'] != 'false' for c in painter_calls)) or role in mapped or own_painted:
                covered.setdefault(role, painter)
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
