"""The pre-deploy old-shape audit refuses a setting saved under a WordPress-owned name with another type.

Run from the repo root:
    python -m pytest plugins/sgs-blocks/scripts/tests/test_reserved_name_audit.py -v
"""
import importlib.util
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location('audit_post_content_blocks', SCRIPTS / 'audit-post-content-blocks.py')
A = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(A)
SCHEMAS = A.load_schemas()


def reserved(attrs, block='sgs/nav-drawer'):
    found = A.scan_text('t/1', f'<!-- wp:{block} {attrs} --><!-- /wp:{block} -->', SCHEMAS)
    return [A.finding_key(f) for f in found if f['type'] == 'reserved-name' and f['severity'] == 'HIGH']


def test_an_object_anchor_is_refused():
    assert reserved('{"anchor":{"desktop":"side-end"}}') == ['t/1|sgs/nav-drawer|reserved-name|anchor']


def test_an_empty_object_anchor_is_refused():
    assert reserved('{"anchor":{}}') == ['t/1|sgs/nav-drawer|reserved-name|anchor']


def test_wordpress_own_values_pass():
    assert reserved('{"anchor":"menu","className":"a","metadata":{"name":"x"},"lock":{"move":true},"style":{}}') == []


def test_an_empty_php_array_passes_as_an_object():
    assert reserved('{"style":[],"metadata":[]}') == []


def test_a_name_the_block_declares_is_left_to_the_type_check():
    assert reserved('{"style":"solid"}', 'sgs/mega-panel') == []
