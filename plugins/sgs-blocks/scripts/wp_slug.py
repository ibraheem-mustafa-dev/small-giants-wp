"""wp_slug.py: WordPress's own naming of a preset slug (`_wp_to_kebab_case`), ported for the pipeline and its gates.

WordPress prints a palette, font-family or font-size preset as the CSS variable `--wp--preset--<kind>--<kebab slug>`, where the
kebab slug is `_wp_to_kebab_case` of the stored slug: lower case, a hyphen at every letter/digit boundary (`custom-0a6e93`
becomes `custom-0-a-6-e-93`, `2xl` becomes `2-xl`), a camelCase word split, and any other run of characters one hyphen.
A slug the pipeline writes that this changes is a slug whose `var(--wp--preset--color--<slug>)` is undefined, so the colour
falls back to the inherited text. A slug that this leaves unchanged (a fixed point) prints, matches `has-<slug>-color` and
reads the same everywhere.

`wp_kebab(slug)` is that function; `is_stable(slug)` says whether a slug is a fixed point; `rewritten_preset_slugs(theme)` lists
the palette, font-family and font-size slugs of a theme.json or snapshot dict that WordPress would rename, and `stable_slug(raw)`
is the slug the pipeline mints from a raw name. The JavaScript twin is `scripts/computed-route/lib/wp-slug.mjs`; both are tested
against the list in `theme-extractor/tests/wp-kebab-cases.json` (WordPress's own output).
"""
from __future__ import annotations

import re

_CAMEL = re.compile(r"([a-z0-9])([A-Z])")
_LETTER_DIGIT = re.compile(r"([A-Za-z])([0-9])")
_DIGIT_LETTER = re.compile(r"([0-9])([A-Za-z])")
_OTHER = re.compile(r"[^A-Za-z0-9]+")

# (settings path, label) of the preset lists whose slugs become CSS variable names.
PRESET_LISTS = (
    (("color", "palette"), "palette"),
    (("typography", "fontFamilies"), "font-family"),
    (("typography", "fontSizes"), "font-size"),
)


def wp_kebab(slug: str) -> str:
    """`_wp_to_kebab_case`: lower case, a hyphen at each camelCase, letter/digit and non-alphanumeric boundary, no doubled or edge hyphens."""
    s = _CAMEL.sub(r"\1-\2", slug)
    s = _LETTER_DIGIT.sub(r"\1-\2", s)
    s = _DIGIT_LETTER.sub(r"\1-\2", s)
    return _OTHER.sub("-", s).strip("-").lower()


def is_stable(slug: str) -> bool:
    """True when WordPress leaves ``slug`` as it is."""
    return isinstance(slug, str) and wp_kebab(slug) == slug


def stable_slug(raw: str) -> str:
    """The slug the pipeline mints for ``raw`` (a hex, a token name): WordPress's own kebab form, which it then leaves unchanged."""
    return wp_kebab(raw)


def rewritten_preset_slugs(theme: dict) -> list[str]:
    """One message per palette, font-family or font-size slug of ``theme`` that WordPress would rename, naming the form it prints."""
    settings = (theme or {}).get("settings") or {}
    problems = []
    for path, label in PRESET_LISTS:
        node = settings
        for key in path:
            node = node.get(key) if isinstance(node, dict) else None
        for entry in node if isinstance(node, list) else []:
            slug = entry.get("slug") if isinstance(entry, dict) else None
            if isinstance(slug, str) and not is_stable(slug):
                problems.append(f"{label} slug `{slug}` is renamed by WordPress to `{wp_kebab(slug)}`, so the variable the blocks print for it is undefined")
    return problems
