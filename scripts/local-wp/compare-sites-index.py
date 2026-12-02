"""Writes the landing page for the clone-and-draft pairs (scripts/local-wp/compare-sites.sh): every page of every pair as a draft
link and a clone link. The clone's addresses come from its own public page list, the draft's from the client's page map.

usage: python compare-sites-index.py <out.html>
"""
import html
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]

# Each client: its clone's port, its draft's port and entry file, how a draft page is addressed, and the pages to list.
CLIENTS = [
    {
        'name': "Mama's Munches", 'client': 'mamas-munches-redesign', 'clone': 8131, 'draft': 5390, 'kind': 'files',
        'note': 'Each draft page is its own file; links inside a draft move between the draft files.',
        'pages': [('Home', 'Home.dc.html', 'home'), ('Shop', 'Shop.dc.html', 'shop'), ('Gifts', 'Gifts.dc.html', 'gifts'),
                  ('Product', 'Product.dc.html', None), ('Basket', 'Basket.dc.html', 'cart'), ('Checkout', 'Checkout.dc.html', 'checkout'),
                  ('Confirmation', 'Confirmation.dc.html', None), ('Contact', 'Contact.dc.html', 'contact'), ('Help', 'Help.dc.html', 'help'),
                  ('Sign in', 'SignIn.dc.html', 'sign-in'), ('Account', 'Account.dc.html', 'my-account')],
    },
    {
        'name': 'Eye Care Birmingham', 'client': 'eye-care-ward-end', 'clone': 8133, 'draft': 5391, 'kind': 'single',
        'entry': 'Eye Care Birmingham.dc.html',
        'note': 'The draft is one page that changes by itself: open it, then click through its menu. The clone\'s shop also shows the copy\'s own test products ("CR calibration product", "Fixture ..."): ignore those, they are not part of the clone.',
        'pages': [('Home', None, 'home'), ('Shop', None, 'shop'), ('Prescription lenses', None, 'prescription-lenses'), ('About', None, 'about'),
                  ('Help', None, 'help'), ('Contact', None, 'contact'), ('Sign in / account', None, 'my-account'), ('Basket', None, 'cart'), ('Checkout', None, 'checkout')],
        'extra': [('A product page (clone)', '/frames/ray-ban-aviator-classic/')],
    },
    {
        'name': 'Indus Foods', 'client': 'indus-foods', 'clone': 8132, 'draft': 5392, 'kind': 'hash',
        'entry': 'Indus Foods Website v2.dc.html',
        'note': 'The draft is one page; each address ends in the page it opens.',
        'pages': None,
    },
]


def clone_links(port):
    """{slug: path and query} of every page of a clone, from its public page list (all pages, 100 at a time)."""
    out, page, pages = {}, 1, 1
    while page <= pages:
        url = f'http://localhost:{port}/wp-json/wp/v2/pages?per_page=100&page={page}&_fields=slug,link'
        with urllib.request.urlopen(url, timeout=30) as r:
            pages = int(r.headers.get('X-WP-TotalPages') or 1)
            for p in json.load(r):
                u = urllib.parse.urlparse(p['link'])
                out[p['slug']] = u.path + (f'?{u.query}' if u.query else '')
        page += 1
    return out


def page_rows(c, links):
    """[(label, draft path or None, clone path or None)] for one client."""
    if c['pages'] is not None:
        out = []
        for label, draft, slug in c['pages']:
            if 'files' == c['kind']:
                out.append((label, f'/{urllib.parse.quote(draft)}', links.get(slug) if slug else None))
            else:
                out.append((label, None if label != 'Home' else f"/{urllib.parse.quote(c['entry'])}", links.get(slug)))
        return out + [(label, None, path) for label, path in c.get('extra', [])]
    rows = json.loads((REPO / 'sites' / c['client'] / 'build' / 'page-map.json').read_text(encoding='utf-8'))
    out = []
    for r in rows:
        if r.get('route') and r.get('slug') and r.get('template') in ('front-page', 'page', 'home') and r['slug'] in links:
            label = r['slug'].replace('-', ' ').title()
            out.append((label, f"/{urllib.parse.quote(c['entry'])}#/{r['route']}", links[r['slug']]))
    return out


def card(c, links):
    base_d, base_c = f"http://localhost:{c['draft']}", f"http://localhost:{c['clone']}"
    rows = []
    for label, d, cl in page_rows(c, links):
        left = f'<a href="{html.escape(base_d + d)}" target="_blank">Draft</a>' if d else '<span class="none">click through the draft</span>' if 'single' == c['kind'] else '<span class="none">no draft page</span>'
        right = f'<a href="{html.escape(base_c + cl)}" target="_blank">Clone</a>' if cl else '<span class="none">no clone page</span>'
        rows.append(f'<tr><td>{html.escape(label)}</td><td>{left}</td><td>{right}</td></tr>')
    entry = f"/{urllib.parse.quote(c['entry'])}" if c.get('entry') else '/'
    return (f"<section><h2>{html.escape(c['name'])}</h2><p class='note'>{html.escape(c['note'])}</p>"
            f"<p><a class='big' href='{base_d}{entry}' target='_blank'>Open the draft</a> <a class='big' href='{base_c}/' target='_blank'>Open the clone</a></p>"
            f"<table><tr><th>Page</th><th>Draft</th><th>Clone</th></tr>{''.join(rows)}</table></section>")


def main(out):
    cards = []
    for c in CLIENTS:
        try:
            cards.append(card(c, clone_links(c['clone'])))
        except OSError as e:
            cards.append(f"<section><h2>{html.escape(c['name'])}</h2><p class='note'>Its clone did not answer ({html.escape(str(e))}): run compare-sites.sh start again.</p></section>")
    page = ("<!doctype html><meta charset='utf-8'><title>Clone and draft pairs</title><style>"
            "body{font:16px/1.5 system-ui,sans-serif;margin:24px auto;max-width:1100px;padding:0 16px;color:#222}"
            "section{border:1px solid #ccc;border-radius:10px;padding:8px 20px 18px;margin:20px 0}"
            ".note{color:#555}.none{color:#999}a.big{display:inline-block;background:#222;color:#fff;padding:8px 16px;border-radius:8px;text-decoration:none;margin-right:8px}"
            "table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:5px 10px;border-top:1px solid #eee}</style>"
            "<h1>Clone and draft pairs</h1><p>Each pair opens in new tabs: draft on one side, clone on the other. "
            "The clones are copies on this PC: nothing here is a real site, and nothing you press changes a client's site.</p>" + ''.join(cards))
    Path(out).write_text(page, encoding='utf-8')
    print(f'wrote {out}')


if __name__ == '__main__':
    main(sys.argv[1])
