"""The setting check re-checks only what a change can touch: a shared stylesheet by the rules that reach a block, a pass
on unchanged inputs remembered, and a browser verdict by the shared scripts its block really loads."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import check  # noqa: E402
import stamp as ST  # noqa: E402

CLASSES, TAGS = ['sgs-a', 'sgs-a__x'], ['div', 'a']
SHEET = '.sgs-a__x{color:red}\n.sgs-b__y{color:blue}\n'


def put(root: Path, rel: str, text: str) -> Path:
    f = root / rel
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, encoding='utf-8')
    return f


def record_for(plugin: Path, sheet: Path) -> dict:
    inputs = ST.block_inputs(plugin, 'a', {}, {}, plugin, [], [sheet], CLASSES, TAGS)
    return {'block': 'sgs/a', 'stamp': {'version': ST.STAMP_VERSION, 'check': ST.check_hash(plugin), 'inputs': inputs,
                                        'theme': ST.theme_reach(ST.theme_rules(''), CLASSES, TAGS),
                                        'classes': CLASSES, 'tags': TAGS}}


def selected(plugin: Path, record: dict) -> list:
    return ST.select(plugin, {'sgs/a': record}, {}, plugin, '').get('sgs/a', {}).get('own', [])


def test_must_fail_a_shared_rule_that_cannot_reach_the_block_selects_nothing(tmp_path):
    sheet = put(tmp_path, 'assets/css/shared.css', SHEET)
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    record = record_for(tmp_path, sheet)
    assert 'reach:assets/css/shared.css' in record['stamp']['inputs']
    assert selected(tmp_path, record) == []
    # Breaks when a shared stylesheet is every block's own file: a rule for another block re-checks this one.
    sheet.write_text(SHEET.replace('color:blue', 'color:green') + '.sgs-c{margin:0}\n', encoding='utf-8')
    assert selected(tmp_path, record) == []
    # A rule that reaches the block, a state class of it and a keyframe still select it.
    for changed in (SHEET.replace('color:red', 'color:black'), SHEET + '.sgs-a__x.is-open{opacity:0}\n',
                    SHEET + '@keyframes spin{to{rotate:1turn}}\n'):
        sheet.write_text(changed, encoding='utf-8')
        assert selected(tmp_path, record) == ['reach:assets/css/shared.css changed'], changed


def run_stamp(plugin: Path, sheet: Path, included=()) -> dict:
    return {'inputs': ST.block_inputs(plugin, 'a', {}, {}, plugin, list(included), [sheet], CLASSES, TAGS), 'classes': CLASSES, 'tags': TAGS}


def test_must_fail_a_pass_on_unchanged_inputs_is_remembered(tmp_path):
    sheet = put(tmp_path, 'assets/css/shared.css', SHEET)
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    record = record_for(tmp_path, sheet)
    cache = tmp_path / 'cache'
    sheet.write_text(SHEET.replace('color:red', 'color:black'), encoding='utf-8')
    args = (tmp_path, record, {}, tmp_path, '')
    passed = lambda proof=False, rec=record: ST.passed('a', tmp_path, rec, {}, tmp_path, '', proof, folder=cache)
    remember = lambda proof: ST.record_pass('a', *args, run_stamp(tmp_path, sheet), proof, folder=cache)
    assert not passed()
    remember(False)
    assert passed()
    assert not passed(proof=True), 'a pass without the proof never stands for one with it'
    remember(True)
    assert passed(proof=True)
    # Any input moving, or the record being rewritten, ends it.
    sheet.write_text(SHEET.replace('color:red', 'color:white'), encoding='utf-8')
    assert not passed()
    sheet.write_text(SHEET.replace('color:red', 'color:black'), encoding='utf-8')
    assert passed()
    assert not passed(rec={**record, 'entries': [1]})
    put(tmp_path, 'src/blocks/a/extra.php', '<?php')
    assert not passed()


def test_must_fail_a_remembered_pass_covers_what_its_run_read_and_the_blocks_verdicts(tmp_path):
    sheet = put(tmp_path, 'assets/css/shared.css', SHEET)
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    record = record_for(tmp_path, sheet)
    helper = put(tmp_path, 'includes/helper.php', '<?php // one')
    cache = tmp_path / 'cache'
    passed = lambda: ST.passed('a', tmp_path, record, {}, tmp_path, '', False, folder=cache)
    # The run loaded a helper the record's own stamp does not list: editing it ends the pass.
    ST.record_pass('a', tmp_path, record, {}, tmp_path, '', run_stamp(tmp_path, sheet, ['includes/helper.php']), False, folder=cache)
    assert passed()
    helper.write_text('<?php // two', encoding='utf-8')
    assert not passed()
    helper.write_text('<?php // one', encoding='utf-8')
    assert passed()
    # So do new browser verdicts, which change what the record is compared with.
    put(tmp_path, 'scripts/setting-record/browser/verdicts/a.json', '{"entries": []}')
    assert not passed()


def test_must_fail_a_shared_rule_for_what_a_script_adds_still_selects(tmp_path):
    sheet = put(tmp_path, 'assets/css/shared.css', SHEET)
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    put(tmp_path, 'src/blocks/a/view.js', "el.classList.add('sgs-a--open'); document.createElement('canvas');\nconst c = `sgs-a__row--${n}`;\n")
    record = record_for(tmp_path, sheet)
    ST.scripted_reset()
    for rule in ('.sgs-a--open{color:red}', '.sgs-a__x canvas{width:1px}', '.sgs-a__row--2{top:0}'):
        sheet.write_text(SHEET + rule + '\n', encoding='utf-8')
        assert selected(tmp_path, record) == ['reach:assets/css/shared.css changed'], rule


def test_must_fail_an_element_a_script_makes_counts_only_for_the_blocks_it_can_reach(tmp_path):
    # a rule aimed at a bare <label> reaches block a only if a script that can reach block a makes one
    sheet = put(tmp_path, 'assets/css/shared.css', SHEET + 'label{color:green}\n')
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    panel = put(tmp_path, 'src/shared/panel.js', "document.querySelector('.sgs-panel').append(document.createElement('label'));\n")
    ST.scripted_reset()
    record = record_for(tmp_path, sheet)
    # a page-wide script that makes its label in a panel block a never renders: deleting it moves nothing for a
    panel.unlink()
    ST.scripted_reset()
    assert selected(tmp_path, record) == []
    # a script that names one of block a's classes can put the label inside it: adding that one re-checks a
    put(tmp_path, 'src/shared/a-labels.js', "document.querySelector('.sgs-a__x').append(document.createElement('label'));\n")
    ST.scripted_reset()
    assert selected(tmp_path, record) == ['reach:assets/css/shared.css changed']


def test_must_fail_moving_a_rule_past_another_selects(tmp_path):
    ordered = '.sgs-a__x{color:red}\n.sgs-a{color:blue}\n.sgs-a__x{margin:0}\n'
    sheet = put(tmp_path, 'assets/css/shared.css', ordered)
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    record = record_for(tmp_path, sheet)
    sheet.write_text('.sgs-a__x{color:red}\n.sgs-a__x{margin:0}\n.sgs-a{color:blue}\n', encoding='utf-8')
    assert selected(tmp_path, record) == ['reach:assets/css/shared.css changed']


def test_must_fail_a_commented_dynamic_import_and_a_page_script_import_count(tmp_path):
    put(tmp_path, 'src/blocks/a/view.js', "import( /* webpackIgnore: true */ '@sgs/provider-x' );\n")
    put(tmp_path, 'src/blocks/b/view.js', "import '../../shared/helper';\n")
    put(tmp_path, 'src/shared/provider-x.js', 'export const p = 1;\n')
    put(tmp_path, 'src/shared/helper.js', 'export const h = 1;\n')
    # a script no block imports runs on any page, and so does what it imports
    put(tmp_path, 'src/shared/page-effect.js', "import './helper';\n")
    check.script_hash_reset()
    import loaded as LD
    assert 'src/shared/provider-x.js' in LD.shared_loaded(tmp_path, 'a')
    assert 'src/shared/helper.js' in LD.shared_loaded(tmp_path, 'a'), 'page-effect.js loads it on a page with block a'


def test_must_fail_a_shared_script_outdates_only_the_blocks_that_load_it(tmp_path):
    put(tmp_path, 'src/blocks/a/view.js', "import '../../shared/x';\nimport '@sgs/nav-store';\n")
    put(tmp_path, 'src/blocks/b/view.js', "import { y } from '../../shared/y';\ny();\n")
    for name in ('x', 'y', 'nobody'):
        put(tmp_path, f'src/shared/{name}.js', f'export const {name} = () => 1;\n')
    put(tmp_path, 'src/shared/nav-store.js', 'export const s = 1;\n')
    hashes = lambda: (check.script_hash(tmp_path, 'a'), check.script_hash(tmp_path, 'b'))

    def edit(name: str) -> tuple:
        before = hashes()
        f = tmp_path / 'src' / 'shared' / f'{name}.js'
        f.write_text(f.read_text(encoding='utf-8') + '// changed\n', encoding='utf-8')
        check.script_hash_reset()
        after = hashes()
        return tuple(x != y for x, y in zip(before, after))

    # Breaks when every block hashes all of src/shared: a script only the other block imports outdates this one.
    assert edit('y') == (False, True)
    assert edit('x') == (True, False)
    assert edit('nav-store') == (True, False), 'a module imported by its @sgs/ name counts'
    assert edit('nobody') == (True, True), 'a script no block imports can load on any page'


def test_must_fail_a_shared_index_runtime_and_a_page_scripts_whole_chain_count(tmp_path):
    put(tmp_path, 'src/blocks/a/view.js', "import { make } from '../../shared/carousel';\nmake();\n")
    put(tmp_path, 'src/blocks/b/view.js', "import '../../shared/sep/overlay';\n")
    run = put(tmp_path, 'src/shared/carousel/index.js', 'export const make = () => 1;\n')
    # a page script enqueued on its own: view.js -> index.js -> overlay.js, which block b also imports
    put(tmp_path, 'src/shared/sep/view.js', "import './index';\n")
    put(tmp_path, 'src/shared/sep/index.js', "import './overlay';\n")
    overlay = put(tmp_path, 'src/shared/sep/overlay.js', 'export const o = 1;\n')
    for changed in (run, overlay):
        check.script_hash_reset()
        before = check.script_hash(tmp_path, 'a')
        changed.write_text(changed.read_text(encoding='utf-8') + '// changed\n', encoding='utf-8')
        check.script_hash_reset()
        assert check.script_hash(tmp_path, 'a') != before, changed.relative_to(tmp_path).as_posix()

