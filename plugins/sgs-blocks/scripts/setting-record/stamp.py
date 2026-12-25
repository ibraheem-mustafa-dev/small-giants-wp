"""What a block's record was checked against, and which blocks a change touches.

A record carries a stamp (check.py --write): the hash of every input its renders and proof read, and the hash of every
render's output. `select()` compares stamps with the files as they are now and names each block a change can touch,
with the reason, so only those blocks are checked again (never the whole library):

  - an input file changed: a PHP file one of its renders loaded (render.py reports them), a stylesheet of a block folder
    the check reads for it (diff.py::sheet_files), its block.json, its folder (render, scripts, styles), its fixture
    entry or a stand-in file the fixture names;
  - a shared stylesheet changed (assets/css, src/shared): only when a rule that can reach one of the block's rendered
    elements changed, or one of its @keyframes, @font-face or @property blocks (`reach:<path>`, sheet_reach);
  - the theme changed: only when a changed theme rule's selector can match one of the block's rendered elements (the
    classes and tags its renders print, stored in the stamp), never the whole library for a theme edit.

Two kinds of input: `own` (the block's folder, its fixture, the shared fixture entry, its stylesheets as shipped, the
helpers only some blocks load) and `core` (the PHP files outside any block folder that every stamped block's renders
load: the plugin's bootstrap; with fewer than CORE_MIN stamps there is no core). A core file changes often and rarely
changes what a block renders, so check.py --changed re-renders the canaries and checks a block in full only when its
outputs differ from the stamp's. A stylesheet is stamped as it ships (`shipped:<source>`: the
build's rewrites applied, diff.py::shipped_css), so a change to the rewriting code or the theme's shadow settings moves
it only where it changes the shipped text.

A check that passed is remembered on this machine under the signature of everything it read (signature, record_pass), so
the same inputs are not checked twice, whether or not the record's stamp has been refreshed.
"""
from __future__ import annotations

import hashlib
import io
import json
import re
import tokenize
from functools import lru_cache
from pathlib import Path

import host_block as H

STAMP_VERSION = 2
SHARED_SHEET_ROOTS = ('assets/css/', 'src/shared/')  # stylesheets many blocks load: stamped by the rules that reach each
AT_BLOCK = re.compile(r'@(?:-webkit-)?(?:keyframes|font-face|property|counter-style)\b')
STATE_CLASS = re.compile(r'\.(is-[A-Za-z0-9_-]+|sgs-pressed)')  # a script adds these, so a render never prints them
SELECTOR_CLASS = re.compile(r'\.([A-Za-z0-9_-]+)')
SCRIPT_WORD = re.compile(r'[A-Za-z_][A-Za-z0-9_-]*')
BUILT_PREFIX = re.compile(r'^sgs-[a-z0-9-]+(?:__|--)[a-z0-9-]*-?$')  # a class a script finishes (`sgs-a__row--${n}`)
CREATED_TAG = re.compile(r'''createElement(?:NS\([^,()]*,|\()\s*['"]([a-zA-Z][a-zA-Z0-9-]*)''')


def check_hash(plugin: Path) -> str:
    """One hash of the check's own code (scripts/setting-record: its modules, scripts, runner hooks and schema, not the
    fixtures or tests), the scanner modules it imports (scripts/block-source-scan, scripts/lib/block_source_files.py,
    scripts/dbschema/block_source.py)
    and the offline runner (scripts/qa/lib): a change to any reaches every block alike."""
    plugin = Path(plugin)
    files = [f for pat in ('*.py', '*.js', '*.php', 'record.schema.json') for f in (plugin / 'scripts' / 'setting-record').glob(pat)]
    files += list((plugin / 'scripts' / 'block-source-scan').glob('*.py'))
    files += [plugin / 'scripts' / 'lib' / 'block_source_files.py', plugin / 'scripts' / 'dbschema' / 'block_source.py']
    files += list((plugin / 'scripts' / 'qa' / 'lib').glob('*.php'))
    h = hashlib.md5()
    for f in sorted(set(files), key=lambda f: f.as_posix()):
        h.update(f.name.encode())
        h.update(code_hash(f).encode())
    return h.hexdigest()[:16]
CORE_MIN = 20  # stamps needed before the files they all load count as core


def file_hash(f: Path) -> str:
    """md5 of a file's text with line endings normalised (16 hex), or '' when it does not exist."""
    try:
        return hashlib.md5(f.read_bytes().replace(b'\r\n', b'\n')).hexdigest()[:16]
    except OSError:
        return ''


def code_hash(f: Path) -> str:
    """md5 of a Python module's code (16 hex): its tokens without comments, blank lines or bare string statements
    (docstrings), indentation kept as tokens, so an edit to a comment or a docstring moves no stamp and no site look while
    any change to what runs does. Any other file, or a module that does not tokenize, is file_hash."""
    if f.suffix != '.py':
        return file_hash(f)
    try:
        text = f.read_text(encoding='utf-8')
        toks = list(tokenize.generate_tokens(io.StringIO(text).readline))
    except (OSError, SyntaxError, tokenize.TokenError, UnicodeDecodeError):
        return file_hash(f)
    lines, line = [], []
    for t in toks:
        if t.type in (tokenize.COMMENT, tokenize.NL, tokenize.ENCODING, tokenize.ENDMARKER):
            continue
        if t.type in (tokenize.INDENT, tokenize.DEDENT):
            lines.append([tokenize.tok_name[t.type]])
            continue
        if t.type == tokenize.NEWLINE:
            if line and not all(k == tokenize.STRING for k, _ in line):
                lines.append([s for _, s in line])
            line = []
            continue
        line.append((t.type, t.string))
    if line and not all(k == tokenize.STRING for k, _ in line):
        lines.append([s for _, s in line])
    return hashlib.md5('\n'.join('\x1f'.join(x) for x in lines).encode('utf-8')).hexdigest()[:16]


def text_hash(t: str) -> str:
    return hashlib.md5(t.encode('utf-8')).hexdigest()[:16]


def outputs_hash(results: dict) -> str:
    """One hash over every render's output (job key and markup), failed renders included as failed."""
    h = hashlib.md5()
    for k in sorted(results):
        r = results[k]
        h.update(k.encode())
        h.update((r.get('html', '') if r.get('ok') else '!failed').encode('utf-8'))
    return h.hexdigest()[:16]


def rendered_tokens(results: dict) -> dict:
    """The classes and tag names the block's renders print (what a theme rule must match to reach it)."""
    classes, tags = set(), set()
    for r in results.values():
        html = r.get('html') or ''
        for m in re.finditer(r'class=(["\'])(.*?)\1', html, re.S):
            classes.update(c for c in m.group(2).split() if c)
        tags.update(t.lower() for t in re.findall(r'<([a-zA-Z][a-zA-Z0-9-]*)', html))
    return {'classes': sorted(classes), 'tags': sorted(tags)}


def block_inputs(plugin: Path, short: str, fixture: dict, shared: dict, fixtures_dir: Path, included, sheets: list,
                 classes=(), tags=()) -> dict:
    """{key: hash} of every input the block's record depends on: plugin-relative paths (the PHP files any of its renders
    loaded, its folder, the stylesheets read as written), `shipped:<source>` (a block stylesheet as the build ships
    it), `reach:<path>` (a shared stylesheet's rules that can reach the rendered `classes` and `tags`),
    `fixture-entry` (its fixtures.json entry as written), `fixture-shared` (the `_shared` entry) and
    `fixture:<name>` (a stand-in file the entry names)."""
    import diff as D
    import render as RN
    plugin = Path(plugin)
    files = set(included)
    bdir = plugin / 'src' / 'blocks' / short
    files.update(p.relative_to(plugin).as_posix() for p in (bdir.rglob('*') if bdir.is_dir() else []) if p.is_file() and stamped_file(p))
    shipped, reached = {}, {}
    for f in sheets:
        f = Path(f)
        src = Path(D.SOURCE_OF.get(f, f))
        rel = _rel(plugin, src)
        if rel is None:
            continue
        if src != f:
            shipped[f'shipped:{rel}'] = file_hash(f)
        elif rel.endswith('.css') and rel.startswith(SHARED_SHEET_ROOTS):
            reached[f'reach:{rel}'] = sheet_now(plugin, rel, classes, tags, short)
        else:
            files.add(rel)
    out = {p: file_hash(plugin / p) for p in sorted(files)}
    out.update(shipped)
    out.update(reached)
    for f in RN.fixture_files(fixture, fixtures_dir):
        out[f'fixture:{Path(f).name}'] = file_hash(Path(f))
    out['fixture-entry'] = text_hash(json.dumps(fixture, sort_keys=True))
    out['fixture-shared'] = text_hash(json.dumps(shared or {}, sort_keys=True))
    return out


def stamped_file(p: Path) -> bool:
    """A file of the block's folder the record depends on: not a script or a note (render.py::SCRIPT_SUFFIXES; no
    render reads one, and the offline check sees no script's effect), so an editor-only edit selects nothing."""
    import render as RN
    return p.suffix not in RN.SCRIPT_SUFFIXES + ('.md',)


def _rel(plugin: Path, f: Path):
    try:
        return f.resolve().relative_to(plugin.resolve()).as_posix()
    except ValueError:
        return None


def shipped_now(plugin: Path, rel: str) -> str:
    """The hash of a block stylesheet's shipped text as the files are now ('' when its source is gone)."""
    import diff as D
    src = plugin / rel
    if not src.is_file():
        return ''
    parts = Path(rel).parts  # src/blocks/<block>/...
    bj = plugin / 'src' / 'blocks' / parts[2] / 'block.json' if len(parts) > 3 and parts[:2] == ('src', 'blocks') else Path('')
    css = D.compiled_scss(plugin, src) if src.suffix == '.scss' else src
    return file_hash(D.shipped_css(plugin, css, bj))


def _at_blocks(css: str) -> list:
    """The text of every @keyframes, @font-face, @property and @counter-style block: no element selector names them, so
    a change to one counts for every block that loads the sheet."""
    out = []
    for m in AT_BLOCK.finditer(css):
        start = css.find('{', m.start())
        if start < 0:
            continue
        depth, j = 1, start + 1
        while j < len(css) and depth:
            depth += {'{': 1, '}': -1}.get(css[j], 0)
            j += 1
        out.append(css[m.start():j])
    return out


@lru_cache(maxsize=8)
def script_parts(plugin: str) -> tuple:
    """((path, words, created tags), ...) of each front-end script."""
    import proof as PR
    return tuple((rel, frozenset(SCRIPT_WORD.findall(text)), frozenset(t.lower() for t in CREATED_TAG.findall(text)))
                 for rel, text in PR.front_end_scripts(plugin))


@lru_cache(maxsize=8)
def scripted(plugin: str) -> tuple:
    """(words, built prefixes, created tags) of all the front-end scripts together: what a script can put on a page that
    no render prints."""
    words, tags = set(), set()
    for _rel, w, t in script_parts(plugin):
        words |= w
        tags |= t
    return frozenset(words), tuple(sorted(w for w in words if BUILT_PREFIX.match(w) and w.endswith(('-', '__')))), frozenset(tags)


@lru_cache(maxsize=512)
def scripted_for(plugin: str, short: str, classes: tuple) -> tuple:
    """scripted() as it bears on one block. Every script's words and built prefixes count (a class a script names can go
    on any element), but a created tag counts only from a script that can put it inside the block: one that runs as part of
    the block (loaded.py::block_scripts: its own and its parents' scripts and what they import) or one that names one of
    the block's rendered `classes`. A tag a page-wide script makes elsewhere (the shop filter panel's <label>) therefore does not count for a
    heading, and deleting that script re-checks only the blocks it could reach. A page-wide script that finds a block by
    something other than a class the block renders (a data attribute, a tag) is not counted for that block."""
    import loaded as LD
    words, prefixes, _ = scripted(plugin)
    runs = LD.block_scripts(Path(plugin), short) if short else set()
    named = set(classes)
    made = set()
    for rel, w, t in script_parts(plugin):
        if t and (rel in runs or w & named):
            made |= t
    return words, prefixes, frozenset(made)


def scripted_reset() -> None:
    """Forgets what the scripts hold (a test that writes one after a reading)."""
    import proof as PR
    import loaded as LD
    scripted.cache_clear()
    script_parts.cache_clear()
    LD.reset()
    scripted_for.cache_clear()
    PR.front_end_scripts.cache_clear()
    PR.corpus.cache_clear()


def sheet_reach(css: str, classes, tags, by_script=(frozenset(), (), frozenset())) -> str:
    """One hash of what a shared stylesheet can do to the block's rendered elements: every rule that can reach one,
    in the order written, with its conditions, and the sheet's at-blocks. A class counts as present when a render prints
    it, when it is a state class, or when a front-end script names it or builds it from a prefix; a tag also when a
    script that can reach the block creates it (`by_script`, scripted_for())."""
    import diff as D
    words, prefixes, made = by_script
    classes, tags = set(classes), set(tags) | set(made)
    reaching = []
    for selectors, body, media in D.read_css(css):
        for s in (x.strip() for x in selectors.split(',')):
            added = {c for c in SELECTOR_CLASS.findall(s) if c in words or c.startswith(prefixes)} | set(STATE_CLASS.findall(s))
            if s and _selector_reaches(s, classes | added, tags):
                reaching.append((s, media, body))
    return text_hash(json.dumps([reaching, _at_blocks(re.sub(r'/\*.*?\*/', ' ', css, flags=re.S))]))


def sheet_now(plugin: Path, rel: str, classes, tags, short: str) -> str:
    """sheet_reach of a stylesheet as the file is now, for block `short` ('' when the file is gone)."""
    f = Path(plugin) / rel
    if not f.is_file():
        return ''
    return sheet_reach(f.read_text(encoding='utf-8'), classes, tags, scripted_for(str(plugin), short, tuple(sorted(set(classes)))))


def theme_rules(css: str) -> dict:
    """{selector: hash of its declarations and conditions} of the theme's CSS (theme.py::theme_css)."""
    import diff as D
    out = {}
    for sel, body, media in D.read_css(css):
        for s in (x.strip() for x in sel.split(',')):
            if s:
                out[s] = text_hash(f'{out.get(s, "")}|{media}|{body}')
    return out


def theme_reach(rules: dict, classes, tags) -> str:
    """One hash of the theme rules that can reach the block's rendered elements (a rule added, removed or changed
    among them moves it; a rule elsewhere in the theme does not)."""
    classes, tags = set(classes), set(tags)
    return text_hash(json.dumps(sorted((s, h) for s, h in rules.items() if _selector_reaches(s, classes, tags))))


def make_stamp(plugin: Path, short: str, fixture: dict, shared: dict, fixtures_dir: Path, results: dict, included,
               sheets: list, theme: str) -> dict:
    """`fixture` and `shared` are the block's fixtures.json entry and `_shared` as written (what select() reads back);
    `included` every PHP file the renders loaded (render.py::Renderer.included); `sheets` every stylesheet read."""
    tokens = rendered_tokens(results)
    return {'version': STAMP_VERSION, 'check': check_hash(plugin),
            'inputs': block_inputs(plugin, short, fixture, shared, fixtures_dir, included, sheets, tokens['classes'], tokens['tags']),
            'outputs': outputs_hash(results), 'theme': theme_reach(theme_rules(theme), tokens['classes'], tokens['tags']), **tokens}


def _selector_reaches(selector: str, classes: set, tags: set) -> bool:
    """Whether a theme rule's selector can match an element of the block: every class its subject compound needs is
    printed by the block, and its tag (if any) is one the block prints. A selector it cannot read is taken to reach."""
    subject = re.split(r'\s*[>+~]\s*|\s+', selector.strip())[-1]
    subject = re.sub(r'::?[a-zA-Z-]+(\([^)]*\))?', '', subject)
    need = re.findall(r'\.([a-zA-Z0-9_-]+)', subject)
    tag = re.match(r'^([a-zA-Z][a-zA-Z0-9-]*)', subject)
    if need and not set(need) <= classes:
        return False
    if tag and tag.group(1).lower() not in tags and tag.group(1) not in ('html', 'body'):
        return False
    return True


def core_files(stamps: dict) -> set:
    """The PHP files outside any block folder that every stamped block's renders loaded (never a fixture or a stylesheet:
    those are always the block's own), and only over a real library of stamps (CORE_MIN)."""
    sets = [{k for k in s['inputs'] if k.endswith('.php') and not k.startswith('src/blocks/')}
            for s in stamps.values() if s.get('inputs')]
    return set.intersection(*sets) if len(sets) >= CORE_MIN else set()


def refresh_core(plugin: Path, records_dir: Path, skip=()) -> list:
    """Brings every record's core inputs and check hash to the files as they are now, once the canaries have shown that
    the core change moves nothing (check.py --changed --restamp). Returns the records rewritten."""
    plugin = Path(plugin)
    files = sorted(Path(records_dir).glob('*.json'))
    docs = {f: json.loads(f.read_text(encoding='utf-8')) for f in files}
    core = core_files({f: d.get('stamp') or {} for f, d in docs.items()})
    now_check = check_hash(plugin)
    out = []
    for f, d in docs.items():
        st = d.get('stamp')
        if not st or not st.get('inputs') or f.name in skip:
            continue
        new = dict(st, check=now_check, inputs={k: (file_hash(plugin / k) if k in core else h) for k, h in st['inputs'].items()})
        if new != st:
            d['stamp'] = new
            f.write_text(json.dumps(d, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
            out.append(f.name)
    return out


BLOCK_NAMED = re.compile(r"""(?:['"]|render_block_)sgs/([a-z0-9-]+)""")


def blocks_named(f: Path) -> set:
    """The blocks a PHP file names (`'sgs/form'`, a `render_block_sgs/form` filter): a file every render loads but whose
    code is aimed at one block (includes/forms/field-name-scope.php changes only the form) is that block's own input."""
    try:
        return {f'sgs/{m}' for m in BLOCK_NAMED.findall(f.read_text(encoding='utf-8', errors='ignore'))}
    except OSError:
        return set()


def input_now(plugin: Path, key: str, stamp: dict, block: str, fixtures: dict, fixtures_dir: Path) -> str:
    """The hash a stamped input key (block_inputs) has as the files are now."""
    import render as RN
    fixture = fixtures.get(block) or {}
    if key == 'fixture-entry':
        return text_hash(json.dumps(fixture, sort_keys=True))
    if key == 'fixture-shared':
        return text_hash(json.dumps(fixtures.get('_shared') or {}, sort_keys=True))
    if key.startswith('shipped:'):
        return shipped_now(plugin, key.split(':', 1)[1])
    if key.startswith('reach:'):
        return sheet_now(plugin, key.split(':', 1)[1], stamp.get('classes') or [], stamp.get('tags') or [], H.short_of(block))
    if key.startswith('fixture:'):
        hit = [f for f in RN.fixture_files(fixture, fixtures_dir) if Path(f).name == key.split(':', 1)[1]]
        return file_hash(Path(hit[0])) if hit else ''
    return file_hash(plugin / key)


def signature(plugin: Path, record: dict, fixtures: dict, fixtures_dir: Path, theme: str, rules: dict | None = None,
              check: str | None = None, stamp: dict | None = None) -> str:
    """One hash of everything a check of `record` reads: the record itself, its browser verdicts, each input of `stamp`
    (the record's own unless given: the run that passed may have read more than the record's older stamp lists) as it is
    now, the files its block folder gained, the theme rules that reach it and the check's own code. A caller signing many
    records passes `rules` (theme_rules of `theme`) and `check` (check_hash), read once."""
    plugin = Path(plugin)
    block = record.get('block') or ''
    short = H.short_of(block)
    st = stamp or record.get('stamp') or {}
    inputs = st.get('inputs') or {}
    now = {k: input_now(plugin, k, st, block, fixtures, fixtures_dir) for k in inputs}
    gained = {}
    for p in sorted((plugin / 'src' / 'blocks' / short).rglob('*')) if (plugin / 'src' / 'blocks' / short).is_dir() else []:
        rel = p.relative_to(plugin).as_posix()
        if p.is_file() and stamped_file(p) and rel not in inputs:
            gained[rel] = file_hash(p)
    reach = theme_reach(theme_rules(theme) if rules is None else rules, st.get('classes') or [], st.get('tags') or [])
    verdicts = file_hash(plugin / 'scripts' / 'setting-record' / 'browser' / 'verdicts' / f'{short}.json')
    return text_hash(json.dumps([record, verdicts, now, gained, reach, check or check_hash(plugin)], sort_keys=True))


def _pass_dir(folder) -> Path:
    import render as RN
    return Path(folder or RN.CACHE_ROOT / 'passes')


def has_pass(short: str, folder=None) -> bool:
    """Whether any pass of the block is remembered here: without one, there is nothing to compare."""
    return any(_pass_dir(folder).glob(f'{short}.*.json'))


def passed(short: str, plugin: Path, record: dict, fixtures: dict, fixtures_dir: Path, theme: str, proof: bool,
           folder=None, rules: dict | None = None, check: str | None = None) -> bool:
    """Whether these exact inputs already passed here: with the proof when `proof`, else with or without it."""
    for tier in ('proof',) if proof else ('proof', 'plain'):
        for f in _pass_dir(folder).glob(f'{short}.{tier}.*.json'):
            read = json.loads(f.read_text(encoding='utf-8'))
            if signature(plugin, record, fixtures, fixtures_dir, theme, rules, check, stamp=read) == f.name.split('.')[-2]:
                return True
    return False


def record_pass(short: str, plugin: Path, record: dict, fixtures: dict, fixtures_dir: Path, theme: str, stamp: dict,
                proof: bool, folder=None) -> None:
    """Remembers that `record` passed on the inputs `stamp` says the run read (make_stamp)."""
    read = {k: stamp.get(k) for k in ('inputs', 'classes', 'tags')}
    sig = signature(plugin, record, fixtures, fixtures_dir, theme, stamp=read)
    f = _pass_dir(folder) / f"{short}.{'proof' if proof else 'plain'}.{sig}.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(read), encoding='utf-8')


def select(plugin: Path, records: dict, fixtures: dict, fixtures_dir: Path, theme: str) -> dict:
    """{block: {'own': [reasons], 'core': [reasons]}} for every record a change touches (blocks with no record, or a
    record with no stamp, are named with the reason; the caller decides what each tier runs)."""
    plugin = Path(plugin)
    stamps = {b: (doc.get('stamp') or {}) for b, doc in records.items()}
    core = core_files(stamps)
    now_theme = theme_rules(theme)
    now_check = check_hash(plugin)
    out = {}
    changed_core = set()
    for block, st in stamps.items():
        short = H.short_of(block)
        own, core_r = [], []
        if not st.get('inputs'):
            own.append('the record has no stamp')
        else:
            fixture = fixtures.get(block) or {}
            import render as RN
            for path, h in st['inputs'].items():
                if ':' not in path and path != 'fixture-entry' and not stamped_file(Path(path)):
                    continue  # a script an older stamp listed: no longer an input
                if input_now(plugin, path, st, block, fixtures, fixtures_dir) != h:
                    (core_r if path in core else own).append(f'{path} changed')
                    if path in core:
                        changed_core.add(path)
            bdir = plugin / 'src' / 'blocks' / short
            for p in (bdir.rglob('*') if bdir.is_dir() else []):
                rel = p.relative_to(plugin).as_posix()
                if p.is_file() and stamped_file(p) and rel not in st['inputs']:
                    own.append(f'{rel} is new')
            if st.get('theme') != theme_reach(now_theme, st.get('classes') or [], st.get('tags') or []):
                own.append('a theme rule that can reach its rendered elements changed')
            if st.get('check') != now_check:
                core_r.append("the check's code or the offline runner changed")
        if own or core_r:
            out[block] = {'own': own, 'core': core_r}
    # a core file aimed at named blocks: those blocks are checked in full, never left to the canaries
    for path in sorted(changed_core):
        named = blocks_named(plugin / path)
        # a name ending in a dash is a prefix the code matches (`str_starts_with( $name, 'sgs/form-field-' )`)
        hits = {b for b in stamps if b in named or any(n.endswith('-') and b.startswith(n) for n in named)}
        for block in sorted(hits):
            out.setdefault(block, {'own': [], 'core': []})['own'].append(f'{path} changed and names this block')
    return out
