// The header menu item a page marks as its own (R104). A draft's header names the item a page belongs to even when no menu link
// points at the page (a product page sits under "Shop" or "Gifts" by the product's kind): the draft prints `aria-current` on that
// item's link. The blocks mark a page's own item through the post meta `sgs_nav_current_item` (plugins/sgs-blocks/includes/
// nav-current-item.php), which holds the item identifier the menu blocks key their links by (`id:<object id>` or
// `label:<text>`, lib/site-build-map.mjs::itemIdentifier). This module reads the draft's choice and turns the label into that
// identifier; lib/site-build-plan.mjs and lib/site-build-catalogue.mjs write it.
import fs from 'node:fs';
import path from 'node:path';

export const NAV_CURRENT_META = 'sgs_nav_current_item';

const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();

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

// The label a draft page marks current: the one header link whose `current` flag is set (`links`: [ { text, current } ] of the
// header's top-level links). Two different marked labels, or none, give null: the draft names no single item.
export function currentLabel( links ) {
	const marked = [ ...new Set( ( links || [] ).filter( ( l ) => l.current && norm( l.text ) ).map( ( l ) => String( l.text ).replace( /\s+/g, ' ' ).trim() ) ) ];
	return 1 === marked.length ? marked[ 0 ] : null;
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
			hit.value ? ( out[ kind ][ key ] = hit.value ) : out.missing.push( `${ kind === 'pages' ? 'page' : 'product' } ${ key }: ${ hit.reason }` );
		}
	}
	return out;
}

// The header's links with their `aria-current` flag, read inside the draft's page (it is sent to the page as source: no closure).
export const headerLinksIn = ( doc ) => [ ...doc.querySelectorAll( 'header a, [role="banner"] a, nav a' ) ].map( ( a ) => ( { text: a.textContent, current: 'page' === a.getAttribute( 'aria-current' ) || 'true' === a.getAttribute( 'aria-current' ) } ) );

// Reads the draft: for each target { kind: 'pages'|'products', key, address } opens the address (`open( address )` gives a page with
// `evaluate`) and takes the header's top-level links with their `aria-current`. Returns the file's content.
export async function readNavCurrent( { targets, open } ) {
	const out = { pages: {}, products: {} };
	for ( const t of targets ) {
		const page = await open( t.address );
		const links = await page.evaluate( `( ${ headerLinksIn } )( document )` );
		const label = currentLabel( links );
		label && ( out[ t.kind ][ t.key ] = label );
	}
	return out;
}

// The values for one site: the file's labels turned into the identifiers of the site's header menu items (menu-map.json's
// `sites.<site>.items.header`). `notes` names each label the menu holds no item for.
export function navCurrentForSite( { repo, client, site } ) {
	const file = readNavCurrentFile( repo, client );
	if ( ! Object.keys( file.pages ).length && ! Object.keys( file.products ).length ) {
		return { pages: {}, products: {}, notes: [] };
	}
	const mapFile = path.join( repo, 'sites', client, 'build', 'menu-map.json' );
	const items = fs.existsSync( mapFile ) ? JSON.parse( fs.readFileSync( mapFile, 'utf8' ) ).sites?.[ site ]?.items?.header : null;
	const { missing, ...values } = navCurrentValues( { file, items } );
	return { ...values, notes: missing };
}
