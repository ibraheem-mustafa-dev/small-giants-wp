// The page map proposal (Spec 48 FR-48-30, Spec 48A FR-48A-9): one row per route and one per CPT surface, in the
// Appendix C "Page map row" shape that data/page-map.schema.json fixes and the site-build script (FR-48-55) consumes,
// plus a link map in which every link the routing reader found resolves to a row, is external, is an in-page control,
// or is a gap row. Routes come from the routing adapter (FR-48-26), or from the draft's embedded data-sgs-manifest
// block when present (its pages ARE the proposal; anything it lacks is filled by the same rules). Routes the pages
// getter adds per data element (`this._pages['post-' + p.slug] = …` inside a forEach) and links built from loop variables resolve
// through lib/intake-ast-eval.mjs. CPT surfaces and menus come from lib/intake-pagemap-surfaces.mjs.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadExport, readRouting, embeddedManifest } from './intake-routing.mjs';
import { resolveRef, loadAjv, schemaProblems } from './handoff.mjs';
import { keyName, isThisMember, subtree, scanTags, decodeEntities } from './intake-ast.mjs';
import { ref, resolveRefs, propRefs, elementsOf, evalDeep, oneString, loopEnvs } from './intake-ast-eval.mjs';
import { codeSurfaces, KIND_POST_TYPE, kebab, stem } from './intake-pagemap-surfaces.mjs';
import { splitPoint } from './intake-pagemap-split.mjs';
import { crossCheck } from './intake-pagemap-hints.mjs';
import { builderLine } from './intake-pagemap-steps.mjs';
import { wooSlugs, shopTitle, orderConfirmations, wooPages, ownedSurfaces, isWooRow } from './intake-pagemap-owners.mjs';
import { commerceFacts, commerceKinds, declaredKind } from './intake-pagemap-commerce.mjs';
import { frontRoute, routerFallbacks, surfaceTemplates, genericTemplates } from './intake-pagemap-templates.mjs';
import { flowOpeners } from './intake-pagemap-flow-openers.mjs';
import { surfaceOpeners } from './intake-pagemap-openers.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const PAGE_MAP_SCHEMA = path.join( HERE, '..', 'data', 'page-map.schema.json' );
const EXTERNAL = /^([a-z][a-z0-9+.-]*:|\/\/)/i;
const gap = ( construct, draftId, error ) => ( { construct, draftId, error } );
const SLUG_PREFIX = { header: 'header', footer: 'footer', drawer: 'drawer', menu: 'mega-menu', modal: 'modal', form: 'form', 'choice-flow': 'choice-flow' };
const titleCase = ( key ) => kebab( key ).split( '-' ).filter( Boolean ).map( ( w ) => w[ 0 ].toUpperCase() + w.slice( 1 ) ).join( ' ' );

// Post type, page template and collection from a route's own words (its key, title, or the manifest's type text): a
// product category when it says so (or a catalogue with priced items), a single product a `product` row (the design of
// WooCommerce's single-product template), an article a post, anything else a page. Words that name a shop, cart or
// checkout give only `hint` ('shop', 'cart', 'checkout' or null): lib/intake-pagemap-commerce.mjs::commerceKinds
// decides those from the draft's structure and reports a hint the structure does not bear out.
export function classifyRoute( text, { prices = false } = {} ) {
	const t = String( text ).toLowerCase().replace( /\.dc\.html/g, '' );
	const hint = /product archive|(^|[^a-z])(shop|store)([^a-z]|$)/.test( t ) ? 'shop' : /checkout/.test( t ) ? 'checkout' : /(^|[^a-z])(cart|basket)([^a-z]|$)/.test( t ) ? 'cart' : null;
	if ( /product categor/.test( t ) || ( prices && /catalog/.test( t ) && 'shop' !== hint ) ) {
		return { postType: 'product_cat', template: 'archive-product', collection: 'live', hint: null };
	}
	if ( /single product|product single|(^|\s)product(\s|$)/.test( t ) && ! /archive/.test( t ) ) {
		return { postType: 'product', template: 'single-product', collection: 'live', hint: null };
	}
	return { postType: /(^|[^a-z])(post|article)([^a-z]|$)/.test( t ) ? 'post' : 'page', template: null, collection: 'static', hint };
}

// The hash export's page data: the pages getter's object literal (returned, or memoised into this._x), each route's
// value node, and the routes the getter adds by assignment per data element (one env per element).
function pageData( exp ) {
	for ( const d of exp.drafts.filter( ( x ) => x.idx && exp.entries.includes( x.file ) ) ) {
		const getter = d.idx.all.find( ( n ) => /ClassMethod|ObjectMethod/.test( n.type ) && 'get' === n.kind && 'pages' === keyName( n ) );
		if ( ! getter ) {
			continue;
		}
		const inside = subtree( d.idx, getter );
		const ret = inside.find( ( n ) => 'ReturnStatement' === n.type && n.argument );
		const memo = isThisMember( ret?.argument ) ? ret.argument.property.name : null;
		const obj = memo ? inside.find( ( n ) => 'AssignmentExpression' === n.type && isThisMember( n.left, memo ) && 'ObjectExpression' === n.right.type )?.right
			: inside.find( ( n ) => 'ReturnStatement' === n.type && 'ObjectExpression' === n.argument?.type )?.argument;
		const values = new Map( ( obj?.properties || [] ).filter( ( p ) => 'ObjectProperty' === p.type && null !== keyName( p ) ).map( ( p ) => [ keyName( p ), p.value ] ) );
		const added = [];
		for ( const a of inside.filter( ( n ) => 'AssignmentExpression' === n.type && n.left.computed && ( isThisMember( n.left.object, memo ) || 'Identifier' === n.left.object.type ) ) ) {
			for ( const env of loopEnvs( d.idx, a ) ) {
				const key = oneString( d.idx, a.left.property, env );
				const el = [ ...env.values() ][ 0 ]?.[ 0 ];
				if ( key && ! values.has( key ) && ! added.some( ( x ) => x.key === key ) ) {
					added.push( { key, value: a.right, env, element: el, source: el && d.idx.parent.get( el.node ), draftId: `${ d.file }:${ d.idx.line( a ) } (logic)` } );
				}
			}
		}
		return { d, values, added };
	}
	return null;
}

const one = ( d, refs ) => refs.map( ( r ) => oneString( d.idx, r.node, r.env ) ).find( Boolean ) || null;
const field = ( d, node, env, keys ) => keys.reduce( ( refs, k ) => propRefs( d.idx, refs, k ), resolveRefs( d.idx, ref( node, env ) ) );
const hasKey = ( d, el, k ) => el && propRefs( d.idx, [ el ], k ).length > 0;

// Title candidates from a route's page data, in order: title, crumb, label, name, hero.title.
const titleCandidates = ( d, node, env ) => [ [ 'title' ], [ 'crumb' ], [ 'label' ], [ 'name' ], [ 'hero', 'title' ] ]
	.map( ( keys ) => ( { key: keys.join( '.' ), value: one( d, field( d, node, env, keys ) ) } ) ).filter( ( c ) => c.value );

// Does a page's data reference one of the collection arrays (the data a route-per-element set is built from)?
function listsCollection( d, node, env, sources ) {
	if ( ! sources.size ) {
		return false;
	}
	return subtree( d.idx, node ).some( ( n ) => 'ObjectProperty' === n.type && /^(MemberExpression|CallExpression)$/.test( n.value.type )
		&& elementsOf( d.idx, ref( n.value, env ) ).some( ( el ) => sources.has( d.idx.parent.get( el.node ) ) ) );
}

// Does a page's data hold a list of items with prices?
const listsPrices = ( d, node, env ) => subtree( d.idx, node ).some( ( n ) => 'ArrayExpression' === n.type && n.elements.filter( ( e ) => 'ObjectExpression' === e?.type
	&& e.properties.some( ( p ) => /^price/i.test( keyName( p ) || '' ) ) ).length >= 2 );

// A draft file's <title> text.
function docTitle( d ) {
	const t = scanTags( d.text ).find( ( x ) => 'title' === x.name );
	return t ? decodeEntities( d.text.slice( t.end, d.text.toLowerCase().indexOf( '</title', t.end ) ) ).trim() : '';
}

const SEP = /\s[—–|·:-]\s/;
// The site name the page files' <title>s share (the text after or before a separator in at least half of them).
function siteName( titles ) {
	const parts = titles.flatMap( ( t ) => { const p = t.split( SEP ); return p.length > 1 ? [ p[ 0 ], p[ p.length - 1 ] ] : []; } );
	const best = [ ...new Set( parts ) ].map( ( p ) => [ p, titles.filter( ( t ) => t.split( SEP ).some( ( x ) => x === p ) ).length ] ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ];
	return best && best[ 1 ] * 2 >= titles.length && titles.length > 1 ? best[ 0 ] : null;
}
const withoutSite = ( t, site ) => ( site ? t.split( SEP ).filter( ( x ) => x !== site ).join( ' · ' ) || t : t );

// Route rows (before parents and menus): from the embedded manifest when present, else the adapter's routes plus
// the routes the pages getter adds per element; the shop, cart and checkout come from commerceKinds.
function routeRows( exp, routing, gaps, facts ) {
	const rows = [];
	const add = ( r ) => rows.push( { route: r.route, slug: r.slug, title: r.title, parent: r.parent ?? null, template: r.template ?? null, menus: [], postType: r.postType,
		collection: r.collection, flags: [], id: null, ...( r.listsPosts ? { listsPosts: true } : {} ), ...( r.draftParent ? { draftParent: r.draftParent } : {} ), ...( r.hint ? { hint: r.hint } : {} ), ...( r.declared ? { declared: r.declared } : {} ) } );
	const manifest = exp.drafts.filter( ( d ) => exp.entries.includes( d.file ) ).map( ( d ) => ( { d, ...embeddedManifest( d.text, d.file ) } ) ).find( ( m ) => m.manifest?.pages || m.gaps.length );
	gaps.push( ...( manifest?.gaps || [] ) );
	if ( manifest?.manifest?.pages ) {
		for ( const p of manifest.manifest.pages ) {
			const wp = p.wp || {};
			const c = classifyRoute( `${ p.id } ${ wp.type || '' } ${ p.kind || '' }` );
			const slug = /^[a-z0-9-]+$/.test( wp.slug || '' ) ? wp.slug : kebab( p.id || p.label );
			add( { route: String( p.id ), slug, title: p.label || titleCase( p.id ), ...c, draftParent: wp.parent || null, declared: 'page' === c.postType ? declaredKind( wp.type, p.kind ) : null } );
			rows[ rows.length - 1 ].explicit = slug === wp.slug;
		}
	}
	const data = 'hash' === routing.adapter ? pageData( exp ) : null;
	const sources = new Set( ( data?.added || [] ).map( ( a ) => a.source ).filter( Boolean ) );
	// The element sets the post routes are made from: a page whose data references one lists the posts.
	const isArticle = ( a ) => [ 'date', 'body', 'content', 'excerpt' ].some( ( k ) => hasKey( data.d, a.element, k ) ) && hasKey( data.d, a.element, 'title' );
	const postSources = new Set( ( data?.added || [] ).filter( ( a ) => a.source && ! hasKey( data.d, a.element, 'price' ) && isArticle( a ) ).map( ( a ) => a.source ) );
	const cands = new Map( ( data ? [ ...data.values ].map( ( [ k, v ] ) => [ k, titleCandidates( data.d, v ) ] ) : [] )
		.concat( ( data?.added || [] ).map( ( a ) => [ a.key, titleCandidates( data.d, a.value, a.env ) ] ) ) );
	const shared = ( c ) => [ ...cands.values() ].filter( ( list ) => list.some( ( x ) => x.key === c.key && x.value === c.value ) ).length > 1;
	const titled = ( key ) => cands.get( key )?.find( ( c ) => ! shared( c ) )?.value || null;
	const files = 'files' === routing.adapter ? routing.routes.map( ( r ) => ( { key: r.key, t: docTitle( exp.drafts.find( ( d ) => d.file === r.key ) || { text: '' } ) } ) ) : [];
	const site = siteName( files.map( ( f ) => f.t ) );
	for ( const r of routing.routes.filter( ( x ) => ! rows.some( ( row ) => row.route === x.key ) ) ) {
		const fileTitle = files.find( ( f ) => f.key === r.key )?.t;
		const title = titled( r.key ) || ( fileTitle && withoutSite( fileTitle, site ) ) || null;
		const value = data?.values.get( r.key );
		const c = classifyRoute( `${ stem( r.key ) } ${ title || '' }`, { prices: !! value && listsPrices( data.d, value, new Map() ) } );
		const live = value && listsCollection( data.d, value, new Map(), sources );
		add( { route: r.key, slug: kebab( 'files' === routing.adapter ? stem( r.key ) : r.key ) || 'home', title: title || titleCase( stem( r.key ) ), ...c, collection: live ? 'live' : c.collection,
			listsPosts: !! live && listsCollection( data.d, value, new Map(), postSources ) } );
	}
	for ( const a of data?.added || [] ) {
		const title = titled( a.key );
		const c = hasKey( data.d, a.element, 'price' ) ? classifyRoute( 'single product' ) : classifyRoute( isArticle( a ) ? 'post' : a.key );
		add( { route: a.key, slug: kebab( title || a.key ), title: title || titleCase( a.key ), ...c,
			collection: listsCollection( data.d, a.value, a.env, sources ) ? 'live' : c.collection } );
	}
	commerceKinds( rows, facts, gaps );
	return { rows, data };
}

// Every route key a link value can reach: the key itself, a #<key> or #/<key> hash, or a .dc.html file resolved
// from the linking draft; `home` stands for the empty hash.
function routeOfHref( href, file, routeSlug, home ) {
	if ( routeSlug.has( href ) ) {
		return href;
	}
	if ( href.startsWith( '#' ) ) {
		const key = href.slice( 1 ).replace( /^\//, '' ).split( '?' )[ 0 ];
		return '' === key ? home : routeSlug.has( key ) ? key : null;
	}
	const p = file && resolveRef( href.split( /[?#]/ )[ 0 ], file );
	return p && routeSlug.has( p ) ? p : null;
}

// Re-reads a link the routing reader left unresolved (a value built from a loop variable) through evalDeep:
// { values } or null when its logic node cannot be found.
function reread( exp, from ) {
	const m = /^(.+?):(\d+) \(logic\)(?: ([\w$]+): )?/.exec( from );
	const d = m && exp.drafts.find( ( x ) => x.file === m[ 1 ] && x.idx );
	if ( ! d ) {
		return null;
	}
	const at = d.idx.all.filter( ( n ) => d.idx.line( n ) === Number( m[ 2 ] ) );
	const node = m[ 3 ] ? at.find( ( n ) => 'ObjectProperty' === n.type && keyName( n ) === m[ 3 ] )?.value : at.find( ( n ) => 'CallExpression' === n.type && n.arguments[ 0 ] )?.arguments[ 0 ];
	return node ? { file: d.file, ...evalDeep( d.idx, node ) } : null;
}

// The link map: every routing link as { from, href, kind: 'row' | 'external' | 'control' | 'gap', slug?, error? },
// with one gap row per link no row holds.
function linkMap( exp, routing, routeSlug, home, gaps, megaOpens = [] ) {
	const out = [];
	const reread_ = new Set();
	for ( const l of routing.links ) {
		const file = l.from.split( ':' )[ 0 ];
		// A control outside the header whose click handler is the one that opens a header mega panel is an ordinary link to the
		// page every link inside that panel reaches (the header's own opener stays the control that opens it).
		const opens = l.control ? megaOpens.find( ( o ) => o.file === file && l.call === `onClick="${ o.click }"` && ! o.inHeader.has( /^(.+?:\d+:\d+)(\s|$)/.exec( l.from )?.[ 1 ] ) && routeSlug.has( o.route ) ) : null;
		if ( opens ) {
			out.push( { from: l.from, href: l.href, kind: 'row', slug: routeSlug.get( opens.route ) } );
			continue;
		}
		if ( l.external || l.control ) {
			out.push( { from: l.from, href: l.href, kind: l.external ? 'external' : 'control' } );
			continue;
		}
		const route = l.route ?? ( l.partial ? null : routeOfHref( l.href, file, routeSlug, home ) );
		if ( route && routeSlug.has( route ) ) {
			out.push( { from: l.from, href: l.href, kind: 'row', slug: routeSlug.get( route ) } );
			continue;
		}
		const again = reread( exp, l.from );
		if ( again?.values.length && ! again.partial.length && ! again.unresolved.length ) {
			const hits = again.values.map( ( v ) => ( { v, route: routeOfHref( v, again.file, routeSlug, home ) } ) );
			if ( hits.every( ( h ) => h.route || EXTERNAL.test( h.v ) ) ) {
				reread_.add( l.from );
				hits.forEach( ( h ) => out.push( h.route ? { from: l.from, href: h.v, kind: 'row', slug: routeSlug.get( h.route ) } : { from: l.from, href: h.v, kind: 'external' } ) );
				continue;
			}
		}
		const why = routing.gaps.find( ( g ) => g.draftId === l.from )?.error || `${ JSON.stringify( l.href ) } reaches no page-map row`;
		out.push( { from: l.from, href: l.href, kind: 'gap', error: why } );
	}
	for ( const g of routing.gaps ) {
		if ( ! reread_.has( g.draftId ) ) {
			gaps.push( g );
		}
	}
	for ( const e of out.filter( ( x ) => 'gap' === x.kind && ! gaps.some( ( g ) => g.draftId === x.from ) ) ) {
		gaps.push( gap( 'link', e.from, e.error ) );
	}
	return out;
}

// A slug not yet taken (base, then base-2, base-3, …).
function unique( base, used ) {
	let s = base || 'page';
	for ( let i = 2; used.has( s ); i++ ) {
		s = `${ base }-${ i }`;
	}
	used.add( s );
	return s;
}

// Whether a draft menu is a drawer repeating the header's mega sections: a drawer-region menu whose top-level items
// are each a header mega item's label. Such a drawer binds the header menu and shows its mega panels (Spec 36
// FR-36-6), so the page map gives it no menu of its own.
export const drawerRepeatsHeader = ( menu, megaLabels ) => 'drawer' === menu.region && menu.items.some( ( it ) => ! it.disabled ) && menu.items.filter( ( it ) => ! it.disabled ).every( ( it ) => megaLabels.has( it.label ) );

// A menu item read from a control that reaches no address (`opener`, lib/intake-pagemap-surfaces.mjs::readItems) is the link to
// the modal the control opens, '#<modal slug>' (`opens`: the slug), when the openers name that control; any other such control
// is no menu item. Positions are renumbered over what stays.
function openerItems( menus, modals ) {
	const keep = ( items ) => {
		const kept = items.filter( ( it ) => ! it.opener || modals.has( it.opener ) );
		kept.forEach( ( it, i ) => {
			it.position = i + 1;
			if ( it.opener ) {
				it.opens = modals.get( it.opener );
				it.targets = [ `#${ it.opens }` ];
				delete it.opener;
			}
			it.children = keep( it.children );
		} );
		return kept;
	};
	menus.forEach( ( m ) => {
		m.items = keep( m.items );
	} );
}

// FR-48-30: proposes the page map for one export folder. `routing` defaults to readRouting( { folder } );
// `surfacesHint` is handoff/surfaces.json's parsed object (read from the folder when undefined, none when null).
// `census` (FR-48-24) is accepted for the intake record's cross-reference and not needed here.
// Returns { rows, linkMap, gaps, routeSlug ({ route: slug }, every route key the rows hold, a folded route included),
// menuItems (each menu the code holds: { menu, region, file, items }, an item's { label, targets (its draft hrefs), position,
// parentItem, children, and `splitItem` on an item drawn on the logo's far side from the nav; a menu drawn in two halves
// records `splitAfter` { position, label }, lib/intake-pagemap-split.mjs), the draft's own link text and href behind every
// menu entry a row carries) }.
export function proposePageMap( { folder, routing = null, census = null, surfacesHint } ) {
	void census;
	const exp = loadExport( folder );
	const route = routing || readRouting( { folder } );
	const gaps = [];
	const facts = commerceFacts( exp, new Set( route.routes.map( ( x ) => x.key ) ), route.links );
	const { rows, data } = routeRows( exp, route, gaps, facts );
	const routeOfNode = ( d, node ) => ( data && d === data.d ? [ ...data.values ].find( ( [ , v ] ) => v.start <= node.start && node.end <= v.end )?.[ 0 ] ?? null : null );
	const code = codeSurfaces( exp, routeOfNode, new Set( route.routes.map( ( x ) => x.key ) ), route.links );
	wooSlugs( rows, code.accountPages, code.signInPages );
	const routeKeys = new Set( route.routes.map( ( x ) => x.key ) );
	const home = frontRoute( exp, route, code.surfaces, rows );
	surfaceTemplates( rows, { facts, links: route.links, pageOfTag: code.pageOfTag, fallbacks: routerFallbacks( exp, routeKeys, home ), home, gaps } );
	const used = new Set();
	const routeSlug = new Map();
	// Two manifest pages naming one WordPress slug (a signed-out and a signed-in view) are one row, which records the route
	// it folds in (`folds`), so the folded view's surface is read as that row's (its commerce role, its parts).
	const fold = ( row, route ) => {
		route && route !== row.route && ! ( row.folds || [] ).includes( route ) && ( row.folds = [ ...( row.folds || [] ), route ] );
	};
	for ( const r of [ ...rows ] ) {
		const twin = r.explicit && rows.find( ( x ) => x !== r && x.explicit && x.slug === r.slug && routeSlug.has( x.route ) );
		if ( twin ) {
			routeSlug.set( r.route, twin.slug );
			fold( twin, r.route );
			rows.splice( rows.indexOf( r ), 1 );
			continue;
		}
		r.slug = unique( r.slug, used );
		routeSlug.set( r.route, r.slug );
	}
	rows.forEach( ( r ) => delete r.explicit );
	for ( const r of route.routes.filter( ( x ) => ! routeSlug.has( x.key ) ) ) {
		const twin = rows.find( ( row ) => row.slug === kebab( r.key ) );
		if ( twin ) {
			routeSlug.set( r.key, twin.slug );
			fold( twin, r.key );
		}
	}
	orderConfirmations( rows, route, code.pageOfTag, home, routeSlug, used, facts );
	wooPages( rows, code.surfaces, used );
	const hintFile = path.join( folder, 'surfaces.json' );
	const hint = undefined !== surfacesHint ? surfacesHint : fs.existsSync( hintFile ) ? JSON.parse( fs.readFileSync( hintFile, 'utf8' ) ) : null;
	const checked = crossCheck( code.surfaces, hint );
	gaps.push( ...checked.gaps );
	const owned = ownedSurfaces( checked.surfaces, rows, routeSlug, code.signInPages );
	const counts = ( kind ) => owned.rows.filter( ( s ) => s.kind === kind ).length;
	// A surface row paired with a handoff/surfaces.json record names it (`draftId: 'surfaces.json <id>'`), which
	// lib/manifest-build.mjs::matchRecord matches first.
	for ( const s of owned.rows ) {
		const name = /^(header|footer)$/.test( s.kind ) ? kebab( s.dc || '' ) : kebab( s.label ).replace( new RegExp( `^${ SLUG_PREFIX[ s.kind ] }-?` ), '' ) || kebab( s.dc || '' );
		const base = /^(header|footer)$/.test( s.kind ) && 1 === counts( s.kind ) ? s.kind : [ SLUG_PREFIX[ s.kind ], name ].filter( Boolean ).join( '-' );
		rows.push( { slug: unique( base, used ), title: s.title || s.label, parent: null, template: null,
			menus: s.menuItem ? [ { menu: s.menuItem.menu, position: s.menuItem.position, parentItem: null } ] : [],
			postType: KIND_POST_TYPE[ s.kind ], collection: 'static', flags: [], id: null, ...( s.hint ? { draftId: `surfaces.json ${ s.hint }` } : {} ) } );
	}
	// A part with no owning row belongs to the site chrome, held by the header row; with no header row it is a gap row.
	// A pick builder is built on its page from its layout; the interactive builder itself is a custom build no SGS block
	// holds, so it is a gap row wherever it sits (and a missing-features row, lib/intake-missing.mjs::builderMissing).
	owned.parts.forEach( ( { row, part } ) => {
		const to = row || rows.find( ( r ) => 'sgs_header' === r.postType );
		if ( to ) {
			( to.parts ??= [] ).push( part );
		} else {
			gaps.push( gap( 'page-map', part.draftId, `the ${ part.kind } "${ part.label }" belongs to the site chrome, and the map has no header row to hold it` ) );
		}
		'builder' === part.kind && gaps.push( gap( 'custom-build', part.draftId, builderLine( part, to && { ...to, woo: isWooRow( to ) } ) ) );
	} );
	// A product page whose control opens a choice flow names it (`opensFlow`), for the product's flow link (Spec 43 FR-43-25).
	gaps.push( ...flowOpeners( { exp, rows, hint, pageOfTag: code.pageOfTag } ) );
	// Every control opening a modal, flow or form row is recorded on the row holding it (`opens`, Spec 48 FR-48-95).
	const opened = surfaceOpeners( { exp, rows, hint, pageOfTag: code.pageOfTag, surfaces: checked.surfaces } );
	gaps.push( ...opened.gaps );
	openerItems( code.menus, new Map( opened.list.filter( ( o ) => 'modal' === o.kind ).map( ( o ) => [ o.control, o.slug ] ) ) );
	const bySlug = new Map( rows.map( ( r ) => [ r.slug, r ] ) );
	const rowOf = ( href, file ) => {
		const k = routeOfHref( href, file, routeSlug, home );
		return k ? bySlug.get( routeSlug.get( k ) ) : null;
	};
	// Menus: each item's first target that reaches a row puts that row in the menu. A drawer menu whose top-level items
	// are each a header mega item is those sections again: the drawer binds the header menu and shows its mega panels
	// (Spec 36 FR-36-6), so it adds no menu entries.
	const megaLabels = new Set( checked.surfaces.filter( ( s ) => 'menu' === s.kind && s.menuItem ).map( ( s ) => s.label ) );
	for ( const m of code.menus ) {
		const file = m.draftId.split( ':' )[ 0 ];
		const listed = ! drawerRepeatsHeader( m, megaLabels );
		const walk = ( items ) => items.forEach( ( it ) => {
			const row = it.targets.map( ( t ) => rowOf( t, file ) ).find( Boolean );
			if ( row && listed && ! row.menus.some( ( x ) => x.menu === m.menu && x.parentItem === it.parentItem ) ) {
				row.menus.push( { menu: m.menu, position: it.position, parentItem: it.parentItem } );
				shopTitle( row, it.label );
			} else if ( ! row && ! it.opens && it.targets.some( ( t ) => /^#.|\.dc\.html|^\//.test( t ) ) ) {
				gaps.push( gap( 'menu', m.draftId, `${ m.menu } item "${ it.label }" links to ${ it.targets.join( ', ' ) }, which no page-map row holds` ) );
			}
			walk( it.children );
		} );
		walk( m.items );
	}
	// Parents: the manifest's parent when the draft states one, else the page row whose own draft route is the nearest ancestor path of this
	// row's route (`ancestorPage`). A menu's shape never nests a page (Bean, 2026-11-26): a draft whose routes are all flat has no parents.
	// A template row (postType `template`) makes no post, so it has no parent.
	for ( const r of rows ) {
		if ( 'template' === r.postType ) {
			delete r.draftParent;
			continue;
		}
		if ( r.draftParent ) {
			const named = rows.find( ( p ) => p.slug === r.draftParent && 'page' === p.postType );
			if ( named && 'page' === r.postType ) {
				r.parent = named.slug;
			} else {
				gaps.push( gap( 'page-map', `data-sgs-manifest ${ r.route }`, bySlug.has( r.draftParent ) && ! named
					? `parent "${ r.draftParent }" is no page row: only a page row parents or is parented`
					: 'page' !== r.postType ? `a ${ r.postType } row takes no parent: only a page row parents or is parented`
						: `parent "${ r.draftParent }" names no page-map row` ) );
			}
		}
		delete r.draftParent;
		if ( ! r.parent ) {
			r.parent = ancestorPage( r, rows )?.slug ?? null;
		}
	}
	rows.forEach( ( r ) => delete r.shopTitled );
	genericTemplates( rows, home, gaps );
	// `surface` is the surfaces.json id of the surface the menu sits in (the code surface whose draftId the menu names, matched to its
	// record by crossCheck); a menu whose surface has no record carries none.
	const recordOf = new Map( checked.surfaces.filter( ( x ) => x.hint ).map( ( x ) => [ x.draftId, x.hint ] ) );
	const menuItems = code.menus.map( ( m ) => ( { menu: m.menu, region: m.region, file: m.draftId.split( ':' )[ 0 ], ...( recordOf.has( m.surface ) ? { surface: recordOf.get( m.surface ) } : {} ), items: m.items, ...( splitPoint( m.items ) ? { splitAfter: splitPoint( m.items ) } : {} ) } ) );
	return { rows, linkMap: linkMap( exp, route, routeSlug, home, gaps, code.megaOpens ), gaps, routeSlug: Object.fromEntries( routeSlug ), menuItems };
}

// The path segments a route's address nests by, lower-cased like a WordPress slug. A hash route (`#/a/b`) and a file route with a hash
// path (`Site.dc.html#/a/b`) read the hash path; a file route reads its folders (`a/b.dc.html` -> a, b). A leading `#`, `/` or `./`, a
// `.dc.html` / `.html` extension, a query and a trailing `index` segment (so `index.html` is the home route) are dropped, so `a/b`, `#/a/b` and `a/b.dc.html` read the same. The
// home route has no segments. (lib/skeleton-surface-role.mjs::routePath is a different thing: a draft route's name for a surface.)
export function ancestorSegments( route ) {
	const text = String( route ?? '' );
	const hash = text.includes( '#' ) ? text.slice( text.indexOf( '#' ) + 1 ).replace( /^\/?/, '' ).split( '?' )[ 0 ] : '';
	const own = hash && ! hash.startsWith( '@state/' ) ? hash : text.split( /[?#]/ )[ 0 ].replace( /^\.?\//, '' );
	return own.replace( /\.(dc\.)?html$/i, '' ).toLowerCase().split( '/' ).filter( Boolean ).filter( ( seg, i, all ) => ! ( 'index' === seg && i === all.length - 1 ) );
}

// The page row a page row nests under (Bean, 2026-11-26): the page row whose own draft route is the nearest ancestor path of this row's
// route (a row at `/food-service/manufacturing` takes the row at `/food-service`). A draft whose routes are flat has no ancestor, so no
// parent; a menu's nesting never makes one. Only a page row is a parent or a child: site-build looks a parent up among the rows of the
// child's own post type, so a shop, article or template row named as one stops the run.
export function ancestorPage( row, rows ) {
	if ( 'page' !== row.postType ) {
		return null;
	}
	const mine = ancestorSegments( row.route );
	for ( let n = mine.length - 1; n > 0; n-- ) {
		const hit = rows.find( ( r ) => 'page' === r.postType && ancestorSegments( r.route ).join( '/' ) === mine.slice( 0, n ).join( '/' ) );
		if ( hit ) {
			return hit;
		}
	}
	return null;
}

// Problems with a page map: schema violations (data/page-map.schema.json), a slug used twice within one post type
// (WordPress keeps slugs unique per post type, so a page and a form may share one) and parents that name no row of
// the same post type. Empty when the map is valid.
export function pageMapProblems( rows, ajv = loadAjv() ) {
	const out = [ ...schemaProblems( ajv, PAGE_MAP_SCHEMA, rows ) ];
	const slugs = new Set();
	const key = ( type, slug ) => `${ type ?? '' }\u0000${ slug }`;
	for ( const r of Array.isArray( rows ) ? rows : [] ) {
		if ( slugs.has( key( r?.postType, r?.slug ) ) ) {
			out.push( `slug "${ r.slug }" is used by more than one ${ r.postType ?? '' } row` );
		}
		slugs.add( key( r?.postType, r?.slug ) );
	}
	for ( const r of Array.isArray( rows ) ? rows : [] ) {
		if ( r?.parent && ! slugs.has( key( r.postType, r.parent ) ) ) {
			out.push( `${ r.slug }: parent "${ r.parent }" names no ${ r.postType ?? '' } row` );
		}
	}
	return out;
}
