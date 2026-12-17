"""What makes a block's site look out of date (site_look.py::look_key, look_inputs.py): a change the look can depend on does,
a change to a block it neither draws nor takes a stylesheet from does not. The key is worked out over a small scratch
framework whose files are really edited; the builder is run on the real one to show it reads no file the key leaves out.

    python -m pytest plugins/sgs-blocks/scripts/site-look/tests/test_look_inputs.py
"""
import hashlib
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import site_look as SL  # noqa: E402
import look_inputs as LI  # noqa: E402

SNAP = SL.REPO / 'sites' / 'mamas-munches-redesign' / 'theme-snapshot.json'


class Framework:
    """A scratch repository: `list` renders `item` (which belongs in `rack`), `crumb` sits in a `bar`, `card` and `other` stand
    alone. A block with no parents is drawn inside `container`."""

    BLOCKS = {'list': {}, 'item': {'parent': ['sgs/rack']}, 'rack': {}, 'crumb': {}, 'bar': {}, 'card': {}, 'other': {}, 'container': {}}
    FIXTURES = {'sgs/list': {'inner': [{'name': 'sgs/item'}]}, 'sgs/crumb': {'parents': [{'name': 'sgs/bar'}]},
                'sgs/card': {'harness': {'postFile': 'post.json'}}}

    def __init__(self, root: Path):
        self.root, self.plugin = root, root / 'plugins' / 'sgs-blocks'
        for name, meta in self.BLOCKS.items():
            self.write(f'plugins/sgs-blocks/src/blocks/{name}/block.json', json.dumps({'name': f'sgs/{name}', **meta}))
            self.write(f'plugins/sgs-blocks/src/blocks/{name}/render.php', f'<?php // {name}')
            self.write(f'plugins/sgs-blocks/src/blocks/{name}/style.css', f'.sgs-{name} {{ color: red }}')
            self.write(f'plugins/sgs-blocks/src/blocks/{name}/edit.js', '1')
            self.write(f'records/{name}.json', json.dumps({'entries': [], 'stamp': {'check': 'a'}}))
        for rel in ('src/shared/info.css', 'assets/css/motion.css', 'assets/css/editor-look.css', 'includes/helper.php', 'src/shared/part.php'):
            self.write(f'plugins/sgs-blocks/{rel}', 'x')
        for rel in ('theme.json', 'functions.php', 'assets/css/core.css'):
            self.write(f'theme/sgs-theme/{rel}', '{}')
        self.write('fixtures.json', json.dumps(self.FIXTURES))
        self.write('post.json', '{}')
        self.write('snapshot.json', '{}')
        self.plans = {}

    def write(self, rel: str, text: str) -> None:
        f = self.root / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text, encoding='utf-8')

    def keys(self) -> dict:
        LI.forget()
        return {b: SL.look_key(b, self.root / 'snapshot.json', False) for b in self.BLOCKS}

    def stale(self, rel: str, text: str = 'changed') -> set:
        """The blocks whose look an edit to one file makes out of date."""
        before = self.keys()
        self.write(rel, text)
        after = self.keys()
        return {b for b in before if before[b] != after[b]}


@pytest.fixture
def fw(tmp_path, monkeypatch):
    f = Framework(tmp_path / 'repo')
    monkeypatch.setattr(SL, 'PLUGIN', f.plugin)
    monkeypatch.setattr(SL, 'REPO', f.root)
    monkeypatch.setattr(SL, 'FIXTURES', f.root / 'fixtures.json')
    monkeypatch.setattr(SL, 'FIXTURES_DIR', f.root)
    monkeypatch.setattr(SL, 'RECORDS', f.root / 'records')
    monkeypatch.setattr(SL, 'reach_hash', lambda: 'builder')
    monkeypatch.setattr(SL, 'plan_text', lambda block, snap: f.plans.get((block, Path(snap).name), 'plan'))
    yield f
    LI.forget()


EVERY = set(Framework.BLOCKS)
IN_SECTION = EVERY - {'crumb'}  # crumb is drawn in its own parent, never in a section


@pytest.mark.parametrize('rel,stale', [
    ('src/blocks/other/render.php', {'other'}),
    ('src/blocks/other/style.css', {'other'}),
    ('src/blocks/card/block.json', {'card'}),
    ('src/blocks/item/render.php', {'item', 'list'}),   # list renders item
    ('src/blocks/item/style.css', {'item', 'list'}),
    ('src/blocks/rack/style.css', {'rack', 'list'}),    # the block an item belongs in: its sheet loads with a child item's
    ('src/blocks/rack/render.php', {'rack'}),
    ('src/blocks/bar/render.php', {'bar', 'crumb'}),    # crumb is drawn inside bar
    ('src/blocks/bar/style.css', {'bar', 'crumb'}),
    ('src/blocks/container/render.php', IN_SECTION),    # the section every other block is drawn in
    ('src/blocks/container/style.css', IN_SECTION),
    ('src/blocks/other/edit.js', set()),                # no render and no stylesheet
    ('includes/helper.php', EVERY),
    ('src/shared/part.php', EVERY),
    ('src/shared/info.css', EVERY),
    ('assets/css/motion.css', EVERY),
    ('assets/css/editor-look.css', set()),              # an editor sheet, which no page loads
])
def test_a_plugin_edit_reaches_only_the_looks_that_can_depend_on_it(fw, rel, stale):
    """MUST FAIL with SITE_LOOK_MUTATE=look-scope (the key holds every block folder)."""
    body = json.dumps({'name': 'sgs/card', 'attributes': {}}) if rel.endswith('block.json') else 'changed'
    assert fw.stale(f'plugins/sgs-blocks/{rel}', body) == stale


@pytest.mark.parametrize('rel', ['theme/sgs-theme/theme.json', 'theme/sgs-theme/functions.php', 'theme/sgs-theme/assets/css/core.css', 'snapshot.json'])
def test_the_theme_and_the_snapshot_reach_every_look(fw, rel):
    assert fw.stale(rel, '{"a": 1}') == EVERY


def test_a_file_added_to_a_block_reaches_its_look(fw):
    assert fw.stale('plugins/sgs-blocks/src/blocks/other/parts.php', '<?php') == {'other'}
    assert fw.stale('plugins/sgs-blocks/src/blocks/other/more.css', '.a{}') == {'other'}


def test_a_stand_in_file_and_a_fixture_entry_reach_their_block(fw):
    assert fw.stale('post.json', '{"ID": 1}') == {'card'}
    assert fw.stale('fixtures.json', json.dumps({**fw.FIXTURES, 'sgs/other': {'attributes': {'a': 1}}})) == {'other'}


def test_the_record_reaches_its_look_and_its_stamp_does_not(fw):
    """A look reads the record's entries alone (site_look.py::record_of), so a record stamped again keeps its look."""
    assert fw.stale('records/other.json', json.dumps({'entries': [{'setting': 'a'}], 'stamp': {'check': 'a'}})) == {'other'}
    assert fw.stale('records/other.json', json.dumps({'entries': [{'setting': 'a'}], 'stamp': {'check': 'b'}})) == set()
    assert set(SL.record_of('other')) == {'entries'}


def test_the_builder_reaches_every_look(fw, monkeypatch):
    before = fw.keys()
    monkeypatch.setattr(SL, 'reach_hash', lambda: 'another builder')
    after = fw.keys()
    assert all(before[b] != after[b] for b in EVERY)


@pytest.mark.parametrize('snapshot', ['snapshot.json', 'theme.json'])
def test_a_route_plan_reaches_its_block_alone(fw, snapshot):
    """The plan of renders holds all a look takes from the framework database and the route's code: under the client's
    snapshot, and under the theme's own (the facts every client shares are read from that one)."""
    before = fw.keys()
    fw.plans[('sgs/other', snapshot)] = 'another plan'
    after = fw.keys()
    assert {b for b in before if before[b] != after[b]} == {'other'}


def test_a_sass_sheet_that_loads_another_depends_on_every_sass_source(fw):
    """Which source a Sass load reaches is not worked out, so a block whose Sass loads one depends on them all."""
    part = 'plugins/sgs-blocks/src/blocks/other/_part.scss'
    fw.write('plugins/sgs-blocks/src/blocks/card/look.scss', '.a { color: red }')
    fw.write(part, '$a: 1')
    assert fw.stale(part, '$a: 2') == {'other'}
    fw.write('plugins/sgs-blocks/src/blocks/card/look.scss', '@use "blocks/other/part";')
    assert fw.stale(part, '$a: 3') == {'other', 'card'}


# ---------------------------------------------------------------- the files a render read outside its own blocks


def raw_md5(f: Path) -> str:
    return hashlib.md5(f.read_bytes()).hexdigest()


OTHER_JSON = 'src/blocks/other/block.json'
EDITED_JSON = '{"name": "sgs/other", "title": "an edited title"}'


def test_a_look_is_out_of_date_when_a_file_its_renders_read_elsewhere_changed(fw):
    """MUST FAIL with SITE_LOOK_MUTATE=look-outside."""
    look = {'outside': {OTHER_JSON: raw_md5(fw.plugin / OTHER_JSON), 'src/blocks/gone/block.json': 'missing'}}
    assert LI.outside_current(look, fw.plugin)
    fw.write(f'plugins/sgs-blocks/{OTHER_JSON}', EDITED_JSON)
    assert not LI.outside_current(look, fw.plugin)
    assert not LI.outside_current({}, fw.plugin), 'a look that does not say what it read is built again'


def test_a_kept_look_is_not_taken_once_an_outside_file_changed(fw, tmp_path, monkeypatch):
    """MUST FAIL with SITE_LOOK_MUTATE=look-outside: neither the checkout's own file nor the store's is taken."""
    monkeypatch.setenv('SGS_LOOK_STORE', str(tmp_path / 'store'))
    builds = []

    def build(short, snap, wc, out_root=None, per_client=False):
        builds.append(short)
        return {'block': f'sgs/{short}', 'elements': {}, 'outside': {OTHER_JSON: raw_md5(fw.plugin / OTHER_JSON)}}

    monkeypatch.setattr(SL, 'build_look', build)

    def run(out):
        return SL.write_block(('card', fw.root / 'snapshot.json', False, str(tmp_path / out / 't'), 't'))

    assert run('a') == ('card', 'built')
    assert run('a') == ('card', 'current')
    assert run('b') == ('card', 'current (store)')
    fw.write(f'plugins/sgs-blocks/{OTHER_JSON}', EDITED_JSON)
    assert run('a') == ('card', 'built')
    assert run('b') == ('card', 'current (store)'), 'the store now holds the new look'
    assert builds == ['card', 'card']


def test_a_failed_render_ties_the_look_to_every_block(fw):
    """PHP names no file for a render that failed, and the fault can be in any block it reached, so a look with one is
    current only while no block folder changed."""
    seen = LI.Outside(fw.plugin)
    seen.add({'ok': True, 'outside': {}})
    assert seen.files() == {}
    seen.add({'ok': False, 'error': 'x'})
    look = {'outside': seen.files()}
    assert LI.outside_current(look, fw.plugin)
    fw.write('plugins/sgs-blocks/src/blocks/other/render.php', '<?php // mended')
    LI.forget()
    assert not LI.outside_current(look, fw.plugin)


def test_two_renders_that_read_different_text_leave_a_look_that_is_never_current(fw):
    now = raw_md5(fw.plugin / OTHER_JSON)
    seen = LI.Outside(fw.plugin)
    seen.add({'ok': True, 'outside': {OTHER_JSON: 'earlier'}})
    seen.add({'ok': True, 'outside': {OTHER_JSON: now}})
    assert not LI.outside_current({'outside': seen.files()}, fw.plugin)
    assert LI.merged({OTHER_JSON: now}, {OTHER_JSON: now}) == {OTHER_JSON: now}
    assert not LI.outside_current({'outside': LI.merged({OTHER_JSON: now}, {OTHER_JSON: 'earlier'})}, fw.plugin)


def test_a_look_whose_inputs_changed_while_it_was_built_is_never_taken(fw, tmp_path, monkeypatch):
    """MUST FAIL with SITE_LOOK_MUTATE=mid-build: the build may have read the text before or after the edit, so its look is
    kept under no key another run works out, and stays out of the store."""
    monkeypatch.setenv('SGS_LOOK_STORE', str(tmp_path / 'store'))
    css = 'plugins/sgs-blocks/src/blocks/card/style.css'
    original = (fw.root / css).read_text(encoding='utf-8')

    def build(short, snap, wc, out_root=None, per_client=False):
        fw.write(css, '.edited {}')
        return {'block': f'sgs/{short}', 'elements': {}, 'outside': {}}

    monkeypatch.setattr(SL, 'build_look', build)
    job = ('card', fw.root / 'snapshot.json', False, str(tmp_path / 'a' / 't'), 't')
    assert SL.write_block(job) == ('card', 'built')
    assert not list((tmp_path / 'store').rglob('*.json'))
    fw.write(css, original)
    assert SL.write_block(job) == ('card', 'built')


# ---------------------------------------------------------------- the real framework


DRAWN = ('inner', 'parents', 'paintStates', 'content', 'harness', 'post')  # what build_block reads of a plan's fixture


def test_the_look_is_planned_from_the_fixture_alone():
    """The record check's plan searches every block's PHP for the values its settings take. A look keeps only its default and
    paint-state renders, which come from the fixture, so it plans only those (look_plan): both plans give the same ones."""
    fixtures = json.loads(SL.FIXTURES.read_text(encoding='utf-8'))
    for short in ('icon', 'nav-bar-menu', 'cart'):
        whole, own = SL.I.plan(short, SL.PLUGIN, fixtures, plain=True), SL.look_plan(short, fixtures)
        kept = [i for i in whole['instances'] if i['isDefault'] or i.get('paintState')]
        assert kept and own['instances'] == kept, short
        assert {k: own['fixture'].get(k) for k in DRAWN} == {k: whole['fixture'].get(k) for k in DRAWN}, short


def test_plans_read_together_are_the_plans_read_one_by_one():
    asked = [(b, s) for b in ('sgs/icon', 'sgs/button', 'sgs/cart') for s in (SNAP, SL.neutral_snapshot())]
    SL.PLANS.clear()
    SL.read_plans(['sgs/icon', 'sgs/button', 'sgs/cart'], [SNAP, SL.neutral_snapshot()])
    assert len(SL.PLANS) == len(asked)
    together = {k: SL.plan_text(*k) for k in asked}
    SL.PLANS.clear()
    assert together == {k: SL.plan_text(*k) for k in asked}


def test_a_reseed_reaches_only_the_blocks_whose_plan_it_changes(tmp_path, monkeypatch):
    """The framework database is read through the route's plan alone, so a reseed that changes one block's settings makes
    that block's look out of date and leaves the others."""
    import sqlite3
    sys.path.insert(0, str(SL.SCRIPTS / 'lib'))
    from framework_db import framework_db_path
    copy = tmp_path / 'framework.db'
    source, db = sqlite3.connect(f'file:{Path(framework_db_path()).as_posix()}?mode=ro', uri=True), sqlite3.connect(copy)
    source.backup(db)
    source.close()
    monkeypatch.setenv('SGS_FRAMEWORK_DB', str(copy))

    def keys():
        SL.PLANS.clear()
        return {b: SL.look_key(b, SNAP, False) for b in ('icon', 'button')}

    before = keys()
    assert db.execute("UPDATE block_attributes SET css_property = NULL WHERE block_slug = 'sgs/button' AND css_property IS NOT NULL").rowcount
    db.commit()
    db.close()
    after = keys()
    SL.PLANS.clear()
    assert before['icon'] == after['icon'] and before['button'] != after['button']


class Opened:
    """Every file this process opens while `on` (an audit hook cannot be removed, so it is switched)."""

    on, files, hooked = False, set(), False

    @classmethod
    def hook(cls, event, args):
        if cls.on and event == 'open' and isinstance(args[0], (str, Path)):
            cls.files.add(Path(args[0]).as_posix().lower())


def test_the_builder_opens_no_block_file_the_key_leaves_out(monkeypatch):
    """Every block-folder file the builder's own code opens while it builds a look is one the key hashes (what PHP reads is in
    the look's `outside`). The scan for render_block filters opens every PHP file, and what it finds is in the key."""
    fixture = json.loads(SL.FIXTURES.read_text(encoding='utf-8'))['sgs/accordion']
    held = {f.as_posix().lower() for f in LI.block_files(SL.PLUGIN, 'accordion', fixture)}
    filters = SL.RN.render_block_filter_files(SL.PLUGIN)
    monkeypatch.setattr(SL.RN, 'render_block_filter_files', lambda plugin: filters)
    if not Opened.hooked:
        sys.addaudithook(Opened.hook)
        Opened.hooked = True
    Opened.files, Opened.on = set(), True
    try:
        look = SL.build_block('accordion', SNAP, True)
    finally:
        Opened.on = False
    blocks = (SL.PLUGIN / 'src' / 'blocks').as_posix().lower()
    opened = {f for f in Opened.files if f.startswith(f'{blocks}/') and not f.startswith(f'{blocks}/extensions/')}
    assert look['elements'] and opened
    assert opened <= held, sorted(opened - held)


def test_the_builder_stops_at_a_stylesheet_the_key_leaves_out():
    fixture = json.loads(SL.FIXTURES.read_text(encoding='utf-8'))['sgs/icon']
    own, foreign = (SL.PLUGIN / 'src' / 'blocks' / b / 'style.css' for b in ('icon', 'cart'))
    LI.check_sheets(SL.PLUGIN, 'icon', fixture, [own])
    with pytest.raises(RuntimeError, match='cart'):
        LI.check_sheets(SL.PLUGIN, 'icon', fixture, [own, foreign])


def test_a_host_blocks_key_holds_the_themes_woocommerce_sheets():
    """The builder loads the theme's WooCommerce sheets for a host block (diff.py::sheet_files), so its key holds them: a look of
    wc-cart that loaded them but left them out of its key stopped every host block's look (R250)."""
    import host_block as HB
    theme = HB.theme_sheets(SL.PLUGIN)
    assert theme, 'the theme ships WooCommerce sheets'
    fixture = json.loads(SL.FIXTURES.read_text(encoding='utf-8'))['sgs/icon']
    assert set(theme) <= set(LI.block_files(SL.PLUGIN, 'wc-cart', fixture))
    assert not set(theme) & set(LI.block_files(SL.PLUGIN, 'icon', fixture)), 'an sgs block does not'
    LI.check_sheets(SL.PLUGIN, 'wc-cart', fixture, theme)
    assert LI.files_hash(theme, SL.PLUGIN), 'a sheet beside the plugin is hashed under the repository root'

