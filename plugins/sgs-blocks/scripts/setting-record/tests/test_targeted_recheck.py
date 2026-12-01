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


def test_must_fail_a_pass_on_unchanged_inputs_is_remembered(tmp_path):
    sheet = put(tmp_path, 'assets/css/shared.css', SHEET)
    put(tmp_path, 'src/blocks/a/block.json', '{"name":"sgs/a"}')
    record = record_for(tmp_path, sheet)
    cache = tmp_path / 'cache'
    sheet.write_text(SHEET.replace('color:red', 'color:black'), encoding='utf-8')
    sig = ST.signature(tmp_path, record, {}, tmp_path, '')
    assert not ST.passed('a', sig, proof=False, folder=cache)
    ST.record_pass('a', sig, proof=False, folder=cache)
    assert ST.passed('a', sig, proof=False, folder=cache)
    assert not ST.passed('a', sig, proof=True, folder=cache), 'a pass without the proof never stands for one with it'
    ST.record_pass('a', sig, proof=True, folder=cache)
    assert ST.passed('a', sig, proof=True, folder=cache)
    # Any input moving, or the record being rewritten, makes it a different signature.
    sheet.write_text(SHEET.replace('color:red', 'color:white'), encoding='utf-8')
    assert ST.signature(tmp_path, record, {}, tmp_path, '') != sig
    sheet.write_text(SHEET.replace('color:red', 'color:black'), encoding='utf-8')
    assert ST.signature(tmp_path, record, {}, tmp_path, '') == sig
    assert ST.signature(tmp_path, {**record, 'entries': [1]}, {}, tmp_path, '') != sig
    put(tmp_path, 'src/blocks/a/extra.php', '<?php')
    assert ST.signature(tmp_path, record, {}, tmp_path, '') != sig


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
