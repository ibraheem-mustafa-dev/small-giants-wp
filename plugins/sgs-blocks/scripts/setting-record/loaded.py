"""Which files of src/shared a block's front end loads: what its browser verdicts depend on beyond its own folder.

A block loads the shared files its front-end scripts import, directly or through other imports, by relative path or by a
`@sgs/<name>` module id, together with those of the blocks it is drawn inside or holds (block.json parent and ancestor,
and the blocks its fixture entry names). A shared script that no block imports is enqueued by PHP and can run on any
page with whatever it imports, and a shared stylesheet or data file is named by no import, so every block depends on those. A module id this cannot
resolve to a file leaves that file imported by no block, so it too counts for every block.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

SHARED = 'src/shared/'
SCRIPTS = ('.js', '.mjs', '.jsx', '.ts', '.tsx')
MODULE_ID = re.compile(r"""(?:from|import)\s*\(?\s*['"]@sgs/([A-Za-z0-9-]+)['"]""")
# a bundler comment between `import(` and its path (`/* webpackIgnore: true */`)
IMPORT_COMMENT = re.compile(r'(import\s*\(\s*)(?:/\*.*?\*/\s*)+', re.S)
ALIASES = {'motion-provider': 'effects/gsap/provider.js'}  # webpack.config.js: a module id that is not its file's name
BLOCK_NAME = re.compile(r'sgs/([a-z0-9-]+)')


@lru_cache(maxsize=8)
def _imports(plugin: str) -> dict:
    """{resolved script path: the script paths it imports} for every script under src."""
    import proof as PR
    src = Path(plugin) / 'src'
    files = {f.resolve(): f.read_text(encoding='utf-8', errors='ignore') for f in src.rglob('*') if f.suffix in SCRIPTS and f.is_file()}
    files = {f: IMPORT_COMMENT.sub(r'\1', text) for f, text in files.items()}
    known = set(files)
    named = {}
    for f in sorted((src / 'shared').rglob('*.js')):
        named.setdefault(f.stem, f.resolve())
    for alias, rel in ALIASES.items():
        named[alias] = (src / 'shared' / rel).resolve()
    out = {}
    for f, text in files.items():
        targets = {PR._resolve_import(f, m.group(1) or m.group(2), known) for m in PR._IMPORT.finditer(text)}
        targets |= {named.get(m.group(1)) for m in MODULE_ID.finditer(text)}
        out[f] = {t for t in targets if t in known}
    return out


@lru_cache(maxsize=4096)
def _is_editor_code(path: str) -> bool:
    """Whether a script imports the editor's packages, so no visitor's page runs it."""
    import proof as PR
    return bool(PR._EDITOR_IMPORT.search(Path(path).read_text(encoding='utf-8', errors='ignore')))


@lru_cache(maxsize=1024)
def _reached(plugin: str, short: str) -> frozenset:
    """Every script the block folder's own scripts import, directly or through another."""
    edges = _imports(plugin)
    folder = (Path(plugin) / 'src' / 'blocks' / short).resolve()
    editor = ('edit.js', 'editor.js', 'index.js', 'deprecated.js')
    todo = [f for f in edges if folder in f.parents and f.name not in editor and not _is_editor_code(str(f))]
    seen = set(todo)
    while todo:
        for t in edges.get(todo.pop(), ()):
            if t not in seen:
                seen.add(t)
                todo.append(t)
    return frozenset(seen)


def _drawn_with(plugin: Path, short: str) -> set:
    """The block and the blocks its page draws with it: its parents and ancestors, and those its fixture entry names."""
    names = {short}
    bj = plugin / 'src' / 'blocks' / short / 'block.json'
    if bj.is_file():
        meta = json.loads(bj.read_text(encoding='utf-8'))
        names |= {n.split('/', 1)[1] for n in (meta.get('parent') or []) + (meta.get('ancestor') or []) if n.startswith('sgs/')}
    fixtures = plugin / 'scripts' / 'setting-record' / 'fixtures.json'
    if fixtures.is_file():
        entry = json.loads(fixtures.read_text(encoding='utf-8')).get(f'sgs/{short}') or {}
        names |= set(BLOCK_NAME.findall(json.dumps(entry)))
    return names


def block_scripts(plugin: Path, short: str) -> set:
    """The plugin-relative scripts that run as part of the block: its folder's own front-end scripts and those of the blocks
    drawn with it (_drawn_with), with everything they import. A page-wide script no block imports is left out: it runs on
    the page but has no hold on the block."""
    plugin = Path(plugin)
    base = plugin.resolve()
    mine = set()
    for name in _drawn_with(plugin, short):
        mine |= _reached(str(plugin), name)
    return {f.relative_to(base).as_posix() for f in mine if base in f.parents}


def shared_loaded(plugin: Path, short: str) -> set:
    """The plugin-relative src/shared files the block depends on."""
    plugin = Path(plugin)
    root = str(plugin)
    shared = (plugin / 'src' / 'shared').resolve()
    every = {f.resolve() for f in (plugin / 'src' / 'shared').rglob('*') if f.is_file()}
    blocks = plugin / 'src' / 'blocks'
    imported_by_a_block = set()
    for d in blocks.iterdir() if blocks.is_dir() else ():
        if d.is_dir():
            imported_by_a_block |= _reached(root, d.name)
    mine = set()
    for name in _drawn_with(plugin, short):
        mine |= _reached(root, name)
    # A script no block imports is enqueued on its own, so it runs on any page together with what it imports (a folder's
    # index.js counts: proof.py reads that name as an editor entry only inside a block folder). Stylesheets and data files
    # are named by no import.
    import proof as PR
    front = PR.front_end_reachable(root)
    orphans = every - imported_by_a_block
    todo = [f for f in orphans if f.suffix in SCRIPTS and not _is_editor_code(str(f))
            and (f.name == 'index.js' or f.relative_to(plugin.resolve()).as_posix() in front)]
    pages = set(todo)
    edges = _imports(root)
    while todo:
        for t in edges.get(todo.pop(), ()):
            if t not in pages:
                pages.add(t)
                todo.append(t)
    loaded = every & (mine | pages | {f for f in orphans if f.suffix not in SCRIPTS})
    return {f'{SHARED}{f.relative_to(shared).as_posix()}' for f in loaded}


def reset() -> None:
    """Forgets the import graph (a test that edits files between two readings)."""
    _imports.cache_clear()
    _reached.cache_clear()
    _is_editor_code.cache_clear()
