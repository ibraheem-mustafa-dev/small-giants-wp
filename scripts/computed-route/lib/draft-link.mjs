// A draft link's destination as the site address of the page-map row it reaches (Spec 48 FR-48-6 "Links", over FR-48-26's
// routing adapters and FR-48-30's page map). A Claude Design draft links by draft route: a hash key (`#/contact`), a page
// file (`Contact.dc.html?x=1#part`) or a click handler that calls the page setter (`go('contact')`). None of those exists on
// the built site, so every writer of a link setting asks `resolveDraftLink` and writes what it answers:
//   - `address`: the row's root-relative address (`/`, `/about/our-story/`, `/shop/`, a post's `/<slug>/`), the draft's
//     `#fragment` kept (`Home.dc.html#build` gives `/#build`); its query's own names stay on the address and the ones WordPress or
//     WooCommerce read themselves are dropped (`dropped` names them);
//   - `external` (a scheme or `//` link), `site` (already root-relative) and `anchor` (an in-page `#part`): the href as it is;
//   - `none`: a bare `#` or empty href whose click handler reaches no single page (url left empty, as before); `routes` names
//     the pages it reaches and `navigates` marks a handler the routing read as a click that moves, not a control;
//   - a `#` link whose handler only opens a panel, on a control that does not open by itself (hover, focus, an `aria-expanded`
//     state), whose words another handler of that draft file hands the shop filter (`shopWith('All brands')` for the link
//     "All brands"): that handler's address, without a filter that only words the heading (saidDestination). No handler, or two addresses, leaves it `none`;
//   - a `#` link with no click handler whose words are one page's title or slug in the page map ("Privacy"): that page
//     (namedPage). Words naming no page leave it `none`: a destination is never made up;
//   - a product link (the page map's `product` row) whose `?id=` is a product of the client's draft catalogue
//     (sites/<client>/build/catalogue.json, FR-48-92, not dropped in the review): that product's address
//     (`/<product base>/<slug>/`, the slug the site build gives it); a query key that names one of its choices with one
//     of that choice's values becomes WooCommerce's own `attribute_pa_<slug>=<term>` preselection, any other is kept or
//     dropped as on any address;
//   - `unresolved`: a draft route no row holds, a product the catalogue does not hold, or a row that makes no page (the
//     order confirmation): never written; `owner` and `why` make the handover row;
//   - `other`: a relative link that is no draft route (an asset path), as it is.
//   - a handler that applies a shop filter (a button's fixed one, or a loop item's own: `{ brands: [b.name] }`, R147) is the
//     shop's address with that filter's parameters (lib/draft-shop-query.mjs::shopQuery), applied here for every writer of a
//     link; a filter the address cannot express (an item with no value, a setting the site holds no parameter for) is no
//     address (`value: null`, `unfiltered` says why), never the bare shop;
//   - a filter of one brand and nothing else is that brand's own page (`brand` names it): WordPress's term link, as the
//     catalogue step recorded it in catalogue.json's `sites.<site>.brands` (brandPage). Before that step has run, and for
//     two recorded sites that disagree, it stays the shop's filter address.
// `draftLinksFor` reads the client's context once: the confirmed page map, the routing intake recorded, and the page map's
// own route-to-row matching (lib/intake-pagemap.mjs::proposePageMap `routeSlug`), which holds the routes two draft pages
// share one row through (a signed-out and a signed-in view of the account page).
import fs from 'fs';
import path from 'path';
import { resolveRef } from './handoff.mjs';
import { permalinkOf } from './fill-route.mjs';
import { PERMALINKS } from './site-build-plan.mjs';
import { proposePageMap } from './intake-pagemap.mjs';
import { readRouting } from './intake-routing.mjs';
import { loadCatalogue, productAddress, slugify } from './catalogue-read.mjs';
import { caseFor, shopFacts, shopQuery, termSlug } from './draft-shop-query.mjs';
import { SERVED_ROOT } from './key-space.mjs';

const EXTERNAL = /^([a-z][a-z0-9+.-]*:|\/\/)/i;
const FILE = /^(.+?\.dc\.html):\d+/;
const isFront = ( row ) => 'front-page' === row.template;

// The `{{ x }}` expression of a click handler value, or null.
export const handlerOf = ( value ) => /^\s*\{\{\s*([^}\s]+)\s*\}\}\s*$/.exec( String( value ?? '' ) )?.[ 1 ] ?? null;

// The first click handler in an inventory element's markup (`sc-camel-on-click="{{ goHelp }}"`), or null: its own, or for a
// wrapper that has none the first control's inside it.
export const elementHandler = ( e ) => /sc-camel-on-click="(\{\{[^"]*\}\})"/.exec( e?.snippet || '' )?.[ 1 ] ?? null;

// The click handler on the element's own start tag, or null (a long tag's snippet can end inside it).
const ownTag = ( e ) => /^\s*<(?:"[^"]*"|[^">])*/.exec( e?.snippet || '' )?.[ 0 ] || '';
export const ownHandler = ( e ) => elementHandler( { snippet: ownTag( e ) } );

// A control that opens its panel by itself (hover or focus, or a stated open state): the panel is what it is for.
const OPENS_ITSELF = /sc-camel-on-(?:mouse-enter|mouse-over|pointer-enter|focus)=|\saria-(?:expanded|haspopup)=/;

// The draft list whose loop the element's click handler reads (`{{ b.go }}` inside `<sc-for list="{{ topBrands }}" as="b">`):
// the innermost loop around the element (the inventory's membership) whose variable the handler starts with, or null.
export const handlerLoop = ( e, handler ) => ( e?.membership || [] ).filter( ( x ) => 'sc-for' === x.kind && x.as && x.as === handlerOf( handler )?.split( '.' )[ 0 ] ).at( -1 )?.list ?? null;

// The draft file an inventory element's template lives in. A served inventory names the entry draft's host `Root`
// (lib/key-space.mjs::SERVED_ROOT), and intake's routing names that draft by its file: the entry component's (`rootComponent`).
export const elementFile = ( e, rootComponent = null ) => {
	const host = rootComponent && SERVED_ROOT === e?.template ? rootComponent : e?.template;
	return host ? `${ host }.dc.html` : '';
};

// The resolver context from its parts: `rows` the page map, `routing` intake's { adapter, links } (FR-48-26), `routeSlug`
// { route: slug } the page map's matching and `proposed` the proposed rows it names slugs from. A route the confirmed map
// holds is its row; a route the proposal folded into another row (routeSlug names that row's slug) is the confirmed row of
// the same route, else of the same slug. `goRoutes` maps `<file>\0<handler>` to the routes the handler reaches, `loopRoutes`
// `<file>\0<handler>\0<list>` to those a loop's handler reaches for that list's items, `goFilters` and `loopFilters` the
// same keys to the shop filter the handler applies (lib/intake-routing.mjs::filterCases; absent where the elements sharing
// one key apply different filters), and `moves` holds the `goRoutes` keys of the handlers that move the page (not the
// routing's in-page controls). `shop` is what a filter's parameters are made from (lib/draft-shop-query.mjs::shopFacts, or a
// function giving it; null: brands, categories and tags only).
// `catalogue` is the client's draft catalogue (null: none), whose products a product link resolves to. `menuItems` are the
// menus the draft code holds (lib/intake-pagemap.mjs::proposePageMap's `menuItems`: the draft's own link text and hrefs behind
// each menu entry a row carries).
// The draft's menus a site has: every menu but a drawer's that no page-map row names and whose every entry is one of the header's. The
// drawer then draws the header's menu (lib/site-build-map.mjs::boundMenu), and the list its code makes of some of those entries (the rows
// that open a panel) is no menu of its own.
export function mappedMenus( menuItems, rows ) {
	const named = new Set( ( rows || [] ).flatMap( ( r ) => ( r.menus || [] ).map( ( m ) => m.menu ) ) );
	const header = new Set( ( menuItems || [] ).filter( ( m ) => 'header' === m.menu ).flatMap( ( m ) => ( m.items || [] ).map( ( it ) => it.label ) ) );
	return ( menuItems || [] ).filter( ( m ) => 'drawer' !== m.region || named.has( m.menu ) || ! named.size || ! ( m.items || [] ).every( ( it ) => header.has( it.label ) ) );
}

export function linkContext( { rows = [], routing = null, routeSlug = {}, proposed = [], catalogue = null, menuItems = [], shop = null } ) {
	const routeRow = new Map( rows.filter( ( r ) => r.route ).map( ( r ) => [ r.route, r ] ) );
	for ( const [ route, slug ] of Object.entries( routeSlug || {} ) ) {
		if ( routeRow.has( route ) ) {
			continue;
		}
		const p = proposed.find( ( r ) => r.slug === slug && r.route );
		const row = ( p && routeRow.get( p.route ) ) || rows.find( ( r ) => r.slug === slug && r.route && ( ! p || r.postType === p.postType ) );
		row && routeRow.set( route, row );
	}
	const goRoutes = new Map();
	const loopRoutes = new Map();
	const loopFilters = new Map();
	const goFilters = new Map();
	const moves = new Set();
	const keep = ( map, key, seen, filter ) => ( ( ! seen || JSON.stringify( map.get( key ) ?? null ) === JSON.stringify( filter ) ) && filter ? map.set( key, filter ) : map.delete( key ) );
	for ( const l of routing?.links || [] ) {
		const file = FILE.exec( l.from || '' )?.[ 1 ];
		const h = handlerOf( /onClick="([^"]*)"/.exec( l.call || '' )?.[ 1 ] );
		if ( file && h ) {
			const k = `${ file }\u0000${ h }`;
			if ( l.loop ) {
				const inLoop = `${ k }\u0000${ l.loop }`;
				keep( loopFilters, inLoop, loopRoutes.has( inLoop ), l.filter ?? null );
				loopRoutes.set( inLoop, new Set( [ ...( loopRoutes.get( inLoop ) || [] ), l.route ?? null ] ) );
			} else {
				keep( goFilters, k, goRoutes.has( k ), l.filter ?? null );
			}
			goRoutes.set( k, new Set( [ ...( goRoutes.get( k ) || [] ), l.route ?? null ] ) );
			! l.control && moves.add( k );
		}
	}
	let facts;
	const shopOf = () => ( undefined === facts ? ( facts = 'function' === typeof shop ? shop() : shop ) : facts );
	return { adapter: routing?.adapter ?? null, rows, routeRow, goRoutes, loopRoutes, loopFilters, goFilters, moves, catalogue, shopOf, menuItems: mappedMenus( menuItems, rows ) };
}

// A catalogue product link: { address, query (the query left to drop) } or null when the catalogue has no such product.
// The `id` is consumed; a key naming one of the product's choices with one of its values becomes the WooCommerce
// preselection `attribute_pa_<slug>=<term slug>`.
function productLink( catalogue, id, query ) {
	const p = catalogue && null != id ? ( catalogue.products || [] ).find( ( x ) => x.draftId === id && ! ( catalogue.dropped || [] ).includes( id ) ) : null;
	if ( ! p ) {
		return null;
	}
	const pick = new URLSearchParams();
	const rest = new URLSearchParams();
	for ( const [ k, v ] of query ) {
		if ( 'id' === k ) {
			continue;
		}
		const a = ( p.attributes || [] ).find( ( x ) => x.key === k );
		const o = a?.options.find( ( x ) => String( x.value ) === v );
		( o ? pick : rest ).append( o ? `attribute_pa_${ a.slug }` : k, o ? slugify( o.term ) : v );
	}
	return { address: `${ productAddress( catalogue, p ) }${ [ ...pick.keys() ].length ? `?${ pick.toString() }` : '' }`, query: rest };
}

// The site address of one row, or { owner, why } when the row makes no page. `query` is what the address leaves
// unexpressed (dropped), when the row consumes part of it.
function rowAddress( row, rows, query, catalogue = null ) {
	if ( 'product' === row.postType ) {
		const id = query.get( 'id' );
		const hit = productLink( catalogue, id, query );
		if ( hit ) {
			return hit;
		}
		return { owner: 'product-data', why: `the draft product ${ id ? `"${ id }"` : 'with no id' } is no product of the draft catalogue (sites/<client>/build/catalogue.json; its ${ row.slug } row is WooCommerce's single-product template; products are WooCommerce data)` };
	}
	if ( 'post' === row.postType ) {
		return { address: row.address || PERMALINKS.replace( '%postname%', row.slug ) };
	}
	if ( [ 'page', 'shop' ].includes( row.postType ) ) {
		const address = isFront( row ) ? '/' : permalinkOf( row, rows );
		return address ? { address } : { owner: 'content-page', why: `the ${ row.slug } row's parents name no page` };
	}
	return { owner: 'content-page', why: `the ${ row.postType }:${ row.slug } row makes no page to link to` };
}

// Query names WordPress (WP::$public_query_vars) and WooCommerce (shop, cart and order parameters) read themselves, and `id`, the
// draft's own item selector: a draft query under one of them would change what the site serves, so it is dropped. Every other name
// is the page's own (`?sub=1`, `?mode=register`) and stays on the address.
const PLATFORM_QUERY = new Set( 'id m p posts w cat withcomments withoutcomments s search exact sentence calendar page paged more tb pb author order orderby year monthnum day hour minute second name category_name tag feed author_name pagename page_id error attachment attachment_id subpost subpost_id preview robots favicon taxonomy term cpage post_type embed product product_cat product_tag add-to-cart remove_item undo_item min_price max_price rating_filter key'.split( ' ' ) );
const platformOwn = ( name ) => PLATFORM_QUERY.has( name ) || /^(filter_|query_type_|attribute_)/.test( name );

function toRow( route, ctx, { query = new URLSearchParams(), fragment = '' } = {} ) {
	const row = ctx?.routeRow.get( route );
	if ( ! row ) {
		return { kind: 'unresolved', route, owner: 'content-page', why: `no page-map row holds the draft route "${ route }"` };
	}
	const at = rowAddress( row, ctx.rows, query, ctx.catalogue );
	if ( ! at.address ) {
		return { kind: 'unresolved', route, owner: at.owner, why: at.why };
	}
	const left = [ ...( at.query || query ) ];
	const part = ( keep ) => new URLSearchParams( left.filter( ( [ name ] ) => keep !== platformOwn( name ) ) ).toString();
	const [ kept, dropped ] = [ part( true ), part( false ) ];
	const address = kept ? `${ at.address }${ at.address.includes( '?' ) ? '&' : '?' }${ kept }` : at.address;
	return { kind: 'address', value: `${ address }${ fragment ? `#${ fragment }` : '' }`, route, ...( dropped ? { dropped: `?${ dropped }` } : {} ) };
}

// WordPress's link to a brand's own page as the catalogue step recorded it (catalogue.json `sites.<site>.brands`), matched
// by the name's slug: the link every site that records the brand agrees on, else null.
export function brandPage( catalogue, name ) {
	const want = termSlug( name );
	const links = new Set( Object.values( catalogue?.sites || {} ).flatMap( ( site ) => Object.entries( site.brands || {} ).filter( ( [ n ] ) => termSlug( n ) === want ).map( ( [ , b ] ) => b.link ) ) );
	return 1 === links.size ? [ ...links ][ 0 ] : null;
}

// The shop's address with the filter a handler applies (`cases`, lib/intake-routing.mjs::filterCases) for one item (`item`
// { field: its words }, null outside a loop); `value` null and `unfiltered` the reason where no address expresses it.
function filtered( hit, cases, item, ctx ) {
	const set = caseFor( cases, item );
	const { query, why, brand } = set ? shopQuery( set, item, ctx.shopOf() ) : { why: 'filtered by the item it is clicked on, and no one handler is that item\'s' };
	if ( why ) {
		return { ...hit, value: null, unfiltered: `${ hit.value } ${ why }` };
	}
	if ( ! query.length ) {
		return hit;
	}
	const [ at, ...fragment ] = hit.value.split( '#' );
	const page = brand ? brandPage( ctx.catalogue, brand ) : null;
	if ( page ) {
		return { ...hit, value: `${ page }${ fragment.length ? `#${ fragment.join( '#' ) }` : '' }`, brand };
	}
	const text = query.map( ( [ k, v ] ) => `${ k }=${ v }` ).join( '&' );
	return { ...hit, value: `${ at }${ at.includes( '?' ) ? '&' : '?' }${ text }${ fragment.length ? `#${ fragment.join( '#' ) }` : '' }` };
}

// The address the draft names with `words`: a handler of `file` that moves to the shop with a filter holding exactly those
// words, or null (none, or two that lead to different addresses).
function saidDestination( words, file, ctx ) {
	const said = words.trim();
	const found = new Map();
	for ( const [ k, cases ] of ctx?.goFilters || [] ) {
		const routes = [ ...( ctx.goRoutes.get( k ) || [] ) ];
		const { set = [], of } = cases[ 0 ] || {};
		if ( k.split( '\u0000' )[ 0 ] !== file || ! ctx.moves.has( k ) || 1 !== routes.length || 1 !== cases.length || of || ! set.length || ! set.every( ( s ) => said === s.value ) ) {
			continue;
		}
		const hit = toRow( routes[ 0 ], ctx );
		if ( 'address' === hit.kind && 'shop' === ctx.routeRow.get( routes[ 0 ] )?.postType ) {
			const to = filtered( hit, cases, null, ctx );
			// A filter that only words the shop's heading lists the same products: the link is to the shop page itself.
			const page = /\?sgs_heading=[^&#]*(#|$)/.test( to.value || '' ) ? hit : to;
			null !== page.value && found.set( page.value, page );
		}
	}
	return 1 === found.size ? found.values().next().value : null;
}

// The one page, post or shop row of the page map whose title or slug is `words`, as its address; null for none or several.
function namedPage( words, ctx ) {
	const want = slugify( words );
	const hits = want ? ( ctx?.rows || [] ).filter( ( r ) => r.route && [ 'page', 'post', 'shop' ].includes( r.postType ) && [ r.title, r.slug ].some( ( n ) => n && slugify( n ) === want ) ) : [];
	const hit = 1 === hits.length ? toRow( hits[ 0 ].route, ctx ) : null;
	return 'address' === hit?.kind ? hit : null;
}

// One draft href (and, for `#` or an empty href, the element's click handler) resolved. o: { file (the draft file the link
// sits in), handler (its `{{ x }}` click handler), words (the link's own words, where it may take the address the draft
// names with them), loop (the list that handler's loop runs over, handlerLoop), item (the words
// of the loop item clicked, by field) }. `ctx` null resolves with no page map: every draft route is unresolved.
export function resolveDraftLink( href, ctx, { file = '', handler = null, loop = null, item = null, words = null } = {} ) {
	const h = String( href ?? '' ).trim();
	if ( ! h || '#' === h ) {
		const k = `${ file }\u0000${ handlerOf( handler ) }`;
		const routes = [ ...( ( loop && ctx?.loopRoutes?.get( `${ k }\u0000${ loop }` ) ) || ctx?.goRoutes.get( k ) || [] ) ];
		const named = routes.filter( ( x ) => null !== x );
		// One route, or several routes that are all one page-map row (the signed-out and signed-in views of the account page).
		const reached = new Set( routes.map( ( x ) => ctx.routeRow.get( x ) ?? null ) );
		if ( named.length && ( 1 === routes.length || ( 1 === reached.size && ! reached.has( null ) ) ) ) {
			const hit = toRow( named[ 0 ], ctx );
			// A handler that applies a shop filter: the address is the shop's with that filter.
			const cases = loop ? ctx.loopFilters.get( `${ k }\u0000${ loop }` ) : ctx.goFilters.get( k );
			return cases && 'address' === hit.kind && 'shop' === ctx.routeRow.get( named[ 0 ] )?.postType ? filtered( hit, cases, item, ctx ) : hit;
		}
		let said = null;
		if ( words && ! handlerOf( handler ) ) {
			said = namedPage( words, ctx );
		} else if ( words && ! named.length && ! ctx?.moves?.has( k ) ) {
			said = saidDestination( words, file, ctx );
		}
		return said || { kind: 'none', ...( named.length ? { routes: named } : {} ), ...( ctx?.moves?.has( k ) ? { navigates: true } : {} ) };
	}
	if ( EXTERNAL.test( h ) ) {
		return { kind: 'external', value: h };
	}
	if ( h.startsWith( '/' ) ) {
		return { kind: 'site', value: h };
	}
	if ( h.startsWith( '#' ) ) {
		const slash = h.startsWith( '#/' );
		const key = h.slice( slash ? 2 : 1 ).split( /[?#]/ )[ 0 ].replace( /\/+$/, '' );
		const front = ctx?.rows.find( ( r ) => isFront( r ) && r.route );
		if ( slash && '' === key ) {
			return front ? toRow( front.route, ctx ) : { kind: 'unresolved', route: '', owner: 'content-page', why: 'the page map has no front page for the draft\'s home route' };
		}
		if ( slash || ( 'hash' === ctx?.adapter && ctx.routeRow.has( key ) ) ) {
			return toRow( key, ctx );
		}
		return { kind: 'anchor', value: h };
	}
	const cut = h.search( /[?#]/ );
	const p = cut < 0 ? h : h.slice( 0, cut );
	const rest = cut < 0 ? '' : h.slice( cut );
	const hashAt = rest.indexOf( '#' );
	const query = new URLSearchParams( hashAt < 0 ? rest.replace( /^\?/, '' ) : rest.slice( 0, hashAt ).replace( /^\?/, '' ) );
	const fragment = hashAt < 0 ? '' : rest.slice( hashAt + 1 );
	const route = ctx?.routeRow.has( p ) ? p : resolveRef( p, file );
	if ( route && ctx?.routeRow.has( route ) ) {
		return toRow( route, ctx, { query, fragment } );
	}
	if ( /\.dc\.html$/i.test( p ) ) {
		return { kind: 'unresolved', route: route || p, owner: 'content-page', why: `no page-map row holds the draft page "${ route || p }"` };
	}
	return { kind: 'other', value: h };
}

const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
const memo = new Map();

// The resolver context of one client, read once per process: the confirmed page map (sites/<client>/build/page-map.json,
// else `proposedRows`, the page map the caller's own intake run just proposed, else intake.json's), the routing the caller
// holds (else read from the handoff folder by the current reader, lib/intake-routing.mjs::readRouting, never intake.json's
// recorded routing, which can be older than the reader), the page map's route-to-row matching, proposed again from the
// handoff folder over that same routing (offline and static, as the intake run proposes it), and the draft catalogue
// (catalogue.json, FR-48-92). Null when the client has no page map.
export function draftLinksFor( { repo, client, routing = null, proposedRows = null } ) {
	const key = `${ repo }\u0000${ client }`;
	const given = routing || proposedRows;
	if ( ! given && memo.has( key ) ) {
		return memo.get( key );
	}
	const build = path.join( repo, 'sites', client, 'build' );
	const intake = readJson( path.join( build, 'intake', 'intake.json' ) );
	const map = readJson( path.join( build, 'page-map.json' ) ) || proposedRows || intake?.pageMap || null;
	const folder = path.join( repo, 'sites', client, 'handoff' );
	const drafted = Array.isArray( map ) && fs.existsSync( folder ) ? routing || readRouting( { folder } ) : routing;
	const proposal = Array.isArray( map ) && fs.existsSync( folder ) ? proposePageMap( { folder, routing: drafted } ) : { rows: [], routeSlug: {}, menuItems: [] };
	const catalogue = Array.isArray( map ) ? loadCatalogue( repo, client ) : null;
	const shop = fs.existsSync( folder ) ? () => shopFacts( { folder, catalogue } ) : null;
	const ctx = Array.isArray( map ) ? linkContext( { rows: map, routing: drafted || null, routeSlug: proposal.routeSlug, proposed: proposal.rows, catalogue, menuItems: proposal.menuItems, shop } ) : null;
	! given && memo.set( key, ctx );
	return ctx;
}

// The resolver a skeleton writer calls for one element's link: ( href, e, item ) -> resolveDraftLink's answer, reading the file
// the element's template lives in (`rootComponent`: the entry draft's component, whose host a served inventory names `Root`)
// and its own click handler. `item` is the clicked loop item's words by field, else `itemOf( e, as )` reads them off the
// element's loop copy. `ctx` null resolves with no page map.
export const siteLinkResolver = ( ctx, rootComponent = null, itemOf = null ) => ( href, e, item = null ) => {
	const handler = ownHandler( e );
	const loop = handlerLoop( e, handler );
	const words = 'a' === e?.tag && '#' === e.attrs?.href && ! OPENS_ITSELF.test( ownTag( e ) ) ? String( e.allText ?? e.words ?? '' ) : null;
	return resolveDraftLink( href, ctx, { file: elementFile( e, rootComponent ), handler, words, loop, item: item ?? ( loop ? itemOf?.( e, handlerOf( handler ).split( '.' )[ 0 ] ) ?? null : null ) } );
};

// The address one draft element links to by itself, or null: its own href, else (a `#` or empty href) its own click handler,
// read as siteLinkResolver reads it, for the loop item it is (`item`). A page of the site, another site's address and a
// root-relative one are addresses (linkWrite); an in-page anchor names no page. `report( detail )` is told of an `a` whose
// address is not written in full: one that goes nowhere at all, to a section of its own page, or to a route with no page.
// A list item Fill writes from a loop copy that is a link (lib/fill-list-items.mjs::loopItems) takes the address.
export const elementAddress = ( ctx, rootComponent = null ) => {
	const resolve = siteLinkResolver( ctx, rootComponent );
	return ( e, item = null, report = null ) => {
		const href = e?.attrs?.href ?? '';
		const r = resolve( href, e, item );
		const { value, handover } = linkWrite( r, href );
		const address = 'anchor' === r.kind ? null : value;
		if ( 'a' === e?.tag ) {
			const nowhere = 'none' === r.kind && ! r.routes && ! r.navigates;
			const said = handover?.detail ?? ( 'anchor' === r.kind ? `draft link "${ href }" goes to a section of its own page: url left empty` : nowhere ? `draft link "${ href }" goes nowhere: url left empty` : null );
			said && report?.( said );
		}
		return address;
	};
};

// The handover row of a link the draft makes by script that reaches no single page (`kind: 'none'`): `said` is what the draft
// element is, `r.routes` the pages its handler reaches.
export const nowhereRow = ( r, said ) => ( { owner: 'behaviour', kind: 'link', detail: `${ said }${ r.routes ? ` to one of ${ r.routes.map( ( x ) => `"${ x }"` ).join( ', ' ) } by the item it is clicked on` : '' }: destination not in the draft, url left empty` } );

// What a writer puts in a link setting for one resolution: { value (null writes nothing), handover (a skeleton handover row
// { owner, kind: 'link', detail }, or null) }. `href` is the draft's own value, named in the row.
export function linkWrite( r, href ) {
	if ( 'unresolved' === r.kind ) {
		return { value: null, handover: { owner: r.owner, kind: 'link', detail: `draft link "${ href }" goes to the draft route "${ r.route }": ${ r.why }; url left empty` } };
	}
	if ( 'none' === r.kind ) {
		return { value: null, handover: null };
	}
	if ( r.unfiltered ) {
		return { value: null, handover: { owner: 'behaviour', kind: 'link', detail: `draft link "${ href }" opens ${ r.unfiltered }: url left empty` } };
	}
	return { value: r.value, handover: r.dropped ? { owner: 'behaviour', kind: 'link', detail: `draft link "${ href }" opens ${ r.value }; its draft query ${ r.dropped } has no site address and is dropped` } : null };
}
