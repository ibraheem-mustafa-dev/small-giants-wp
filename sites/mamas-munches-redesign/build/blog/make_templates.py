"""Make Mama's blog templates, the sample post and the footer's Blog link from the route's Filled page trees.

The route (Spec 48) Filled the four blog drafts as plain pages on a scratch copy of the shop; this script turns those
trees into WordPress templates by hand-written, repeatable steps (plan .claude/plans/2026-12-14-mamas-blog-addition.md,
Task 5):

- fixed text becomes live post data: SGS blocks bound to the `sgs/post` source (title, excerpt, dates, author, category,
  reading time, links) or the `sgs/archive` source (author name and bio, search words, result count);
- post lists become core's Query Loop (`inherit` on search, author and category) with the Filled card as each post's
  card; the grid's own settings still lay the cards out (`display: contents` on the loop's wrappers);
- pictures in a card or the post header use the post's featured image (`sgs/media` `imageFromPost`), the removed
  attachments 92 and 96 swapped for the live shop's 6015 and 6016;
- the post page's outer `sgs/hero` (a misproposed split hero) becomes a plain container; the blog, search and author
  pages' pink bands (misproposed heroes) become a full-width section holding the drafts' centred 1240px column, with the
  hero's own ground, padding and border;
- the round logo avatars (`sgs/responsive-logo`, whose picture keeps the logo's own proportions) become square `sgs/media`
  circles; the post's ingredient table, FAQ answers, list dots, tape strips and share buttons are repaired where the
  route lowered them wrongly (each step says what it repairs);
- static breadcrumbs become `sgs/breadcrumbs`; the newsletter band is left out (Zainab, 2026-11-23);
- the post page's article body becomes the sample post; the template keeps `core/post-content` in its place.

The footer's Blog link is not a tree: the footer's help column is the WordPress menu `footer-help` (menu-map.json), so
it is one menu item for the Blog page: `wp menu item add-post <footer-help menu id> <Blog page id> --title=Blog
--position=2` (after FAQs).

Run: python make_templates.py --terms terms.json [--out <trees dir>]
`terms.json` maps category slug to term id on the target site (ids differ between the copy and the live shop):
`wp term list category --fields=term_id,slug --format=json`.
"""

import argparse
import copy
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TREES = os.path.join(os.path.dirname(HERE), 'trees')

# The live shop replaced these attachments (Task 3 finding 2).
MEDIA_SWAP = {
    92: {'id': 6015, 'url': 'https://mamasmunches.com/wp-content/uploads/2026/11/logo-round-light.png', 'mime': 'image/png'},
    96: {'id': 6016, 'url': 'https://mamasmunches.com/wp-content/uploads/2026/11/photo-hero-mug-light.jpg', 'mime': 'image/jpeg'},
}
TOPICS = [
    ('breastfeeding', 'Breastfeeding'),
    ('the-first-40-days', 'The first 40 days'),
    ('gifting', 'Gifting'),
    ('ingredients', 'Ingredients'),
    ('behind-the-bake', 'Behind the bake'),
]
DATE = 'j M Y'
HEADER = {'name': 'core/template-part', 'attributes': {'slug': 'header', 'tagName': 'header'}, 'innerBlocks': []}
FOOTER = {'name': 'core/template-part', 'attributes': {'slug': 'footer', 'tagName': 'footer'}, 'innerBlocks': []}


# --- tree helpers -------------------------------------------------------------------------------------------------

def load(name):
    """The Filled page tree with each block's settings as the route finally saved them. Stages after the tree file was
    written (heading levels, motion, button hover lifts) wrote straight to the page, so `filled/<name>.json` (the saved
    page's parse_blocks(), exported from the scratch copy) is laid over the tree, block by block, by route handle."""
    with open(os.path.join(TREES, 'page', name + '.json'), encoding='utf-8') as f:
        tree = json.load(f)
    with open(os.path.join(HERE, 'filled', name + '.json'), encoding='utf-8') as f:
        saved = {}
        stack = list(json.load(f))
        while stack:
            b = stack.pop()
            if not isinstance(b, dict) or not b.get('blockName'):
                continue
            ref = next((c for c in (b.get('attrs') or {}).get('className', '').split() if c.startswith('cr-ref-')), None)
            if ref:
                saved[ref] = (b['blockName'], b['attrs'])
            stack.extend(b.get('innerBlocks') or [])
    for n in (x for top in (tree if isinstance(tree, list) else [tree]) for x in walk(top)):
        ref = next((c for c in refs(n) if c.startswith('cr-ref-')), None)
        if ref in saved:
            if saved[ref][0] != n['name']:
                sys.exit('%s: %s is %s in the tree but %s on the saved page' % (name, ref, n['name'], saved[ref][0]))
            n['attributes'] = copy.deepcopy(saved[ref][1])
    return tree


def refs(node):
    return node.get('attributes', {}).get('className', '').split()


def find(tree, ref):
    """The node carrying the class `ref`, searched depth first."""
    stack = list(tree) if isinstance(tree, list) else [tree]
    while stack:
        n = stack.pop(0)
        if ref in refs(n):
            return n
        stack[0:0] = n.get('innerBlocks', [])
    raise KeyError(ref)


def walk(node):
    yield node
    for c in node.get('innerBlocks', []):
        yield from walk(c)


def block(name, attributes=None, inner=None):
    return {'name': name, 'attributes': attributes or {}, 'innerBlocks': inner or []}


def bind(node, attr, source, key, **args):
    meta = node['attributes'].setdefault('metadata', {})
    meta.setdefault('bindings', {})[attr] = {'source': source, 'args': {'key': key, **args}}
    return node


def post_bind(node, attr, key, **args):
    return bind(node, attr, 'sgs/post', key, **args)


def archive_bind(node, attr, key, **args):
    return bind(node, attr, 'sgs/archive', key, **args)


def custom_css(node, css, note):
    """The route's residual Custom CSS shape: the rule, a stable id and why no setting holds it."""
    a = node['attributes']
    a['sgsCustomCss'] = (a.get('sgsCustomCss', '') + ' ' + css).strip()
    a['sgsCustomCssId'] = hashlib.md5(a['sgsCustomCss'].encode('utf-8')).hexdigest()[:12]
    a['sgsCustomCssNote'] = ((a.get('sgsCustomCssNote', '') + '; ') if a.get('sgsCustomCssNote') else '') + note


def keep_still(btn, hover_ground=None):
    """A link that stays put on hover (Bean, 15 December): no lift of the button style's own, no motion slide, and
    the same ground and shadow as at rest unless `hover_ground` names the ground it turns to."""
    a = btn['attributes']
    root = (a.get('sgsMotion') or {}).get('elements', {}).get('root', {})
    root.pop('hover', None)
    if a.get('sgsMotion') and not root:
        a.pop('sgsMotion')
    a['builtInHoverLift'] = False
    if hover_ground:
        a['colourBackgroundHover'] = hover_ground
    elif 'colourBackground' in a:
        a['colourBackgroundHover'] = a['colourBackground']
    if 'boxShadow' in a:
        a['boxShadowHover'] = a['boxShadow']
    return btn


def swap_media(tree):
    """Point every picture at an attachment the live shop still holds."""
    for root in tree:
        for n in walk(root):
            for key in ('source', 'logoSource'):
                src = n['attributes'].get(key)
                if not isinstance(src, dict):
                    continue
                for tier in src.values():
                    if isinstance(tier, dict) and tier.get('id') in MEDIA_SWAP:
                        tier.update(MEDIA_SWAP[tier['id']])


def plain_container(hero, tag):
    """A misproposed `sgs/hero` wrapper as the plain container the draft's element is (Task 3 finding 1)."""
    return block('sgs/container', {'tagName': tag, 'className': ' '.join(refs(hero)), 'contentWidth': {'desktop': 'full'}}, hero['innerBlocks'])


def band(hero, inner, gap):
    """A pink page band: the drafts' full-width <section> (the hero's ground, padding and bottom border) holding one
    centred column, max 1240px, stacked at the draft's gap."""
    a = hero['attributes']
    column = block('sgs/container', {
        'tagName': 'div', 'layout': 'stack', 'gap': {'desktop': gap}, 'flexWrap': {'desktop': 'nowrap'},
        'maxWidth': {'desktop': '1240px'}, 'contentWidth': {'desktop': 'full'},
    }, inner)
    custom_css(column, '& { width: 100%; margin-inline: auto; }', 'Residual (no setting holds it): width, centring')
    return block('sgs/container', {
        'tagName': 'section', 'className': ' '.join(refs(hero)), 'contentWidth': {'desktop': 'full'},
        'backgroundColour': a.get('backgroundColour', 'mm-pink-band'), 'padding': a['padding'],
        'borderWidth': a.get('borderWidth', {}), 'borderStyle': a.get('borderStyle', {'desktop': 'solid'}),
        'borderColour': {'desktop': 'mm-cocoa'},
    }, [column])


def avatar(logo):
    """A round logo avatar as a square `sgs/media` circle: the logo block's picture keeps the logo's own proportions and
    adds its padding outside the set size, so the route's 56px avatar painted 56x68 (Task 6)."""
    a = logo['attributes']
    size = '%dpx' % a['width']
    pad = a.get('padding', {}).get('desktop', {})
    return block('sgs/media', {
        'className': ' '.join(refs(logo)),
        'source': {'desktop': dict(kind='image', width=727, height=692, **MEDIA_SWAP[92])},
        'decorative': True,
        'shape': {'desktop': 'circle'},
        'width': {'desktop': size},
        'ratio': {'desktop': '1 / 1'},
        'fit': {'desktop': 'contain'},
        'padding': pad,
        'background': a.get('backgroundColour', 'mm-paper'),
        'borderWidth': a.get('borderWidth', {}),
        'borderStyle': 'solid',
        'borderColour': 'mm-cocoa',
    })


def round_avatars(tree):
    """Every round logo avatar (a fixed-width bordered `sgs/responsive-logo`) as an `sgs/media` circle."""
    for root in tree if isinstance(tree, list) else [tree]:
        for n in walk(root):
            n['innerBlocks'] = [avatar(c) if c['name'] == 'sgs/responsive-logo' and c['attributes'].get('width') and c['attributes'].get('borderWidth') else c
                                for c in n['innerBlocks']]


# --- shared parts -------------------------------------------------------------------------------------------------

def breadcrumbs(cls, **extra):
    """The drafts' trail: 14px bold cocoa links with the shop's underline, `›` between crumbs."""
    attrs = {
        'className': cls,
        'separator': '›',
        'itemGap': '8px',
        'fontSize': {'desktop': 14},
        'fontWeight': '700',
        'lineHeight': {'desktop': 1.214},
        'linkColour': 'mm-cocoa',
        'currentColour': 'mm-cocoa',
        'separatorColour': 'mm-cocoa',
        'linkUnderline': 'always',
        'linkUnderlineColour': '#3A2A2259',  # the drafts' --mm-underline (cocoa at 35%); the shop's palette has no such token
        'linkUnderlineColourHover': 'mm-pink',
        'linkUnderlineThickness': '2px',
        'linkUnderlineOffset': '3px',
    }
    attrs.update(extra)
    return block('sgs/breadcrumbs', attrs)


def topic_chips(picker, current):
    """The topic pills: All posts, then one link per blog category that holds published posts, listed live by core's
    Terms Query (Bean, 16 December), so a category Zainab adds appears by itself and an empty one never shows. Each pill
    is an sgs/button bound to its category (`sgs/term` name, `current-term` link); the pill for the topic being shown is
    marked aria-current and painted as the draft's current pill. The row wraps like the shop's and help page's filters."""
    a = picker['attributes']
    base = {
        'fontSize': {'desktop': a.get('pillFontSize', {}).get('desktop', 15)},
        'fontWeight': a.get('pillFontWeight', '700'),
        'lineHeight': {'desktop': 1.2},
        'textTransform': 'none',
        'letterSpacing': {'desktop': 0},
        'colourText': 'mm-cocoa',
        'colourTextHover': 'mm-cocoa',
        'colourBackground': 'mm-paper',
        'colourBackgroundHover': 'mm-paper',
        'borderWidth': {'top': '2px', 'right': '2px', 'bottom': '2px', 'left': '2px'},
        'borderStyle': {'desktop': 'solid'},
        'borderColour': {'desktop': 'mm-cocoa'},
        'borderRadius': {'desktop': {'topLeft': '999px', 'topRight': '999px', 'bottomRight': '999px', 'bottomLeft': '999px'}},
        'padding': {'desktop': {'top': '0px', 'right': '16px', 'bottom': '0px', 'left': '16px'}},
        'minHeight': {'desktop': '44px'},
    }
    all_posts = dict(copy.deepcopy(base), label='All posts', url='/blog/')
    if current == 'all':
        all_posts.update(colourBackground='mm-yellow', colourBackgroundHover='mm-yellow', boxShadow='rgb(58, 42, 34) 3px 3px 0px 0px')
    topic = block('sgs/button', dict(copy.deepcopy(base), label='Topic', url='/blog/', linkSource='current-term'))
    bind(topic, 'label', 'sgs/term', 'name')
    terms = block('core/terms-query', {
        'termQuery': {'perPage': 0, 'taxonomy': 'category', 'order': 'asc', 'orderBy': 'name', 'include': [],
                      'hideEmpty': True, 'showNested': False, 'inherit': False},
        'tagName': 'div',
    }, [block('core/term-template', {}, [topic])])
    row = block('sgs/container', {
        'tagName': 'nav',
        'ariaLabel': 'Blog topics',
        'className': ' '.join(refs(picker)),
        'layout': 'flex',
        'flexDirection': 'row',
        'flexWrap': {'desktop': 'wrap', 'tablet': 'wrap', 'mobile': 'wrap'},
        'alignItems': {'desktop': 'center'},
        'gap': {'desktop': '8px', 'mobile': '8px'},
        'margin': a.get('margin', {}),
        'padding': a.get('padding', {}),
    }, [block('sgs/button', all_posts), terms])
    custom_css(row, '& { margin-top: 4px; } '
               '& .wp-block-terms-query, & .wp-block-term-template, & .wp-block-term { display: contents; } '
               '& .wp-block-term-template { margin: 0; padding: 0; list-style: none; } '
               '& .sgs-button { white-space: nowrap; } '
               '& .sgs-button[aria-current="page"] { background-color: var(--wp--preset--color--mm-yellow); '
               'box-shadow: 3px 3px 0 0 var(--wp--preset--color--mm-cocoa); }',
               'Residual (core Terms Query wrappers; no setting holds it): the live topic list sits in the pill row, a pill keeps its words on one line, and the current topic\'s pill is yellow')
    return row


def search_box(field, button, cls):
    """A working search for posts: core's search form, drawn like the drafts' field and button."""
    placeholder = field['attributes'].get('placeholder') or 'Search posts, e.g. fenugreek'
    form = block('core/search', {
        'label': 'Search the blog',
        'showLabel': False,
        'placeholder': placeholder,
        'buttonText': button['attributes'].get('label', 'Search'),
        'buttonPosition': 'button-outside',
        'buttonUseIcon': False,
        'query': {'post_type': 'post'},
    })
    wrap = block('sgs/container', {'tagName': 'div', 'className': cls, 'maxWidth': {'desktop': '640px'}, 'contentWidth': {'desktop': 'full'}}, [form])
    icon = ("url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%233A2A22' "
            "stroke-width='2.2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-4-4'/%3E%3C/svg%3E\")")
    custom_css(wrap, (
        '& { width: 100%; margin: 8px 0 0; } & .wp-block-search { margin: 0; } '
        '& .wp-block-search__inside-wrapper { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; border: 0; padding: 0; } '
        '& .wp-block-search__input { height: 62px; min-height: 62px; padding: 0 20px 0 52px; border: 2px solid var(--wp--preset--color--mm-cocoa); '
        'border-radius: 999px; background: var(--wp--preset--color--mm-paper) ' + icon + ' no-repeat 20px center / 20px 20px; '
        'color: var(--wp--preset--color--mm-cocoa); font-size: 17px; box-shadow: 4px 4px 0 0 var(--wp--preset--color--mm-cocoa); } '
        '& .wp-block-search__button { height: 62px; min-height: 62px; margin: 0; padding: 0 24px; border: 2px solid var(--wp--preset--color--mm-cocoa); '
        'border-radius: 999px; background: var(--wp--preset--color--mm-yellow); color: var(--wp--preset--color--mm-cocoa); '
        'font-size: 17px; font-weight: 700; box-shadow: 4px 4px 0 0 var(--wp--preset--color--mm-cocoa); cursor: pointer; '
        'transition: transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease; } '
        '& .wp-block-search__button:hover, & .wp-block-search__button:focus-visible { transform: translate(-3px, -3px); '
        'background: var(--wp--preset--color--mm-pink-soft); box-shadow: 7px 7px 0 0 var(--wp--preset--color--mm-cocoa); } '
        '@media (prefers-reduced-motion: reduce) { & .wp-block-search__button { transition: none; } '
        '& .wp-block-search__button:hover, & .wp-block-search__button:focus-visible { transform: none; } }'
    ), 'Residual (core search form has no SGS settings): field and button look, and the button\'s hover (the drafts\' lift onto pink)')
    return wrap


def pagination():
    return block('core/query-pagination', {'paginationArrow': 'arrow', 'layout': {'type': 'flex', 'justifyContent': 'center'}}, [
        block('core/query-pagination-previous', {'label': 'Newer posts'}),
        block('core/query-pagination-numbers'),
        block('core/query-pagination-next', {'label': 'Older posts'}),
    ])


PAGINATION_CSS = (
    '& .wp-block-query-pagination { grid-column: 1 / -1; gap: 8px; margin-top: 12px; } '
    '& .wp-block-query-pagination .page-numbers, & .wp-block-query-pagination-previous, & .wp-block-query-pagination-next { '
    'display: inline-flex; align-items: center; min-height: 44px; min-width: 44px; justify-content: center; padding: 0 14px; '
    'border: 2px solid var(--wp--preset--color--mm-cocoa); border-radius: 999px; background: var(--wp--preset--color--mm-paper); '
    'color: var(--wp--preset--color--mm-cocoa); font-size: 14px; font-weight: 700; text-decoration: none; } '
    '& .wp-block-query-pagination .page-numbers.current { background: var(--wp--preset--color--mm-yellow); '
    'box-shadow: 3px 3px 0 0 var(--wp--preset--color--mm-cocoa); }'
)
GRID_CSS = '& .wp-block-query, & .wp-block-post-template, & .wp-block-post-template > li { display: contents; }'


def card(article, excerpt=True, level='h3'):
    """One Filled card made the card of whichever post the loop gives it; its title prints at the draft's level."""
    c = copy.deepcopy(article)
    for n in walk(c):
        a = n['attributes']
        if 'sgsBlockLink' in a:
            a.pop('sgsBlockLink')
            a['sgsBlockLinkSource'] = 'current-post'
        if n['name'] == 'sgs/media':
            a['imageFromPost'] = True
    texts = [n for n in walk(c) if n['name'] in ('sgs/text', 'sgs/label', 'sgs/heading', 'sgs/button')]
    for n in texts:
        a = n['attributes']
        t = a.get('text', a.get('content', a.get('label', '')))
        if n['name'] == 'sgs/heading':
            post_bind(n, 'content', 'title')
            a['level'] = level
        elif n['name'] == 'sgs/label' and t != 'Newest post':
            post_bind(n, 'text', 'category')
        elif n['name'] == 'sgs/button' and t.endswith('min read'):
            post_bind(n, 'label', 'readingTime', format='%s min read')
        elif n['name'] == 'sgs/button' and t == 'Read the post':
            a.pop('url', None)
            a['linkSource'] = 'current-post'
        elif n['name'] == 'sgs/text' and t.startswith('By '):
            post_bind(n, 'text', 'line', format='By {author} · {date} · {readingTime} min read', dateFormat=DATE)
        elif n['name'] == 'sgs/text' and t[:2].strip().isdigit():
            post_bind(n, 'text', 'date', dateFormat=DATE)
        elif n['name'] == 'sgs/text':
            post_bind(n, 'text', 'excerpt')
    if not excerpt:
        drop = [n for n in texts if n['name'] == 'sgs/text' and n['attributes'].get('metadata', {}).get('bindings', {}).get('text', {}).get('args', {}).get('key') == 'excerpt']
        for parent in walk(c):
            parent['innerBlocks'] = [x for x in parent['innerBlocks'] if x not in drop]
    return c


def query(qid, the_card, inherit, per_page=None, offset=0, extra=None, no_results=None, paged=True):
    q = {'perPage': per_page, 'pages': 0, 'offset': offset, 'postType': 'post', 'order': 'desc', 'orderBy': 'date',
         'author': '', 'search': '', 'exclude': [], 'sticky': '', 'inherit': inherit}
    q.update(extra or {})
    inner = [block('core/post-template', {}, [the_card])]
    if no_results:
        inner.append(block('core/query-no-results', {}, no_results))
    if paged:
        inner.append(pagination())
    return block('core/query', {'queryId': qid, 'query': q}, inner)


def as_loop_grid(grid, queries):
    """The Filled grid keeps its layout settings; its cards become the loops' cards."""
    grid['innerBlocks'] = queries
    custom_css(grid, GRID_CSS + ' ' + PAGINATION_CSS, 'Residual (core Query Loop wrappers): the grid lays out the loop cards; pagination look')
    return grid


def template(main):
    # The route's Filled trees carry no heading level (every heading prints h2); the page's title is its h1, as in the drafts.
    next(n for n in walk(main) if n['name'] == 'sgs/heading')['attributes']['level'] = 'h1'
    return [HEADER, main, FOOTER]


# --- the five templates -------------------------------------------------------------------------------------------

def blog_hero(tree, current):
    """The blog page's pink band: breadcrumbs, words, a working search and the topic links."""
    hero = find(tree, 'cr-ref-blog-1')
    inner = find(tree, 'cr-ref-blog-2')
    nav = find(tree, 'cr-ref-blog-3')
    form = find(tree, 'cr-ref-blog-11')
    picker = find(tree, 'cr-ref-blog-14')
    out = []
    for n in inner['innerBlocks']:
        if n is nav:
            out.append(breadcrumbs('cr-ref-blog-3', showCurrentCrumb=True, currentCrumbLabel='Blog'))
        elif n is form:
            out.append(search_box(find(tree, 'cr-ref-blog-12'), find(tree, 'cr-ref-blog-13'), 'cr-ref-blog-11'))
        elif n is picker:
            out.append(topic_chips(picker, current))
        else:
            out.append(n)
    return band(hero, out, '14px')


def start_here(tree, terms):
    """Start here: each column lists the newest posts of its topics, with a link to all of them."""
    sec = find(tree, 'cr-ref-blog-104')
    columns = {
        'cr-ref-blog-109': (['breastfeeding', 'ingredients'], 'breastfeeding'),
        'cr-ref-blog-121': (['gifting', 'behind-the-bake'], 'gifting'),
        'cr-ref-blog-133': (['the-first-40-days'], 'the-first-40-days'),
    }
    qid = 20
    for ref, (slugs, see_all) in columns.items():
        col = find(sec, ref)
        for h in walk(col):
            if h['name'] == 'sgs/heading':
                h['attributes']['level'] = 'h3'
        links = next(n for n in col['innerBlocks'] if n['name'] == 'sgs/container')
        row = copy.deepcopy(links['innerBlocks'][0])
        btn = next(n for n in walk(row) if n['name'] == 'sgs/button')
        btn['attributes'].pop('url', None)
        btn['attributes']['linkSource'] = 'current-post'
        post_bind(btn, 'label', 'title')
        keep_still(btn)  # the card lifts; its links only underline (the draft slid them 4px)
        qid += 1
        loop = query(qid, row, False, per_page=3, extra={'taxQuery': {'category': [terms[s] for s in slugs]}},
                     no_results=[block('sgs/text', {'text': 'New posts on this are coming soon.', 'textColour': 'mm-body', 'fontSize': {'desktop': 15},
                                                  'padding': {'desktop': {'top': '12px', 'bottom': '12px'}}})], paged=False)
        links['innerBlocks'] = [loop]
        custom_css(links, GRID_CSS, 'Residual (core Query Loop wrappers): the list lays out the loop rows')
        see = [n for n in col['innerBlocks'] if n['name'] == 'sgs/button'][-1]
        see['attributes']['url'] = '/blog/category/%s/' % see_all
        see['attributes']['label'] = 'See all posts'
        keep_still(see)
        # Sits at the card's foot, so the three cards' links line up whatever their lists hold.
        see['attributes'].setdefault('margin', {}).setdefault('desktop', {})['top'] = 'auto'
    return sec


def make_home(terms, topic=None):
    tree = load('blog')
    swap_media(tree)
    main = tree[0]
    band = blog_hero(tree, topic or 'all')
    if topic is not None:
        crumbs = next(n for n in walk(band) if n['name'] == 'sgs/breadcrumbs')
        crumbs['attributes'].pop('currentCrumbLabel')
        crumbs['attributes'].update(middleCrumbLabel='Blog', middleCrumbUrl='/blog/')
    latest = find(tree, 'cr-ref-blog-15')
    grid = find(tree, 'cr-ref-blog-19')
    cards = grid['innerBlocks']
    heading = find(tree, 'cr-ref-blog-18')
    if topic is None:
        featured = query(1, card(cards[0]), False, per_page=1, paged=False)
        rest = query(2, card(cards[1]), False, per_page=6, offset=1,
                     no_results=[])
        as_loop_grid(grid, [featured, rest])
    else:
        archive_bind(heading, 'content', 'title', format='Latest in %s')
        as_loop_grid(grid, [query(3, card(cards[1]), True, no_results=[block('sgs/text', {'text': 'No posts in this topic yet.', 'textColour': 'mm-body'})])])
    # The Filled page's static pagination is replaced by the loop's own.
    holder = find(tree, 'cr-ref-blog-16')
    holder['innerBlocks'] = [n for n in holder['innerBlocks'] if 'cr-ref-blog-99' not in refs(n)]
    round_avatars(latest)
    sections = [band, latest, start_here(tree, terms)]  # the newsletter band (cr-ref-blog-145) is left out
    main['innerBlocks'] = sections
    return template(main)


def make_search(terms):
    tree = load('blog-search')
    swap_media(tree)
    main = tree[0]
    hero = find(tree, 'cr-ref-blog-search-1')
    crumbs = find(tree, 'cr-ref-blog-search-2')
    heading = find(tree, 'cr-ref-blog-search-9')
    count = find(tree, 'cr-ref-blog-search-10')
    form = find(tree, 'cr-ref-blog-search-11')
    archive_bind(heading, 'content', 'search', format='Results for “%s”')
    heading['attributes']['content'] = 'Search results'
    archive_bind(count, 'text', 'count', format='%s posts found', formatOne='%s post found')
    count['attributes']['text'] = ''
    the_band = band(hero, [
        breadcrumbs('cr-ref-blog-search-2', showCurrentCrumb=True, middleCrumbLabel='Blog', middleCrumbUrl='/blog/', currentCrumbLabel='Search'),
        heading,
        count,
        search_box(find(tree, 'cr-ref-blog-search-12'), find(tree, 'cr-ref-blog-search-13'), 'cr-ref-blog-search-11'),
    ], '14px')
    del crumbs
    grid = find(tree, 'cr-ref-blog-search-16')
    first = grid['innerBlocks'][0]
    # No results: the draft's dashed box (a word to try, topic links, ask Zainab) and the latest posts.
    empty_box = block('sgs/container', {
        'tagName': 'div', 'layout': 'stack', 'gap': {'desktop': 'var(--wp--preset--spacing--40)'},
        'borderWidth': {'top': '2px', 'right': '2px', 'bottom': '2px', 'left': '2px'}, 'borderStyle': {'desktop': 'dashed'},
        'borderColour': {'desktop': 'mm-cocoa'},
        'borderRadius': {'desktop': {'topLeft': '24px', 'topRight': '24px', 'bottomRight': '24px', 'bottomLeft': '24px'}},
        'padding': {'desktop': {'top': '36px', 'right': '36px', 'bottom': '36px', 'left': '36px'}, 'mobile': {'top': '24px', 'right': '20px', 'bottom': '24px', 'left': '20px'}},
        'maxWidth': {'desktop': '760px'},
    }, [
        block('sgs/heading', {'content': 'No posts about that yet', 'level': 'h2', 'fontFamily': 'heading', 'fontWeight': '400', 'margin': {'desktop': {'top': '0px', 'bottom': '0px'}}}),
        block('sgs/text', {'text': 'Try a shorter word, or browse by topic. Still stuck? <a href="/contact/"><strong>Ask Zainab</strong></a> and she might write about it.',
                           'textColour': 'mm-body', 'fontSize': {'desktop': 17}, 'lineHeight': {'desktop': 1.6}, 'lineHeightUnit': ''}),
        topic_chips(find(load('blog'), 'cr-ref-blog-14'), None),
    ])
    latest_grid = copy.deepcopy(grid)
    latest_grid['attributes']['className'] = 'cr-ref-blog-search-16 sgs-search-latest'
    as_loop_grid(latest_grid, [query(5, card(first, excerpt=False), False, per_page=3, paged=False)])
    no_results = [block('sgs/container', {'tagName': 'div', 'layout': 'stack', 'gap': {'desktop': '40px'}}, [
        empty_box,
        block('sgs/heading', {'content': 'Latest posts', 'level': 'h2', 'fontFamily': 'heading', 'fontWeight': '400', 'margin': {'desktop': {'top': '0px', 'bottom': '0px'}}}),
        latest_grid,
    ])]
    results = query(4, card(first, level='h2'), True, no_results=no_results)
    as_loop_grid(grid, [results])
    custom_css(grid, '& .wp-block-query-no-results { grid-column: 1 / -1; }', 'Residual (core Query Loop wrappers): the empty state spans the grid')
    main['innerBlocks'] = [the_band] + [n for n in main['innerBlocks'][1:]]
    round_avatars(main)
    return template(main)


def make_author(terms):
    tree = load('blog-author')
    swap_media(tree)
    main = tree[0]
    hero = find(tree, 'cr-ref-blog-author-1')
    # The label over the name takes the other blog pages' script look (Bean, 15 December); the draft's was 13px capitals.
    label = find(tree, 'cr-ref-blog-author-9')['attributes']
    label.update(text='meet the author ✦', fontFamily='caveat', fontSize={'desktop': 30}, fontWeight='400', lineHeight=1,
                 letterSpacing=0, textTransform='none')
    archive_bind(find(tree, 'cr-ref-blog-author-10'), 'content', 'author')
    archive_bind(find(tree, 'cr-ref-blog-author-11'), 'text', 'authorJobTitle')
    archive_bind(find(tree, 'cr-ref-blog-author-12'), 'text', 'authorDescription')
    words = [n for n in hero['innerBlocks'] if 'cr-ref-blog-author-2' not in refs(n)]
    for n in words:
        n['attributes']['margin'] = {'desktop': {'top': '0px', 'bottom': '0px'}}  # the stack's 10px gap spaces them, as in the draft
    # The draft's portrait: the hero's split picture (a 168/140/112px circle with a 5px shadow) beside the words.
    h = hero['attributes']
    portrait = block('sgs/media', {
        'source': {'desktop': dict(kind='image', width=727, height=692, **MEDIA_SWAP[92])},
        'decorative': True,
        'shape': {'desktop': 'circle'},
        'width': h['splitWidth'],
        'ratio': {'desktop': '1 / 1'},
        'fit': {'desktop': 'contain'},
        'padding': {'top': '8px', 'right': '8px', 'bottom': '8px', 'left': '8px'},
        'background': h.get('splitBackground', 'mm-paper'),
        'borderWidth': h['splitBorderWidth'],
        'borderStyle': 'solid',
        'borderColour': 'mm-cocoa',
        'boxShadow': h.get('splitBoxShadow', ''),
    })
    text = block('sgs/container', {'tagName': 'div', 'layout': 'stack', 'gap': {'desktop': '10px'}, 'flexWrap': {'desktop': 'nowrap'},
                                   'maxWidth': {'desktop': '640px'}, 'margin': {'desktop': {'left': '0px', 'right': '0px'}}}, words)
    row = block('sgs/container', {
        'tagName': 'div', 'layout': 'grid',
        'gridTemplateColumns': {'desktop': '168px minmax(0, 640px)', 'tablet': '140px minmax(0, 640px)', 'mobile': 'minmax(0, 1fr)'},
        'gap': {'desktop': '36px', 'tablet': '28px', 'mobile': '18px'},
        'alignItems': {'desktop': 'center', 'tablet': 'center', 'mobile': 'start'},
        'contentWidth': {'desktop': 'full'},
    }, [portrait, text])
    the_band = band(hero, [breadcrumbs('cr-ref-blog-author-2', showCurrentCrumb=True, middleCrumbLabel='Blog', middleCrumbUrl='/blog/'), row], '18px')
    archive_bind(find(tree, 'cr-ref-blog-author-16'), 'content', 'author', format='Posts by %s')
    count = find(tree, 'cr-ref-blog-author-17')
    archive_bind(count, 'text', 'count', format='%s posts', formatOne='%s post')
    grid = find(tree, 'cr-ref-blog-author-18')
    first = grid['innerBlocks'][0]
    as_loop_grid(grid, [query(6, card(first), True)])
    holder = find(tree, 'cr-ref-blog-author-14')
    holder['innerBlocks'] = [n for n in holder['innerBlocks'] if 'cr-ref-blog-author-85' not in refs(n)]
    main['innerBlocks'] = [the_band] + main['innerBlocks'][1:]
    round_avatars(main)
    return template(main)


TOC_ANCHORS = {
    'What is a lactation cookie?': 'what-is',
    'What goes into a Zookie?': 'whats-in',
    'Do lactation cookies increase milk supply?': 'supply',
    'Who shouldn’t eat lactation cookies?': 'who',
    'When do mums usually eat them?': 'when',
    'Can I send them to a new mum as a gift?': 'gift',
    'Quick questions': 'faqs',
    'Sources and further reading': 'sources',
}


FAQ_ANSWERS = {
    'cr-ref-blog-post-124': 'Yes. Build your box with a base, your chips and up to three of Zainab’s 11 flavours, and we split the box evenly between them.',
    'cr-ref-blog-post-126': 'Zainab bakes every order when it comes in, then posts it with Royal Mail Tracked. Most orders are with you in 3–5 days.',
    'cr-ref-blog-post-128': 'Yes, anywhere in the UK. Delivery is free on orders over £35.',
}
TABLE_ROWS = ['cr-ref-blog-post-%d' % n for n in (52, 56, 60, 64, 68, 72)]


def repair_body(tree):
    """Put back what the route lowered wrongly in the post body (Task 6, each checked against the draft):
    - FAQ: each item's question was also rebuilt as an option picker, and items 2 to 4 lost their answers;
    - the ingredient table: its rows and cells became stacked boxes, so it read as one column; each row is now a
      three-column grid in the draft's proportions, and the table scrolls sideways under 560px as the draft does;
    - the list dots and tape strips are layers centred on their box, so the dots floated mid-row and the tapes lost
      their tilt;
    - the pull quote's words print in the heading font, as the draft's do."""
    for ref, answer in FAQ_ANSWERS.items():
        item = find(tree, ref)
        first = find(tree, 'cr-ref-blog-post-123')['attributes']
        a = {k: v for k, v in first.items() if k not in ('className', 'anchor', 'text')}
        item['innerBlocks'] = [block('sgs/text', dict(a, text=answer, anchor='faq-a-%s' % ref.rsplit('-', 1)[1]))]
    item = find(tree, 'cr-ref-blog-post-121')
    item['innerBlocks'] = [n for n in item['innerBlocks'] if n['name'] != 'sgs/option-picker']
    # The route's rule drew a second ring on the plus icon itself, inside the accordion's own ring setting.
    faq = find(tree, 'cr-ref-blog-post-120')['attributes']
    faq['sgsCustomCss'] = faq['sgsCustomCss'].split(' & .sgs-container > .sgs-accordion-item__header > .sgs-accordion-item__icons > .sgs-accordion-item__icon-open')[0]
    faq['sgsCustomCssId'] = hashlib.md5(faq['sgsCustomCss'].encode('utf-8')).hexdigest()[:12]
    faq['sgsCustomCssNote'] = 'Residual (no setting holds it): justify-content, width, padding-right, padding-left, min-height, flex-grow, flex-basis'
    # The toggle icon is the shop's other accordions' (home and help pages): a plus that turns 45 degrees into a cross.
    every = lambda v: {'desktop': v, 'tablet': v, 'mobile': v}  # noqa: E731
    faq.update(openIcon='plus', closeIcon='plus', iconRotation=45, iconSize=every(18), iconCircleSize=every(36),
               iconCircleBorderColour='mm-cocoa')

    # The Taster Trio strip lifts as one card; its button no longer moves on its own and turns white on hover.
    keep_still(find(tree, 'cr-ref-blog-post-83'), hover_ground='mm-white')

    # Sources: the draft's numbered list, each link and its site on one line; the route stacked them.
    sources = find(tree, 'cr-ref-blog-post-132')
    sources['attributes']['gap'] = {'desktop': '8px'}
    custom_css(sources, '& > .sgs-container__inner { counter-reset: sgs-src; } '
               '& > .sgs-container__inner > * { counter-increment: sgs-src; position: relative; } '
               '& > .sgs-container__inner > *::before { content: counter(sgs-src) \".\"; position: absolute; right: 100%; padding-right: 6px; } '
               '& > .sgs-container__inner > * > .sgs-container__inner > * { display: inline; }',
               'Residual (no setting holds it): the list numbers; link and site run on as one line of text')
    for row in sources['innerBlocks']:
        for n in row['innerBlocks']:
            if n['name'] == 'sgs/text':
                n['attributes']['textColour'] = 'mm-muted'
            if n['name'] == 'sgs/button':
                keep_still(n)  # a link in running text: it changes colour, it does not lift

    # The table: three columns where it has room; on a phone two, the ingredient beside its reason with the allergen note
    # under the reason, so nothing scrolls sideways or runs off the screen (Bean, 16 December; the draft scrolled it).
    table = find(tree, 'cr-ref-blog-post-50')
    cell = '& > .sgs-container__inner > .sgs-container > .sgs-container__inner > *'
    body = '& > .sgs-container__inner > .sgs-container:not(.cr-ref-blog-post-52) > .sgs-container__inner > *'
    custom_css(table, '@media (max-width: 767.98px) { ' + cell + ' { padding-left: 12px; padding-right: 12px; } '
               + cell + ':nth-child(3) { grid-column: 2; padding-top: 0; font-size: 15px; color: var(--wp--preset--color--mm-muted); } '
               + cell + ':nth-child(3)::before { content: "Allergens: "; font-weight: 700; } '
               '& .cr-ref-blog-post-52 > .sgs-container__inner > :nth-child(3) { display: none; } '
               + body + ':nth-child(1) { grid-row: span 2; } ' + body + ':nth-child(2) { border-bottom: 0; } }',
               'Residual (no setting holds it): on a phone the allergen note sits under the reason, labelled')
    cols = 'minmax(0, 143fr) minmax(0, 357fr) minmax(0, 216fr)'
    phone = 'minmax(0, 7fr) minmax(0, 13fr)'
    for i, ref in enumerate(TABLE_ROWS):
        row = find(tree, ref)
        row['attributes'].update(layout='grid', gridTemplateColumns={'desktop': cols, 'tablet': cols, 'mobile': phone},
                                 gap={'desktop': '0px', 'tablet': '0px', 'mobile': '0px'})
        if i and i % 2 == 0:
            row['attributes'].update(backgroundColour='mm-cream', backgroundColourHover='mm-cream')
        for cell in row['innerBlocks']:
            if i == 0:
                cell['attributes']['textTransform'] = 'uppercase'

    for n in (find(tree, 'cr-ref-blog-post-%d' % d) for d in (96, 99, 102, 105)):
        custom_css(n, '& { position: relative; inset: auto; transform: none; }', 'Residual (no setting holds it): the dot sits in the row')
    find(tree, 'cr-ref-blog-post-23')['attributes']['rotation'] = {'desktop': -4}
    find(tree, 'cr-ref-blog-post-115')['attributes']['rotation'] = {'desktop': 3}
    find(tree, 'cr-ref-blog-post-110')['attributes']['fontFamily'] = 'heading'


def inline_toc():
    """The phone and tablet contents box: a closed toggle titled In this post that opens the numbered list of the
    post's sections, drawn as the draft's (2px cocoa outline, 20px corners, paper ground). Its toggle icon is the shop's
    accordion icon (Bean, 16 December): a 36px ring with an 18px plus that turns 45 degrees into a cross with the same
    spring. The items read like the sidebar's: medium weight, and the section being read turns bold. The sidebar carries
    the list on desktop, so this one hides there."""
    toc = block('sgs/table-of-contents', {
        'className': 'sgs-blog-toc-inline',
        'sgsHideOnDesktop': True,
        'headingLevels': [2],
        'title': 'In this post',
        'collapsible': True,
        'defaultCollapsed': True,
        'tocStyle': 'card',
        'listStyle': 'numbered',
        'scrollSpy': True,
        'smoothScroll': True,
        'scrollOffset': 120,
        'borderWidth': {'top': '2px', 'right': '2px', 'bottom': '2px', 'left': '2px'},
        'borderStyle': 'solid',
        'borderColour': 'mm-cocoa',
        'borderRadius': {'desktop': {'topLeft': '20px', 'topRight': '20px', 'bottomRight': '20px', 'bottomLeft': '20px'}},
        'titleColour': 'mm-cocoa',
        'linkColour': 'mm-cocoa',
        'activeLinkColour': 'mm-cocoa',
        'titleFontFamily': 'heading',
        'titleFontSize': {'desktop': 19},
        'titleFontWeight': '400',
        'titleLineHeight': {'desktop': 1.421},
        'titleLineHeightUnit': '',
        'fontSize': {'desktop': 16},
        'fontWeight': '500',
        'lineHeight': {'desktop': 1.5},
        'lineHeightUnit': '',
        'padding': {'desktop': {'top': '0px', 'right': '0px', 'bottom': '0px', 'left': '0px'}},
        'margin': {'desktop': {'top': '0px', 'bottom': '28px'}},
    })
    custom_css(toc, (
        '& { background: var(--wp--preset--color--mm-paper); } '
        '& details > summary.sgs-toc__title { min-height: 56px; margin: 0; padding: 12px 18px; gap: 12px; } '
        # The plus is two 12 x 1.5px bars (lucide's 14/24 line plus its round caps, at 18px) centred in the ring.
        '& details > summary.sgs-toc__title::after { content: ""; flex: none; box-sizing: border-box; width: 36px; height: 36px; '
        'margin: 0; border: 2px solid var(--wp--preset--color--mm-cocoa); border-radius: 50%; transform: none; '
        'background: linear-gradient(var(--wp--preset--color--mm-cocoa), var(--wp--preset--color--mm-cocoa)) center / 12px 1.5px no-repeat, '
        'linear-gradient(var(--wp--preset--color--mm-cocoa), var(--wp--preset--color--mm-cocoa)) center / 1.5px 12px no-repeat, '
        'var(--wp--preset--color--mm-paper); rotate: 0deg; transition: rotate 0.3s cubic-bezier(0.3, 1.6, 0.5, 1); } '
        '& details[open] > summary.sgs-toc__title::after { rotate: 45deg; } '
        '& .sgs-toc__list { display: grid; gap: 10px; margin: 0; padding: 0 18px 16px 40px; } '
        '& .sgs-toc__link { min-height: 0; padding: 0; color: var(--wp--preset--color--mm-cocoa); } '
        '& .sgs-toc__link.sgs-toc__link--active { font-weight: 700; text-decoration: none; color: var(--wp--preset--color--mm-cocoa); } '
        '@media (prefers-reduced-motion: reduce) { & details > summary.sgs-toc__title::after { transition: none; } }'
    ), 'Residual (no setting holds it): the toggle\'s ringed plus (the shop accordion\'s icon), the list\'s spacing (the draft\'s plain rows, not the 44px default) and the bold current item')
    return toc


def make_single_and_post():
    tree = load('blog-post')
    swap_media(tree)
    main = tree[0]
    article = plain_container(find(tree, 'cr-ref-blog-post-1'), 'article')
    main['innerBlocks'][0] = article

    # Banner: live trail, category, title, excerpt, byline and the post's own picture.
    # The route built the trail as loose buttons and `›` texts in one row (cr-ref-blog-post-5); the whole row becomes it.
    text_col = find(tree, 'cr-ref-blog-post-4')
    text_col['innerBlocks'] = [breadcrumbs('cr-ref-blog-post-5', showCurrentCrumb=False, showTermCrumb=True, showArchiveCrumb=False,
                                           middleCrumbLabel='Blog', middleCrumbUrl='/blog/')
                               if 'cr-ref-blog-post-5' in refs(n) else n for n in text_col['innerBlocks']]
    cat = find(tree, 'cr-ref-blog-post-14')
    post_bind(cat, 'label', 'category')
    post_bind(cat, 'url', 'categoryUrl')
    keep_still(cat)  # the topic pill over the title stays still, as in the draft
    post_bind(find(tree, 'cr-ref-blog-post-15'), 'content', 'title')
    post_bind(find(tree, 'cr-ref-blog-post-16'), 'text', 'excerpt')
    post_bind(find(tree, 'cr-ref-blog-post-20'), 'text', 'line', format='By {authorLink}, founder & baker')
    post_bind(find(tree, 'cr-ref-blog-post-21'), 'text', 'line', format='Published {date} · Updated {modified} · {readingTime} min read', dateFormat=DATE)
    figure = find(tree, 'cr-ref-blog-post-22')
    photo = block('sgs/media', {
        'className': 'sgs-blog-post-photo',
        'imageFromPost': True,
        'source': {'desktop': dict(kind='image', width=1200, height=900, **MEDIA_SWAP[96])},
        'alt': 'Zookies fresh out of the oven',
        'ratio': {'desktop': '4 / 3'},
        'fit': {'desktop': 'cover'},
        'sgsCustomCss': '& .sgs-media-el { width: 100%; }',
        'sgsCustomCssId': 'b10cf07e0a01',
        'sgsCustomCssNote': 'Residual (no setting holds it): width',
    })
    figure['innerBlocks'].insert(1, photo)

    repair_body(tree)
    round_avatars(main)

    # Body: the article moves to the post; the template keeps post content, share and author box.
    left = find(tree, 'cr-ref-blog-post-26')
    share = find(tree, 'cr-ref-blog-post-143')
    author = find(tree, 'cr-ref-blog-post-147')
    # The route drew the draft's phone and tablet contents box as a picture of a closed toggle, with no list behind
    # it; the template prints a working one instead (inline_toc), so every post has it.
    body = [n for n in left['innerBlocks'] if n is not share and n is not author and 'cr-ref-blog-post-40' not in refs(n)]
    for n in body:
        for h in walk(n):
            if h['name'] == 'sgs/heading':
                anchor = TOC_ANCHORS.get(h['attributes'].get('content', ''))
                if anchor:
                    h['attributes']['anchor'] = anchor
                    if anchor not in ('what-is', 'sources'):
                        # Each later section of the draft starts 44px down (its <section> margin); the route kept none.
                        margin = h['attributes'].setdefault('margin', {}).setdefault('desktop', {})
                        margin['top'] = '44px'
                elif h['attributes'].get('anchor') == 'short-title':
                    h['attributes']['className'] = (h['attributes'].get('className', '') + ' sgs-toc-ignore').strip()
    # blockGap 0: the article's blocks keep their own margins, as in the draft, instead of the flow layout's gap.
    left['innerBlocks'] = [inline_toc(), block('core/post-content', {'layout': {'type': 'default'}, 'style': {'spacing': {'blockGap': '0px'}}}),
                           share, author]
    custom_css(left, '& > .sgs-container__inner > .wp-block-post-content { display: contents; }',
               'Residual (core post content wrapper): the article flows in the column')

    # Share this post.
    wa = find(tree, 'cr-ref-blog-post-145')
    wa['attributes']['shareCurrentPost'] = True
    # The inline WhatsApp button has no border or icon colour setting, and the route's icon rule names a badge the
    # inline variant does not print.
    for k in ('sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote'):
        wa['attributes'].pop(k, None)
    custom_css(wa, '& { min-height: 48px; border: 2px solid var(--wp--preset--color--mm-cocoa); gap: 8px; } '
               '& .sgs-whatsapp-cta__icon { width: 20px; height: 20px; fill: #25D366; flex-shrink: 0; }',
               'Residual (no setting holds it): the inline button\'s border and icon colour')
    mail = find(tree, 'cr-ref-blog-post-146')
    mail['attributes'].pop('url', None)
    mail['attributes']['linkSource'] = 'share-email'
    mail['attributes']['minHeight'] = {'desktop': '48px'}  # the draft's small control; the route saved auto

    # Author box.
    post_bind(find(tree, 'cr-ref-blog-post-151'), 'content', 'author')
    post_bind(find(tree, 'cr-ref-blog-post-152'), 'text', 'authorJobTitle')
    post_bind(find(tree, 'cr-ref-blog-post-153'), 'text', 'authorDescription')
    # No "Checked by" line: the posts are not reviewed by a third party (Bean, 15 December).
    box = next(n for n in walk(author) if any(c is find(tree, 'cr-ref-blog-post-154') for c in n['innerBlocks']))
    box['innerBlocks'] = [c for c in box['innerBlocks'] if 'cr-ref-blog-post-154' not in refs(c)]
    all_by = find(tree, 'cr-ref-blog-post-155')
    all_by['attributes'].pop('url', None)
    post_bind(all_by, 'label', 'line', format='All posts by {author} →')
    post_bind(all_by, 'url', 'authorUrl')

    # Sidebar: the contents list reads the post's own headings and marks the one being read.
    nav = find(tree, 'cr-ref-blog-post-157')
    toc = block('sgs/table-of-contents', {
        'className': 'cr-ref-blog-post-159',
        'headingLevels': [2],
        'title': '',
        'collapsible': False,
        'tocStyle': 'flush',
        'borderWidth': {'top': '0px', 'right': '0px', 'bottom': '0px', 'left': '0px'},
        'borderStyle': 'none',
        'scrollSpy': True,
        'smoothScroll': True,
        'scrollOffset': 120,
        'listStyle': 'none',
        'linkColour': 'mm-cocoa',
        'activeLinkColour': 'mm-cocoa',
        'fontSize': {'desktop': 15},
        'fontWeight': '500',
        'lineHeight': {'desktop': 1.35},
        'lineHeightUnit': '',
    })
    custom_css(toc, '& { padding: 0; background: none; } & .sgs-toc__list { display: grid; gap: 2px; margin: 0; padding: 0; } '
               '& .sgs-toc__item { margin: 0; padding: 0; } '
               '& .sgs-toc__link { display: block; min-height: 0; padding: 8px 12px; border-radius: 12px; text-decoration: none; } '
               '& .sgs-toc__link--active { background: var(--wp--preset--color--mm-yellow-soft); font-weight: 700; }',
               'Residual (no setting holds it): the list rows (the draft\'s 36px rows, not the 44px default) and the current row\'s yellow ground')
    nav['innerBlocks'][1] = toc

    # The sidebar's Build your box card: warmer words, and it opens the cookies (Bean, 15 December).
    side_cta = find(tree, 'cr-ref-blog-post-168')
    side_cta['attributes']['sgsBlockLink'] = '/product-category/cookies/'
    find(side_cta, 'cr-ref-blog-post-170')['attributes']['text'] = 'Treat yourself to Zookies'

    # Keep reading: the newest three other posts. While no other post exists the whole band is left out, so the post
    # ends at the author box instead of an empty pink band (Bean, 16 December).
    grid = find(tree, 'cr-ref-blog-post-177')
    as_loop_grid(grid, [query(7, card(grid['innerBlocks'][0], excerpt=False), False, per_page=3, extra={'excludeCurrent': True}, paged=False)])
    custom_css(find(tree, 'cr-ref-blog-post-173'), '&:not(:has(.wp-block-post)) { display: none; }',
               'Residual (no setting holds it): the band hides while its post list is empty')

    return template(main), body


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--terms', required=True, help='JSON: [{term_id, slug}] from wp term list category')
    ap.add_argument('--out', default=TREES)
    args = ap.parse_args()
    with open(args.terms, encoding='utf-8-sig') as f:
        terms = {t['slug']: int(t['term_id']) for t in json.load(f)}
    missing = [s for s, _ in TOPICS if s not in terms]
    if missing:
        sys.exit('terms: no id for %s' % ', '.join(missing))

    single, body = make_single_and_post()
    out = {
        'template/home.json': make_home(terms),
        'template/category.json': make_home(terms, topic='category'),
        'template/search.json': make_search(terms),
        'template/author.json': make_author(terms),
        'template/single.json': single,
        'post/whats-in-a-lactation-cookie.json': body,
    }
    for rel, tree in out.items():
        path = os.path.join(args.out, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            json.dump(tree, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print('wrote', os.path.relpath(path, args.out))


if __name__ == '__main__':
    main()
