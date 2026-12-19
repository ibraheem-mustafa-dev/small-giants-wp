"""Capture the stylesheets WooCommerce loads for each host block (../setting-record/host_block.py), for the site look.

A host block is drawn from a captured copy of WooCommerce's markup (`../setting-record/fixtures/host/<short>.html`). Its default
look on a page is that markup under WooCommerce's own stylesheets and then the theme's, so the look needs both. This tool
copies the rules that can match the captured markup from a scratch copy's WooCommerce plugin to `host-css/<short>.css`:

  python capture_host_css.py --site local-mediatest-<name> [--block woocommerce/cart,...]
  python capture_host_css.py --check        every host block the roster names has a capture that holds a rule its markup matches

The files a block loads are WooCommerce's own rule (src/Blocks/BlockTypes/AbstractBlock.php::get_block_type_style, and Cart.php
and Checkout.php for the packages sheet): `wc-blocks.css`, the block's own sheet (`<name>.css`, or `woocommerce/<name>-style.css`
for a block whose block.json names its style) and `packages-style.css` for the Cart and Checkout. A rule is kept when every
class one of its selectors needs is on an element of the markup. The scratch copy is only read. Run it with
`../setting-record/browser/capture_host.py` after a WooCommerce upgrade.
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'setting-record'))

import cascade as C  # noqa: E402
import host_block as H  # noqa: E402
import tinycss2  # noqa: E402
from bs4 import BeautifulSoup  # noqa: E402

OUT = HERE / 'host-css'
ASSETS = 'wp-content/plugins/woocommerce/assets/client/blocks'
PACKAGES = ('woocommerce/cart', 'woocommerce/checkout')
GROUPS = ('media', 'container', 'supports', 'layer')


def sheets_of(slug: str) -> list:
    """The stylesheets WooCommerce loads for a block, in load order; a name the plugin does not ship is skipped."""
    name = slug.split('/', 1)[1]
    return ['wc-blocks.css', f'{name}.css', f'woocommerce/{name}-style.css', *(['packages-style.css'] if slug in PACKAGES else [])]


def markup_classes(html: str) -> set:
    return {c for el in BeautifulSoup(html, 'html.parser').find_all(True) for c in (el.get('class') or [])}


def trim(css: str, present: set) -> str:
    """The rules of a stylesheet that can match an element carrying the classes in `present`; keyframes and fonts are left out."""
    def keep(nodes) -> str:
        out = []
        for n in nodes:
            if n.type == 'qualified-rule':
                prelude = tinycss2.serialize(n.prelude).strip()
                if any(C.required_classes(s.strip()) <= present for s in C.split_list(prelude)):
                    out.append(f'{prelude}{{{tinycss2.serialize(n.content).strip()}}}')
            elif n.type == 'at-rule' and n.lower_at_keyword in GROUPS and n.content is not None:
                inner = keep(tinycss2.parse_rule_list(n.content, skip_whitespace=True, skip_comments=True))
                if inner:
                    out.append(f'@{n.lower_at_keyword} {tinycss2.serialize(n.prelude).strip()}{{\n{inner}\n}}')
        return '\n'.join(out)
    return keep(tinycss2.parse_stylesheet(css, skip_whitespace=True, skip_comments=True))


def site_file(site: str, rel: str) -> str | None:
    r = subprocess.run(['wsl', '-d', 'Ubuntu', '--', 'cat', f'/var/www/{site}/{rel}'], capture_output=True)
    return r.stdout.decode('utf-8-sig') if r.returncode == 0 else None


def check() -> int:
    bad = []
    for slug in H.roster_hosts(H.PLUGIN):
        f = OUT / f'{H.short_of(slug)}.css'
        if not f.is_file():
            bad.append(f'{slug}: no capture host-css/{f.name}')
        elif not trim(f.read_text(encoding='utf-8'), markup_classes(H.html_file(slug).read_text(encoding='utf-8'))):
            bad.append(f'{slug}: no rule of host-css/{f.name} matches its captured markup')
    print('\n'.join(bad) or f'{len(H.roster_hosts(H.PLUGIN))} host blocks have WooCommerce\'s stylesheet')
    return 1 if bad else 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--site')
    ap.add_argument('--block', help='comma-separated host blocks (default: every one)')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args(argv)
    if a.check:
        return check()
    if not re.fullmatch(r'local-mediatest[\w-]*', a.site or ''):
        ap.error('--site takes a scratch copy (local-mediatest*)')
    version = re.search(r'^ \* Version: (\S+)', site_file(a.site, 'wp-content/plugins/woocommerce/woocommerce.php') or '', re.M)
    if not version:
        raise SystemExit(f'{a.site} has no WooCommerce plugin file')
    OUT.mkdir(exist_ok=True)
    for slug in a.block.split(',') if a.block else H.roster_hosts(H.PLUGIN):
        present = markup_classes(H.html_file(slug).read_text(encoding='utf-8'))
        parts = []
        for name in sheets_of(slug):
            css = site_file(a.site, f'{ASSETS}/{name}')
            kept = trim(css, present) if css else ''
            if kept:
                parts.append(f'/* {name} */\n{kept}')
        if not parts:
            raise SystemExit(f'{slug}: no WooCommerce sheet could be read from {a.site}, so its capture is left as it was')
        f = OUT / f'{H.short_of(slug)}.css'
        f.write_text(f'/* WooCommerce {version.group(1)} (GPL-3.0-or-later), the rules that can match ../../setting-record/fixtures/host/{H.short_of(slug)}.html; written by capture_host_css.py */\n' + '\n'.join(parts) + '\n', encoding='utf-8', newline='\n')
        print(f'{slug}: {len(parts)} sheets, {f.stat().st_size} bytes')
    return check()


if __name__ == '__main__':
    raise SystemExit(main())
