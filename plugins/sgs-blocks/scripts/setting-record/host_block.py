"""Host blocks: the WooCommerce blocks SGS adds settings to (Spec 48 FR-48-119).

An `sgs/*` block is drawn by its own `src/blocks/<slug>/render.php`. A host block is not ours: WooCommerce draws it (the Cart and
Checkout in the browser, the shop's filter blocks in PHP) and SGS paints its settings through `render_block` filters
(`includes/woocommerce/commerce-look/`, `includes/woocommerce/shop-settings/`, `includes/product-filter-look.php`). The check
names such a block by its short name `wc-<name>` (`woocommerce/cart` is `wc-cart`) so every file name, cache key and root class
that is built from `<short>` keeps its shape, and draws it from a captured copy of what WooCommerce prints
(`fixtures/host/<short>.html`, made by `browser/capture_host.py`) with the block's painters run on it
(`scripts/qa/lib/host-render.php`).

  short_of / slug_of   `woocommerce/cart` <-> `wc-cart`; an `sgs/` block keeps its folder name
  is_host              True for a short name that starts `wc-`
  roster_hosts         the blocks the extension roster names with `seedRows` that are not `sgs/` blocks: the host blocks
  block_json           a block's block.json, or for a host the stand-in the roster describes (name, no attributes of its own)
  root_class           the marker class the check puts on a host's root (`sgs-wc-cart`): what `sgs-<short>` is to an sgs block
  woo_root_class       WooCommerce's own root class (`wp-block-woocommerce-cart`)
  html_file            the captured markup of a host block
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parents[1]
PREFIX = 'wc-'
NAMESPACE = 'woocommerce'
FIXTURES_HOST = HERE / 'fixtures' / 'host'


def is_host(short_or_slug: str) -> bool:
    """True for a host block's short name (`wc-cart`) or slug (`woocommerce/cart`)."""
    return str(short_or_slug).startswith((PREFIX, f'{NAMESPACE}/'))


def short_of(slug: str) -> str:
    """The short name a block goes by in file names, caches and root classes."""
    slug = str(slug)
    if slug.startswith(f'{NAMESPACE}/'):
        return PREFIX + slug.split('/', 1)[1]
    return slug.split('/', 1)[1] if slug.startswith('sgs/') else slug


def slug_of(short: str) -> str:
    """The block name a short name stands for."""
    short = str(short)
    if short.startswith(PREFIX):
        return f'{NAMESPACE}/{short[len(PREFIX):]}'
    return short if short.startswith(f'{NAMESPACE}/') else f'sgs/{short}'


def root_class(short: str) -> str:
    """The class the check gives a host's root element, named as an sgs block's root is (`sgs-<short>`)."""
    return f'sgs-{short_of(short)}'


def woo_root_class(short: str) -> str:
    return 'wp-block-' + slug_of(short).replace('/', '-')


def html_file(short: str) -> Path:
    return FIXTURES_HOST / f'{short_of(short)}.html'


@lru_cache(maxsize=None)
def roster_hosts(plugin) -> tuple:
    """The host blocks, from the extension roster: every non-`sgs/` block a `named` extension gives rows to (`seedRows`). Sorted."""
    f = Path(plugin) / 'src' / 'blocks' / 'extensions' / 'extension-roster.json'
    if not f.is_file():
        return ()
    found = set()
    for ext in json.loads(f.read_text(encoding='utf-8')).get('extensions', []):
        rule = ext.get('rule') or {}
        if rule.get('mode') == 'named' and rule.get('seedRows'):
            found |= {b for b in rule.get('blocks') or [] if b.startswith(f'{NAMESPACE}/')}
    return tuple(sorted(found))


def standin_block_json(slug: str) -> dict:
    """A host block's block.json as the check needs it: the name and nothing else. The settings SGS adds come from the extension
    roster (`instances.py::extension_attrs`, `rule.mode == named`), so the block declares none of its own."""
    return {'name': slug, 'title': slug, 'attributes': {}, 'supports': {}}


def block_json(plugin, short: str) -> dict:
    """`src/blocks/<short>/block.json` for an sgs block, the stand-in for a host block the roster names."""
    if is_host(short):
        slug = slug_of(short)
        if slug not in roster_hosts(Path(plugin)):
            raise FileNotFoundError(f'{slug} is no host block: the extension roster names {list(roster_hosts(Path(plugin)))}')
        return standin_block_json(slug)
    return json.loads((Path(plugin) / 'src' / 'blocks' / short / 'block.json').read_text(encoding='utf-8'))

def theme_sheets(plugin) -> list:
    """The theme's front-end stylesheets that style WooCommerce's blocks (`assets/css/woocommerce*.css`, `shop-*.css`). A host block's
    settings are often relayed through them: the shop settings print `--sgs-shop-col-gap-setting` and the theme's `woocommerce.css`
    reads it into the list's gap, so the check reads these with the block's own sheets (diff.py::sheet_files)."""
    css = Path(plugin).resolve().parents[1] / 'theme' / 'sgs-theme' / 'assets' / 'css'
    return sorted(f for pat in ('woocommerce*.css', 'shop-*.css') for f in css.glob(pat)) if css.is_dir() else []
