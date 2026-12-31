"""Which blocks draw a button of their own, read from their shipped files.

A block draws a button when its render PHP (with the partials and helpers it calls, `identity_sources.RepoIndex.closure`)
prints one of these:

- a `<button>`, `<input type="submit|button|reset">`, or a link that is a button (`role="button"`, or the
  `wp-element-button` / `sgs-button` class) carrying the class of a part the block declares in `supports.sgs.elements`
  and leaves open to motion (the class `Sgs_Motion_Targets::resolve` matches: the last class of `motionSelector` or
  `selector`, else `sgs-<slug>__<part>`);
- a `<button>` as the block's own root (built from `get_block_wrapper_attributes()`).

A button with no such part, or one a script builds in the browser, is left out: an effect has nothing to land on.

Self-test: python scripts/lib/drawn_buttons.py --self-test
"""
from __future__ import annotations

import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import identity_sources as sources  # noqa: E402
from block_source_files import render_files  # noqa: E402

PLUGIN = HERE.parents[1]

_TAG = re.compile(r"<(button|a|input)(?=[\s\x01>])([^>]*)")
_CLASS = re.compile(r"""\bclass=(["'])(.*?)\1""", re.S)
_HOLE = re.compile(r"\x01(\d+)\x01")
_INPUT_BUTTON = re.compile(r"""\btype=["'](?:submit|button|reset)["']""")
_LINK_BUTTON = re.compile(r"""\brole=["']button["']|(?<![\w-])(?:wp-element-button|sgs-button)(?![\w-])""")


def _part_class(slug: str, part: str, element: dict) -> str | None:
    selector = element.get("motionSelector") or element.get("selector") or ""
    if not selector:
        return f"sgs-{slug}__{part}"
    classes = re.findall(r"\.([\w-]+)", selector.split()[-1])
    return classes[-1] if classes else None


def _tags(index, unit) -> list[tuple[str, str, bool]]:
    """(tag, attribute text, is the block's root) for every button-shaped tag the unit prints. PHP between two literals
    is held as a numbered hole, so a `>` inside code never ends the tag."""
    holes: list[str] = []
    text: list[str] = []
    for token in index.unit_tokens(unit):
        if token.kind == "lit":
            text.append(token.text)
        else:
            text.append(f"\x01{len(holes)}\x01")
            holes.append(token.text)
    code = "\n".join(holes)
    wrapper_vars = set(re.findall(r"(\$\w+)\s*=\s*get_block_wrapper_attributes\b", code))
    found = []
    for match in _TAG.finditer("".join(text)):
        tag, attrs = match.group(1), match.group(2)
        inside = " ".join(holes[int(i)] for i in _HOLE.findall(attrs))
        root = tag == "button" and (
            "get_block_wrapper_attributes" in inside or any(v in wrapper_vars for v in re.findall(r"\$\w+", inside))
        )
        found.append((tag, attrs, root))
    return found


def _is_button(tag: str, attrs: str) -> bool:
    if tag == "button":
        return True
    if tag == "input":
        return bool(_INPUT_BUTTON.search(attrs))
    return bool(_LINK_BUTTON.search(attrs))


def drawn_buttons(blocks_dir: Path, includes_dir: Path = PLUGIN / "includes", repo: Path = PLUGIN.parents[1]) -> dict[str, list[str]]:
    """block name -> the declared parts it prints on a button, `(root)` for a root that is one. Only blocks with one."""
    sources.forget()
    index = sources.RepoIndex(repo, [p for p in (includes_dir, blocks_dir) if p.exists()], blocks_dir, blocks_dir.parent, frozenset())
    out: dict[str, list[str]] = {}
    for block_json_path in sorted(blocks_dir.glob("*/block.json")):
        data = json.loads(block_json_path.read_text(encoding="utf-8"))
        name = data.get("name")
        if not name:
            continue
        elements = ((data.get("supports") or {}).get("sgs") or {}).get("elements") or {}
        roots = [index.file_unit(f) for f in render_files(block_json_path.parent)]
        units, _ = index.closure(roots)
        tags = [t for unit in units for t in _tags(index, unit) if _is_button(t[0], t[1])]
        classes: set[str] = set()
        for _tag, attrs, _root in tags:
            match = _CLASS.search(attrs)
            if match:
                classes.update(re.findall(r"[A-Za-z_][\w-]*", match.group(2)))
        slug = name.split("/")[-1]
        hits = [
            part
            for part, element in elements.items()
            if element.get("motion", True) is not False
            and not element.get("isWrapper")
            and _part_class(slug, part, element) in classes
        ]
        if any(root for _tag, _attrs, root in tags):
            hits.append("(root)")
        if hits:
            out[name] = sorted(hits)
    return out


# ---------------------------------------------------------------- self-test

_FIXTURE = {
    # name: (elements, render.php, expected)
    "plain": ({"go": {}}, "<?php\necho '<button type=\"button\" class=\"sgs-plain__go\">x</button>';\n", ["go"]),
    "selected": ({"go": {"selector": ".sgs-selected .sgs-selected__send"}}, "<button class=\"sgs-selected__send sgs-x-<?php echo $a > 1; ?>\">x</button>\n", ["go"]),
    "helped": ({"go": {}}, "<?php\necho fixture_footer();\n", ["go"]),
    "rooted": ({}, "<?php\n$w = get_block_wrapper_attributes();\necho '<button ' . $w . '>x</button>';\n", ["(root)"]),
    "linked": ({"go": {}}, "<a class=\"sgs-linked__go wp-element-button\" href=\"#\">x</a>\n", ["go"]),
    "plain-link": ({"go": {}}, "<a class=\"sgs-plain-link__go\" href=\"#\">x</a>\n", None),
    "no-part": ({"other": {}}, "<button class=\"sgs-no-part__go\">x</button>\n", None),
    "motionless": ({"go": {"motion": False}}, "<button class=\"sgs-motionless__go\">x</button>\n", None),
    "longer-class": ({"go": {}}, "<button class=\"sgs-longer-class__go-icon\">x</button>\n", None),
    "scripted": ({"go": {}}, "<div class=\"sgs-scripted__go\"></div>\n", None),
}


def self_test() -> int:
    root = Path(tempfile.mkdtemp(prefix="sgs-drawn-buttons-"))
    try:
        blocks, includes = root / "src" / "blocks", root / "includes"
        includes.mkdir(parents=True)
        (includes / "helpers.php").write_text(
            "<?php\nfunction fixture_footer() {\n\treturn '<button class=\"sgs-helped__go\">x</button>';\n}\n", encoding="utf-8")
        for name, (elements, php, _) in _FIXTURE.items():
            (blocks / name).mkdir(parents=True)
            (blocks / name / "block.json").write_text(
                json.dumps({"name": f"sgs/{name}", "supports": {"sgs": {"elements": elements}}}), encoding="utf-8")
            (blocks / name / "render.php").write_text(php, encoding="utf-8")
        found = drawn_buttons(blocks, includes, root)
    finally:
        shutil.rmtree(root, ignore_errors=True)
        sources.forget()
    failures = [
        f"{name}: expected {want}, got {found.get(f'sgs/{name}')}"
        for name, (_, _, want) in _FIXTURE.items()
        if found.get(f"sgs/{name}") != want
    ]
    for failure in failures:
        print(f"[drawn_buttons --self-test] FAIL {failure}")
    if not failures:
        print(f"[drawn_buttons --self-test] OK ({len(_FIXTURE)} fixtures)")
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    for block, parts in drawn_buttons(PLUGIN / "src" / "blocks").items():
        print(block, ", ".join(parts))
