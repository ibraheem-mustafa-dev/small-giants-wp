"""The site look: what each SGS block looks like by default on one site, worked out offline from the block's code and the
site's theme snapshot (setting-record plan, Task 4; Bean 2026-11-23). It replaces calibration's browser-measured default
paint: no site, no browser.

Each block is rendered from the current code through the setting record's own runner (setting-record/render.py, renders
cached by code version), drawn inside its fixture's parents and the page frame as the record's proof draws it
(setting-record/proof.py::Pages), and its rules are ranked against the site's CSS by the record's cascade reader
(setting-record/computed.py::Page). The site's CSS is what WordPress prints for the site: the theme's theme.json with the
snapshot merged over it, turned into global styles (presets, element styles for buttons, links and headings, core block
styles: setting-record/theme.py::global_css), the theme's colour roles and type scale, its front-end stylesheets, and the
snapshot's own custom CSS (`styles.css`).

Output per block, in the shape the cloning route reads (scripts/computed-route/lib/cache.mjs::loadCalibration):
  elements[path][width][property] for widths 375, 768 and 1440, paths named as the route names them
  (scripts/parity/lib/ref-trace.mjs::elementPath, ported in element_path), with `_tag`, `_own:<property>`, `_fs`,
  `_parentDisplay` and `_position` on the default renders; `<path>::before` / `::after` where content is drawn; `@controls`
  for a panel the block opens that sits outside its root, `@companion` for a piece the block prints elsewhere (its instance
  class), `@scrim` for its scrim. paintStates[name] = {when, elements, pathClasses, replaces?} for the record fixture's paint states (a part only a state draws, such as the class a
  text glyph carries, is named by that state's pathClasses).
  pathClasses[path] the element's classes; pathAttrs[path] the attributes a rule of the site's CSS tests that the element
  carries (tested_attrs: an item saved open is `{open: ''}`, the current link `{aria-current: 'page'}`), so a reader can
  place a setting a selector keys on such an attribute only where it holds.
A path keeps the reading of the first variant that draws it (as calibration did). Sizes the reader cannot lay out (an
`auto` width) stay as the cascade gives them; the route compares sizes as declared.

This folder is apart from setting-record/ on purpose: setting-record/stamp.py hashes every module there as the check's own
code, so a file added there would mark every record stale.

Usage:
  python site_look.py --snapshot sites/<client>/theme-snapshot.json --site <site> --out DIR [--blocks sgs/a,sgs/b | --all]
                      [--woocommerce] [--jobs N] [--check-parts]
--check-parts is the completeness check: every part of the block's own the setting record places (`sgs-<block>__<part>`) is drawn
by at least one render the look read (the default renders and the pages that set a setting: `undrawnParts` names the rest), or
is listed in unreachable-parts.json with the reason no offline render draws it (`conditionalParts` holds the parts only those
pages draw).
"""
from __future__ import annotations

import argparse
import ast
import copy
import functools
import hashlib
import json
import re
import sys
import time
import uuid
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parents[1]
REPO = PLUGIN.parents[1]
SETREC = PLUGIN / 'scripts' / 'setting-record'
HOVER_PARTS_FILE = PLUGIN / 'includes' / 'class-sgs-button-hover-parts.php'
sys.path.insert(0, str(SETREC))
sys.path.insert(0, str(PLUGIN / 'scripts' / 'lib'))

from machine_cores import default_workers  # noqa: E402
from worker_pool import exit_with_parent  # noqa: E402
import computed as CP  # noqa: E402
import host_block as H  # noqa: E402
import instances as I  # noqa: E402
import look_inputs as LI  # noqa: E402
import proof as PF  # noqa: E402
import render as RN  # noqa: E402
import stamp as ST  # noqa: E402
import theme as TH  # noqa: E402
from bs4 import Tag  # noqa: E402
from look_inputs import file_md5  # noqa: E402

FORMAT = 1
# SITE_LOOK_MUTATE=<mechanism> switches one mechanism off, so its must-fail test can be seen failing (tests/test_site_look.py)
import os as _os  # noqa: E402
MUTATE = set(filter(None, (_os.environ.get('SITE_LOOK_MUTATE') or '').split(',')))
WIDTHS = (375, 768, 1440)
ROUTE = REPO / 'scripts' / 'computed-route'
PROPS_FILE = HERE / 'props.json'
FIXTURES = SETREC / 'fixtures.json'
HOST_CSS = HERE / 'host-css'  # WooCommerce's stylesheets for the host blocks (capture_host_css.py)
FIXTURES_DIR = SETREC  # a fixture's harness files are named relative to fixtures.json's folder
BEM = re.compile(r'^sgs-[a-z0-9-]+(__[a-z0-9-]+)?$')
UID = re.compile(r'-[0-9a-f]{8}$')
UID_CLASS = re.compile(r'^sgs-[a-z0-9-]+-[0-9a-f]{8}$')
# Inherited properties the cascade reader does not compute (computed.py::INITIAL lacks them): kept here, not added there,
# because a change to setting-record/ marks every record stale.
EXTRA_INHERITED = {'font-style': 'normal', 'text-shadow': 'none'}


# ---------------------------------------------------------------- the cascade's selections, shared by pages of one markup

import cascade as C  # noqa: E402

# Selections shared between the pages of one markup are cascade.py's (SelectMemo, Cascade.memo); build_block sets the memo.
SelectMemo, MemoCascade, SELECT_KEEP = C.SelectMemo, C.Cascade, C.SELECT_KEEP
if 'select-memo' in MUTATE:
    C.SelectMemo.picks = lambda self, soup: {}


def builder_hash(files=None) -> str:
    """The hash of this builder and the record modules it reads (`files`, default those), so a change to the code of either
    rebuilds every site look; an edit to a comment or a docstring does not (setting-record/stamp.py::code_hash)."""
    h = hashlib.sha256()
    for f in sorted(files if files is not None else [Path(__file__), PROPS_FILE, HOVER_PARTS_FILE, *SETREC.glob('*.py')]):
        h.update(f.name.encode())
        h.update(ST.code_hash(f).encode())
    return h.hexdigest()[:16]


# ---------------------------------------------------------------- the site's CSS


def deep_merge(base, over):
    """A snapshot over theme.json the way the site's global styles override the theme: objects merge key by key, any other
    value (a preset list included) is replaced."""
    if isinstance(base, dict) and isinstance(over, dict):
        out = dict(base)
        for k, v in over.items():
            out[k] = deep_merge(base.get(k), v) if k in base else copy.deepcopy(v)
        return out
    return copy.deepcopy(over)


# WordPress's own element defaults (wp-includes/theme.json::styles.elements), which every theme's theme.json is merged over: an
# element a theme gives no border width prints `border-width:0`, not the browser's 2px outset button edge.
CORE_STYLES = {'elements': {'button': {
    'border': {'width': '0'},
    'typography': {'fontSize': 'inherit', 'fontFamily': 'inherit', 'fontStyle': 'inherit', 'fontWeight': 'inherit', 'letterSpacing': 'inherit',
                   'textTransform': 'inherit', 'lineHeight': 'inherit', 'textDecoration': 'none'}}}}


@functools.lru_cache(maxsize=None)
def hover_parts(presets: str) -> str:
    """The movement parts the plugin publishes from each button preset's `hover-transform` (`hover-lift`, `hover-scale`,
    `hover-rotate`), which block stylesheets move their buttons by. PHP runs `Sgs_Button_Hover_Parts::derive`; JSON in and out."""
    import subprocess
    code = ("define('ABSPATH', 1); require $argv[1]; "
            "echo json_encode(\\SGS\\Blocks\\Sgs_Button_Hover_Parts::derive(json_decode(file_get_contents('php://stdin'), true)));")
    return subprocess.run(['php', '-r', code, '--', str(HOVER_PARTS_FILE)], input=presets, capture_output=True, encoding='utf-8', check=True).stdout


def site_theme(snapshot: dict) -> dict:
    theme = json.loads((REPO / TH.THEME_REL / 'theme.json').read_text(encoding='utf-8'))
    if 'core-styles' not in MUTATE:
        theme = deep_merge({'styles': CORE_STYLES}, theme)
    if 'snapshot' not in MUTATE:
        theme = deep_merge(theme, {k: snapshot[k] for k in ('settings', 'styles') if k in snapshot})
    presets = ((theme.get('settings') or {}).get('custom') or {}).get('buttonPresets')
    parts = json.loads(hover_parts(json.dumps(presets))) if presets and 'hover-parts' not in MUTATE else None
    return deep_merge(theme, {'settings': {'custom': {'buttonPresets': parts}}}) if parts else theme


def site_css(snapshot: dict, woocommerce: bool = False) -> str:
    """The CSS WordPress prints for the site, in page order: global styles, colour roles, the theme's front-end sheets,
    the type scale, the snapshot's custom CSS (WordPress prints `styles.css` after the global styles)."""
    theme = site_theme(snapshot)
    parts = [TH.global_css(theme), TH.colour_roles_css(theme)]
    theme_dir = REPO / TH.THEME_REL
    parts += [f.read_text(encoding='utf-8') for f in TH.front_end_sheets(theme_dir)]
    if woocommerce:
        wc = theme_dir / 'assets' / 'css' / 'woocommerce.css'
        if wc.is_file():
            parts.append(wc.read_text(encoding='utf-8'))
    parts.append(TH.type_scale_ranges_css(theme))
    custom = (snapshot.get('styles') or {}).get('css')
    if custom and 'custom-css' not in MUTATE:
        parts.append(custom)
    return '\n'.join(p for p in parts if p)


def host_css(short: str) -> str:
    """WooCommerce's own rules for a host block (host-css/<short>.css, written by capture_host_css.py); '' for an sgs block. A
    page prints them ahead of the theme's sheets, so they are the first author sheet a host block's look is ranked under."""
    if not H.is_host(short) or 'host-css' in MUTATE:
        return ''
    f = HOST_CSS / f'{H.short_of(short)}.css'
    if not f.is_file():
        raise FileNotFoundError(f'{H.slug_of(short)} has no captured WooCommerce stylesheet {f.name}: python site-look/capture_host_css.py --site <scratch copy>')
    return f.read_text(encoding='utf-8')


def site_layout(snapshot: dict) -> dict:
    """theme.py::layout for the merged theme: content and wide size, and the root padding at each sampled width."""
    theme = site_theme(snapshot)
    lay = theme['settings'].get('layout', {})
    gutter = (theme['settings'].get('custom') or {}).get('gutter') or {}
    base = (theme.get('styles', {}).get('spacing', {}).get('padding') or {}).get('left', '0px')
    pad = {}
    for w in WIDTHS:
        tier = 'mobile' if w < 768 else 'tablet' if w < 1024 else 'desktop'
        pad[w] = TH.to_px(TH._resolve_vars(gutter.get(tier, base), theme), w)
    return {'contentSize': TH.to_px(TH._resolve_vars(lay['contentSize'], theme), 1440),
            'wideSize': TH.to_px(TH._resolve_vars(lay['wideSize'], theme), 1440), 'rootPadding': pad}


# ---------------------------------------------------------------- the route's names


def load_props() -> dict:
    """The properties calibration read, from the route (lib/calibrate-props.mjs), kept beside this file so a build needs no
    Node: READ_PROPS, CAL_PSEUDO_PROPS, TEXT_PSEUDO_PROPS, OWN_INHERITED."""
    return json.loads(PROPS_FILE.read_text(encoding='utf-8'))


def _children(el) -> list:
    return [c for c in el.children if isinstance(c, Tag)]


def element_path(el, ref) -> str:
    """scripts/parity/lib/ref-trace.mjs::elementPath: each step is the element's own sgs- class (a block or BEM class, not a
    modifier, not an instance id) or else its tag, with :nth-of-type(n) when the parent has two or more children that the
    step would also name."""
    def step(e):
        bem = next((c for c in (e.get('class') or []) if BEM.match(c) and '--' not in c and not UID.search(c)), None)
        base = f'.{bem}' if bem else e.name
        p = e.parent
        if not isinstance(p, Tag) or p.name == '[document]':
            return base
        kids = _children(p)
        same = [s for s in kids if (bem in (s.get('class') or [])) if bem] if bem else [s for s in kids if s.name == e.name]
        if len(same) < 2:
            return base
        of_type = [s for s in kids if s.name == e.name]
        return f'{base}:nth-of-type({of_type.index(e) + 1})'
    steps = []
    e = el
    while e is not None and e is not ref:
        steps.insert(0, step(e))
        e = e.parent if isinstance(e.parent, Tag) else None
    return ' > '.join(steps)


# ---------------------------------------------------------------- reading one page


MATH = re.compile(r'\s*(clamp|min|max|calc)\(.*\)\s*')


def _math(v, width):
    """A length the cascade reader left as a math function (math written straight inside clamp(), which it does not
    evaluate) computed to px the way the browser computes it (theme.py::to_px evaluates clamp, min, max and calc)."""
    if isinstance(v, str) and MATH.fullmatch(v):
        try:
            return CP.fmt_px(TH.to_px(v, width))
        except ValueError:  # not a length after all (a colour or a time): kept as the reader gave it
            return v
    return v


def _value(page, el, pseudo, prop, width, parent_vals):
    return _math(_value_raw(page, el, pseudo, prop, width, parent_vals), width)


def _value_raw(page, el, pseudo, prop, width, parent_vals):
    if prop == 'font-size':
        # the reader computes a font size through its own length reader, which falls back to the parent's size on math
        # written inside clamp(); a declared math font size is evaluated here instead
        raw = page.raw(el, pseudo, width).get('font-size')
        if isinstance(raw, str) and MATH.fullmatch(raw):
            return raw
    if prop == 'gap':
        # the reader expands the shorthand into its longhands; the browser serialises it back (one value when both agree)
        comp = page.computed(el, pseudo, width)
        row, col = comp.get('row-gap'), comp.get('column-gap')
        return row if row == col else f'{row} {col}'
    if prop in CP.INITIAL:
        return page.computed(el, pseudo, width).get(prop)
    raw = page.raw(el, pseudo, width).get(prop)
    if prop in EXTRA_INHERITED:
        if raw in (None, 'inherit', 'unset'):
            return parent_vals.get(prop, EXTRA_INHERITED[prop]) if parent_vals is not None else EXTRA_INHERITED[prop]
        return EXTRA_INHERITED[prop] if raw == 'initial' else raw
    return raw


def read_element(page, el, width: int, props: list, own_props: list, with_own: bool, parent_vals) -> dict:
    out, computed = {}, page.computed(el, None, width)
    for p in props:
        if p in CP.INITIAL and p not in ('font-size', 'gap'):  # most of them, read straight from the computed values
            v = computed.get(p)
            if isinstance(v, str) and '(' in v:
                v = _math(v, width)
        else:
            v = _value(page, el, None, p, width, parent_vals)
        if v is not None:
            out[p] = v
    out['_tag'] = el.name
    if with_own:
        comp = page.computed(el, None, width)
        raw = page.raw(el, None, width)
        own = {f'_own:{p}': out[p] for p in own_props if p in out and raw.get(p) not in (None, 'inherit', 'unset')}
        if own:
            own['_fs'] = comp.get('font-size')
        out.update(own)
        for p in ('min-height', 'min-width'):
            if raw.get(p) not in (None, 'auto', 'initial', 'unset'):
                out[f'_own:{p}'] = comp.get(p)
        parent = el.parent
        out['_parentDisplay'] = page.computed(parent, None, width).get('display', 'block') if isinstance(parent, Tag) and parent.name != '[document]' else 'block'
        out['_position'] = comp.get('position')
    return out


def collect(page, top, prefix: str, els: dict, props: dict, with_own: bool, only=None, widths=WIDTHS) -> None:
    """Every element of `top` (itself included) at every width, keyed as the route keys it, with its drawn pseudo-elements;
    a key already read (by an earlier variant) is kept. `only`: ({paths}, [longhands]) reads just those paths and those of the
    longhands the full read would have taken (a choice setting's own placements), the values exactly as the full read gives them."""
    nodes = [top, *top.find_all(True)]
    for el in nodes:
        p = element_path(el, top)
        key = (f'{prefix} > {p}' if p else prefix) if prefix else p
        if key in els or el.name in ('style', 'script', 'template'):
            continue
        if only is not None and key not in only[0] and f'{key}::before' not in only[0] and f'{key}::after' not in only[0]:
            continue
        read_props = props['read'] if only is None else [q for q in only[1] if q in props['read']]
        pseudo_props = props['pseudo'] if only is None else [q for q in only[1] if q in props['pseudo']]
        if only is None or key in only[0]:
            byw = {}
            for w in widths:
                parent_vals = None
                if isinstance(el.parent, Tag) and el.parent.name != '[document]' and (only is None or any(q in EXTRA_INHERITED for q in read_props)):
                    parent_vals = {q: _value(page, el.parent, None, q, w, None) for q in EXTRA_INHERITED}
                byw[str(w)] = read_element(page, el, w, read_props, props['own'], with_own, parent_vals)
            els[key] = byw
        for ps in ('before', 'after'):
            if only is not None and f'{key}::{ps}' not in only[0]:
                continue
            if all(page.computed(el, ps, w).get('_absent') for w in widths):
                continue
            els[f'{key}::{ps}'] = {str(w): {q: v for q in pseudo_props if (v := _value(page, el, ps, q, w, None)) is not None} for w in widths}
        if only is None and el.name in ('input', 'textarea'):
            els[f'{key}::placeholder'] = {str(w): {q: v for q in props['text'] if (v := _value(page, el, 'placeholder', q, w, None)) is not None} for w in widths}


def path_classes(page, out: dict) -> None:
    """{path: [classes]} for every element read_page keys (a path keeps the first variant's element)."""
    root = page.root
    if root is None:
        return

    def walk(top, prefix):
        for el in [top, *top.find_all(True)]:
            p = element_path(el, top)
            key = (f'{prefix} > {p}' if p else prefix) if prefix else p
            if key not in out and el.name not in ('style', 'script', 'template'):
                out[key] = list(el.get('class') or [])
    walk(root, '')
    for n, t in enumerate(controlled(page, root), 1):
        walk(t, '@controls' if n == 1 else f'@controls:{n}')


# An attribute a rule's selector tests: `[open]`, `[aria-current="page"]`, `[data-x~="y"]`.
ATTR_SELECTOR = re.compile(r'\[\s*([A-Za-z_][\w:-]*)\s*(?:[~|^$*]?=|\])')


DECLARATIONS = re.compile(r'\{[^{}]*\}')


def selectors_only(css: str) -> str:
    """The CSS with every declaration block emptied, innermost first (`[full-start]` in a grid template is a value, not a
    selector), so what is left is selectors and at-rule preludes."""
    text = re.sub(r'/\*.*?\*/', '', css or '', flags=re.S)
    while True:
        out = DECLARATIONS.sub('{}', text)
        if out == text:
            return out
        text = out.replace('{}', '\x00')


def tested_attrs(texts) -> set:
    """The attribute names a rule of the page's CSS tests in its selectors (`class` and `style` aside: the classes are
    pathClasses), the attributes that decide which rules an element matches, such as the open item of an accordion or
    the current link."""
    return {m.group(1).lower() for t in texts for m in ATTR_SELECTOR.finditer(selectors_only(t))} - {'class', 'style'}


def path_structure(page) -> dict:
    """{path: {tag, classes, parent, siblings}} for every element read_page keys, on one page: the element's tag and
    classes, the path of the element it sits in (None for a root, a `@controls` panel or a companion) and the paths of the
    elements beside it in that parent, in document order."""
    root = page.root
    out = {}
    if root is None:
        return out

    def walk(top, prefix):
        keys = {}
        nodes = [top, *top.find_all(True)]
        for el in nodes:
            if el.name not in ('style', 'script', 'template'):
                p = element_path(el, top)
                keys[id(el)] = (f'{prefix} > {p}' if p else prefix) if prefix else p
        for el in nodes:
            key = keys.get(id(el))
            if key is None or key in out:
                continue
            par = el.parent if el is not top and isinstance(el.parent, Tag) else None
            out[key] = {'tag': el.name, 'classes': list(el.get('class') or []),
                        'parent': keys.get(id(par)) if par is not None else None,
                        'siblings': [keys[id(s)] for s in _children(par) if s is not el and id(s) in keys] if par is not None else []}
    walk(root, '')
    for n, t in enumerate(controlled(page, root), 1):
        walk(t, '@controls' if n == 1 else f'@controls:{n}')
    return out


def conditional_parts(seen: dict, elements: dict, setting_of: dict) -> dict:
    """The element paths the pages read beside the default ones draw that the default look lacks, with where each sits:
    {path: {tag, classes, parent, siblings, firstJob, setting}}. seen: {job: path_structure of that page}; setting_of:
    {job: the setting its marker changed}. A part a setting switches on (a trailing icon, a badge, a drawer's open panel)
    is drawn only by the page that sets it, so the default look cannot place a draft element there, but a reader that
    finds the default parts fail can offer these (`firstJob` is the first such page, in job order)."""
    out = {}
    for job in sorted(seen):
        for path, st in seen[job].items():
            if path not in elements and path not in out:
                out[path] = {**st, 'firstJob': job, 'setting': setting_of.get(job)}
    return out


def path_attrs(page, out: dict, names: set) -> None:
    """{path: {attribute: value}} for every element read_page keys that carries an attribute in `names` (a path keeps
    the first variant's element; an element with none is left out)."""
    root = page.root
    if root is None:
        return

    def walk(top, prefix):
        for el in [top, *top.find_all(True)]:
            p = element_path(el, top)
            key = (f'{prefix} > {p}' if p else prefix) if prefix else p
            if key in out or el.name in ('style', 'script', 'template'):
                continue
            got = {a: (' '.join(v) if isinstance(v, list) else str(v)) for a, v in el.attrs.items() if a.lower() in names}
            out[key] = got
    walk(root, '')
    for n, t in enumerate(controlled(page, root), 1):
        walk(t, '@controls' if n == 1 else f'@controls:{n}')


def read_page(page, els: dict, props: dict, with_own: bool, only=None, widths=WIDTHS) -> None:
    root = page.root
    if root is None:
        return
    collect(page, root, '', els, props, with_own, only, widths)
    for n, t in enumerate(controlled(page, root), 1):
        collect(page, t, '@controls' if n == 1 else f'@controls:{n}', els, props, with_own, only, widths)
    uid = next((c for c in (root.get('class') or []) if UID_CLASS.match(c)), None)
    if uid:
        k = 0
        for c in page.soup.select(f'.{uid}'):
            if c is root or _inside(c, root) or _inside(root, c):
                continue
            k += 1
            collect(page, c, '@companion' if k == 1 else f'@companion:{k}', els, props, with_own, only, widths)
        scrim = page.soup.select_one(f'.{uid}-scrim')
        if scrim is not None and not _inside(scrim, root):
            collect(page, scrim, '@scrim', els, props, with_own, only, widths)


SECTION_MARK = '<!--sgs-site-look-block-->'
# The section shell's root carries this attribute (no stylesheet tests it), so the reader never takes the shell for the block.
SECTION_ROOT_ATTR = 'data-sgs-site-look-section'


def section_shell(outside):
    """(before, after, css): an sgs/container rendered around a marker, the section a block sits in on a page (calibration
    drew every block inside one). The container prints its children from its inner blocks, so the block is handed to it as
    one. What the render read in other blocks goes to `outside`. Raises when the container does not print the block."""
    # its own renderer: a block's fixture can hand the runner options (a render file, stand-ins) meant for that block only
    res = LI.LookRenderer(PLUGIN, {}, FIXTURES_DIR, LI.SECTION, outside).render('sgs/container', RN.with_defaults(PLUGIN, 'container', {}), SECTION_MARK,
                    [{'name': 'core/html', 'attributes': {}, 'html': SECTION_MARK}])
    html = res.get('html', '') if res.get('ok') else ''
    if SECTION_MARK not in html:
        raise RuntimeError(f'sgs/container did not print the block it holds: {(res.get("error") or html)[:200]}')
    before, _, after = html.partition(SECTION_MARK)
    before = re.sub(r'<(?!style\b)([a-z][a-z0-9]*)', lambda m: f'<{m.group(1)} {SECTION_ROOT_ATTR}=""', before, count=1)
    return before, after, res.get('css', '')


def framed(res: dict, section) -> dict:
    """A render drawn inside its section (what wp_footer printed is moved to the end of the page by settle())."""
    if not res.get('ok') or not section:
        return res
    return {**res, 'html': section[0] + res.get('html', '') + section[1], 'css': (res.get('css') or '') + '\n' + section[2]}


def footer_signatures(res: dict) -> list:
    """(tag, classes, id) of each top-level element wp_footer printed. The runner appends the footer's markup to the
    block's, and the Interactivity and post steps rewrite the whole markup afterwards, so the printed pieces are found in
    the page by what they are, not by where the text ends."""
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(res.get('footerHtml') or '', 'html.parser')
    return [(c.name, tuple(c.get('class') or ()), c.get('id')) for c in soup.children
            if isinstance(c, Tag) and c.name not in ('style', 'script', 'link')]


def settle(page, res: dict) -> None:
    """The page as a visitor's browser holds it after load: what wp_footer printed sits at the end of <body> (the runner
    appends it to the block's markup, inside the post content), and the theme's overlay-scroll script has run."""
    import cascade as C
    # The block's root is the element its wrapper attributes print on (WordPress's wp-block-sgs-<name> class), where
    # calibration put its instance class: computed.py::Page takes the first element with the block's own class, which in a
    # block whose wrapper prints only the WordPress class (sgs/icon-list, sgs/business-info) is an inner element.
    # A block drawn in its section is never the section's own container: an sgs/container sits inside the section shell
    # (section_shell), nested as every section of a cloned page sits inside the page's root container, so its default is a
    # nested section's (FR-32-15's section padding skips a section nested in another).
    shell = page.soup.find(attrs={SECTION_ROOT_ATTR: True})
    wrapper = next((w for w in page.soup.select(f'.wp-block-sgs-{page.short}') if w is not shell), None)
    if wrapper is not None and 'wrapper-root' not in MUTATE:
        page.root = wrapper
    moved = False
    if 'footer-move' not in MUTATE:
        content = page.soup.select_one('.entry-content')
        for tag, classes, ident in footer_signatures(res):
            for el in (content.find_all(tag) if content is not None else []):
                if tuple(el.get('class') or ()) == classes and el.get('id') == ident and (page.root is None or not (el is page.root or _inside(el, page.root))):
                    page.soup.body.append(el.extract())
                    moved = True
                    break
    if moved:
        page.cascade = C.Cascade(page.soup, page.rules, page.held)
        page.memo, page.raw_memo = {}, {}
    overlay_scroll(page)
    if 'scroll-row-dots' not in MUTATE:
        scroll_row_dots(page)


def overlay_scroll(page) -> None:
    """What the theme's assets/js/sgs-overlay-scroll.js does on load, applied to the page: every element matching its
    OVERLAY_SELECTORS gains a hidden thumb child and the class sgs-overlay-scroll, plus sgs-overlay-scroll--relative when
    its position is static (the script's mount())."""
    import soupsieve as sv
    import cascade as C
    js = RN.read_same(REPO / TH.THEME_REL / 'assets' / 'js' / 'sgs-overlay-scroll.js').decode('utf-8')
    m = re.search(r'OVERLAY_SELECTORS = \[(.*?)\]\.join', js, flags=re.S)
    if not m:
        raise RuntimeError('sgs-overlay-scroll.js no longer lists OVERLAY_SELECTORS as the builder reads it')
    hits = sv.select(', '.join(re.findall(r"'([^']+)'", m.group(1))), page.soup)
    if not hits:
        return
    statics = [page.computed(el, None, 1440)['position'] == 'static' for el in hits]
    for el, static in zip(hits, statics):
        el.append(page.soup.new_tag('div', attrs={'class': 'sgs-overlay-scroll__thumb', 'aria-hidden': 'true', 'hidden': ''}))
        el['class'] = list(el.get('class', [])) + ['sgs-overlay-scroll'] + (['sgs-overlay-scroll--relative'] if static else [])
    page.cascade = C.Cascade(page.soup, page.rules, page.held)
    page.memo, page.raw_memo = {}, {}


def scroll_row_dots(page) -> None:
    """What src/shared/scroll-row-controls/index.js builds once a sideways row scrolls: the server prints the dot group
    empty and the script adds one button per resting position, the first marked current. Two are added (the current one
    and a resting one), so the look has an element for each dot look a draft row is read against."""
    import cascade as C
    groups = [g for g in page.soup.select('.sgs-container__scroll-nav .sgs-container__dots') if not g.find(True)]
    if not groups:
        return
    js = RN.read_same(PLUGIN / 'src' / 'shared' / 'scroll-row-controls' / 'index.js').decode('utf-8')
    built = re.search(r"dot\.className = '([^']+)'", js)
    current = re.findall(r"classList\.toggle\(\s*'([^']+)',\s*i === active", js)
    if not built or not current:
        raise RuntimeError('scroll-row-controls/index.js no longer builds its dots as the look reads them')
    for group in groups:
        for i in range(2):
            attrs = {'type': 'button', 'class': built.group(1).split() + (current if i == 0 else []),
                     'aria-label': group.get('data-sgs-dot-label', 'Go to position %d').replace('%d', str(i + 1))}
            if i == 0:
                attrs['aria-current'] = 'true'
            group.append(page.soup.new_tag('button', attrs=attrs))
    page.cascade = C.Cascade(page.soup, page.rules, page.held)
    page.memo, page.raw_memo = {}, {}


def _inside(el, anc) -> bool:
    e = el.parent
    while isinstance(e, Tag):
        if e is anc:
            return True
        e = e.parent
    return False


# ---------------------------------------------------------------- one block


def look_plan(short: str, fixtures: dict) -> dict:
    """The renders of a block's default look: each variant and each paint state of its fixture, {'fixture', 'instances'}. The
    fixture's `attributes` alone, as a new node renders the block, never the `checkAttributes` the record check adds to test
    a part's settings (a shown label or a background image would be a part the draft's element lacks). Planned with no
    settings: the check's plan (instances.py::plan) searches every block's code for the values a setting takes, and the
    look reads its settings from the route's plan instead (bridge_plan)."""
    fixture = fixtures.get(H.slug_of(short)) or {'attributes': {}, 'variants': [{}]}
    fixture = I.check_fixture(fixture) if 'plain-fixture' in MUTATE else {k: v for k, v in fixture.items() if k != 'checkAttributes'}
    return I.plan_block({'name': H.slug_of(short), 'attributes': {}}, fixture, places={}, shapes={}, extensions={}, plugin=PLUGIN)


def drawn(short: str, snapshot_file: Path, woocommerce: bool, marked=()) -> tuple:
    """(plan, renderer, outside, {job: render}, pages): the block's default-look renders under the snapshot, with a render
    of each extra instance of `marked` (job `b:<key>`)."""
    snapshot = json.loads(snapshot_file.read_text(encoding='utf-8'))
    pl = look_plan(short, json.loads(FIXTURES.read_text(encoding='utf-8')))
    fixture = pl['fixture']
    outside = LI.Outside(PLUGIN)
    rn = LI.LookRenderer(PLUGIN, fixture, FIXTURES_DIR, short, outside)
    content, inner = rn.render_inner(fixture.get('inner'))
    if not fixture.get('inner') and fixture.get('content'):
        content = fixture['content']
    children = LI.children_of(fixture)
    jobs = {i['key']: RN.with_defaults(PLUGIN, short, RN.fill(i['attrs'])) for i in pl['instances']}
    jobs.update({f'b:{i["key"]}': RN.with_defaults(PLUGIN, short, RN.fill(i['attrs'])) for i in marked})
    results = rn.render_many(H.slug_of(short), jobs, content, inner)
    # A paint state with its own `harness` stand-ins (a product with options beside the simple one) is drawn under them.
    for st in fixture.get('paintStates') or []:
        key = f"paint-{st['name']}"
        if st.get('harness') and key in jobs:
            other = LI.LookRenderer(PLUGIN, {**fixture, 'harness': {**(fixture.get('harness') or {}), **st['harness']}}, FIXTURES_DIR, short, outside)
            results.update(other.render_many(H.slug_of(short), {key: jobs[key]}, content, inner))
    section = section_shell(outside) if LI.in_section(fixture) and 'section' not in MUTATE else None
    shown = {k: framed(r, section) for k, r in results.items()}
    run = {'plugin': PLUGIN, 'children': children + (['container'] if section else []), 'results': shown, 'jobs': dict(jobs),
           'plan': pl, 'renderer': rn, 'theme_css': '\n'.join(p for p in (host_css(short), site_css(snapshot, woocommerce)) if p), 'layout': site_layout(snapshot)}
    pages = PF.Pages(short, run)
    LI.check_sheets(PLUGIN, short, fixture, run['proofSheetFiles'])
    return pl, rn, outside, results, pages


def default_elements(short: str, snapshot_file: Path, woocommerce: bool, widths) -> dict:
    """{path: {width: {property: value}}}: the block's default look (a look's `elements`) read at `widths`, any screen
    widths (--defaults-at)."""
    props = load_props()
    pl, _rn, _outside, results, pages = drawn(short, snapshot_file, woocommerce)
    reader, elements = Reader(pages, results, props), {}
    for i in sorted((i for i in pl['instances'] if i['isDefault']), key=lambda i: i['variant']):
        if results[i['key']].get('ok'):
            read_page(reader.page(i['key']), elements, props, True, widths=widths)
    return resting(elements, props)


def build_block(short: str, snapshot_file: Path, woocommerce: bool, parts=None, shared=None) -> dict:
    """The block's look under the snapshot. `parts` (default ALL_PARTS) names what is read here: CLIENT_PARTS reads all but
    the value forms and the content facts, which come from `shared` (shared_facts, assembled by with_forms and
    with_content); SHARED_PARTS reads only those two and returns the shared document (shared_doc)."""
    parts = ALL_PARTS if parts is None else parts
    C.Cascade.memo = C.SelectMemo()  # shared between this block's pages only
    props = load_props()
    bridge = bridge_plan(H.slug_of(short), snapshot_file)
    marked = bridge.get('discover', []) + bridge.get('content', []) + bridge.get('forms', []) + bridge.get('states', []) + bridge.get('enums', [])
    pl, rn, outside, results, pages = drawn(short, snapshot_file, woocommerce, marked)
    fixture, insts = pl['fixture'], pl['instances']
    errors = {k: (r.get('error') or '')[:300] for k, r in results.items() if not r.get('ok')}
    reader = Reader(pages, results, props)
    elements, classes, attrs = {}, {}, {}
    names = set() if 'path-attrs' in MUTATE else tested_attrs([pages.theme_text, *pages.texts, *(r.get('css') or '' for r in results.values())])
    for i in sorted((i for i in insts if i['isDefault']), key=lambda i: i['variant']):
        if results[i['key']].get('ok'):
            read_page(reader.page(i['key']), elements, props, True)
            path_classes(reader.page(i['key']), classes)
            path_attrs(reader.page(i['key']), attrs, names)
    paint_states = {}
    for st in (fixture.get('paintStates') or []) if 'client' in parts else []:
        i = next((x for x in insts if x.get('paintState') == st['name']), None)
        if i is None or not results[i['key']].get('ok'):
            continue
        els, state_classes = {}, {}
        read_page(reader.page(i['key']), els, props, True)
        path_classes(reader.page(i['key']), state_classes)
        parts_only = st.get('partsOnly')
        if parts_only:
            els, state_classes = parts_only_paint(els, state_classes, elements, parts_only)
        paint_states[st['name']] = {'when': st.get('when') or {}, 'elements': state_paint(resting(els, props), st.get('props')), 'pathClasses': state_classes,
                                    **({'partsOnly': True} if parts_only else {}), **({'replaces': True} if st.get('replaces') else {}),
                                    **({'unsure': True} if st.get('unsure') else {})}
    facts = setting_facts(bridge, reader, parts)
    record = record_facts(short, facts_view(bridge, parts), reader, elements, classes)
    if 'client' not in parts:
        return {**shared_doc(short, record, facts, reader, errors, elements), 'outside': outside.files()}
    # the pages the conditional parts are found on: this reading's, and the shared reading's (forms and content pages)
    pages_read = reader.seen_pages if shared is None else {**shared['pages'], **reader.seen_pages}
    if shared is not None:
        record, facts = with_forms(shared['forms'], record, bridge.get('forms', [])), with_content(facts, shared['content'])
    conditional = {} if 'conditional-parts' in MUTATE else conditional_parts(pages_read, elements, marker_settings(bridge))
    undrawn = undrawn_parts(record_of(short), short, classes, conditional)
    return {'block': H.slug_of(short), 'format': FORMAT, 'codeHash': rn.hash, 'elements': resting(elements, props),
            'pathClasses': classes, 'pathAttrs': {k: v for k, v in attrs.items() if v}, **({'settingFacts': record} if record else {}),
            **({'paintStates': paint_states} if paint_states else {}), **({'conditionalParts': conditional} if conditional else {}), **({'undrawnParts': undrawn} if undrawn else {}), **facts,
            **({'renderErrors': errors} if errors else {}), 'themeLoaded': pages.theme,
            'outside': LI.merged(outside.files(), (shared or {}).get('outside') or {})}


# ---------------------------------------------------------------- per-setting facts


def marker_settings(bridge: dict) -> dict:
    """{job: the setting its marker page changes}, for every page of the bridge's plan that names one (a discovery
    instance's `discover.attr`, a content instance's `content.attr`, a form or state marker's `setting`)."""
    out = {}
    for group in ('discover', 'content', 'forms', 'states'):
        for i in bridge.get(group, []):
            name = i.get('setting') or (i.get('discover') or {}).get('attr') or (i.get('content') or {}).get('attr')
            if name:
                out.setdefault(f'b:{i["key"]}', name)
    return out


BRIDGE = ROUTE / 'tools' / 'site-look-bridge.mjs'
THEME_OVERLAY_JS = REPO / TH.THEME_REL / 'assets' / 'js' / 'sgs-overlay-scroll.js'
LINK_ATTRS = ('href', 'src', 'target', 'action', 'formaction', 'data-href', 'data-url')  # lib/calibrate-content.mjs::LINK_ATTRS


PLANS: dict = {}  # (block, md5 of the snapshot) -> the plan's text, as the bridge printed it


def plan_text(block: str, snapshot_file: Path) -> str:
    """The route's plan of the renders a block's per-setting facts are read from (tools/site-look-bridge.mjs plan), worked out
    once a process. It is all a look takes from the framework database and the route's code, so the look's key holds this
    text in their place, and the look is built from the very text its key holds."""
    key = (block, file_md5(snapshot_file))
    if key not in PLANS:
        PLANS[key] = run_plan(block, snapshot_file)
    return PLANS[key]


def bridge_plan(block: str, snapshot_file: Path) -> dict:
    """plan_text as data; a plan that is an error raises."""
    out = json.loads(plan_text(block, snapshot_file))
    if out.get('error'):
        raise RuntimeError(out['error'])
    return out


def read_plans(blocks: list, snapshots: list) -> None:
    """Puts the plans of many blocks under each snapshot in PLANS, from one Node process (bridge `plans`). One it does not
    give is read alone when asked for (run_plan), which names its fault."""
    import subprocess
    p = subprocess.run(['node', str(BRIDGE), 'plans'], input=json.dumps({'blocks': blocks, 'snapshots': [str(s) for s in snapshots]}),
                       capture_output=True, text=True, encoding='utf-8', cwd=str(ROUTE))
    if p.returncode:
        return
    for snapshot, plans in json.loads(p.stdout).items():
        PLANS.update({(block, file_md5(snapshot)): text for block, text in plans.items()})


def run_plan(block: str, snapshot_file: Path) -> str:
    """One block's plan, as a Node process of its own prints it."""
    import subprocess
    p = subprocess.run(['node', str(BRIDGE), 'plan', block, str(snapshot_file)], capture_output=True, text=True, encoding='utf-8', cwd=str(ROUTE))
    if p.returncode:
        oom = node_out_of_memory(p.returncode, p.stderr or '')
        if oom:
            # MemoryError, named on the FAILED line the route reads, so prepareLooks builds the block again alone
            raise MemoryError(f'site-look-bridge plan {block}: Node ran out of memory (exit {p.returncode}): {oom}')
        raise RuntimeError(f'site-look-bridge plan {block}: {p.stderr[-600:]}')
    return p.stdout


# What Node prints when V8 cannot get memory: "FATAL ERROR: ... Allocation failed - JavaScript heap out of memory" followed
# by a stack of about 1,000 characters, or GC trace lines ending "allocation failure"; on POSIX it exits 134 (SIGABRT).
NODE_OOM = re.compile(r'heap out of memory|Allocation failed|allocation failure', re.I)


def node_out_of_memory(code: int, stderr: str) -> str:
    """The line of a failed Node's whole error output that says it ran out of memory ('exit 134' when only the exit code
    says so), or '' when it failed for another reason."""
    if 'node-oom' in MUTATE:
        return ''
    line = next((x.strip() for x in stderr.splitlines() if NODE_OOM.search(x)), '')
    return line[:300] or ('exit 134' if code == 134 else '')


PAGE_KEEP = 8  # settled pages a Reader keeps built at once (Reader.page)


class Reader:
    """Pages built on demand, settled (footer moved, overlay scroll run) and read. A built page (its parsed HTML and every
    rule it matched) is large and a block can read over a thousand of them (sgs/nav-bar-menu), so only the readings (style,
    content) are kept for good: the PAGE_KEEP most recently used pages stay, and a page let go is dropped from this memo and
    from the Pages' own, then built again if asked for."""

    def __init__(self, pages, results, props):
        self.pages, self.results, self.props = pages, results, props
        self.memo, self.style_memo, self.content_memo = {}, {}, {}
        self.seen_pages = {}  # {job: path_structure of that page}: every page the look reads, kept for conditional_parts
        self.seen_classes = set()  # every class on a page this reader built (shared_doc keeps it for custom_css_reaches)

    def page(self, job: str, held=()):
        key = (job, tuple(held))
        if key in self.memo and not (MUTATE & {'keep-pages', 'lru'}):
            self.memo[key] = self.memo.pop(key)  # most recently used last
        if key not in self.memo:
            pg = self.pages.get(job, held=held)
            settle(pg, self.results[job])
            self.seen_classes.update(c for el in pg.soup.find_all(True) for c in (el.get('class') or []))
            self.memo[key] = pg
            if job not in self.seen_pages:
                self.seen_pages[job] = path_structure(pg)
            if 'keep-pages' not in MUTATE:
                for k in [k for k, v in self.pages.memo.items() if v is pg]:
                    del self.pages.memo[k]
                while len(self.memo) > PAGE_KEEP:
                    del self.memo[next(iter(self.memo))]
        return self.memo[key]

    def ok(self, job: str) -> bool:
        return bool(self.results.get(job, {}).get('ok'))

    def style(self, job: str, held=(), only=None) -> dict:
        """{width: {path: {property: value}}}, as calibration's style reader returned a reading; `held` the states held.
        `only`: ({paths}, [longhands]) reads just those (see collect)."""
        key = (job, tuple(held), None if only is None else (tuple(sorted(only[0])), tuple(only[1])))
        if key not in self.style_memo:
            els = {}
            read_page(self.page(job, held), els, self.props, False, only)
            self.style_memo[key] = transpose(els)
        return self.style_memo[key]

    def content(self, job: str, needles: tuple) -> dict:
        """{width: {path: {shown, t?, a?}}}, as lib/calibrate-content.mjs::readContentInPage returned a reading."""
        key = (job, needles)
        if key not in self.content_memo:
            self.content_memo[key] = read_content(self.page(job), needles)
        return self.content_memo[key]


def part_reading(reader, job: str, held, paths: list, longhands: list) -> dict:
    """Reader.style() cut to what a caller judges: those paths and longhands, or the full reading when one is already kept.
    A ::placeholder path takes the full reading, the only one that holds it."""
    full = getattr(reader, 'style_memo', {}).get((job, tuple(held), None))
    if full is not None:
        return full
    if any(p.endswith('::placeholder') for p in paths) or 'full-reads' in MUTATE:
        return reader.style(job, held)
    return reader.style(job, held, (frozenset(paths), tuple(longhands)))


def transpose(els: dict) -> dict:
    out = {str(w): {} for w in WIDTHS}
    for path, byw in els.items():
        for w, vals in byw.items():
            out[w][path] = vals
    return out


def resting(els: dict, props: dict) -> dict:
    """lib/calibrate.mjs::defaultPaint: the default paint keeps no inherited property (an inherited value the element
    paints itself is kept as `_own:<property>`)."""
    drop = set(props['own'])
    return {p: {w: {k: v for k, v in vals.items() if k not in drop} for w, vals in byw.items()} for p, byw in els.items()}


def parts_only_paint(els: dict, classes: dict, default: dict, part_classes: list):
    """(els, classes) of a paint state that draws only parts a partner setting switches on (a note beside the buttons, a step
    counter, a saved notice): the elements the default look lacks that carry one of `part_classes`, and every element inside
    one, so the settings of those parts are placed there and the default look's own paths stay as the default draws them."""
    roots = [p for p, cl in classes.items() if p not in default and any(c in part_classes for c in cl)]
    keep = {p for p in els if any(p == r or p.startswith(f'{r} > ') or p.startswith(f'{r}::') for r in roots)}
    return {p: v for p, v in els.items() if p in keep}, {p: v for p, v in classes.items() if p in keep}


def state_paint(els: dict, props) -> dict:
    """The route's former statePaint: a paint state drawn with attributes it needs only to render keeps only the
    properties its `props` names."""
    if not isinstance(props, list):
        return els
    return {p: {w: {k: v for k, v in vals.items() if k in props} for w, vals in byw.items()} for p, byw in els.items()}


def read_content(page, needles: tuple) -> dict:
    """{width: {path: {shown, t?, a?}}}: lib/calibrate-content.mjs::readContentInPage offline. `shown`: the element has a
    box (no display:none on it or an ancestor, not display:contents) and is not visibility:hidden; `t`: the needles its
    text holds; `a`: per link attribute (LINK_ATTRS), the needles it holds."""
    lower = [n.lower() for n in needles]

    def found(value):
        if value is None:
            return []
        hay = (' '.join(value) if isinstance(value, list) else str(value)).lower()
        return [n for n, low in zip(needles, lower) if low in hay]
    els = {}

    def collect_c(top, prefix):
        for el in [top, *top.find_all(True)]:
            p = element_path(el, top)
            key = (f'{prefix} > {p}' if p else prefix) if prefix else p
            if key not in els and el.name not in ('style', 'script', 'template'):
                els[key] = el
    root = page.root
    if root is not None:
        collect_c(root, '')
        for n, t in enumerate(controlled(page, root), 1):
            collect_c(t, '@controls' if n == 1 else f'@controls:{n}')
    out = {}
    for w in WIDTHS:
        row = {}
        for key, el in els.items():
            comp = page.computed(el, None, w)
            entry = {'shown': not comp.get('_nobox') and comp.get('display') != 'contents' and comp.get('visibility') != 'hidden'}
            t = found(el.get_text())
            if t:
                entry['t'] = t
            a = {name: hit for name in LINK_ATTRS if (hit := found(el.get(name)))}
            if a:
                entry['a'] = a
            row[key] = entry
        out[str(w)] = row
    return out


def controlled(page, root) -> list:
    """The panels the block opens (aria-controls) that sit outside its root, in order."""
    ids = []
    for e in [root, *root.find_all(attrs={'aria-controls': True})]:
        ids += [i for i in (e.get('aria-controls') or '').split() if i and i not in ids]
    return [t for i in ids if (t := page.soup.find(id=i)) is not None and not _inside(t, root)]


def _same_val(a, b) -> bool:
    return re.sub(r'\s+', '', str(a)) == re.sub(r'\s+', '', str(b))


def _depth(p: str) -> int:
    return 0 if p == '' else len(p.split(' > '))


def discover_effects(def_reads: dict, mark_reads: dict) -> dict:
    """lib/calibrate.mjs::discoverEffects: per property, the shallowest elements whose value the value changes and the
    value each one read at each width, { slot: { width: read } } (width and gaps are left out: they follow content)."""
    found = {}
    for w in (str(x) for x in WIDTHS):
        d = def_reads.get(w) or {}
        for p, styles in (mark_reads.get(w) or {}).items():
            for prop, v in styles.items():
                if prop in ('width', 'gap', 'row-gap', 'column-gap') or _same_val(v, (d.get(p) or {}).get(prop)):
                    continue
                f = found.setdefault(prop, {'slots': [], 'value': {}, 'depth': float('inf')})
                if 'fold-depth' in MUTATE:
                    f['depth'] = -1  # the deepest element wins instead of the shallowest
                if _depth(p) < f['depth']:
                    f.update(depth=_depth(p), slots=[p], value={})
                if _depth(p) == f['depth']:
                    if p not in f['slots']:
                        f['slots'].append(p)
                    f['value'].setdefault(p, {})[w] = v
    return {k: {'slots': v['slots'], 'value': v['value']} for k, v in found.items()}


def presence_from(def_read: dict, mark_read: dict) -> dict:
    """lib/calibrate-content.mjs::presenceFrom."""
    def present(read):
        return {p for w in (str(x) for x in WIDTHS) for p, e in (read.get(w) or {}).items() if e.get('shown')}
    before, after = present(def_read), present(mark_read)
    order = lambda s, other: sorted((p for p in s if p not in other), key=lambda p: (_depth(p), p))  # noqa: E731
    return {'shows': order(after, before), 'hides': order(before, after)}


def text_from(needle: str, mark_read: dict):
    """lib/calibrate-content.mjs::textFrom: the deepest element carrying the marker text, and the widths it was found at."""
    per = []
    for w in WIDTHS:
        hits = [p for p, e in (mark_read.get(str(w)) or {}).items() if needle in (e.get('t') or [])]
        if hits:
            per.append((w, max(hits, key=_depth)))
    if not per:
        return None
    path = per[0][1]
    for _, p in per[1:]:
        if _depth(p) > _depth(path):
            path = p
    return {'path': path, 'reachedAt': sorted(w for w, _ in per)}


def link_from(needle: str, mark_read: dict):
    """lib/calibrate-content.mjs::linkFrom: the shallowest element carrying the marker in the most preferred attribute."""
    hits = [{'path': p, 'attr': a} for w in WIDTHS for p, e in (mark_read.get(str(w)) or {}).items()
            for a in LINK_ATTRS if needle in ((e.get('a') or {}).get(a) or [])]
    if not hits:
        return None
    best = hits[0]
    for h in hits[1:]:
        ra, da = LINK_ATTRS.index(best['attr']), _depth(best['path'])
        rh, dh = LINK_ATTRS.index(h['attr']), _depth(h['path'])
        if rh < ra or (rh == ra and dh < da):
            best = h
    return {'path': best['path'], 'attr': best['attr']}


def fold(discover: list, content: list) -> dict:
    """The route's former `discovered` fold and lib/calibrate-content.mjs::collectContent, from readings
    in calibration's shape (tests/test_site_look.py holds this fold equal to the route's own, tools/site-look-bridge.mjs fold)."""
    discovered = {}
    for inst in discover:
        fx = discover_effects(inst.get('def') or {}, inst.get('read') or {})
        d = discovered.setdefault(inst['discover']['attr'], {})
        for prop, e in fx.items():
            tier = inst['discover'].get('tier')
            slot = d.setdefault(prop, {'slots': [], 'values': {}, **({'tier': tier} if tier else {})})
            slot['slots'] = list(dict.fromkeys(slot['slots'] + e['slots']))
            slot['values'][str(inst['discover']['value'])] = e['value']
    text, presence, link = {}, {}, {}
    for inst in content:
        c = inst.get('content') or {}
        attr = c.get('attr')
        if not attr:
            continue
        if c.get('kind') == 'presence':
            p = presence_from(inst.get('contentDef') or {}, inst.get('contentRead') or {})
            if p['shows'] or p['hides']:
                presence[attr if c.get('value') is None else f"{attr}={c['value']}"] = p
            continue
        got = (text_from if c.get('kind') == 'text' else link_from)(c.get('needle'), inst.get('contentRead') or {})
        if got:
            (text if c.get('kind') == 'text' else link)[attr] = got
    return {'discovered': discovered, **({'text': text} if text else {}), **({'presence': presence} if presence else {}), **({'link': link} if link else {})}


RECORDS = PLUGIN / 'scripts' / 'data' / 'setting-records'
# A state as the cascade reader holds it (computed.py::Page `held`); a state the reader cannot hold here gets no look. `current` is
# carried by a class the reader shows applied (the breadcrumb's current crumb), as enum_reads reads it through held_for.
HELD = {'hover': ('hover',), 'focus': ('focus', 'focus-visible'), 'focus-visible': ('focus-visible', 'focus'),
        'active': ('active',), 'focus-within': ('focus-within',), 'current': ('current',)}


def record_of(short: str):
    """The entries of a block's setting record, all a look reads of it (a record stamped again keeps its entries); None when
    the block has no record."""
    f = RECORDS / f'{short}.json'
    return {'entries': json.loads(f.read_text(encoding='utf-8')).get('entries', [])} if f.is_file() else None


def part_paths(part: str, elements: dict, classes: dict) -> list:
    """The site look's element paths whose element a record part names: `ROOT` the root, a class every element carrying
    it (all its classes, not only the one its path step shows), `<class> <tag>` a tag inside one, a trailing `::before` or
    `::after` that pseudo-element. Shallowest first."""
    key, _, pe = part.partition('::')
    pseudo = f'::{pe}' if pe else ''
    head, _, tag = key.strip().partition(' ')
    hosts = [p for p in classes if (p == '' if head == 'ROOT' else head in classes[p])]
    # a pseudo-element part is its host's path with the pseudo-element: the setting that draws it switches it on, so the
    # default look need not hold it
    out = []
    for base in elements:
        if '::' in base:
            continue
        if tag:
            el_tag = (elements.get(base) or {}).get('375', {}).get('_tag')
            if el_tag == tag.strip() and any(base != h and (h == '' or base.startswith(h + ' > ')) for h in hosts):
                out.append(base + pseudo)
        elif base in hosts:
            out.append(base + pseudo)
    return sorted(set(out), key=lambda p: (_depth(p), p))


UNREACHABLE = HERE / 'unreachable-parts.json'


def undrawn_parts(record, short: str, classes: dict, conditional: dict) -> dict:
    """{part class: [settings]} for each of the block's own parts (`sgs-<block>__<part>`) the setting record places that no page
    the look read draws: its class is on no element of the default look and none of the conditional parts. Shared extension
    classes (`sgs-bg-media`, `sgs-info-toggle`) and the root are not the block's own parts."""
    prefix = f'sgs-{short}__'
    drawn = {c for cl in [*classes.values(), *((v or {}).get('classes') or [] for v in conditional.values())] for c in cl}
    placed = {}
    for e in (record or {}).get('entries', []):
        head = (e.get('part') or '').partition('::')[0].strip().split(' ')[0]
        if head.startswith(prefix):
            placed.setdefault(head, set()).add(e['setting'])
    return {h: sorted(ss) for h, ss in sorted(placed.items()) if h not in drawn}


def completeness(look: dict, short: str, listed: dict) -> list:
    """The faults of one look's part completeness: a part the record places that no render draws and `unreachable-parts.json`
    does not list (with the reason it cannot be drawn offline), and a part listed there that a render now draws."""
    undrawn = look.get('undrawnParts') or {}
    out = [f'{short}: the record places {part} ({", ".join(ss[:4])}{" ..." if len(ss) > 4 else ""}) but no render draws it, and '
           f'{UNREACHABLE.name} does not list it: give the fixture a variant that draws it, or list it with the reason' for part, ss in undrawn.items() if part not in listed]
    out += [f'{short}: {part} is listed in {UNREACHABLE.name} but a render draws it now: remove it from the list' for part in listed if part not in undrawn]
    return out


def track_count(value):
    """lib/calibrate.mjs::trackCount, reading a declared template too (the offline reader keeps `repeat(3, 1fr)` where a
    browser reports three px tracks)."""
    v = str(value or '').strip()
    v = re.sub(r'repeat\(\s*(\d+)\s*,\s*([^()]+|[^()]*\([^()]*\)[^()]*)\)', lambda m: ' '.join([m.group(2).strip()] * int(m.group(1))), v)
    v = re.sub(r'\[[^\]]*\]', ' ', v)
    toks = [t for t in re.split(r'\s+(?![^(]*\))', v) if t]
    ok = re.compile(r'^(-?[\d.]+(px|fr|%|em|rem)|minmax\(.*\)|auto|min-content|max-content|fit-content\(.*\))$')
    return len(toks) if toks and all(ok.match(t) for t in toks) else None


def _px(v):
    m = re.fullmatch(r'\s*(-?[\d.]+)px\s*', str(v or ''))
    return float(m.group(1)) if m else None


def hit(prop, value, marker, w) -> bool:
    """lib/calibrate.mjs::hitOf: the reading carries the marker's value at width `w`."""
    if marker.get('tracks'):
        return prop == 'grid-template-columns' and track_count(value) == marker['tracks'].get(str(w))
    if not marker.get('expect'):
        return True
    want = marker['expect'].get(str(w))
    if marker.get('tolerance'):
        a, b = _px(value), _px(want)
        if a is not None and b is not None:
            return abs(a - b) <= marker['tolerance']
    return _same_val(value, want)


def form_accepted(marker, props, paths, def_read, read) -> bool:
    """Whether a value-form marker took on one of the setting's own elements (lib/calibrate.mjs::formAccepted, FORM_ACCEPT):
    clamp, vw and repeat carry the marker's value at all three widths on one element the marker changed; count changes
    an element's track list and every change computes the marker's count; any other form (hex, slug) changes the
    setting's property on one of its elements, holding the marker's value where it names one."""
    form = marker.get('form')
    for p in paths:
        changed = {(str(w), q) for w in WIDTHS for q in props
                   if (v := ((read.get(str(w)) or {}).get(p) or {}).get(q)) is not None
                   and not _same_val(v, ((def_read.get(str(w)) or {}).get(p) or {}).get(q))}
        if not changed:
            continue
        if form in ('clamp', 'vw', 'repeat'):
            if all(any(hit(q, ((read.get(str(w)) or {}).get(p) or {}).get(q), marker, w) for q in props) for w in WIDTHS):
                return True
        elif form == 'count':
            tracked = [(w, q) for w, q in changed if q == 'grid-template-columns']
            if tracked and all(hit(q, read[w][p][q], marker, int(w)) for w, q in tracked):
                return True
        elif form not in ('clamp', 'vw', 'repeat', 'count'):
            return True  # calibration recorded a non-strict form (hex, slug) whenever its marker changed the setting's property
    return False


def path_elements(page) -> dict:
    """{path: element} for every element read_page keys under the root and its controls (a path keeps its first element)."""
    out = {}
    if page.root is None:
        return out
    tops = [(page.root, '')] + [(t, '@controls' if n == 1 else f'@controls:{n}') for n, t in enumerate(controlled(page, page.root), 1)]
    for top, prefix in tops:
        for el in [top, *top.find_all(True)]:
            if el.name not in ('style', 'script', 'template'):
                p = element_path(el, top)
                out.setdefault((f'{prefix} > {p}' if p else prefix) if prefix else p, el)
    return out


VAR_NAME = re.compile(r'var\(\s*(--[\w-]+)')


class StatePaint:
    """What a page's own rules paint in the states it holds. A state look is what the block changes by itself in that
    state, so a value no rule of the state prints (a weight the element inherits, hovered or not) is not part of it, while
    a rule that prints the resting value over again is: another site's resting value differs from it. Two values are no
    look of the block's: a border, outline or decoration colour that only follows the text colour (it moves with whatever
    holds the text colour), and letters a painting technique makes transparent to show a gradient clipped to them."""

    def __init__(self, page):
        self.page, self.nodes, self.memo, self.tests = page, path_elements(page), {}, {}

    def _of_state(self, rule) -> bool:
        if rule is None:
            return False
        if rule.selector not in self.tests:
            self.tests[rule.selector] = C.resting(rule.selector, self.page.cascade.held) != C.resting(rule.selector)
        return self.tests[rule.selector]

    def _declared(self, el, pseudo, width) -> tuple:
        """({longhand a state rule declares}, {longhand: custom properties its declarations read}, {custom property a state
        rule sets, here or above}) of one element."""
        key = (id(el), pseudo, width)
        if key not in self.memo:
            above = el if pseudo else el.parent
            moved = set(self._declared(above, None, width)[2]) if isinstance(above, Tag) and above.name != '[document]' else set()
            own, reads = set(), {}
            for _, prop, value, rule in self.page.cascade.declared(el, pseudo, width, self.page.conditions, self.page._container_fn(width)):
                names = set(VAR_NAME.findall(value))
                if prop.startswith('--'):
                    if self._of_state(rule) or names & moved:
                        moved.add(prop)
                    continue
                for q in CP.expand(prop, value):
                    reads.setdefault(q, set()).update(names)
                    if self._of_state(rule):
                        own.add(q)
            self.memo[key] = (own, reads, moved)
        return self.memo[key]

    def __call__(self, path: str, prop: str, width: int) -> bool:
        if 'state-paint' in MUTATE:
            return True
        base, _, pseudo = path.partition('::')
        el = self.nodes.get(base)
        if el is None:
            return True  # a companion or the scrim, keyed by read_page alone: its reading is kept whole
        return self._painted(el, pseudo or None, prop, width)

    def _clipped(self, el, pseudo, prop, width) -> bool:
        """Whether the value is the gradient technique's own: letters made transparent so the background clipped to them
        shows, read on the element that states the colour, for the letters and for a colour that follows them."""
        raw = self.page.raw(el, pseudo, width)
        if prop.endswith('-color') and prop != 'background-color' and str(raw.get(prop) or 'currentcolor').lower() == 'currentcolor':
            prop = 'color'
        if prop not in ('color', '-webkit-text-fill-color'):
            return False
        while str(raw.get(prop) or 'inherit').lower() in ('inherit', 'unset', 'currentcolor'):
            el, pseudo = el if pseudo else el.parent, None
            if not isinstance(el, Tag) or el.name == '[document]':
                return False
            raw = self.page.raw(el, pseudo, width)
        return str(raw.get(prop)).lower() == 'transparent' and 'text' in (raw.get('background-clip'), raw.get('-webkit-background-clip'))

    def _painted(self, el, pseudo, prop, width) -> bool:
        if self._clipped(el, pseudo, prop, width):
            return False
        own, reads, moved = self._declared(el, pseudo, width)
        if prop in own or reads.get(prop, set()) & moved:
            return True
        if prop not in CP.INHERITED and prop not in EXTRA_INHERITED or prop in reads:
            return False
        above = el if pseudo else el.parent
        return isinstance(above, Tag) and above.name != '[document]' and self._painted(above, None, prop, width)


def state_look(reading: dict, paths: list, props: list, look_props: list, painted=lambda path, prop, width: True) -> dict:
    """lib/calibrate-instances.mjs::stateLook: a state setting's elements in that state, per property and width, the
    setting's own properties and those no rule of the state paints (StatePaint) left out."""
    out = {}
    for w, els in reading.items():
        for p in paths:
            for q in (x for x in look_props if x not in props):
                v = (els.get(p) or {}).get(q)
                if v not in (None, '') and painted(p, q, int(w)):
                    out.setdefault(p, {}).setdefault(q, {})[w] = v
    return out


def record_paths(record, elements, classes) -> dict:
    """{setting: {state or '': [paths]}} for every placement the route may act on: a proved entry, or an unproved one
    with `accepted` (Bean, 2026-11-22)."""
    out = {}
    for e in (record or {}).get('entries', []):
        if e.get('unproved') and not e.get('accepted'):
            continue
        ps = part_paths(e['part'], elements, classes) if e.get('part') else []
        if ps:
            bucket = out.setdefault(e['setting'], {}).setdefault(e.get('state') or '', [])
            bucket.extend(x for x in ps if x not in bucket)
    return out


def record_facts(short: str, bridge: dict, reader: Reader, elements: dict, classes: dict) -> dict:
    """{setting: {forms, look}}: the facts the setting record does not describe, judged on the record's own elements only.
    forms: the value forms a marker of that form took on (a form is claimed only on this positive evidence: a claimed
    clamp() the block cannot hold would have Fill write a broken value). look: a state setting's look in its state."""
    paths = record_paths(record_of(short), elements, classes)
    plan = bridge.get('discover', []) + bridge.get('forms', []) + bridge.get('states', []) + bridge.get('enums', [])
    out = {}
    for i in bridge.get('forms', []):
        state = i.get('state')
        held = HELD.get(state, ()) if state else ()
        if state and not held:
            continue  # a state the reader cannot hold: no form is claimed without seeing it take
        by_state = paths.get(i['setting'], {})
        ps = by_state.get(state, []) if state else sorted({p for b in by_state.values() for p in b}, key=_depth)
        base, job = _baseline(i, plan), f'b:{i["key"]}'
        if not ps or not base or not (reader.ok(base) and reader.ok(job)):
            continue
        if form_accepted(i['marker'], i['props'], ps, part_reading(reader, base, held, ps, i['props']), part_reading(reader, job, held, ps, i['props'])):
            forms = out.setdefault(i['setting'], {}).setdefault('forms', [])
            if i['marker']['form'] not in forms:
                forms.append(i['marker']['form'])
    for i in bridge.get('states', []):
        held = HELD.get(i.get('state'))
        ps = (paths.get(i['setting']) or {}).get(i.get('state'), [])
        job = f'b:{i["key"]}'
        if not held or not ps or not reader.ok(job) or 'look' in out.get(i['setting'], {}):
            continue
        look_props = bridge.get('stateLookProps') or []
        look = state_look(part_reading(reader, job, held, ps, [q for q in look_props if q not in i['props']]), ps, i['props'], look_props, StatePaint(reader.page(job, held)))
        if look:
            out.setdefault(i['setting'], {})['look'] = look
    for setting, facts in enum_reads(bridge, reader, paths, plan).items():
        out.setdefault(setting, {}).update(facts)
    return out


# The states each choice value's paint is read in first: rest, then the two a link or button changes its look in. Every other
# state the setting's placements name follows (enum_states): pressed (active) and the conditions an attribute or class holds
# (current, open, checked, disabled, an .is- class). A state the setting's placements never name is skipped, so a setting
# with no hover rule records no hover reading.
ENUM_STATES = ('', 'hover', 'focus')


def enum_states(by_state: dict) -> tuple:
    """The states a choice setting's values are read in: ENUM_STATES, then every other state its placements name, sorted."""
    extra = [] if 'enum-extra-states' in MUTATE else sorted(s for s in by_state if s and s not in ENUM_STATES)
    return (*ENUM_STATES, *extra)


def held_for(state: str) -> tuple:
    """The states held to read a placement's state: an interaction state as the reader holds it (HELD: focus with
    focus-visible), any other the state word itself, as the setting record proves the placement (proof.py holds {state})."""
    return HELD.get(state) or (state,)


def enum_value_of(i, attrs):
    """The value an enum instance's own baseline holds for the setting: what the baseline render has set, else the setting's
    default (a per-device setting holds its value in the desktop tier)."""
    v = attrs.get(i['setting'], i.get('enumDefault') or '')
    return v.get('desktop', '') if isinstance(v, dict) else v


def read_longhands(reading: dict, ps: list, props: list) -> dict:
    """{longhand: {width: value}} of the setting's own properties, read on the shallowest of its placement paths that
    carries each one."""
    out = {}
    for q in props:
        for p in ps:
            got = {str(w): v for w in WIDTHS if (v := ((reading.get(str(w)) or {}).get(p) or {}).get(q)) not in (None, '')}
            if got:
                out[q] = got
                break
    return out


def enum_reads(bridge: dict, reader: Reader, paths: dict, plan: list) -> dict:
    """{setting: {enumReads, enumStateReads}}: what each value of a choice paints, as lib/resolve-enum.mjs reads it.
    enumReads[value][longhand][width] is the setting's own longhand on its placement elements with the value set, at rest
    (the default value's reading comes from the baseline render, which holds it); enumStateReads[state][value] is the
    same read with the state held (hover, focus, active, or a condition such as current or open: enum_states), so a hover
    underline maps to the value that draws it on hover."""
    out = {}
    for i in [] if 'enum-reads' in MUTATE else bridge.get('enums', []):
        base, job = _baseline(i, plan), f'b:{i["key"]}'
        if not base or not (reader.ok(base) and reader.ok(job)):
            continue
        base_attrs = next((x['attrs'] for x in plan if f'b:{x["key"]}' == base), {})
        held_value = enum_value_of(i, base_attrs)
        by_state = paths.get(i['setting'], {})
        for state in enum_states(by_state):
            held = held_for(state) if state else ()
            ps = by_state.get(state, [])
            # a state is read only for the longhands the route compares in a state (stateLookProps): only the state choice reads it
            props = i['props'] if not state else [q for q in i['props'] if q in (bridge.get('stateLookProps') or [])]
            if not ps or not props:
                continue
            for value, render in ((i['enumValue'], job), (held_value, base)):
                if value in (None, ''):
                    continue
                fact = out.setdefault(i['setting'], {})
                bucket = fact.setdefault('enumReads', {}) if not state else fact.setdefault('enumStateReads', {}).setdefault(state, {})
                if str(value) in bucket:
                    continue  # an earlier instance (another fixture variant) already holds this value's reading
                got = read_longhands(reader.style(render, held, (frozenset(ps), tuple(props))), ps, props)
                if got:
                    bucket[str(value)] = got
    return out


def _baseline(i, plan):
    if i.get('baseKey'):
        b = next((x for x in plan if x.get('isBase') and x.get('baseKey') == i['baseKey']), None)
    else:
        b = next((x for x in plan if x.get('isDefault') and x.get('variant', 0) == i.get('variant', 0)), None)
    return f'b:{b["key"]}' if b else None


def setting_facts(bridge: dict, reader: Reader, parts=None) -> dict:
    """The per-setting facts the route reads beside the setting record: `discovered` (what each value of a setting whose
    values are not CSS keywords paints) and `text`, `link`, `presence` (where a setting's text and link land, and which
    parts a value shows or hides), each read against the instance's own baseline (its base, else its variant's default).
    `parts` (default ALL_PARTS): `discovered` and `noMarker` are read with 'client', the content facts with 'content'."""
    parts = ALL_PARTS if parts is None else parts
    def baseline(i, plan):
        if i.get('baseKey'):
            b = next((x for x in plan if x.get('isBase') and x.get('baseKey') == i['baseKey']), None)
        else:
            b = next((x for x in plan if x.get('isDefault') and x.get('variant', 0) == i.get('variant', 0)), None)
        return f'b:{b["key"]}' if b else None
    style_plan, content_plan = bridge.get('discover', []), bridge.get('content', [])
    discover = []
    for i in style_plan if 'client' in parts else []:
        if not i.get('discover'):
            continue
        base, job = baseline(i, style_plan), f'b:{i["key"]}'
        if base and reader.ok(base) and reader.ok(job):
            discover.append({'discover': i['discover'], 'def': reader.style(base), 'read': reader.style(job)})
    needles = tuple(sorted({i['content']['needle'] for i in content_plan if i.get('content', {}).get('needle')}))
    every = style_plan + content_plan
    content = []
    for i in content_plan if 'content' in parts else []:
        if not i.get('content'):
            continue
        base, job = baseline(i, content_plan) or baseline(i, every), f'b:{i["key"]}'
        if base and reader.ok(base) and reader.ok(job):
            content.append({'content': i['content'], 'contentDef': reader.content(base, needles), 'contentRead': reader.content(job, needles)})
    out = fold(discover, content)
    if bridge.get('noMarker') and 'client' in parts:
        out['noMarker'] = sorted(set(bridge['noMarker']))
    return out


def look_key(short: str, snapshot_file: Path, woocommerce: bool) -> str:
    """One hash of what the block's look for a client is built from (_key), the snapshot and the plan read under it included."""
    return _key(short, woocommerce, file_md5(snapshot_file), plan_text(H.slug_of(short), snapshot_file))


def shared_key(short: str, woocommerce: bool) -> str:
    """The key of a block's shared facts (shared_facts): the look's key with the snapshot left out, since they are read
    under the theme's own theme.json, which the key holds among the theme files."""
    return _key(short, woocommerce, 'shared-facts')


def _key(short: str, woocommerce: bool, client: str, plan: str = '') -> str:
    """The hash of everything known before a build that the block's look can depend on (README, "When a look is built again").
    What its renders read in other blocks' folders is known only from a build and kept in the look (look_inputs.py). The plan
    under the theme's own theme.json is in every key: the shared facts a client's look takes in are read from it."""
    fixture = json.loads(FIXTURES.read_text(encoding='utf-8')).get(H.slug_of(short)) or {}
    theme = REPO / TH.THEME_REL
    # the fixture entry as written: a look is drawn from it, so an edit to it alone builds the look again
    entry = '' if 'fixture-key' in MUTATE else json.dumps(fixture, sort_keys=True)
    h = hashlib.sha256()
    for part in (own_builder_hash(), reach_hash(), ','.join(sorted(MUTATE)), client, str(woocommerce), entry, host_css(short),
                 ','.join(file_md5(f) for f in RN.fixture_files(fixture, FIXTURES_DIR)),
                 json.dumps(record_of(short), sort_keys=True),
                 LI.files_hash(LI.block_files(PLUGIN, short, fixture), PLUGIN), LI.shared_hash(PLUGIN),
                 LI.files_hash([*sorted(theme.rglob('*.css')), theme / 'theme.json', theme / 'functions.php'], REPO),
                 plan, plan_text(H.slug_of(short), neutral_snapshot())):
        h.update(hashlib.md5(part.encode('utf-8', 'surrogatepass')).digest())
    return h.hexdigest()[:20]


@functools.lru_cache(maxsize=1)
def own_builder_hash() -> str:
    """builder_hash() of the code this process runs, taken once."""
    return builder_hash()


# ---------------------------------------------------------------- everything else a look is built from

SCRIPTS = PLUGIN / 'scripts'
# the folders whose modules the builder reaches by `import` (setting-record puts block-source-scan, behavioural-analyser,
# lib and qa/lib on sys.path); a module of another folder is not reachable
PY_DIRS = tuple(SCRIPTS / d for d in ('site-look', 'setting-record', 'block-source-scan', 'behavioural-analyser', 'lib', 'dbschema', 'qa/lib'))
# data files those modules read beside themselves (fixtures.json is hashed per block, as the block's entry)
PY_DATA = (SETREC / 'included-files.php', SETREC / 'service-harness.php', SETREC / 'shipped-css.js', SETREC / 'record.schema.json',
           SCRIPTS / 'block-source-scan' / 'reference-faults.json', *sorted((SCRIPTS / 'qa' / 'lib' / 'php-service').glob('*.php')))
# the build rewrites a shipped block stylesheet with these (setting-record/diff.py::shipped_css)
SHIPPED_DIRS = tuple(SCRIPTS / d for d in ('shadow-lift', 'hover-guard', 'shadow-fallback'))


def py_modules() -> list:
    """Every module of PY_DIRS the builder can run, found as the builder's own `import` statements and the `.py` file names
    it loads by path (block-source-scan/common.py loads extract-signatures.py), transitively, lazy imports included."""
    index = {}
    for d in PY_DIRS:
        for f in d.glob('*.py'):
            index.setdefault(f.stem, []).append(f)
            index.setdefault(f.name, []).append(f)
    seen, stack = set(), [Path(__file__).resolve()]
    while stack:
        f = stack.pop()
        if f in seen or not f.is_file():
            continue
        seen.add(f)
        try:
            tree = ast.parse(f.read_text(encoding='utf-8'))
        except (OSError, SyntaxError, UnicodeDecodeError):
            continue
        for n in ast.walk(tree):
            names = ([a.name.split('.')[0] for a in n.names] if isinstance(n, ast.Import)
                     else [n.module.split('.')[0], *(a.name for a in n.names)] if isinstance(n, ast.ImportFrom) and n.module
                     else [n.value] if isinstance(n, ast.Constant) and isinstance(n.value, str) and n.value.endswith('.py') else [])
            for nm in names:
                stack += index.get(nm, [])
    return sorted(seen)


@functools.lru_cache(maxsize=1)
def reach_files() -> tuple:
    """The files, besides the block's own code, fixture, stylesheets and the snapshot, that a look is built from: the Python
    modules of the builder, the build's stylesheet rewriters, and the overlay script. The route code its bridge runs is not
    among them: the key holds the plan that code gives (plan_text)."""
    files = [*py_modules(), *PY_DATA, THEME_OVERLAY_JS]
    for d in SHIPPED_DIRS:
        files += sorted(f for f in d.glob('*.js') if 'test' not in f.name)
    return tuple(sorted({f.resolve() for f in files}))


def tool_out(cmd: list) -> str:
    """What a tool prints for its version flag; 'absent' when it is not installed or does not answer."""
    import subprocess
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=60)
    except (OSError, subprocess.SubprocessError):
        return 'absent'
    return (r.stdout + r.stderr).strip() if r.returncode == 0 else 'absent'


@functools.lru_cache(maxsize=1)
def tool_versions() -> str:
    """The versions of the tools a build runs (php renders, node reads and rewrites, sass compiles) and the $SGS_SASS in force."""
    import diff as DF
    try:
        sass = [*DF.sass_command(PLUGIN), '--version']
    except RuntimeError:
        sass = None
    return '|'.join([f'php:{tool_out(["php", "-v"])}', f'node:{tool_out(["node", "-v"])}',
                      f'sass:{tool_out(sass) if sass else "absent"}', f'SGS_SASS:{_os.environ.get("SGS_SASS", "")}'])


@functools.lru_cache(maxsize=1)
def reach_hash() -> str:
    """The hash of reach_files() and the tool versions, worked out once a process."""
    h = hashlib.sha256()
    for f in reach_files():
        h.update(f.name.encode())
        h.update(file_md5(f).encode())
    h.update(tool_versions().encode())
    return h.hexdigest()[:16]


# ---------------------------------------------------------------- the shared store

STORE_ENV = 'SGS_LOOK_STORE'
DEFAULT_STORE = 'E:/sgs-tmp/look-store'
STORE_KEEP_DAYS = 14  # a store file no checkout has used for this long is removed when the block's next look is stored


def look_store():
    """The folder every checkout shares, holding `<site>/<block>.<key>.json`: $SGS_LOOK_STORE, else DEFAULT_STORE; an empty
    value turns the store off. A look is content-keyed (look_key), so a file found there is the look this checkout would build."""
    value = _os.environ.get(STORE_ENV)
    value = DEFAULT_STORE if value is None else value.strip()
    return Path(value) if value else None


def store_file(store: Path, site: str, short: str, key: str) -> Path:
    return store / site / f'{short}.{key}.json'


# How often a read or a rename is tried while Windows refuses it because another process has the file open or is renaming
# onto it (several workers, sweep workers or checkouts write one look or shared-facts file at once).
SHARE_TRIES = 10


def read_held(f: Path):
    """The file's text, read again while Windows refuses to open it for a moment (another process is renaming onto it);
    None when it is missing or stays refused."""
    for attempt in range(SHARE_TRIES):
        try:
            return f.read_text(encoding='utf-8')
        except PermissionError:
            if 'share-retry' in MUTATE:
                return None
            time.sleep(min(0.02 * 2 ** attempt, 0.5))
        except OSError:
            return None
    return None


def read_look(f: Path, short: str, key: str):
    """The text of a look file when it parses, is this block's look under `key` and what its renders read in other blocks is
    unchanged (look_inputs.py::outside_current); None for a missing, partial, other or outdated file."""
    try:
        text = read_held(f)
        doc = json.loads(text) if text is not None else None
    except ValueError:
        return None
    if doc is None:
        return None
    ok = isinstance(doc, dict) and doc.get('key') == key and doc.get('block') == H.slug_of(short) and isinstance(doc.get('elements'), dict)
    return text if ok and LI.outside_current(doc, PLUGIN) else None


def atomic_write(f: Path, text: str) -> None:
    """Write beside `f` under a name no other process uses, then rename onto `f`: a reader sees the old file or the whole new one.
    Windows refuses the rename while another process has `f` open or is renaming onto it: it is tried again with a growing
    wait, and a refused rename is done when `f` already holds the same text (another writer of the same content won)."""
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name(f'{f.name}.{_os.getpid()}.{uuid.uuid4().hex[:8]}.tmp')
    tries = 1 if 'share-retry' in MUTATE else SHARE_TRIES
    try:
        tmp.write_text(text, encoding='utf-8')
        for attempt in range(tries):
            try:
                _os.replace(tmp, f)
                return
            except PermissionError:
                if 'same-text' not in MUTATE and read_held(f) == text:
                    return
                if attempt == tries - 1:
                    raise
                time.sleep(min(0.05 * 2 ** attempt, 1.0))
    finally:
        tmp.unlink(missing_ok=True)


def shareable(text: str) -> bool:
    """False for a look that names this checkout's folder (a PHP error message can): it belongs to this checkout alone."""
    root = str(REPO)
    forms = {root.lower(), root.replace('\\', '/').lower(), root.replace('\\', '\\\\').lower()}
    low = text.lower()
    return not any(x in low for x in forms)


def store_look(store: Path, site: str, short: str, key: str, text: str, check=None) -> None:
    """Keep a built look for every checkout, and drop this block's files no checkout has used for STORE_KEEP_DAYS. `check`
    (default read_look) tells a whole stored file from a partial one."""
    if not shareable(text):
        return
    f = store_file(store, site, short, key)
    if (check or read_look)(f, short, key) is None:
        atomic_write(f, text)
    for other in f.parent.glob(f'{short}.*.json'):
        if other != f and time.time() - other.stat().st_mtime > STORE_KEEP_DAYS * 86400:
            other.unlink(missing_ok=True)


# ---------------------------------------------------------------- the facts every client shares

# What build_block reads: 'client' the default paint, paint states, discovered values and state looks (the client's
# snapshot changes them); 'forms' the value forms a setting takes; 'content' where a text or link setting lands and what a
# value shows or hides. The forms and content facts come out the same for every client (measured 2026-11-26 on three
# clients: 100% of entries), so they are read once a code version under the theme's own theme.json (shared_facts) and
# each client's look is assembled from them (with_forms, with_content).
ALL_PARTS = frozenset({'client', 'forms', 'content'})
CLIENT_PARTS = frozenset({'client'})
SHARED_PARTS = frozenset({'forms', 'content'})
SHARED_SITE = '_shared'  # the folder the shared facts are kept in, beside the clients' (a client folder never starts with _)
SHARED_FORMAT = 2  # 2: the shared pages' structure (`pages`) for the conditional parts
CONTENT_KEYS = ('text', 'presence', 'link')
# The value forms whose marker the client's snapshot picks (lib/calibrate-markers.mjs::plainMarkers: the slug marker is the
# client's own palette colour furthest from black and white), so whether it takes depends on that client's palette and
# defaults: these are read with the client's own reading, never shared. Under the theme's palette the slug marker's colour
# equals some blocks' default colour and the form reads as not taken (one client site, 11 blocks, 2026-11-26).
CLIENT_FORMS = frozenset({'slug'})


def neutral_snapshot() -> Path:
    """The snapshot the shared facts are read under: the theme's own theme.json, which merges over itself unchanged, has
    no custom CSS, and gives the value-form plan a palette for its slug marker."""
    return REPO / TH.THEME_REL / 'theme.json'


def facts_view(bridge: dict, parts) -> dict:
    """The bridge plan as record_facts reads it for `parts`: the value-form instances with 'forms', except those of a
    CLIENT_FORMS form, which go with 'client'; the state (and any other per-client) instances only with 'client'. A
    baseline is never one of these instances (the plan keeps every baseline in `discover`), so leaving them out changes
    no other reading."""
    view = dict(bridge)
    own = lambda i: (i.get('marker') or {}).get('form') in CLIENT_FORMS  # noqa: E731
    view['forms'] = [i for i in bridge.get('forms', []) if ('client' in parts if own(i) else 'forms' in parts)]
    if 'client' not in parts:
        view.update({k: [] for k, v in bridge.items() if isinstance(v, list) and k not in ('discover', 'content', 'forms', 'noMarker', 'stateLookProps')})
    return view


def shared_doc(short: str, record: dict, facts: dict, reader, errors: dict, elements: dict) -> dict:
    """The facts every client shares, as shared_facts keeps them: `forms` {setting: [form]} in the order record_facts found
    them, `content` the text, presence and link facts, `classes` every class on a page they were read from, and `pages`
    {job: {path: structure}} the elements of those pages the default look lacks (path_structure), from which the client's
    look finds its conditional parts with its own pages (conditional_parts reads no other path)."""
    return {'block': H.slug_of(short), 'format': SHARED_FORMAT,
            'forms': {k: v['forms'] for k, v in record.items() if v.get('forms')},
            'content': {k: facts[k] for k in CONTENT_KEYS if k in facts},
            'classes': sorted(reader.seen_classes),
            'pages': {j: kept for j, st in reader.seen_pages.items() if (kept := {p: v for p, v in st.items() if p not in elements})},
            **({'renderErrors': errors} if errors else {})}


def with_forms(forms: dict, record: dict, plan: list) -> dict:
    """settingFacts as one build gives it: the shared forms and the client's own (CLIENT_FORMS, in `record`) merged in the
    order the client's plan of value-form instances (`plan`, the bridge's `forms`) finds them, so every setting with a form
    comes first, each `forms` before what the client's own reading adds (a state look)."""
    own = {k: v['forms'] for k, v in record.items() if v.get('forms')}
    out = {}
    for i in plan:
        name, form = i.get('setting'), (i.get('marker') or {}).get('form')
        if form in forms.get(name, ()) or form in own.get(name, ()):
            got = out.setdefault(name, {}).setdefault('forms', [])
            if form not in got:
                got.append(form)
    for k, v in record.items():
        out.setdefault(k, {}).update({x: y for x, y in v.items() if x != 'forms'})
    return out


def with_content(facts: dict, content: dict) -> dict:
    """The per-setting facts as one build gives them: `discovered`, then text, presence and link, then `noMarker`."""
    return {'discovered': facts.get('discovered', {}), **{k: content[k] for k in CONTENT_KEYS if k in content},
            **({'noMarker': facts['noMarker']} if 'noMarker' in facts else {})}


def custom_css_reaches(snapshot: dict, classes) -> bool:
    """Whether a rule of the snapshot's own CSS (`styles.css`) could match an element of a page the shared facts were read
    from, so that client's facts are read under its own CSS instead: a rule matches only an element (or ancestors) carrying
    every class it requires (cascade.py::required_classes, the pre-filter the cascade itself applies). A rule that requires
    no class, a palette class (`has-…`, named by the client's own slugs), or CSS that does not parse counts as reaching."""
    import cascade as C
    css = (snapshot.get('styles') or {}).get('css')
    if not css or MUTATE & {'custom-css', 'shared-guard'}:
        return False
    try:
        rules = C.flatten(css, 1, 0)
    except (ValueError, IndexError):  # CSS the reader cannot parse could match anything
        return True
    seen = set(classes)
    return any({c for c in C.required_classes(r.selector) if not c.startswith('has-')} <= seen for r in rules)


def read_shared(f: Path, short: str, key: str):
    """The text of a shared-facts file when it parses, holds this block's facts under `key` and what their renders read in
    other blocks is unchanged; None otherwise."""
    try:
        text = read_held(f)
        doc = json.loads(text) if text is not None else None
    except ValueError:
        return None
    if doc is None:
        return None
    ok = (isinstance(doc, dict) and doc.get('key') == key and doc.get('block') == H.slug_of(short) and doc.get('format') == SHARED_FORMAT
          and isinstance(doc.get('forms'), dict) and isinstance(doc.get('content'), dict) and isinstance(doc.get('classes'), list)
          and isinstance(doc.get('pages'), dict))
    return text if ok and LI.outside_current(doc, PLUGIN) else None


def shared_facts(short: str, woocommerce: bool, out_root: Path) -> dict:
    """The block's shared facts: from `<out_root>/_shared/` when current, else from the shared store (copied there), else
    read under neutral_snapshot() and kept in both. Keyed by shared_key, so every client and checkout at the same code
    takes the same file."""
    key = shared_key(short, woocommerce)
    local = out_root / SHARED_SITE / f'{short}{".woocommerce" if woocommerce else ""}.json'
    text = read_shared(local, short, key)
    store = look_store()
    if text is None and store is not None and 'store' not in MUTATE:
        text = read_shared(store_file(store, SHARED_SITE, short, key), short, key)
        if text is not None:
            atomic_write(local, text)
    if text is not None:
        return json.loads(text)
    doc = build_block(short, neutral_snapshot(), woocommerce, parts=SHARED_PARTS)
    if not unchanged(key, lambda: shared_key(short, woocommerce)):
        return doc  # for the look being built, which write_block then keeps under no key either
    doc['key'] = key
    text = json.dumps(doc, indent=1)
    atomic_write(local, text)
    if store is not None:
        try:
            store_look(store, SHARED_SITE, short, key, text, check=read_shared)
        except OSError:
            pass  # the store is a convenience: a full or unwritable folder never fails a build
    return doc


def build_look(short: str, snapshot_file: Path, woocommerce: bool, out_root: Path, per_client: bool = False) -> dict:
    """The block's look for one client: its own reading plus the shared facts. Read whole for the client (build_block
    alone) with `per_client`, when a render behind the shared facts failed (a fact it would have given is missing there), or
    when the client's custom CSS could reach a page the shared facts were read from."""
    if per_client or 'shared-facts' in MUTATE:
        return build_block(short, snapshot_file, woocommerce)
    shared = shared_facts(short, woocommerce, out_root)
    if shared.get('renderErrors') and 'shared-errors' not in MUTATE:
        return build_block(short, snapshot_file, woocommerce)
    if custom_css_reaches(json.loads(snapshot_file.read_text(encoding='utf-8')), shared['classes']):
        return build_block(short, snapshot_file, woocommerce)
    return build_block(short, snapshot_file, woocommerce, parts=CLIENT_PARTS, shared=shared)


def unchanged(key: str, again) -> bool:
    """Whether a build's inputs are still those of `key`, worked out again (`again`) from the files as they are now. A file
    edited while a build ran may have been read before or after the edit, so what was built belongs to neither key."""
    LI.forget()
    return 'mid-build' in MUTATE or again() == key


def kept_look(short: str, snapshot_file: Path, woocommerce: bool, out_dir: str, site: str) -> tuple:
    """(key, how): the block's key as the files are now, and 'current' when the checkout's own file holds that look,
    'current (store)' when the store does (it is copied to the checkout), None when the look must be built."""
    out = Path(out_dir) / f'{short}.json'
    key = look_key(short, snapshot_file, woocommerce)
    if read_look(out, short, key) is not None:
        return key, 'current'
    store = look_store()
    if store is not None and 'store' not in MUTATE:
        kept = store_file(store, site, short, key)
        text = read_look(kept, short, key)
        if text is not None:
            try:
                _os.utime(kept)
            except OSError:
                pass
            atomic_write(out, text)
            return key, 'current (store)'
    return key, None


def write_block(args_tuple) -> tuple:
    """One block's look made current: (block, 'current', 'current (store)' or 'built'). A job is (block, snapshot, whether the
    site runs a shop, the site's folder, the site[, --per-client-facts[, the block's plans, as PLANS holds them]])."""
    short, snapshot_file, woocommerce, out_dir, site, *rest = args_tuple
    per_client = bool(rest and rest[0])
    PLANS.update(rest[1] if len(rest) > 1 else {})
    LI.forget()
    key, how = kept_look(short, snapshot_file, woocommerce, out_dir, site)
    if how:
        return short, how
    doc = build_look(short, snapshot_file, woocommerce, Path(out_dir).parent, per_client)
    whole = unchanged(key, lambda: look_key(short, snapshot_file, woocommerce))
    doc.update(site=site, key=key if whole else f'changed while it was built: {key}', snapshot=hashlib.md5(snapshot_file.read_bytes()).hexdigest())
    text = json.dumps(doc, indent=1)
    atomic_write(Path(out_dir) / f'{short}.json', text)
    store = look_store()
    if store is not None and whole:
        try:
            store_look(store, site, short, key, text)
        except OSError:
            pass  # the store is a convenience: a full or unwritable folder never fails a build
    return short, 'built'


def still_due(jobs: list) -> list:
    """The jobs whose look must be built, each with its plans; a kept one is printed as write_block reports it. One process
    checks them all, so the files every look shares are hashed once. A job that cannot be checked is left to write_block,
    which names the fault."""
    read_plans([H.slug_of(j[0]) for j in jobs], [jobs[0][1], neutral_snapshot()])
    due = []
    for j in jobs:
        try:
            how = kept_look(*j[:5])[1]
        except Exception:  # noqa: BLE001
            how = None
        if how:
            print(f'{j[0]}: {how}', flush=True)
        else:
            due.append((*j, {k: v for k, v in PLANS.items() if k[0] == H.slug_of(j[0])}))
    return due


def all_blocks() -> list:
    """Every block with a look: each `sgs/*` block with a render.php, and each host block (`wc-<name>`) with a captured copy."""
    own = sorted(json.loads(f.read_text(encoding='utf-8'))['name'].split('/', 1)[1]
                 for f in (PLUGIN / 'src' / 'blocks').glob('*/block.json')
                 if json.loads(f.read_text(encoding='utf-8')).get('name', '').startswith('sgs/') and (f.parent / 'render.php').is_file())
    return own + [h for h in map(H.short_of, H.roster_hosts(PLUGIN)) if H.html_file(h).is_file()]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--snapshot', required=True, type=Path)
    ap.add_argument('--site', default='')
    ap.add_argument('--out', type=Path)
    ap.add_argument('--blocks')
    ap.add_argument('--defaults-at', help="print {block: elements} of each block's default look at these widths (comma-separated); no look is written")
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--woocommerce', action='store_true')
    # A quarter of the logical CPUs, at least 2: each block's render takes its own CPU-count of render workers (setting-record/render.py::WORKERS)
    default_jobs = default_workers(0.25, minimum=2)
    ap.add_argument('--jobs', type=int, default=default_jobs, help=f'blocks built at once (default {default_jobs}: a quarter of the logical CPUs, at least 2)')
    ap.add_argument('--check-parts', action='store_true', help='fail when a part the record places is drawn by no render and not listed in unreachable-parts.json')
    ap.add_argument('--per-client-facts', action='store_true',
                    help="read the value forms and content facts under this client's CSS instead of taking the shared ones")
    a = ap.parse_args(argv)
    blocks = all_blocks() if a.all else [H.short_of(b) for b in (a.blocks or '').split(',') if b]
    if not blocks:
        ap.error('name --blocks or --all')
    snap = a.snapshot.resolve()
    if a.defaults_at:
        widths = [int(w) for w in a.defaults_at.split(',')]
        print(json.dumps({H.slug_of(b): default_elements(b, snap, a.woocommerce, widths) for b in blocks}))
        return 0
    if not (a.out and a.site):
        ap.error('name --out and --site')
    jobs = [(b, snap, a.woocommerce, str(a.out / a.site), a.site, a.per_client_facts) for b in blocks]
    jobs = still_due(jobs)
    failed = 0
    if a.jobs > 1 and len(jobs) > 1:
        # one block's failure is reported and the rest still build, as in the one-at-a-time path below
        with ProcessPoolExecutor(a.jobs, initializer=exit_with_parent) as ex:
            futures = [(j, ex.submit(write_block, j)) for j in jobs]
            for j, fut in futures:
                try:
                    b, how = fut.result()
                    print(f'{b}: {how}', flush=True)
                except Exception as exc:  # noqa: BLE001
                    failed += 1
                    print(f'{j[0]}: FAILED {type(exc).__name__}: {exc}', flush=True)
    else:
        for j in jobs:
            try:
                b, how = write_block(j)
                print(f'{b}: {how}', flush=True)
            except Exception as exc:  # noqa: BLE001 - one block's failure is reported, the rest still build
                failed += 1
                print(f'{j[0]}: FAILED {type(exc).__name__}: {exc}', flush=True)
    if a.check_parts:
        listed_all = json.loads(UNREACHABLE.read_text(encoding='utf-8')) if UNREACHABLE.is_file() else {}
        for b in blocks:
            f = a.out / a.site / f'{b}.json'
            if f.is_file():
                for line in completeness(json.loads(f.read_text(encoding='utf-8')), b, listed_all.get(H.slug_of(b)) or {}):
                    failed += 1
                    print(line)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
