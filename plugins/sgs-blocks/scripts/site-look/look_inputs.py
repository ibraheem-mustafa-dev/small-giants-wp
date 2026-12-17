"""Which files of the plugin one block's site look is drawn from, and whether a kept look still matches them.

Two parts, as the record renderer keeps its renders (setting-record/render.py::Renderer):
  - known before a build, hashed into the look's key (site_look.py::look_key): the folders of the blocks the look draws
    (blocks_drawn), the stylesheets the builder loads for them (sheet_sources), and the code and stylesheets every render
    shares (shared_hash);
  - known only from a build: a file in another block's folder that a render read (a block type its PHP looked up, a block its
    content rendered). The look carries each with the md5 PHP took of it (`outside`, gathered by LookRenderer), and is current
    only while every one still has that content (outside_current).

A page loads the stylesheets of the blocks on it, so a block the look does not draw paints nothing in it, whatever classes its
rules name; site_look.py::build_block stops when the builder loads a stylesheet block_files leaves out (check_sheets).
"""
from __future__ import annotations

import functools
import hashlib
import json
import os
import re
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'setting-record'))

import diff as D  # noqa: E402
import host_block as HB  # noqa: E402
import render as RN  # noqa: E402

# SITE_LOOK_MUTATE=<mechanism> switches one mechanism off, so its must-fail test can be seen failing (tests/test_look_inputs.py)
MUTATE = set(filter(None, (os.environ.get('SITE_LOOK_MUTATE') or '').split(',')))
SECTION = 'container'  # the block a page's sections are made of (site_look.py::section_shell)
NAMED = re.compile(r'"name": "sgs/([a-z0-9-]+)"')
SASS_LOAD = re.compile(r'@(?:use|import|forward)\b')
EVERY_BLOCK = 'src/blocks'  # the `outside` entry that stands for every block folder
MIXED = 'mixed'  # the md5 of a file two renders read with different content: no file ever has it


def file_md5(f) -> str:
    """The md5 of a file ('missing' when it cannot be read), its line endings as LF, so two checkouts that differ only in CRLF
    or LF (git's autocrlf) share a key."""
    try:
        return hashlib.md5(Path(f).read_bytes().replace(bytes((13, 10)), b'\n')).hexdigest()
    except OSError:
        return 'missing'


# ---------------------------------------------------------------- the blocks a look draws


def children_of(fixture: dict) -> list:
    """The blocks a fixture places inside the block."""
    return sorted(set(NAMED.findall(json.dumps(fixture.get('inner') or []))))


def in_section(fixture: dict) -> bool:
    """Whether the block is drawn inside a section: every block but one whose fixture names the parents it sits in."""
    return not fixture.get('parents')


def blocks_drawn(short: str, fixture: dict) -> set:
    """The blocks whose code a look of `short` runs: its own, those its fixture renders with it (its children, parents, their
    siblings and paint states: render.py::Renderer.related) and the section it is drawn in."""
    named = NAMED.findall(json.dumps([fixture.get('inner') or [], fixture.get('parents') or [], fixture.get('paintStates') or []]))
    return {short, *named, *([SECTION] if in_section(fixture) else [])}


def belongs_in(plugin: Path, short: str) -> set:
    """The blocks a block belongs in (block.json `parent` and `ancestor`), whose stylesheets load with a child's
    (setting-record/diff.py::sheet_files)."""
    f = plugin / 'src' / 'blocks' / short / 'block.json'
    meta = json.loads(f.read_text(encoding='utf-8')) if f.is_file() else {}
    return {n.split('/', 1)[1] for n in (meta.get('parent') or []) + (meta.get('ancestor') or []) if n.startswith('sgs/')}


# ---------------------------------------------------------------- their files


def _sheets(folder: Path) -> list:
    return [f for ext in ('*.css', '*.scss') for f in folder.rglob(ext) if 'editor' not in f.name] if folder.is_dir() else []


def sheet_sources(plugin: Path, short: str, fixture: dict) -> set:
    """The block stylesheets the builder loads for a look (diff.py::sheet_files, for the block, its children and its parents),
    as written, each with the block.json the build's rewrites read. A Sass source that loads another can reach any of them,
    so it brings every one."""
    blocks = plugin / 'src' / 'blocks'
    children = {*children_of(fixture), *([SECTION] if in_section(fixture) else [])}
    owners = blocks_drawn(short, fixture).union(*(belongs_in(plugin, c) for c in children))
    out = {f for b in owners for f in [*_sheets(blocks / b), blocks / b / 'block.json'] if f.is_file()}
    if any(f.suffix == '.scss' and SASS_LOAD.search(f.read_text(encoding='utf-8', errors='ignore')) for f in out):
        out |= set((plugin / 'src').rglob('*.scss'))
    return out


def block_files(plugin: Path, short: str, fixture: dict) -> list:
    """Every block-folder file a look of `short` is drawn from: what a render can read of each block drawn
    (render.py::_files) and the stylesheets loaded for them."""
    blocks = plugin / 'src' / 'blocks'
    if 'look-scope' in MUTATE:
        return sorted(f for f in blocks.rglob('*') if f.is_file())
    own = {f for b in blocks_drawn(short, fixture) for f in RN._files(blocks / b)} | sheet_sources(plugin, short, fixture)
    # A WooCommerce block's settings are relayed through the theme's WooCommerce sheets, which the builder loads (diff.py::sheet_files).
    return sorted(own | set(HB.theme_sheets(plugin) if HB.is_host(short) else []))


def shared_sheets(plugin: Path) -> list:
    """The plugin's stylesheets every look loads (diff.py::sheet_files): src/shared and assets/css, the editor's left out."""
    return sorted([f for f in (plugin / 'src' / 'shared').rglob('*.css') if 'editor' not in f.name]
                  + [f for f in (plugin / 'assets' / 'css').glob('*.css') if not D.EXCLUDED_SHEET.search(f.name)])


def check_sheets(plugin: Path, short: str, fixture: dict, loaded) -> None:
    """Raises when the builder loaded a stylesheet the key does not hold: the look would stay current through a change to it."""
    held = {f.resolve() for f in [*block_files(plugin, short, fixture), *shared_sheets(plugin)]}
    missed = sorted(str(f) for f in {Path(D.SOURCE_OF.get(f, f)).resolve() for f in loaded} - held)
    if missed:
        raise RuntimeError(f'the look of sgs/{short} loaded stylesheets its key leaves out (look_inputs.py::sheet_sources): {missed}')


# ---------------------------------------------------------------- their hashes, each file read once until forget()


@functools.lru_cache(maxsize=None)
def _md5(f: Path) -> str:
    return file_md5(f)


def files_hash(files, base: Path) -> str:
    """One hash of these files: each one's path under `base` and its content."""
    h = hashlib.md5()
    for f in files:
        # A host block's theme sheets sit beside the plugin, so their path is read under the repository root.
        under = base if f.is_relative_to(base) else base.parents[1]
        h.update(f'{f.relative_to(under).as_posix()}:{_md5(f)};'.encode())
    return h.hexdigest()


@functools.lru_cache(maxsize=4)
def shared_hash(plugin: Path) -> str:
    """What every look shares: the code any render can load outside a block's folder, with which blocks exist
    (render.py::code_hash with no block's folder), and the shared stylesheets."""
    return RN.code_hash(plugin, (), frozenset()) + files_hash(shared_sheets(plugin), plugin)


@functools.lru_cache(maxsize=4)
def every_block_hash(plugin: Path) -> str:
    return RN.code_hash(plugin, (), None)


def forget() -> None:
    """Drops every hash taken, so the next key is worked out from the files as they are now."""
    for f in (_md5, shared_hash, every_block_hash):
        f.cache_clear()


# ---------------------------------------------------------------- the files a build read outside them


def merged(a: dict, b: dict) -> dict:
    """Two `outside` lists as one; a file they read with different content is MIXED, so the look is never current."""
    return dict(sorted({**a, **{k: v if a.get(k, v) == v else MIXED for k, v in b.items()}}.items()))


class Outside:
    """The files in other blocks' folders the renders of one look read, with the md5 each had ({plugin path: md5}). A failed
    render names no file and its fault can be in any block it reached, so it counts as reading every block folder."""

    def __init__(self, plugin: Path):
        self.plugin, self.read, self.lock = plugin, {}, threading.Lock()

    def add(self, res: dict) -> None:
        with self.lock:
            read = res.get('outside') if res.get('ok') else None
            if read is None:
                read = {EVERY_BLOCK: every_block_hash(self.plugin)}
            self.read = merged(self.read, read)

    def files(self) -> dict:
        return dict(self.read)


class LookRenderer(RN.Renderer):
    """The record's renderer, handing what each render read outside its own blocks to `outside`."""

    def __init__(self, plugin: Path, fixture: dict, fixtures_dir: Path, short: str, outside: Outside):
        super().__init__(plugin, fixture, fixtures_dir, short)
        self.outside = outside

    def _render_at(self, *args) -> dict:
        res = super()._render_at(*args)
        self.outside.add(res)
        return res


def outside_current(doc: dict, plugin: Path) -> bool:
    """Whether every file a kept look's renders read outside its own blocks is as they read it. A look that does not say
    what they read is not current."""
    if 'look-outside' in MUTATE:
        return True
    read = doc.get('outside')
    return isinstance(read, dict) and all(
        (every_block_hash(plugin) if rel == EVERY_BLOCK else RN.file_md5(plugin / rel)) == md5 for rel, md5 in read.items())
