"""What a block's own source declares that block.json does not: allowed values and item fields.

The seeder (sgs-update-v2.py, Stage 1) asks this module for two things per block, nothing is added to block.json:

* ``choices``: a setting's allowed values, read from the editor source (``block-source-choices.js``: SelectControl,
  RadioControl and ToggleGroupControl option lists, parsed as code with @babel/parser) and from the PHP allow-lists
  (``block-source-php.php``: PHP's tokenizer). A list built at run time, or PHP allow-lists that disagree, is a named
  gap, never a guess.
* ``item_fields``: an array setting's item field keys, from its default value's item shape and from the keys render.php
  reads from each item.

Self-test: python scripts/dbschema/block_source.py --self-test
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
PLUGIN_DIR = HERE.parent.parent
CHOICES_JS = HERE / "block-source-choices.js"
SOURCE_PHP = HERE / "block-source-php.php"


class BlockSourceError(RuntimeError):
    """A reader could not run: the seed stops rather than writing a half-read database."""


def _run(cmd: list[str], cwd: Path) -> Any:
    try:
        # Popen, not subprocess.run: both readers only read source files and write nothing, so the seeder's --db guard
        # (which skips scripts that do not name the database) must not stand in for them.
        with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", cwd=str(cwd)) as proc:
            out, err = proc.communicate(timeout=300)
        done = subprocess.CompletedProcess(cmd, proc.returncode, out, err)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise BlockSourceError(f"{cmd[0]} could not run: {exc}") from exc
    if done.returncode != 0:
        raise BlockSourceError(f"{' '.join(cmd[:2])} exited {done.returncode}: {done.stderr[-400:]}")
    try:
        return json.loads(done.stdout)
    except json.JSONDecodeError as exc:
        raise BlockSourceError(f"{cmd[0]} printed no JSON for {cmd}: {done.stdout[:200]!r} {done.stderr[-300:]}") from exc


TIER_KEYS = ("desktop", "tablet", "mobile")


def is_tier_object(attr_def: dict) -> bool:
    """A per-breakpoint setting: an object whose default is empty or holds only tier keys."""
    if attr_def.get("type") != "object":
        return False
    default = attr_def.get("default", {})
    return isinstance(default, dict) and all(k in TIER_KEYS for k in default)


class BlockSource:
    def __init__(self, js: dict, php: dict):
        self.js = js
        self.php = php

    @classmethod
    def read(cls, plugin_dir: Path = PLUGIN_DIR) -> "BlockSource":
        # The two readers only read source files, so they run side by side; .result() re-raises either one's
        # BlockSourceError (the JS reader's first, as when they ran in turn).
        with ThreadPoolExecutor(max_workers=2) as pool:
            js_job = pool.submit(_run, ["node", str(CHOICES_JS), str(plugin_dir / "src" / "blocks")], plugin_dir)
            php_job = pool.submit(_run, ["php", str(SOURCE_PHP), str(plugin_dir)], plugin_dir)
            return cls(js_job.result(), php_job.result())

    def choices(self, folder: str, attr: str, attr_def: dict) -> tuple[list | None, str | None, list[str]]:
        """(values, gap, files). values is the union of the editor list, the PHP allow-list and the default;
        gap names why a list the source declares could not be read; both None when the source declares none.

        A per-breakpoint object setting (``is_tier_object``) takes the values its source states for ONE tier: the control's
        options or the allow-list for the same attribute, with its desktop default added when that is a string.

        A setting a free entry field also writes (``free_entry``) holds whatever is typed there, so the editor's option list
        is shortcuts, not its values: only a PHP allow-list closes it."""
        if is_tier_object(attr_def):
            desktop = (attr_def.get("default") or {}).get("desktop")
            attr_def = {**attr_def, "type": "string", "default": desktop if isinstance(desktop, str) else None}
        if attr_def.get("type", "string") != "string":
            return None, None, []
        js = self.js.get(folder, {}).get(attr)
        php = self.php.get(folder, {}).get("choices", {}).get(attr)
        values: list = []
        gaps: list[str] = []
        files: list[str] = []
        for found in (js, php):
            if not found:
                continue
            if found is js and found.get("free"):
                files += found.get("files", [])
                continue
            files += found.get("files", [])
            if "gap" in found:
                gaps.append(found["gap"])
            else:
                values += [v for v in found["values"] if v not in values]
        if php and "values" in php:
            default = attr_def.get("default")
            if isinstance(default, str) and default not in values:
                values.append(default)
        if values and all(isinstance(v, str) for v in values) and not (js and "gap" in js):
            return values, None, sorted(set(files))
        if gaps or (js and "gap" in js):
            return None, "; ".join(gaps) or "unreadable", sorted(set(files))
        return None, None, []

    def free_entry(self, folder: str, attr: str) -> bool:
        """Whether a free entry field in the block's editor writes the setting beside its option list."""
        return bool((self.js.get(folder, {}).get(attr) or {}).get("free"))

    def item_fields(self, folder: str, attr: str, attr_def: dict) -> list[str]:
        """The item keys of an array setting that declares no ``items.properties``: the default value's item shape first, then
        the keys render.php reads."""
        fields: list[str] = []
        default = attr_def.get("default")
        for item in default if isinstance(default, list) else []:
            if isinstance(item, dict):
                fields += [k for k in item if k not in fields]
        read = self.php.get(folder, {}).get("items", {}).get(attr, {}).get("fields", [])
        fields += [k for k in read if k not in fields]
        return fields


def _self_test() -> int:
    fails = 0

    def check(label: str, ok: bool) -> None:
        nonlocal fails
        print(("PASS" if ok else "FAIL") + "  " + label)
        fails += 0 if ok else 1

    with tempfile.TemporaryDirectory(prefix="bsrc-") as tmp:
        plugin = Path(tmp)
        blocks = plugin / "src" / "blocks"
        demo = blocks / "demo"
        demo.mkdir(parents=True)
        (demo / "block.json").write_text(json.dumps({"name": "sgs/demo", "attributes": {
            "shape": {"type": "string", "default": "round"},
            "mode": {"type": "string", "default": "a"},
            "tone": {"type": "string", "default": "x"},
            "dyn": {"type": "string", "default": "p"},
            "kept": {"type": "string", "default": "round"},
            "rows": {"type": "array", "default": [{"title": "T", "date": "D"}]},
            "align": {"type": "object", "default": {}},
            "inline": {"type": "object", "default": {}},
            "record": {"type": "object", "default": {"x": 1}},
            "ratio": {"type": "object", "default": {}},
            "fmt": {"type": "string", "default": ""},
            "closed": {"type": "string", "default": "a"},
            "note": {"type": "string", "default": ""},
        }}), encoding="utf-8")
        (demo / "edit.js").write_text(
            "import { SelectControl, ToggleGroupControl, ToggleGroupControlOption } from '@wordpress/components';\n"
            "const SHAPES = [ { label: 'R', value: 'round' }, { label: 'S', value: 'square' } ];\n"
            "export default function Edit( { attributes, setAttributes } ) {\n"
            "  const { shape, mode, dyn } = attributes;\n"
            "  return ( <>\n"
            "    <SelectControl value={ shape } options={ SHAPES } onChange={ () => {} } />\n"
            "    <ToggleGroupControl value={ mode }><ToggleGroupControlOption value=\"a\" /><ToggleGroupControlOption value=\"b\" /></ToggleGroupControl>\n"
            "    <SelectControl value={ dyn } options={ buildOptions() } />\n"
            "    <ToggleGroupControl value={ kept }>{ SHAPES.filter( ( o ) => o.value !== mode ).map( ( o ) => <ToggleGroupControlOption value={ o.value } /> ) }</ToggleGroupControl>\n"
            "    <TierSelectControl value={ align } options={ SHAPES } />\n"
            "    <ResponsiveOverride value={ inline }>{ ( { ownValue } ) => <SelectControl value={ ownValue } options={ SHAPES } /> }</ResponsiveOverride>\n"
            "    <SelectControl value={ record } options={ SHAPES } />\n"
            "    <ResponsiveOverride value={ ratio }>{ ( { ownValue, tier } ) => 'desktop' === tier ? <><SelectControl value={ ownValue } options={ SHAPES } /><TextControl value={ ownValue } /></> : <TextControl value={ ownValue } /> }</ResponsiveOverride>\n"
            "    <SelectControl value={ fmt } options={ SHAPES } /><TextControl value={ fmt } />\n"
            "    <SelectControl value={ closed } options={ SHAPES } /><TextControl value={ closed } />\n"
            "    <TextControl value={ note } />\n"
            "  </> );\n}\n", encoding="utf-8")
        (demo / "render.php").write_text(
            "<?php\n$tone = $attributes['tone'] ?? 'x';\n$tone = in_array( $tone, array( 'y', 'z' ), true ) ? $tone : 'x';\n"
            "foreach ( $attributes['rows'] as $row ) { echo $row['title'], $row['image']; }\n"
            "$closed = $attributes['closed'] ?? 'a';\n$closed = in_array( $closed, array( 'a', 'b' ), true ) ? $closed : 'a';\n", encoding="utf-8")
        src = BlockSource.read(plugin)
        defs = json.loads((demo / "block.json").read_text(encoding="utf-8"))["attributes"]
        check("select options constant is read as code", src.choices("demo", "shape", defs["shape"])[0] == ["round", "square"])
        check("toggle children are read", src.choices("demo", "mode", defs["mode"])[0] == ["a", "b"])
        check("PHP allow-list plus its default", src.choices("demo", "tone", defs["tone"])[0] == ["y", "z", "x"])
        values, gap, _ = src.choices("demo", "dyn", defs["dyn"])
        check("a list built by a call is a named gap, not values", values is None and gap is not None and "call" in gap)
        check("a filter of a constant list lists the constant's values", src.choices("demo", "kept", defs["kept"])[0] == ["round", "square"])
        check("a setting the source never lists is neither", src.choices("demo", "rows", defs["rows"]) == (None, None, []))
        check("a per-breakpoint component's options are the choices of one tier", src.choices("demo", "align", defs["align"])[0] == ["round", "square"])
        check("a ResponsiveOverride render-prop control reads the tier's choices", src.choices("demo", "inline", defs["inline"])[0] == ["round", "square"])
        check("negative control: an object that is not a tier object takes no choices", src.choices("demo", "record", defs["record"]) == (None, None, []))
        # MUST FAIL without the free-entry read: the presets were stored as the setting's closed list.
        check("a per-breakpoint list with a free text field beside it takes no list", src.choices("demo", "ratio", defs["ratio"])[0] is None and src.free_entry("demo", "ratio"))
        check("a select with a free text field on the same setting takes no list", src.choices("demo", "fmt", defs["fmt"])[:2] == (None, None) and src.free_entry("demo", "fmt"))
        check("a PHP allow-list closes a setting a free field writes to its own values", src.choices("demo", "closed", defs["closed"])[0] == ["a", "b"])
        check("negative control: a setting written only by a free field is no list setting", not src.free_entry("demo", "note") and src.choices("demo", "note", defs["note"]) == (None, None, []))
        check("negative control: a plain select keeps its list", not src.free_entry("demo", "shape"))
        check("item fields: default shape then keys render.php reads", src.item_fields("demo", "rows", defs["rows"]) == ["title", "date", "image"])
        edited = (demo / "edit.js").read_text(encoding="utf-8").replace("value: 'square'", "value: 'oval'")
        (demo / "edit.js").write_text(edited, encoding="utf-8")
        check("negative control: an edited list changes the values", BlockSource.read(plugin).choices("demo", "shape", defs["shape"])[0] == ["round", "oval"])
    print(f"{'ALL PASS' if not fails else str(fails) + ' FAILED'}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(_self_test() if "--self-test" in sys.argv else 0)
