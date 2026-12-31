"""The two parts of a client's saved stylesheet, sites/<client>/theme-snapshot.json: the extractor's answer, and the
values set by hand in sites/<client>/theme-snapshot.hand.json, each with its reason.

extract.py lays the hand file over its answer last and stamps the result under `_sgsExtractor` (`tool_sha256`,
`hand_sha256`, `sheet_sha256`), so a saved file that no longer matches the tool, the draft, the hand file or itself is
found without extracting again.

Hand file:
    { "_readme": "...", "values": [
        { "path": "settings.custom.focus.width", "value": "1px", "why": "..." },
        { "path": "settings.typography.fontSizes[small].size", "value": "13px", "why": "..." },
        { "path": "styles.elements.heading.typography.letterSpacing", "remove": true, "why": "..." } ] }
A path is dot-separated keys. `[name]` picks a list entry by its slug (else its name or selector); a value given for an
entry the list lacks adds it.

    python hand_values.py --check [--client <slug>] [--inputs-only] [--repo <checkout>]
    python hand_values.py --fingerprint [--client <slug>] [--repo <checkout>]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parents[3]
HAND_FILE = "theme-snapshot.hand.json"

# Everything, besides the draft and the hand file, that decides what the extractor answers: its own code, the helpers it
# imports from scripts/, and the framework files it reads.
_TOOL_FILES = (
    "plugins/sgs-blocks/scripts/theme-extractor/*.py",
    "plugins/sgs-blocks/scripts/theme-extractor/*.js",
    "plugins/sgs-blocks/scripts/lib/framework_db.py",
    "plugins/sgs-blocks/scripts/shared_utils.py",
    "plugins/sgs-blocks/scripts/snapshot_palette_roster.py",
    "plugins/sgs-blocks/scripts/wp_slug.py",
    "plugins/sgs-blocks/includes/data/brand-registry.json",
    "theme/sgs-theme/theme.json",
)


def _sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _file_sha(path: pathlib.Path) -> str:
    return _sha(path.read_bytes().replace(b"\r\n", b"\n"))


def tool_fingerprint(repo: pathlib.Path = REPO) -> str:
    lines = [f"{p.relative_to(repo).as_posix()}\t{_file_sha(p)}"
             for pattern in _TOOL_FILES for p in sorted(repo.glob(pattern)) if p.is_file()]
    return _sha("\n".join(lines).encode())


def hand_path(client: str, repo: pathlib.Path = REPO) -> pathlib.Path:
    return repo / "sites" / client / HAND_FILE


def hand_fingerprint(path: pathlib.Path | None) -> str | None:
    return _file_sha(path) if path and path.is_file() else None


def sheet_fingerprint(snapshot: dict) -> str:
    """The hash of the stylesheet itself: every key but the stamp, whatever the file's layout."""
    body = {k: v for k, v in snapshot.items() if k != "_sgsExtractor"}
    return _sha(json.dumps(body, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode())


def load_hand(path: pathlib.Path) -> list[dict]:
    values = json.loads(path.read_text(encoding="utf-8")).get("values")
    if not isinstance(values, list):
        raise ValueError(f"{path}: needs a `values` list")
    for i, entry in enumerate(values):
        if not entry.get("path") or not str(entry.get("why") or "").strip():
            raise ValueError(f"{path}: entry {i} needs a path and a why")
        if ("value" in entry) == bool(entry.get("remove")):
            raise ValueError(f"{path}: {entry['path']} needs either a value or `remove: true`")
    return values


def _steps(dotted: str) -> list[tuple[str | None, str | None]]:
    """'a.b[c].d' as [('a', None), ('b', None), (None, 'c'), ('d', None)]: a key, or a list entry's name."""
    return [(m.group(2), m.group(1)) for m in re.finditer(r"\[([^\]]+)\]|([^.\[\]]+)", dotted)]


def _entry_index(rows: list, name: str) -> int | None:
    for i, row in enumerate(rows):
        if isinstance(row, dict) and name in (row.get("slug"), row.get("name"), row.get("selector")):
            return i
    return None


def apply_hand(snapshot: dict, entries: list[dict]) -> list[str]:
    """Lays the hand entries over `snapshot` in place. Returns the paths of entries that changed nothing (the extractor
    already answers them, so they can leave the hand file). A list's named entry given whole is matched by its own name."""
    idle: list[str] = []
    for entry in entries:
        steps = _steps(entry["path"])
        node = snapshot
        for i, (key, name) in enumerate(steps[:-1]):
            nxt_is_list = steps[i + 1][1] is not None
            if name is None:
                if key not in node:
                    if entry.get("remove"):
                        node = None
                        break
                    node[key] = [] if nxt_is_list else {}
                node = node[key]
            else:
                at = _entry_index(node, name)
                if at is None:
                    if entry.get("remove"):
                        node = None
                        break
                    node.append({"slug": name})
                    at = len(node) - 1
                node = node[at]
        if node is None:
            idle.append(entry["path"])
            continue
        key, name = steps[-1]
        at = key if name is None else _entry_index(node, name)
        present = (at in node) if name is None else at is not None
        if entry.get("remove"):
            if present:
                del node[at]
            else:
                idle.append(entry["path"])
        elif present and node[at] == entry["value"]:
            idle.append(entry["path"])
        elif present:
            node[at] = entry["value"]
        elif name is None:
            node[key] = entry["value"]
        else:
            node.append(entry["value"])
    return idle


def stamp(snapshot: dict, hand_file: pathlib.Path | None, repo: pathlib.Path = REPO) -> None:
    mark = snapshot.setdefault("_sgsExtractor", {})
    mark["tool_sha256"] = tool_fingerprint(repo)
    mark["hand_sha256"] = hand_fingerprint(hand_file)
    mark["sheet_sha256"] = sheet_fingerprint(snapshot)


def stale_reasons(client: str, repo: pathlib.Path = REPO, inputs_only: bool = False) -> list[str]:
    """Why the saved stylesheet is no longer the extractor's answer plus the hand file; [] when it is. `inputs_only`
    leaves out the file's own values, which a clone run adds to in its own checkout (FR-48-87)."""
    saved = repo / "sites" / client / "theme-snapshot.json"
    if not saved.is_file():
        return [f"sites/{client}/theme-snapshot.json is missing"]
    snapshot = json.loads(saved.read_text(encoding="utf-8"))
    mark = snapshot.get("_sgsExtractor") or {}
    why = []
    if mark.get("tool_sha256") != tool_fingerprint(repo):
        why.append("the extractor has changed since it was made")
    if mark.get("hand_sha256") != hand_fingerprint(hand_path(client, repo)):
        why.append(f"{HAND_FILE} has changed since it was made")
    if not inputs_only and mark.get("sheet_sha256") != sheet_fingerprint(snapshot):
        why.append(f"its values were edited: move the edit into {HAND_FILE} with its reason")
    return why


def clients_with_hand(repo: pathlib.Path = REPO) -> list[str]:
    return sorted(p.parent.name for p in repo.glob(f"sites/*/{HAND_FILE}"))


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--fingerprint", action="store_true")
    ap.add_argument("--client")
    ap.add_argument("--inputs-only", action="store_true")
    ap.add_argument("--repo", type=pathlib.Path, default=REPO)
    args = ap.parse_args(argv)
    repo = args.repo.resolve()
    if args.fingerprint:
        hand = hand_fingerprint(hand_path(args.client, repo)) if args.client else None
        print(f"{tool_fingerprint(repo)}:{hand or '-'}")
        return 0
    bad = 0
    for client in [args.client] if args.client else clients_with_hand(repo):
        why = stale_reasons(client, repo, args.inputs_only)
        if why:
            bad += 1
            print(f"{client}: {'; '.join(why)}. Make it again: python plugins/sgs-blocks/scripts/theme-extractor/"
                  f"extract.py (the foundation's tokens step)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
