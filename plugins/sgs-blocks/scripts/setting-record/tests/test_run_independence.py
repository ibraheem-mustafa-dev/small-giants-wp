"""A block is scanned and planned the same whatever hash seed its process drew. Fast: no render.

    python -m pytest plugins/sgs-blocks/scripts/setting-record/tests/test_run_independence.py
"""
import concurrent.futures
import json
import os
import subprocess
import sys
from pathlib import Path

SETREC = Path(__file__).resolve().parents[1]
PLAN = """
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import instances as I
plugin = Path(sys.argv[1]).parents[1]
pl = I.plan('pricing-table', plugin)
print(json.dumps([I.scan_json(plugin / 'src' / 'blocks', 'pricing-table')['settings'],
                  {i['key']: i['attrs'].get(i['key'].split('-')[0]) for i in pl['instances'] if i['key'].startswith(('ctaBackgroundHover-', 'popularBadgeBackgroundHover-'))}]))
"""


def plan_under(seed: str):
    run = subprocess.run([sys.executable, '-c', PLAN, str(SETREC)], capture_output=True, text=True, env={**os.environ, 'PYTHONHASHSEED': seed})
    assert run.returncode == 0, run.stderr[-800:]
    return json.loads(run.stdout)


def test_a_block_is_scanned_and_planned_the_same_under_every_hash_seed():
    seeds = ['0', '1', '2', '3', '4']
    with concurrent.futures.ThreadPoolExecutor(len(seeds)) as ex:
        got = list(ex.map(plan_under, seeds))
    assert all(g == got[0] for g in got[1:])


def test_a_hover_background_the_block_paints_as_a_colour_is_tried_with_a_colour():
    """pricing-table's render.php prints it through sgs_background_paint_decl( $cta_background_hover, '' ): a colour."""
    values = plan_under('0')[1]
    assert values == {'ctaBackgroundHover-hex-v0': '#13579b', 'popularBadgeBackgroundHover-hex-v0': '#13579b'}
