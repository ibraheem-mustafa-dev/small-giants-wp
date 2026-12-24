"""Host blocks (Spec 48 FR-48-119): the WooCommerce blocks SGS adds settings to are checked like an `sgs/*` block.

`woocommerce/cart` goes by the short name `wc-cart`; its settings are painted by `render_block` filters that run on a captured
copy of what WooCommerce prints (`fixtures/host/wc-cart.html`), and the check places each setting on the part it paints."""
import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parents[1] / 'dbschema'))
import changed as CH  # noqa: E402
import computed as C  # noqa: E402
import diff as D  # noqa: E402
import host_block as H  # noqa: E402
import instances as I  # noqa: E402
import proof as PF  # noqa: E402
import render as RN  # noqa: E402
import seed_reference_data as SEED  # noqa: E402

PLUGIN = H.PLUGIN
CHECK = HERE.parent / 'check.py'
FIXTURES = HERE.parent / 'fixtures.json'
MIGRATION = HERE.parents[1] / 'migrations' / '2026-11-22-setting-record-tables.py'


def fixtures():
    return json.loads(FIXTURES.read_text(encoding='utf-8'))


def test_a_host_blocks_names_map_both_ways():
    assert H.short_of('woocommerce/cart') == 'wc-cart'
    assert H.slug_of('wc-cart') == 'woocommerce/cart'
    assert H.short_of('sgs/button') == 'button' and H.slug_of('button') == 'sgs/button'
    assert H.is_host('wc-cart') and H.is_host('woocommerce/cart') and not H.is_host('sgs/button') and not H.is_host('button')
    assert H.root_class('woocommerce/cart') == 'sgs-wc-cart'


def test_the_roster_names_the_hosts_and_a_block_it_does_not_name_is_refused():
    hosts = H.roster_hosts(PLUGIN)
    assert {'woocommerce/cart', 'woocommerce/checkout', 'woocommerce/catalog-sorting', 'woocommerce/product-results-count'} <= set(hosts)
    assert not any(h.startswith('sgs/') for h in hosts)
    assert H.block_json(PLUGIN, 'wc-cart')['name'] == 'woocommerce/cart'
    with pytest.raises(FileNotFoundError):
        H.block_json(PLUGIN, 'wc-not-a-block')


def test_every_host_has_a_fixture_entry_and_a_capture_that_holds_the_blocks_own_root():
    fx = fixtures()
    for slug in H.roster_hosts(PLUGIN):
        short = H.short_of(slug)
        assert (fx.get(slug) or {}).get('harness', {}).get('hostHtmlFile') == f'fixtures/host/{short}.html', slug
        assert H.html_file(short).is_file(), slug


def test_a_host_with_no_captured_markup_is_not_rendered_from_nothing():
    fixture = {'attributes': {}, 'variants': [{}]}
    with pytest.raises(ValueError, match='hostHtmlFile'):
        RN.Renderer(PLUGIN, fixture, HERE.parent, 'wc-cart')


def render(short, attrs):
    fixture = fixtures()[H.slug_of(short)]
    res = RN.Renderer(PLUGIN, fixture, HERE.parent, short).render(H.slug_of(short), attrs)
    assert res.get('ok'), res
    return res


def test_the_woocommerce_painter_runs_on_a_host_render_and_on_no_other():
    host = render('wc-catalog-sorting', {'sgsSortBackground': '#ff0000'})
    assert 'select.orderby{background-color:#ff0000' in host['css']
    assert 'sgs-wc-catalog-sorting' in host['html'] and 'sgs-filter-look' in host['html']
    plain = RN.Renderer(PLUGIN, {'attributes': {}, 'variants': [{}]}, HERE.parent, 'button').render('sgs/button', {})
    assert not [f for f in plain.get('included') or [] if 'woocommerce/' in f or 'product-filter-look' in f]


@pytest.fixture(scope='module')
def cart_record(tmp_path_factory):
    """check.py's record of woocommerce/cart for one planted setting (the buttons' font size) and the plain cart."""
    out = tmp_path_factory.mktemp('cart')
    plan = I.plan('wc-cart', PLUGIN, fixtures())
    plan['instances'] = [i for i in plan['instances'] if i['isDefault'] or i['key'] == 'sgsButtonFontSize-length-v0']
    assert len(plan['instances']) == 2
    (out / 'plan.json').write_text(json.dumps(plan), encoding='utf-8')
    env = {**os.environ, 'TEMP': os.environ.get('TEMP', ''), 'SGS_SETTING_RECORD_CACHE': str(out / 'cache')}
    p = subprocess.run([sys.executable, str(CHECK), 'woocommerce/cart', '--instances', str(out / 'plan.json'), '--write', str(out / 'wc-cart.json'),
                        '--out', str(out)], capture_output=True, text=True, encoding='utf-8', errors='replace', cwd=str(HERE.parent), env=env, timeout=900)
    assert (out / 'wc-cart.json').is_file(), (p.stdout[-800:], p.stderr[-800:])
    return out / 'wc-cart.json', json.loads((out / 'wc-cart.json').read_text(encoding='utf-8')), json.loads((out / 'wc-cart.check.json').read_text(encoding='utf-8'))


def test_check_places_a_carts_font_size_on_the_part_it_paints(cart_record):
    _, rec, report = cart_record
    assert rec['block'] == 'woocommerce/cart'
    placed = [e for e in rec['entries'] if e['setting'] == 'sgsButtonFontSize']
    assert placed and all(e['props'] == ['font-size'] for e in placed)
    assert {e['part'] for e in placed} == {'wc-block-components-button'}
    # proved against the render, not left blind: the planted entry's pairs are kept under the part WooCommerce's class names
    assert all(not e.get('unproved') for e in placed) and report['proof']['counts']['proved'] == 1
    assert report['block'] == 'woocommerce/cart' and not report.get('schemaErrors')
    # the part reads as the block's root marker, never as the painter's own `sgs-commerce-look` class
    assert not any(e['part'].startswith('sgs-commerce-look') for e in rec['entries'])


def test_the_seed_accepts_a_host_record_and_keeps_its_block_name(cart_record, tmp_path):
    src, rec, _ = cart_record
    folder = tmp_path / 'records'
    folder.mkdir()
    (folder / 'wc-cart.json').write_text(src.read_text(encoding='utf-8'), encoding='utf-8')
    db = tmp_path / 't.db'
    con = sqlite3.connect(db)
    con.execute('CREATE TABLE marker (x)')
    con.commit()
    con.close()
    import importlib.util
    spec = importlib.util.spec_from_file_location('record_migration_r257', MIGRATION)
    mig = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mig)
    mig.DB = db
    assert mig.main() == 0
    con = sqlite3.connect(db)
    try:
        SEED._seed_setting_records(con, folder)
        rows = con.execute("SELECT COUNT(*) FROM setting_placements WHERE block_slug = 'woocommerce/cart'").fetchone()[0]
        assert rows == len(rec['entries'])
        assert con.execute("SELECT block_slug FROM setting_record_blocks").fetchall() == [('woocommerce/cart',)]
    finally:
        con.close()
    # a record under the wrong file name is still refused
    (folder / 'wc-cart.json').rename(folder / 'wc-checkout.json')
    with pytest.raises(SEED.SettingRecordError):
        SEED._parse_setting_record(folder / 'wc-checkout.json')


def test_a_parent_drawn_around_a_host_renders_through_its_own_block():
    """MUST FAIL without the strip in render.py::Renderer.render: the host's captured markup was handed to the parent's render too."""
    fixture = fixtures()['woocommerce/product-template']
    res = RN.Renderer(PLUGIN, fixture, HERE.parent, 'wc-product-template').render('sgs/container', {'className': 'sgs-shop-layout'})
    assert res.get('ok') and 'sgs-shop-layout' in res['html'] and 'wc-block-product-template' not in res['html']


def test_a_host_part_named_by_a_woocommerce_class_is_found_and_never_dead():
    page = C.Page('<div class="sgs-wc-cart"><button class="wc-block-components-button">x</button></div>', [], 'wc-cart')
    assert len(page.elements('wc-block-components-button')) == 1
    got = PF.part_source(PLUGIN, 'wc-cart', 'wc-block-cart-item__image', None)
    assert got['cause'] == 'part-printed-elsewhere' and got['kind'] == 'elsewhere'
    # an sgs block's class nothing prints is still dead CSS
    assert PF.part_source(PLUGIN, 'button', 'sgs-button__printed-by-nothing-r257', None)['kind'] == 'dead'


def test_a_host_reads_the_themes_woocommerce_sheets_and_an_sgs_block_does_not():
    host = {f.name for f in D.sheet_files(PLUGIN, 'wc-product-template', [])}
    assert 'woocommerce.css' in host
    assert 'woocommerce.css' not in {f.name for f in D.sheet_files(PLUGIN, 'button', [])}


def test_the_shop_lists_column_count_is_tried_with_whole_numbers_per_device():
    plan = I.plan('wc-product-template', PLUGIN, fixtures())
    tried = [i['attrs']['sgsShopGridColumns'] for i in plan['instances'] if i['attr'] == 'sgsShopGridColumns']
    assert {'desktop': 4, 'tablet': 3, 'mobile': 2} in tried


def test_the_build_gate_expects_a_record_for_each_host_under_its_wc_file_name(monkeypatch, tmp_path):
    import datetime
    import seed_fixtures as SF
    import stamp as ST
    import theme as TH
    rd = tmp_path / 'records'
    rd.mkdir()
    pf = tmp_path / 'pending.json'
    pf.write_text('{"blocks": {}}', encoding='utf-8')
    monkeypatch.setattr(CH, 'PENDING', pf)
    monkeypatch.setattr(SF, 'roster', lambda plugin=None: [])
    monkeypatch.setattr(H, 'roster_hosts', lambda plugin: ('woocommerce/cart',))
    monkeypatch.setattr(ST, 'select', lambda *a, **k: {})
    monkeypatch.setattr(TH, 'theme_css', lambda root: '')
    today = datetime.date(2026, 11, 22)
    missing = CH.plan(PLUGIN, rd, tmp_path / 'fixtures.json', today=today)
    assert missing['problems'] == ['woocommerce/cart has no record: ' + CH.fix_command('woocommerce/cart')]
    assert CH.fix_command('woocommerce/cart').endswith('--write plugins/sgs-blocks/scripts/data/setting-records/wc-cart.json')
    (rd / 'wc-cart.json').write_text(json.dumps({'block': 'woocommerce/cart', 'stamp': {}}), encoding='utf-8')
    assert CH.plan(PLUGIN, rd, tmp_path / 'fixtures.json', today=today)['problems'] == []


def test_a_basket_capture_holds_two_lines_so_the_space_between_them_can_be_proved(tmp_path):
    """The gap between basket lines paints nothing on a basket of one: `capture_host.check` refuses such a capture."""
    sys.path.insert(0, str(HERE.parent / 'browser'))
    import capture_host as CAP
    folder = HERE.parent / 'fixtures' / 'host'
    assert CAP.check(folder) == 0
    for f in folder.glob('*.html'):
        (tmp_path / f.name).write_bytes(f.read_bytes())
    line = CAP.JOBS['woocommerce/cart']['line'].lstrip('.')
    cart = tmp_path / 'wc-cart.html'
    text = cart.read_text(encoding='utf-8')
    second = text.index(line, text.index(line) + len(line))
    cart.write_text(text[:second] + 'one-line-only' + text[second + len(line):].replace(line, 'one-line-only'), encoding='utf-8')
    assert CAP.lines_in(cart, line) == 1
    assert CAP.check(tmp_path) == 1
