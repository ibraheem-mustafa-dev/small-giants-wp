"""Capture the markup WooCommerce draws for each host block (../host_block.py) from a scratch copy, for the offline record check.

The Cart and Checkout blocks are drawn in the browser by script, and the shop's filter blocks by WooCommerce's PHP; neither
can be rendered by the offline runner, so the check draws a host block from a captured copy of what WooCommerce prints
(`../fixtures/host/<short>.html`, named by the fixture's `hostHtml`). This tool makes those copies:

  python capture_host.py --site local-mediatest-<name> --url http://localhost:<port> [--block woocommerce/cart,...] [--out DIR]

It writes the capture pages (`../fixtures/host/pages.json`: WooCommerce's own block markup with no SGS setting) into the
scratch copy, makes a basket for the Cart and Checkout, opens each page in Chromium at 1440 px and saves the outer HTML of
the block's root. A capture is refreshed after a WooCommerce upgrade; `capture_host.py --check` reads the committed captures and
exits 1 unless each one still holds the root class it was read from, and a basket two lines. Only a scratch copy (`local-mediatest*`) is written.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SETREC = HERE.parent
sys.path.insert(0, str(SETREC))
sys.path.insert(0, str(HERE))

import host_block as H  # noqa: E402
from prove_script_parts import Site, wsl_path  # noqa: E402

PAGES = SETREC / 'fixtures' / 'host' / 'pages.json'
# Every capture: the page it is read from (a key of pages.json `pages`, or `/shop/`, which the `archive-product` template of
# pages.json `templates` draws: the filter blocks take their items from the archive's own query, which a page cannot give them),
# the selector of the block's root once drawn, what to wait for, and whether it needs a basket. The removable chips and the active
# filter draw only while a filter is applied, so those pages carry the query a shopper's click would add. `line` is the class of a
# basket line: the capture holds two, since a setting such as the space between lines paints only where another line follows.
JOBS = {
    'woocommerce/cart': {'page': 'r257-host-cart', 'root': '.wp-block-woocommerce-cart', 'wait': '.wc-block-cart-items', 'basket': True, 'line': 'wc-block-cart-items__row'},
    'woocommerce/checkout': {'page': 'r257-host-checkout', 'root': '.wp-block-woocommerce-checkout', 'wait': '.wc-block-components-checkout-place-order-button', 'basket': True, 'line': 'wc-block-components-order-summary-item'},
    'woocommerce/catalog-sorting': {'page': 'shop', 'root': '.wp-block-woocommerce-catalog-sorting', 'wait': '.wp-block-woocommerce-catalog-sorting select'},
    'woocommerce/product-results-count': {'page': 'shop', 'root': '.wp-block-woocommerce-product-results-count', 'wait': '.wp-block-woocommerce-product-results-count'},
    'woocommerce/product-filters': {'page': 'shop', 'root': '.wp-block-woocommerce-product-filters', 'wait': '.wp-block-woocommerce-product-filters'},
    'woocommerce/product-filter-chips': {'page': 'shop', 'root': '.wp-block-woocommerce-product-filter-chips', 'wait': '.wp-block-woocommerce-product-filter-chips'},
    'woocommerce/product-filter-checkbox-list': {'page': 'shop', 'root': '.wp-block-woocommerce-product-filter-checkbox-list', 'wait': '.wp-block-woocommerce-product-filter-checkbox-list'},
    'woocommerce/product-filter-active': {'page': 'shop', 'root': '.wp-block-woocommerce-product-filter-active', 'wait': '.wp-block-woocommerce-product-filter-active', 'query': '?categories=cookies'},
    'woocommerce/product-filter-removable-chips': {'page': 'shop', 'root': '.wp-block-woocommerce-product-filter-removable-chips', 'wait': '.wp-block-woocommerce-product-filter-removable-chips', 'query': '?categories=cookies'},
    'woocommerce/product-filter-price-slider': {'page': 'shop', 'root': '.wp-block-woocommerce-product-filter-price-slider', 'wait': '.wp-block-woocommerce-product-filter-price-slider'},
    'woocommerce/product-collection': {'page': 'shop', 'root': '.wp-block-woocommerce-product-collection', 'wait': '.wp-block-woocommerce-product-template'},
    'woocommerce/product-template': {'page': 'shop', 'root': '.wp-block-woocommerce-product-template', 'wait': '.wp-block-woocommerce-product-template'},
}


def basket(url: str) -> list:
    """The products a basket can be made from, as [{product, variation?: [{attribute, value}]}], first choice first: every
    simple product, then each variable product with its first variation (the capture tries them until one is accepted)."""
    import urllib.request
    products = json.load(urllib.request.urlopen(f'{url}/wp-json/wc/store/v1/products?per_page=40', timeout=30))
    out = [{'product': p['id']} for p in products if p.get('type') == 'simple']
    if not out:  # wp_product.php hides its product from the catalogue, which the list leaves out: ask for it by SKU
        out = [{'product': p['id']} for p in json.load(urllib.request.urlopen(f'{url}/wp-json/wc/store/v1/products?sku=r257-host', timeout=30))]
    for p in products:
        if p.get('type') == 'variable' and p.get('variations'):
            chosen = {a['name']: a['value'] for a in p['variations'][0]['attributes']}
            # a variation that leaves an attribute on "any" needs a choice for it: the attribute's first term
            for a in p.get('attributes', []):
                if a['name'] not in chosen and a.get('terms'):
                    chosen[a['name']] = a['terms'][0]['slug']
            out.append({'product': p['id'], 'variation': [{'attribute': k, 'value': v} for k, v in chosen.items()]})
    if not out:
        raise SystemExit('the scratch copy holds no product to put in a basket')
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--site')
    ap.add_argument('--url')
    ap.add_argument('--block', help='comma-separated host blocks (default: every one)')
    ap.add_argument('--out', default=str(SETREC / 'fixtures' / 'host'))
    ap.add_argument('--check', action='store_true', help='read the committed captures and exit 1 on a stale one')
    args = ap.parse_args(argv)
    if args.check:
        return check(Path(args.out))
    if not (args.site and args.url):
        ap.error('--site and --url are required')
    site = Site(args.site, args.url)
    wanted = args.block.split(',') if args.block else list(JOBS)
    unknown = [b for b in wanted if b not in JOBS]
    if unknown:
        ap.error(f'no capture job for {unknown}')
    spec = json.loads(PAGES.read_text(encoding='utf-8'))
    with tempfile.TemporaryDirectory(dir=os.environ.get('TEMP')) as tmp:
        ids = site.make_pages(spec['pages'], Path(tmp))
        tf = Path(tmp) / 'templates.json'
        tf.write_text(json.dumps(spec['templates']), encoding='utf-8')
        ids.update(json.loads(site.wp('eval-file', wsl_path(HERE / 'wp_template.php'), wsl_path(tf)).strip().splitlines()[-1]))
        print('pages and templates', ids)
        site.wp('eval-file', wsl_path(HERE / 'wp_product.php'))  # a plain simple product, hidden from the shop, for the basket
        bk = basket(site.url)
        jobs = [{'name': H.short_of(b), 'path': f"/{JOBS[b]['page']}/{JOBS[b].get('query', '')}", 'root': JOBS[b]['root'], 'wait': JOBS[b]['wait'],
                 **({'basket': bk, 'line': '.' + JOBS[b]['line']} if JOBS[b].get('basket') else {})} for b in wanted]
        jf = Path(tmp) / 'jobs.json'
        jf.write_text(json.dumps(jobs), encoding='utf-8')
        env = dict(os.environ)
        env.setdefault('NODE_PATH', str(SETREC.parents[2] / 'node_modules'))
        r = subprocess.run(['node', str(HERE / 'capture_host.cjs'), site.url, args.out, str(jf)], env=env, capture_output=True, text=True, encoding='utf-8')
        print(r.stdout or r.stderr)
        return 0 if r.returncode == 0 and '"ok": false' not in r.stdout else 1


def lines_in(file: Path, name: str) -> int:
    """How many elements of a capture carry the class."""
    return len(re.findall(rf'class="(?:[^"]*\s)?{re.escape(name)}(?:\s[^"]*)?"', file.read_text(encoding='utf-8')))


def check(folder: Path) -> int:
    """Every host block has a capture that holds the class of the root it was read from, and a basket's capture holds two lines."""
    bad = []
    for block in H.roster_hosts(H.PLUGIN):
        f = folder / f'{H.short_of(block)}.html'
        if not f.is_file():
            bad.append(f'{block}: no capture {f.name}')
        elif not lines_in(f, JOBS[block]['root'].lstrip('.')):
            bad.append(f"{block}: {f.name} does not hold its root class {JOBS[block]['root']}")
        elif JOBS[block].get('line') and lines_in(f, JOBS[block]['line']) < 2:
            bad.append(f"{block}: {f.name} holds fewer than two basket lines ({JOBS[block]['line']}), so the space between them cannot be proved")
    print('\n'.join(bad) or f'{len(H.roster_hosts(H.PLUGIN))} captures hold their root classes and basket lines')
    return 1 if bad else 0


if __name__ == '__main__':
    raise SystemExit(main())
