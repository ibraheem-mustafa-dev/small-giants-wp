"""Everything outside PHP that touches a shop setting: the stylesheet rules and scripts that read what the readers print,
the cloning step that writes it, and the documents that name it."""
import json
import os
import re
import subprocess

SHOP_ID = re.compile(r'sgs_shop_[a-z0-9_]+')
DOC_SKIP = ('.claude/plans/archive/', '.claude/reports/', '.claude/backups/', '.claude/archive/', '/backups/', 'reports/')


def read(path):
    with open(path, encoding='utf-8', errors='replace') as f:
        return f.read()


# ---------------------------------------------------------------------------------------------------------------
# CSS: which element a printed custom property or body class paints
# ---------------------------------------------------------------------------------------------------------------
def css_rules(text):
    """[(at_rule_context, selector, declarations)] with comments removed; nested at-rules give their context."""
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    rules, stack, start, i = [], [], 0, 0
    while i < len(text):
        c = text[i]
        if c == '{':
            head = text[start:i].strip()
            stack.append(head)
            start = i + 1
        elif c == '}':
            if stack:
                head = stack.pop()
                if head and not head.startswith('@'):
                    body = text[start:i] if start <= i else ''
                    rules.append(([h for h in stack if h.startswith('@')], head, body))
            start = i + 1
        i += 1
    return rules


def css_index(css_dir):
    """Every rule of every stylesheet in the theme's assets/css, with its file."""
    rules = []
    if not os.path.isdir(css_dir):
        return rules
    for fn in sorted(os.listdir(css_dir)):
        if fn.endswith('.css') and not fn.endswith('.min.css'):
            for ctx, sel, body in css_rules(read(os.path.join(css_dir, fn))):
                rules.append({'file': fn, 'context': ctx, 'selector': ' '.join(sel.split()), 'body': body})
    return rules


def painted_by_property(rules, prop):
    """The rules that read a custom property: [(selector, [declaration properties that use it])]."""
    out = []
    for r in rules:
        uses = [d.split(':', 1)[0].strip() for d in r['body'].split(';') if 'var(' + prop in d and ':' in d]
        if uses:
            out.append({'file': r['file'], 'selector': r['selector'][:160], 'at': r['context'], 'properties': uses})
    return out


def painted_by_class(rules, cls):
    """The rules whose selector names a body class."""
    pat = re.compile(r'\.' + re.escape(cls) + r'(?![\w-])')
    return [{'file': r['file'], 'selector': r['selector'][:160], 'at': r['context']} for r in rules if pat.search(r['selector'])]


def scripts_reading(js_dir, keys, classes):
    """Theme scripts that name a script-data key (as a word) or a body class."""
    found = {}
    if not os.path.isdir(js_dir):
        return found
    for fn in sorted(os.listdir(js_dir)):
        if not fn.endswith('.js') or fn.endswith('.min.js'):
            continue
        text = read(os.path.join(js_dir, fn))
        for k in keys:
            if re.search(r'\bsgsShopFilters\b', text) and re.search(r'\b' + re.escape(k) + r'\b', text):
                found.setdefault(k, []).append(fn)
        for c in classes:
            if c in text:
                found.setdefault(c, []).append(fn)
    return found


# ---------------------------------------------------------------------------------------------------------------
# The cloning step
# ---------------------------------------------------------------------------------------------------------------
def clone_options(root):
    """{id: {read, evidence|why}} from scripts/computed-route/data/shop-options.json, plus the five boolean-toggle ids the
    catalogue step writes (lib/site-build-catalogue-toggle.mjs::TOGGLE_MODS)."""
    out = {}
    path = os.path.join(root, 'scripts/computed-route/data/shop-options.json')
    if os.path.isfile(path):
        for o in json.loads(read(path)).get('options', []):
            out[o['option']] = {'written_by': 'site-build-shop-options (read: %s)' % o['read'] if o.get('read') else None,
                                'evidence': o.get('evidence'), 'why_not_written': o.get('why')}
    tpath = os.path.join(root, 'scripts/computed-route/lib/site-build-catalogue-toggle.mjs')
    if os.path.isfile(tpath):
        m = re.search(r'TOGGLE_MODS\s*=\s*\[([^\]]+)\]\.map\([^`]*`(sgs_shop_filter_boolean_)\$\{', read(tpath))
        if m:
            for k in re.findall(r"'(\w+)'", m.group(1)):
                out[m.group(2) + k] = {'written_by': 'site-build-catalogue-toggle (TOGGLE_MODS)', 'evidence': None, 'why_not_written': None}
    return out


def mentions(root):
    """{id: {category: [files]}} for every tracked file that names an sgs_shop_ id, by git grep."""
    try:
        files = subprocess.run(['git', 'grep', '-I', '-o', '--no-color', '-E', SHOP_ID.pattern], cwd=root, capture_output=True, text=True, timeout=120)
    except FileNotFoundError:
        return {}
    result = {}
    for line in files.stdout.splitlines():
        path, _, sid = line.rpartition(':')
        cat = categorise(path)
        if cat is None:
            continue
        result.setdefault(sid, {}).setdefault(cat, set()).add(path)
    return {k: {c: sorted(v) for c, v in d.items()} for k, d in result.items()}


def categorise(path):
    p = path.replace('\\', '/')
    if any(s in '/' + p for s in DOC_SKIP) or '/node_modules/' in p:
        return None
    if p.startswith('theme/sgs-theme/inc/') or p.startswith('plugins/sgs-blocks/includes/') and p.endswith('.php'):
        return 'php'
    if p.startswith('theme/sgs-theme/assets/'):
        return 'theme-assets'
    if '/tests/' in p or p.startswith('plugins/sgs-blocks/tests') or p.endswith(('.test.mjs', '.test.js')):
        return 'tests'
    if p.startswith('scripts/shop-settings/'):
        return None
    if p.startswith('scripts/computed-route/') and p.endswith(('.mjs', '.json')):
        return 'clone-code'
    if p.startswith('scripts/'):
        return 'other-scripts'
    if p.startswith(('.claude/specs/', '.claude/plans/')) or p.endswith('.md'):
        return 'docs'
    return 'other'
