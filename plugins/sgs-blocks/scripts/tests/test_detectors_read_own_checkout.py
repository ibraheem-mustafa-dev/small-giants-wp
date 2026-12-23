"""The content role detectors read the checkout they sit in, so a reseed of a worktree records that worktree's blocks."""
import importlib.util
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parents[1]
REPO = SCRIPTS.parents[2]


@pytest.mark.parametrize('name', ['detector2_editjs_controls', 'detector3_i18n_default'])
def test_every_file_a_detector_reads_is_in_its_own_checkout(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / 'content-role-detect' / f'{name}.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    files = mod.collect_default_files()
    assert files
    outside = [f for f in files if REPO not in Path(f).resolve().parents]
    assert not outside, outside[:3]
