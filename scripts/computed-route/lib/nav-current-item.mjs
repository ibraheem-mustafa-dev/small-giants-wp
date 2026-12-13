// The header item a page marks as its own (R104). A draft's header names the item a page belongs to even when no menu link points
// at the page (a product page sits under "Shop" or "Gifts" by the product's kind): the draft prints `aria-current` on that item's
// link. The blocks mark a page's own item through the post meta `sgs_nav_current_item` (plugins/sgs-blocks/includes/
// nav-current-item.php), which holds the item identifier the menu blocks key their links by (`id:<object id>` or `label:<text>`,
// lib/site-build-map.mjs::itemIdentifier). This module reads the draft's choice (`intake.mjs --nav-current`, lib/nav-current-run.mjs)
// and turns the label into that identifier; lib/site-build-nav-current.mjs writes it.
import fs from 'node:fs';
import path from 'node:path';

export const NAV_CURRENT_META = 'sgs_nav_current_item';

const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
const clean = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

export const navCurrentFile = ( repo, client ) => path.join( repo, 'sites', client, 'build', 'nav-current.json' );

// sites/<client>/build/nav-current.json: { pages: { <row key>: <label> }, products: { <draft product id>: <label> } }, the label of
// the top-level header item the draft marks current on that page. Absent file or key: the page marks nothing.
export function readNavCurrentFile( repo, client ) {
	const file = navCurrentFile( repo, client );
	if ( ! fs.existsSync( file ) ) {
		return { pages: {}, products: {} };
	}
	const raw = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	return { pages: raw.pages || {}, products: raw.products || {} };
}

// The header's links with what the reader needs, read inside the draft's page (sent to the page as source: no closure).
export const headerLinksIn = ( doc ) => [ ...doc.querySelectorAll( 'header a, [role="banner"] a, nav a' ) ].map( ( a ) => ( {
	text: a.textContent,
	href: a.getAttribute( 'href' ),
	current: 'page' === a.getAttribute( 'aria-current' ) || 'true' === a.getAttribute( 'aria-current' ),
	visible: a.getClientRects().length > 0,
} ) );

// The marked link of a page's header: the one item the draft marks current. A header draws each item more than once (the bar's link
// and the drawer's row, whose words carry an arrow or a description), so the marked links that point at one address are one item, named
// by the first of them in the document (the bar comes before the drawer). { text, href } or null when the page marks no item or links
// to two different addresses.
export function currentLink( links ) {
	const shown = ( links || [] ).filter( ( l ) => l.current && norm( l.text ) && false !== l.visible );
	const hrefs = [ ...new Set( shown.map( ( l ) => String( l.href ?? '' ).replace( /^\.\//, '' ) ) ) ];
	return 1 === hrefs.length ? { text: clean( shown[ 0 ].text ), href: shown[ 0 ].href ?? null } : null;
}

// A draft address in one form: the file and its query pairs sorted, so `Product.dc.html?id=a&sub=1` equals `Product.dc.html?sub=1&id=a`.
export function sameAddress( a, b ) {
	const form = ( x ) => {
		const [ file, query = '' ] = String( x ?? '' ).replace( /^\.\//, '' ).split( /\?(.*)/s );
		return `${ file }?${ [ ...new URLSearchParams( query ) ].map( ( [ k, v ] ) => `${ k }=${ v }` ).sort().join( '&' ) }`;
	};
	return form( a ) === form( b );
}

// The draft pages to read: each page and post row with a draft route, and each product of the catalogue the review kept, at its
// plain address (`<product page>?<id key>=<draft id>`). { kind: 'pages'|'products', key, address }. `rowKey` names a row.
export function navCurrentTargets( { rows, catalogue, rowKey } ) {
	const pages = ( rows || [] ).filter( ( r ) => r.route && [ 'page', 'post' ].includes( r.postType ) ).map( ( r ) => ( { kind: 'pages', key: rowKey( r ), address: r.route } ) );
	const page = catalogue?.source?.productPage;
	const idKey = catalogue?.source?.idKey || 'id';
	const dropped = catalogue?.dropped || [];
	const products = page ? ( catalogue.products || [] ).filter( ( p ) => ! dropped.includes( p.draftId ) ).map( ( p ) => ( { kind: 'products', key: p.draftId, address: `${ page }?${ idKey }=${ encodeURIComponent( p.draftId ) }` } ) ) : [];
	return [ ...pages, ...products ];
}

// Reads the draft: opens each target (`open( address )` gives a page with `evaluate`, and `close` when it has one) and takes the
// header's marked label. A page whose marked link is the page's own address needs no setting (the menu block matches that link by its
// address), so only a label whose link points elsewhere is kept. Returns the file's content, with `gaps`: [ { kind, address, error } ] for each address that could not be read.
export async function readNavCurrent( { targets, open } ) {
	const out = { pages: {}, products: {}, gaps: [] };
	for ( const t of targets ) {
		let links;
		let page;
		try {
			page = await open( t.address );
			links = await page.evaluate( `( ${ headerLinksIn } )( document )` );
		} catch ( e ) {
			out.gaps.push( { kind: t.kind, address: t.address, error: e.message } );
			continue;
		} finally {
			await page?.close?.();
		}
		const hit = currentLink( links );
		hit && ! sameAddress( hit.href, t.address ) && ( out[ t.kind ][ t.key ] = hit.text );
	}
	return out;
}

// The identifier of the header item a label names, from the site's menu-map items ({ label: identifier } of the header menu):
// { value } or { reason }. A label the menu holds no item for is reported, never guessed.
export function navCurrentValue( { label, items } ) {
	const hit = Object.entries( items || {} ).find( ( [ shown ] ) => norm( shown ) === norm( label ) );
	return hit ? { value: hit[ 1 ] } : { reason: `the header menu holds no item "${ label }" (menu-map.json: run site-build.mjs --menus --apply first)` };
}

// The values to write: { pages: { <row key>: <identifier> }, products: { <draft id>: <identifier> }, missing: [ reason ] }.
export function navCurrentValues( { file, items } ) {
	const out = { pages: {}, products: {}, missing: [] };
	for ( const kind of [ 'pages', 'products' ] ) {
		for ( const [ key, label ] of Object.entries( file[ kind ] ) ) {
			const hit = navCurrentValue( { label, items } );
			hit.value ? ( out[ kind ][ key ] = hit.value ) : out.missing.push( `${ 'pages' === kind ? 'page' : 'product' } ${ key }: ${ hit.reason }` );
		}
	}
	return out;
}

// The header menu's item identifiers on a site (menu-map.json `sites.<site>.items.header`), or null when none is recorded.
export function headerItems( { repo, client, site } ) {
	const mapFile = path.join( repo, 'sites', client, 'build', 'menu-map.json' );
	return fs.existsSync( mapFile ) ? JSON.parse( fs.readFileSync( mapFile, 'utf8' ) ).sites?.[ site ]?.items?.header ?? null : null;
}
