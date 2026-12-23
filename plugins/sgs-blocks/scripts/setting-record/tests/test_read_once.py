"""render.py::read_same: a build works out its hashes many times over and reads each unchanged file once."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import render as RN  # noqa: E402


def test_a_second_hash_reads_nothing_and_a_changed_file_is_read_again(tmp_path, monkeypatch):
    files = {'includes/a.php': "<?php add_filter( 'render_block', 'x' );", 'includes/b.php': '<?php', 'f.json': '{}'}
    for rel, text in files.items():
        (tmp_path / rel).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / rel).write_text(text, encoding='utf-8')
    reads = []
    for name in ('read_bytes', 'read_text'):
        real = getattr(Path, name)
        monkeypatch.setattr(Path, name, lambda self, *a, _real=real, **k: (reads.append(self.name), _real(self, *a, **k))[1])
    first = RN.code_hash(tmp_path, [tmp_path / 'f.json'])
    reads.clear()
    assert RN.code_hash(tmp_path, [tmp_path / 'f.json']) == first
    assert not {'a.php', 'b.php', 'f.json'} & set(reads)
    (tmp_path / 'includes/b.php').write_text("<?php add_filter( 'render_block', 'y' );", encoding='utf-8')
    assert RN.code_hash(tmp_path, [tmp_path / 'f.json']) != first
    assert [f.name for f in RN.render_block_filter_files(tmp_path)] == ['a.php', 'b.php']
