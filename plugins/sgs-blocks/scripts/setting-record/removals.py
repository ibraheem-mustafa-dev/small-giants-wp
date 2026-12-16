"""The guard against a regeneration that silently drops placements (R248, 2026-12-16).

A record is the route's map of where each setting paints. A regeneration that removes an entry the written record held
leaves the route unable to place that setting, and nothing else says so (a fixture's render file once drew every child
block as another mega panel and 43 mega-panel placements vanished unnoticed: render.py::Renderer.render).

`lost(old, new)` lists the old entries nothing in the new run replaces. An old entry survives when the new run holds an
entry with the same setting, properties and state whose part is the same or whose selector is the same (the part was
renamed, the rule was not). A lost entry is allowed only when `data/setting-record-removals-accepted.json` states why:

  {"sgs/<block>": [{"setting": "...", "part": "...", "props": ["..."], "state": null, "why": "what removed it, and why that is right"}]}

check.py --write refuses to write a record that loses an entry not listed there (check.py::guard_removals).
"""
from __future__ import annotations

import json
from pathlib import Path

ACCEPTED = Path(__file__).resolve().parents[1] / 'data' / 'setting-record-removals-accepted.json'


def _shape(e: dict) -> tuple:
    return (e['setting'], tuple(e['props']), e.get('state'))


def lost(old: list[dict], new: list[dict]) -> list[dict]:
    """The entries of `old` that no entry of `new` replaces. Entries a runner marks (unchecked) are not compared."""
    held: dict[tuple, list[dict]] = {}
    for e in new:
        held.setdefault(_shape(e), []).append(e)
    gone = []
    for e in old:
        if e.get('runner'):
            continue
        same = held.get(_shape(e), [])
        if any(n['part'] == e['part'] or (e.get('selector') and n.get('selector') == e['selector']) for n in same):
            continue
        gone.append(e)
    return gone


def accepted_for(block: str, path: Path = ACCEPTED) -> list[dict]:
    if not path.is_file():
        return []
    return json.loads(path.read_text(encoding='utf-8')).get(block, [])


def unaccepted(block: str, gone: list[dict], path: Path = ACCEPTED) -> list[dict]:
    """The lost entries with no stated reason: an accepted line matches by setting, part, properties and state and must
    carry a non-empty `why`."""
    ok = {(a['setting'], a['part'], tuple(a['props']), a.get('state')) for a in accepted_for(block, path) if str(a.get('why') or '').strip()}
    return [e for e in gone if (e['setting'], e['part'], tuple(e['props']), e.get('state')) not in ok]


def refuse(write: Path, block: str, new: list[dict], accepted: Path = ACCEPTED) -> None:
    """Stop (SystemExit) before `write` is overwritten by a run that loses placements the file holds with no stated reason."""
    if not write.is_file():
        return
    dropped = unaccepted(block, lost(json.loads(write.read_text(encoding='utf-8')).get('entries', []), new), accepted)
    if dropped:
        shown = '; '.join(f"{e['setting']} {e['part']} {','.join(e['props'])} {e.get('state') or ''}".strip() for e in dropped[:12])
        raise SystemExit(f'refusing to write {write}: the run loses {len(dropped)} placement(s) the record holds and nothing replaces them '
                         f'(removals.py; state why in {accepted.name} if the loss is right): {shown}' + (' ...' if len(dropped) > 12 else ''))
