"""Which blocks draw a button of their own, read from their shipped files.

A block draws a button when its render PHP (with the partials and helpers it calls, `identity_sources.RepoIndex.closure`)
prints one of these:

- a `<button>`, `<input type="submit|button|reset">`, or a link that is a button (`role="button"`, or the
  `wp-element-button` / `sgs-button` class) carrying the class of a part the block declares in `supports.sgs.elements`
  and leaves open to motion (the class `Sgs_Motion_Targets::resolve` matches: the last class of `motionSelector` or
  `selector`, else `sgs-<slug>__<part>`);
- a `<button>` as the block's own root (built from `get_block_wrapper_attributes()`).

A button with no such part, or one a script builds in the browser, is left out: an effect has nothing to land on.

A class that comes from a printf placeholder (`class="%s"`) or a PHP variable is followed back to the strings assigned
to it in the same unit. A button whose class cannot be followed to a whole class name is UNREAD: `--check` refuses one
that REVIEWED does not list with the classes it carries.

Self-test: python scripts/lib/drawn_buttons.py --self-test
Check:     python scripts/lib/drawn_buttons.py --check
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
_LIT = re.compile(r"\x02(\d+)\x02")
_PLACEHOLDER = re.compile(r"%%|%(?:(\d+)\$)?[sd]")
_DYNAMIC = re.compile(r"\x01(\d+)\x01|%(?:\d+\$)?s")
_VALUE = re.compile(r"""=(["'])(?:(?!\1).)*\1""", re.S)
_WORD = re.compile(r"^[A-Za-z_][\w-]*$")
# unit -> (the classes its unread button carries, why it cannot be read). `--check` refuses an unread unit not listed
# here and a listed unit that is read after all.
REVIEWED: dict[str, tuple[tuple[str, ...], str]] = {
    "plugins/sgs-blocks/includes/account/helpers-account-button-icon.php::sgs_account_button_icon_add": (
        ("woocommerce-form-login__submit", "woocommerce-form-register__submit"),
        "rewrites WooCommerce's own sign-in and register buttons, matched by the class handed to it"),
    "plugins/sgs-blocks/includes/buybox-modal-cta.php::sgs_buybox_modal_cta_html": (
        ("buybox__add-to-cart",), "buybox render.php hands it the add-to-cart button's classes"),
    "plugins/sgs-blocks/includes/class-grid-pagination.php::Grid_Pagination::render_load_more": (
        ("sgs-post-grid__load-more", "sgs-card-grid__load-more"), "the block's own base class plus __load-more"),
    "plugins/sgs-blocks/includes/helpers-cart-panel-extras.php::sgs_cart_upsell_html": (
        ("sgs-cart__panel-upsell-add", "sgs-basket-offer__add"), "the caller's part prefix plus add"),
    "plugins/sgs-blocks/src/blocks/buybox/extras.php::sgs_buybox_sticky_bar_html": (
        ("buybox__add-to-cart",), "buybox render.php hands the sticky bar the add-to-cart button's classes"),
}


def _part_class(slug: str, part: str, element: dict) -> str | None:
    selector = element.get("motionSelector") or element.get("selector") or ""
    if not selector:
        return f"sgs-{slug}__{part}"
    classes = re.findall(r"\.([\w-]+)", selector.split()[-1])
    return classes[-1] if classes else None


def _whole(word: str) -> bool:
    """A whole class name, not a piece of one (`sgs-x__part`, `sgs-x`), so a lookup string is never taken for a class."""
    return ("__" in word or word.startswith("sgs-")) and not word.endswith(("-", "_"))


def _closing(skel: str, start: int, stop: str) -> int:
    """The first `stop` character at bracket depth 0 from `start`, or the end."""
    depth = 0
    for i in range(start, len(skel)):
        char = skel[i]
        if depth == 0 and char in stop:
            return i
        if char in "([{":
            depth += 1
        elif char in ")]}":
            depth -= 1
    return len(skel)


class _Code:
    """One unit as code with every string held as `\x02n\x02`, so brackets and `;` in a string never count."""

    def __init__(self, tokens: list):
        self.lits: list[str] = []
        parts = []
        for token in tokens:
            if token.kind == "lit":
                parts.append(f"\x02{len(self.lits)}\x02")
                self.lits.append(token.text)
            else:
                parts.append(token.text)
        self.skel = "".join(parts)

    def words(self, expr: str, seen: set | None = None) -> set[str]:
        """The class words the strings in `expr` hold, following each variable to what the unit assigns it."""
        seen = set() if seen is None else seen
        out: set[str] = set()
        for number in _LIT.findall(expr):
            lit = self.lits[int(number)]
            match = _CLASS.search(lit)
            out.update(w for w in (match.group(2) if match else lit).split() if _WORD.match(w))
        for var in re.findall(r"\$\w+", expr):
            if var in seen:
                continue
            seen.add(var)
            for assigned in re.finditer(re.escape(var) + r"(?!\w)\s*(?:\[[^\]=;]*\]\s*)?\.?=(?![=>])", self.skel):
                out |= self.words(self.skel[assigned.end():_closing(self.skel, assigned.end(), ";")], seen)
        return out

    def printf_arg(self, number: int, offset: int) -> str:
        """The expression printf puts in the placeholder at `offset` of string `number`; '' when there is none."""
        at = self.skel.index(f"\x02{number}\x02")
        for call in reversed(list(re.finditer(r"\bs?printf\s*\(", self.skel[:at]))):
            end = _closing(self.skel, call.end(), ")")
            if end < at:
                continue
            args, start = [], call.end()
            while start <= end:
                stop = min(_closing(self.skel, start, ",)"), end)
                args.append(self.skel[start:stop])
                start = stop + 1
            ids = [int(i) for i in _LIT.findall(args[0])]
            if number not in ids:
                return ""
            before = sum(len(self.lits[i]) for i in ids[:ids.index(number)]) + offset
            plain = 0
            for found in _PLACEHOLDER.finditer("".join(self.lits[i] for i in ids)):
                if found.group() == "%%":
                    continue
                plain += 0 if found.group(1) else 1
                if found.start() == before:
                    index = int(found.group(1) or plain)
                    return args[index] if index < len(args) else ""
        return ""


def _tags(index, unit) -> list[tuple[str, str, bool, set, bool]]:
    """(tag, attribute text, is the block's root, class words, class unread) for every button-shaped tag the unit
    prints. PHP between two literals is held as a numbered hole, so a `>` inside code never ends the tag."""
    tokens = index.unit_tokens(unit)
    holes: list[str] = []
    text: list[str] = []
    spans: list[tuple[int, int]] = []  # (start in the joined text, number of the string)
    length = 0
    for token in tokens:
        if token.kind == "lit":
            spans.append((length, len(spans)))
            text.append(token.text)
        else:
            text.append(f"\x01{len(holes)}\x01")
            holes.append(token.text)
        length += len(text[-1])
    code = "\n".join(holes)
    wrapper_vars = set(re.findall(r"(\$\w+)\s*=\s*get_block_wrapper_attributes\b", code))
    unit_code = _Code(tokens)

    def behind(piece: re.Match, at: int) -> set[str]:
        """The class words a hole or a placeholder at `at` of the joined text stands for."""
        if piece.group(1) is not None:
            return unit_code.words(holes[int(piece.group(1))])
        start, number = next((s, n) for s, n in reversed(spans) if s <= at)
        return unit_code.words(unit_code.printf_arg(number, at - start))

    found = []
    for match in _TAG.finditer("".join(text)):
        tag, attrs = match.group(1), match.group(2)
        inside = " ".join(holes[int(i)] for i in _HOLE.findall(attrs))
        root = tag == "button" and (
            "get_block_wrapper_attributes" in inside or any(v in wrapper_vars for v in re.findall(r"\$\w+", inside))
        )
        classes: set[str] = set()
        blind = False
        written = _CLASS.search(attrs)
        if written:
            for word in re.finditer(r"\S+", written.group(2)):
                piece = _DYNAMIC.search(word.group())
                if not piece:
                    classes.add(word.group())
                    continue
                head, tail = word.group()[:piece.start()], _DYNAMIC.sub("", word.group()[piece.end():])
                if head:
                    classes.add(head)  # a modifier glued after a written class
                    continue
                stands_for = behind(piece, match.start(2) + written.start(2) + word.start())
                classes.update(w + tail for w in stands_for)
                blind = True
        else:
            bare = _VALUE.sub(lambda m: " " * len(m.group()), attrs)
            for piece in _DYNAMIC.finditer(bare):
                classes.update(behind(piece, match.start(2) + piece.start()))
                blind = True
        unread = blind and not root and not any(_whole(w) for w in classes)
        found.append((tag, attrs, root, classes, unread))
    return found


def _is_button(tag: str, attrs: str) -> bool:
    if tag == "button":
        return True
    if tag == "input":
        return bool(_INPUT_BUTTON.search(attrs))
    return bool(_LINK_BUTTON.search(attrs))


def drawn_buttons(blocks_dir: Path, includes_dir: Path = PLUGIN / "includes", repo: Path = PLUGIN.parents[1],
                  unread: set | None = None, reviewed: dict | None = None) -> dict[str, list[str]]:
    """block name -> the declared parts it prints on a button, `(root)` for a root that is one. Only blocks with one.
    `unread` collects the key of every unit that prints a button whose class cannot be followed."""
    reviewed = REVIEWED if reviewed is None else reviewed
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
        tags = []
        classes: set[str] = set()
        for unit in units:
            for tag, attrs, root, words, blind in _tags(index, unit):
                if not _is_button(tag, f"{attrs} {' '.join(words)}"):
                    continue
                tags.append(root)
                classes.update(words)
                if blind and tag != "a":
                    classes.update(reviewed.get(unit.key, ((), ""))[0])
                    if unread is not None:
                        unread.add(unit.key)
        slug = name.split("/")[-1]
        hits = [
            part
            for part, element in elements.items()
            if element.get("motion", True) is not False
            and not element.get("isWrapper")
            and _part_class(slug, part, element) in classes
        ]
        if any(tags):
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
    "printed": ({"go": {}}, "<?php\n$c = 'sgs-printed__go sgs-printed__go--' . esc_attr( $s );\nprintf( '<a class=\"%s\">%s</a>', $u, $t );\nprintf( '<button type=\"button\" data-n=\"%d\" class=\"%s\">%s</button>', (int) $n, esc_attr( $c ), $t );\n", ["go"]),
    "numbered": ({"go": {}}, "<?php\n$list = array( 'sgs-numbered__go' );\n$c = implode( ' ', $list );\necho sprintf( '<button class=\"%2$s\">%1$s</button>', $t, $c );\n", ["go"]),
    "variable": ({"go": {}}, "<?php\n$c = 'sgs-variable__go';\necho '<button class=\"' . esc_attr( $c ) . '\">x</button>';\n", ["go"]),
    "prefixed": ({"go": {}}, "<?php\n$p = 'sgs-prefixed';\n?><button class=\"<?php echo $p; ?>__go\">x</button>\n", ["go"]),
    "passed-in": ({"go": {}}, "<?php\nfunction fixture_passed( $c ) {\n\tprintf( '<button class=\"%s\">x</button>', esc_attr( $c ) );\n}\n", None),
}
_UNREAD = ["passed-in"]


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
        unread: set[str] = set()
        found = drawn_buttons(blocks, includes, root, unread, {})
    finally:
        shutil.rmtree(root, ignore_errors=True)
        sources.forget()
    failures = [
        f"{name}: expected {want}, got {found.get(f'sgs/{name}')}"
        for name, (_, _, want) in _FIXTURE.items()
        if found.get(f"sgs/{name}") != want
    ]
    blind = sorted(key.split("/blocks/")[-1].split("/")[0] for key in unread)
    if blind != _UNREAD:
        failures.append(f"unread buttons: expected {_UNREAD}, got {blind}")
    for failure in failures:
        print(f"[drawn_buttons --self-test] FAIL {failure}")
    if not failures:
        print(f"[drawn_buttons --self-test] OK ({len(_FIXTURE)} fixtures)")
    return 1 if failures else 0


def check() -> int:
    unread: set[str] = set()
    drawn_buttons(PLUGIN / "src" / "blocks", unread=unread)
    for key in sorted(unread - set(REVIEWED)):
        print(f"[drawn_buttons --check] UNREAD {key}: a button's class cannot be followed to a class name; list the classes it carries in REVIEWED")
    for key in sorted(set(REVIEWED) - unread):
        print(f"[drawn_buttons --check] STALE {key}: listed in REVIEWED but no unread button is there")
    if unread == set(REVIEWED):
        print(f"[drawn_buttons --check] OK ({len(unread)} unread button unit(s), all reviewed)")
        return 0
    return 1


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    if "--check" in sys.argv:
        raise SystemExit(check())
    for block, parts in drawn_buttons(PLUGIN / "src" / "blocks").items():
        print(block, ", ".join(parts))
