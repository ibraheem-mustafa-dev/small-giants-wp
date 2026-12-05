"""PHP side of the shop-setting detector: the Customizer registrations (run by recorder.php) and every reader of a setting.

A reader is a function that reads a setting's saved value: through get_theme_mod() directly, through a helper that
wraps it (HELPERS), or by calling a function that holds the setting's id in an array (a "spec" function, the shape the
theme uses to register and read a family of settings in one loop). Each reader is followed up the call chain to the
function WordPress calls (its hook), and the hook decides what the reader does: print CSS custom properties, add body
classes, hand data to a script, filter a block's output, change a query.
"""
import json
import os
import re
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
RECORDER = os.path.join(HERE, 'recorder.php')
SHOP_ID = re.compile(r'sgs_shop_[a-z0-9_]+')
# What reads a shop setting's saved value: the theme's readers of a block's attribute (the census follows these to the
# hook that runs them) and get_theme_mod().
HELPERS = ('get_theme_mod', 'shop_block_setting', 'shop_controls_look_value')
# What reads a Customizer theme mod: only get_theme_mod() does (shop_block_setting() reads the owner block's attribute
# and its default, never a theme mod), so only a call to it is a finding of the check.
THEME_MOD_READS = ('get_theme_mod',)
QUERY_HOOKS = ('pre_get_posts', 'loop_shop_per_page', 'the_posts', 'get_canonical_url', 'woocommerce_', 'sgs_')


def read(path):
    with open(path, encoding='utf-8', errors='replace') as f:
        return f.read()


def record_registrations(theme_dir):
    """The theme's Customizer registrations, as recorded by running them (recorder.php). Raises when PHP is missing."""
    try:
        out = subprocess.run(['php', RECORDER, theme_dir], capture_output=True, text=True, timeout=120)
    except FileNotFoundError:
        raise SystemExit('php is not on PATH: the detector runs the theme\'s Customizer registrations with it')
    if out.returncode != 0:
        raise SystemExit('recorder.php failed: ' + (out.stderr or out.stdout)[:600])
    return json.loads(out.stdout)


# ---------------------------------------------------------------------------------------------------------------
# A small PHP tokeniser: function bodies, with strings and comments skipped so a `{{label}}` string does not count.
# ---------------------------------------------------------------------------------------------------------------
def mask(text):
    """The text with comments and the contents of strings replaced by spaces (same length, same newlines)."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        two = text[i:i + 2]
        if two == '/*':
            j = text.find('*/', i + 2)
            j = n if j < 0 else j + 2
            out.append(re.sub(r'[^\n]', ' ', text[i:j]))
            i = j
        elif two == '//' or c == '#' and text[i:i + 2] != '#[':
            j = text.find('\n', i)
            j = n if j < 0 else j
            out.append(' ' * (j - i))
            i = j
        elif c in '\'"':
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == '\\' else 1
            j = min(j + 1, n)
            out.append(c + re.sub(r'[^\n]', ' ', text[i + 1:j - 1]) + c if j - i >= 2 else c)
            i = j
        else:
            out.append(c)
            i += 1
    return ''.join(out)


def functions(text):
    """[(name, start, end)] of every named function in a PHP file (end is the offset after its closing brace)."""
    masked = mask(text)
    found = []
    for m in re.finditer(r'\bfunction\s+&?(\w+)\s*\(', masked):
        depth, i = 0, m.end()
        paren = 1
        while i < len(masked) and paren:
            paren += {'(': 1, ')': -1}.get(masked[i], 0)
            i += 1
        while i < len(masked) and masked[i] not in '{;':
            i += 1
        if i >= len(masked) or masked[i] == ';':
            continue
        depth = 0
        while i < len(masked):
            depth += {'{': 1, '}': -1}.get(masked[i], 0)
            i += 1
            if depth == 0:
                break
        found.append((m.group(1), m.start(), i))
    return found


def line_of(text, offset):
    return text.count('\n', 0, offset) + 1


class PhpFile:
    def __init__(self, path, rel, text=None):
        self.path, self.rel = path, rel
        self.text = read(path) if text is None else text
        self.masked = mask(self.text)
        self.funcs = functions(self.text)
        self.hooks = {}
        for m in re.finditer(r"add_(?:action|filter)\(\s*'([^']+)'\s*,\s*[^,]*?'\\?(?:[\w\\]*\\)?(\w+)'", self.text):
            self.hooks.setdefault(m.group(2), []).append(m.group(1))

    def func_at(self, offset):
        best = None
        for f in self.funcs:
            if f[1] <= offset < f[2] and (best is None or f[1] > best[1]):
                best = f
        return best

    def body(self, f):
        return self.text[f[1]:f[2]]

    def lines_of(self, f):
        start = line_of(self.text, f[1])
        return start, self.body(f).split('\n')


def php_files(root, rel_to, skip=('tests', 'node_modules', 'vendor', 'build'), needles=None):
    """The PHP files under root (parsed); with `needles`, only those whose text holds one of them."""
    out = []
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in skip]
        for fn in files:
            if fn.endswith('.php'):
                p = os.path.join(base, fn)
                text = read(p)
                if needles is None or any(n in text for n in needles):
                    out.append(PhpFile(p, os.path.relpath(p, rel_to).replace(os.sep, '/'), text))
    return out


# ---------------------------------------------------------------------------------------------------------------
# Readers
# ---------------------------------------------------------------------------------------------------------------
def classify(hooks, body):
    """What a hooked function does with what it reads."""
    kinds = []
    if 'wp_add_inline_style' in body:
        kinds.append('css')
    if 'body_class' in hooks:
        kinds.append('body-class')
    if re.search(r'wp_localize_script|wp_add_inline_script|wp_print_inline_script_tag', body):
        kinds.append('script-data')
    for h in hooks:
        if h.startswith('render_block'):
            kinds.append('render-filter:' + h[len('render_block_'):] if h != 'render_block' else 'render-filter:*')
        elif any(h.startswith(q) for q in QUERY_HOOKS) and h != 'wp_body_open':
            kinds.append('hook:' + h)
    return kinds or ['helper']


def tie_window(lines, line_no):
    """The mention's own line and the few after it, stopping where another setting's id starts: what a reader prints
    for a setting sits beside the setting's id, and the next id begins the next setting's code."""
    out = [lines[line_no - 1]]
    for ln_text in lines[line_no:line_no + 4]:
        if SHOP_ID.search(ln_text) and "'" in ln_text:
            break
        out.append(ln_text)
    return '\n'.join(out)


def find_readers(files, ids):
    """{id: [reader dict]} over the PHP files, one reader per (file, function)."""
    by_name = {}
    for pf in files:
        for f in pf.funcs:
            by_name.setdefault(f[0], []).append((pf, f))
    callers = {}
    for pf in files:
        for f in pf.funcs:
            body = mask(pf.body(f))
            for name in set(re.findall(r'\b(\w+)\s*\(', body)):
                if name in by_name and name != f[0]:
                    callers.setdefault(name, set()).add((pf.rel, f[0]))
    fn_index = {(pf.rel, f[0]): (pf, f) for pf in files for f in pf.funcs}

    def terminals(key, seen=None):
        """The hooked (or caller-less) functions this function's value ends up in, up the call chain."""
        seen = seen or set()
        if key in seen:
            return []
        seen.add(key)
        pf, f = fn_index[key]
        if f[0] in pf.hooks or not callers.get(f[0]):
            return [key]
        out = []
        for c in sorted(callers[f[0]]):
            out += terminals(c, seen)
        return out or [key]

    result = {i: {} for i in ids}
    for pf in files:
        for f in pf.funcs:
            body = pf.body(f)
            mbody = mask(body)
            is_register = 'add_setting(' in mbody
            first_line = line_of(pf.text, f[1])
            for i in ids:
                if "'" + i + "'" not in body:
                    continue
                direct = re.search(r'\b(?:%s)\(\s*\'%s\'' % ('|'.join(HELPERS), i), body)
                in_reader_fn = 'get_theme_mod(' in mbody
                if is_register and not direct:
                    continue
                if direct or in_reader_fn:
                    starts = [(pf.rel, f[0])]
                else:
                    # A spec function: the readers are the functions that call it (never a registering function).
                    # Not a sanitiser or a helper that reads whichever id it is handed: those are read per id at the
                    # call sites that name it, which the direct case above already finds.
                    starts = [c for c in sorted(callers.get(f[0], set()))
                              if 'add_setting(' not in mask(fn_index[c][0].body(fn_index[c][1]))
                              and not c[1].startswith('sanitize_') and c[1] not in HELPERS]
                    if not starts:
                        continue
                mention_lines = [first_line + body[:m.start()].count('\n') for m in re.finditer(r"'%s'" % i, body)]
                for key in starts:
                    for t in terminals(key):
                        tpf, tf = fn_index[t]
                        tbody = tpf.body(tf)
                        info = result[i].setdefault(t, {
                            'file': t[0], 'function': t[1], 'via': set(), 'props': set(), 'classes': set(), 'script_keys': set(),
                            'hooks': sorted(set(tpf.hooks.get(t[1], []))),
                        })
                        info['via'].add(key[1])
                        info['kind'] = classify(info['hooks'], mask(tbody))
                        # The custom properties and body classes tied to this id: on its own line or the next few.
                        lines = pf.text.split('\n')
                        for ln in mention_lines:
                            window = tie_window(lines, ln)
                            info['props'].update(re.findall(r"'?(--sgs-[a-z0-9-]+)", window))
                            info['classes'].update(re.findall(r"'(sgs-shop-[a-z0-9-]+)'", window))
                        # A script-data key: `'key' =>` on the line that reads the id, or that calls the helper reading it.
                        for ln_text in tbody.split('\n'):
                            if (("'%s'" % i) in ln_text) or re.search(r'\b%s\(' % re.escape(key[1]), ln_text):
                                info['script_keys'].update(re.findall(r"'(\w+)'\s*=>", ln_text))
    out = {}
    for i, readers in result.items():
        rows = []
        for r in readers.values():
            kinds = r['kind']
            props = sorted(r['props']) if 'css' in kinds else []
            classes = sorted(r['classes']) if 'body-class' in kinds else []
            keys = sorted(r['script_keys']) if 'script-data' in kinds else []
            rows.append({
                'file': r['file'], 'function': r['function'], 'via': sorted(r['via']), 'hooks': r['hooks'], 'kind': kinds,
                'css_properties': props, 'body_classes': classes, 'script_keys': keys,
            })
        out[i] = sorted(rows, key=lambda x: (x['file'], x['function']))
    return out


def literal_reads(files):
    """Every read of a shop setting through get_theme_mod(): [(file, function, id)] (comments skipped). A read
    whose id is a variable, in a file that names shop ids, is reported with the id "(variable id)": the check must not
    pass while a loop still reads whichever setting its array names."""
    rows = []
    for pf in files:
        for m in re.finditer(r"\b(?:%s)\(\s*'(sgs_shop_[a-z0-9_]+)'" % '|'.join(THEME_MOD_READS), pf.text):
            if pf.masked[m.start()] != ' ':
                rows.append((pf.rel, (pf.func_at(m.start()) or ('top level',))[0], m.group(1)))
        if 'sgs_shop_' in pf.text:
            for m in re.finditer(r"\bget_theme_mod\(\s*\$", pf.text):
                if pf.masked[m.start()] != ' ':
                    rows.append((pf.rel, (pf.func_at(m.start()) or ('top level',))[0], '(variable id)'))
    return rows
