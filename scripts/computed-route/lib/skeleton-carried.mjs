// Carried IDs (Spec 48 FR-48-58): an attachment or menu id the skeleton takes from what was built, never from a
// hand-set decision. A logo block's Source (`logoSource`, the slot `supports.sgs.mediaElements` declares) is the media-map attachment of the file the draft element draws: an <img>'s
// `src`, or, for a custom element that loads its image by an attribute value (`<x-logo variant="square">` with
// `{ square: './assets/logo-square.svg' }` in its script), the file that script's source map names for that value.
// The entry is chosen by the local sha256 of the draft's own file against the media map's source `sha256` (not
// `storedSha256`, the bytes WordPress kept). A navigation block's `ref` is the id of the menu site-build made for the
// surface, recorded by name in `sites/<client>/build/menu-map.json` ({ sites: { <site>: { menus: { <name>: <id> } } } }). A shop
// filter's `attributeId` (lib/skeleton-filter-rail.mjs) is the global attribute the catalogue step made for the facet on the
// site, recorded by facet slug in `sites/<client>/build/catalogue.json` (`sites.<site>.attributes`, Spec 48 FR-48-92): the
// site's own record, else the record of a site it is a scratch copy of, else that of the test site a mirror copies
// (lib/site-targets.mjs::recordSites).
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { parseLogic, keyName, decodeEntities } from './intake-ast.mjs';
import { boundMenu } from './site-build-map.mjs';
import { templateKey } from './fact-key.mjs';
import { SERVED_ROOT } from './key-space.mjs';
import { recordSite } from './cache.mjs';
import { readTargets, recordSites } from './site-targets.mjs';

const IMAGE = /\.(svg|png|jpe?g|gif|webp|avif)$/i;
const sha = ( file ) => crypto.createHash( 'sha256' ).update( fs.readFileSync( file ) ).digest( 'hex' );
const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
const walk = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( d ) => ( d.isDirectory() ? ( 'node_modules' === d.name ? [] : walk( path.join( dir, d.name ) ) ) : [ path.join( dir, d.name ) ] ) ) : [] );

// { value -> [ image path relative to the handoff folder ] } from every script's `{ <value>: '<image path>' }` property.
export function sourceMaps( folder ) {
	const out = new Map();
	for ( const file of walk( folder ).filter( ( f ) => f.endsWith( '.js' ) ) ) {
		let idx;
		try {
			idx = parseLogic( fs.readFileSync( file, 'utf8' ) );
		} catch {
			continue;
		}
		for ( const p of idx.all.filter( ( n ) => 'ObjectProperty' === n.type && 'StringLiteral' === n.value?.type && IMAGE.test( n.value.value ) ) ) {
			const key = keyName( p );
			const rel = path.relative( folder, path.resolve( path.dirname( file ), p.value.value ) ).split( path.sep ).join( '/' );
			key && ! rel.startsWith( '..' ) && out.set( key, [ ...new Set( [ ...( out.get( key ) || [] ), rel ] ) ] );
		}
	}
	return out;
}

// The draft image an element draws, as a path inside the handoff folder: its <img> src, else the one file a script's
// source map names for a static attribute value of the element's own tag. The tag and the attributes are the fact
// record's (`view` is lib/skeleton-record.mjs::recordView; an element of a served inventory, whose root host is `Root`,
// is found under the entry draft's component, `rootComponent`); an element the record has no entry for reads its
// rendered tag and attributes. null when there is none or it is ambiguous.
export function logoFile( { e, maps, view = null, rootComponent = null } ) {
	const entry = view?.entry( e ) ?? ( view && rootComponent && SERVED_ROOT === e.template ? view.elements[ templateKey( { dc: rootComponent, tpl: e.tpl } ) ] : null ) ?? null;
	const tag = entry ? entry.template.realTag : e.tag;
	const stated = entry?.template.attrs ?? null;
	if ( 'img' === tag ) {
		const text = stated?.src;
		// A src that is only a binding is the value the render shows.
		const raw = null != text && ! /\{\{/.test( String( text ) ) ? text : e.attrs?.src;
		const src = String( raw ?? '' ).split( /[?#]/ )[ 0 ].replace( /^(?:\.{0,2}\/)+/, '' );
		return src && ! /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test( src ) ? src : null;
	}
	const values = Object.entries( stated ?? e.attrs ?? {} ).filter( ( [ name, v ] ) => ! /^(style|class|aria-label|data-|id$)/i.test( name ) && 'string' === typeof v && v && ! /[{}"]/.test( v ) ).map( ( [ , v ] ) => v );
	const files = [ ...new Set( values.flatMap( ( v ) => maps.get( v ) || [] ) ) ];
	return 1 === files.length ? files[ 0 ] : null;
}

// The media-map entry for a draft file: the site's entries whose source sha256 is the local file's bytes (a path is never
// matched by its tail). Returns { id, asset } or { reason }.
export function mediaEntry( { map, site, repo, folder, file } ) {
	const local = path.join( folder, file );
	if ( ! fs.existsSync( local ) ) {
		return { reason: `${ file } is not a file of the draft` };
	}
	const want = sha( local );
	const hits = ( map?.sites?.[ recordSite( site ) ]?.files || [] ).filter( ( f ) => f.sha256 === want && Number.isInteger( f.id ) );
	const ids = new Set( hits.map( ( h ) => h.id ) );
	if ( 1 === ids.size ) {
		return { id: hits[ 0 ].id, asset: hits[ 0 ].asset, ...( hits[ 0 ].url ? { url: hits[ 0 ].url } : {} ) };
	}
	return { reason: ids.size ? `${ file } matches different attachments (${ [ ...ids ].join( ', ' ) })` : `${ file } (sha256 ${ want.slice( 0, 8 ) }) is not in the media map for ${ recordSite( site ) }` };
}

// The media-map attachment of the picture a draft page draws at `src` (the <img> src as the draft states it, as the shop look reads it
// from the page): the file of the handoff folder the address names, chosen by its sha256 like the logo's. { hit: { id, url, asset } }
// or { reason }; an address outside the draft (a URL, a data address) is no file of it.
export function pictureOf( { repo, client, site, src } ) {
	const file = String( src ?? '' ).split( /[?#]/ )[ 0 ].replace( /^(?:\.{0,2}\/)+/, '' );
	const folder = path.join( repo, 'sites', client, 'handoff' );
	if ( ! file || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test( String( src ) ) ) {
		return { reason: `${ src || 'an empty address' } is not a file of the draft` };
	}
	const map = readJson( path.join( repo, 'sites', client, 'build', 'media-map.json' ) );
	if ( ! map ) {
		return { reason: `sites/${ client }/build/media-map.json does not exist (run media-upload.mjs)` };
	}
	const got = mediaEntry( { map, site, repo, folder, file } );
	return got.id ? { hit: { id: got.id, url: got.url, asset: got.asset } } : { reason: got.reason };
}

// What the skeleton carries for one client and site: { logo( e, view ) -> { id, asset, url } | { reason } | null, menu( kind, index, own ) -> id | null,
// navCurrent() -> whether the draft marks a header item as a page's own, items( kind, index, own ) -> { label: identifier }, attribute( slug ) -> { id } | { reason } | null, product( draftId ) -> { id } |
// { reason } | null (null when no site is named) }. `targets`: readTargets()'s object (a test passes its own). `liveMenus`: the
// site's own menus as [ { id, slug } ] (lib/skeleton-live-menus.mjs), or null when the site was not read: a recorded menu id the
// site still holds is kept, one it no longer holds is answered by the live menu of the same name (the slug the site build gave
// it), and a name with neither is answered null with no item identifiers, never a dead id (a scratch copy keeps the record of
// the site it was copied from while its own menus have other ids).
export function carriedIds( { repo, client, site, rootComponent = null, targets = null, liveMenus = null } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const folder = path.join( repo, 'sites', client, 'handoff' );
	const map = readJson( path.join( build, 'media-map.json' ) );
	// The site build records the menus it made under the site it ran on (lib/site-build-map.mjs::writeMenuMap), so a mirror's
	// own record wins, menu by menu, over the record of a site it is a scratch copy of and of the test site it mirrors (the same
	// places, nearest first, the catalogue is read from: lib/site-targets.mjs::recordSites).
	const where = site ? recordSites( site, targets || readTargets() ) : [];
	const menuSites = readJson( path.join( build, 'menu-map.json' ) )?.sites || {};
	const menuRecords = [ ...where ].reverse().map( ( x ) => menuSites[ x ] || {} );
	const menus = Object.assign( {}, ...menuRecords.map( ( r ) => r.menus || {} ) );
	const items = Object.assign( {}, ...menuRecords.map( ( r ) => r.items || {} ) );
	const sites = readJson( path.join( build, 'catalogue.json' ) )?.sites || {};
	const records = where.map( ( x ) => sites[ x ]?.attributes ).filter( Boolean );
	// A recorded menu id checked against the site's own menus: { id, kept } (kept: the recorded id is the site's own, so the
	// identifiers recorded for its items are too).
	const live = ( name, id ) => {
		if ( ! Array.isArray( liveMenus ) || null === id || liveMenus.some( ( m ) => m.id === id ) ) {
			return { id, kept: true };
		}
		return { id: liveMenus.find( ( m ) => m.slug === name )?.id ?? null, kept: false };
	};
	let maps = null;
	return {
		// Whether a site is named, so the menus record was read for it: a run with no site (what route-sweep compares) holds no
		// menus, which is no gap to report.
		menuRecord: !! site,
		// Whether the draft marks a header item as a page's own (sites/<client>/build/nav-current.json holds a page or product): the
		// header and drawer menu blocks then carry `markPageOwnItem`, which has no effect on a page that names no item.
		navCurrent: () => {
			const file = readJson( path.join( build, 'nav-current.json' ) );
			return !! site && Object.keys( { ...file?.pages, ...file?.products } ).length > 0;
		},
		logo: ( e, view = null ) => {
			if ( ! site || ! map || ! fs.existsSync( folder ) ) {
				return null;
			}
			maps ||= sourceMaps( folder );
			const file = logoFile( { e, maps, view, rootComponent } );
			return file ? mediaEntry( { map, site, repo, folder, file } ) : null;
		},
		menu: ( kind, index = 0, own = null ) => {
			const name = boundMenu( kind, Object.keys( menus ), index, own );
			const id = menus[ name ];
			return live( name, Number.isInteger( id ) && id > 0 ? id : null ).id;
		},
		// The identifier the menu blocks read for each top-level item of the menu a surface of `kind` binds, by the label it
		// shows ({} when the site recorded none): the `index`-th navigation group's menu of a drawer, `own` being the drawer
		// surface's menus in document order (lib/site-build-menus.mjs::surfaceMenus). WordPress records a label's `&` as an entity.
		items: ( kind, index = 0, own = null ) => {
			const name = boundMenu( kind, Object.keys( menus ), index, own );
			return live( name, menus[ name ] ).kept ? Object.fromEntries( Object.entries( items[ name ] || {} ).map( ( [ label, id ] ) => [ decodeEntities( label ), id ] ) ) : {};
		},
		attribute: ( slug ) => {
			if ( ! site ) {
				return null;
			}
			const id = records.map( ( r ) => r[ slug ] ).find( ( x ) => Number.isInteger( x ) && x > 0 );
			return id ? { id } : { reason: records.length ? `catalogue.json records no attribute for ${ slug } on ${ where.join( ' or ' ) }` : `catalogue.json records no attributes for ${ where.join( ' or ' ) } (run site-build.mjs --catalogue --apply on it)` };
		},
		// The product the catalogue step made for a draft product id (catalogue.json `sites.<site>.products.<draftId>.id`), the
		// site's own record, else the record of a site it is a scratch copy of, else that of the test site a mirror copies.
		product: ( draftId ) => {
			if ( ! site ) {
				return null;
			}
			const made = where.map( ( x ) => sites[ x ]?.products ).filter( Boolean );
			const id = made.map( ( r ) => r[ draftId ]?.id ).find( ( x ) => Number.isInteger( x ) && x > 0 );
			return id ? { id } : { reason: made.length ? `catalogue.json records no product for draft product ${ draftId } on ${ where.join( ' or ' ) }` : `catalogue.json records no products for ${ where.join( ' or ' ) } (run site-build.mjs --catalogue --apply on it)` };
		},
	};
}
