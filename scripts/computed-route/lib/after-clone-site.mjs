// What the check after a clone needs of a site before a page is opened: its surfaces with their walker configurations, one draft server
// per draft page, the clone's own address, and how a basket is filled. Reads the records of the checkout that ran the clone, writes nothing there.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL } from 'url';
import { retargetLive } from '../../parity/lib/helpers.mjs';
import { loadDivergences } from '../../parity/lib/divergences.mjs';
import { serveSurfaceDraft } from './solve-draft.mjs';

const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );
export const saveView = ( dir, name, view ) => {
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, `${ name }.json.gz` ), zlib.gzipSync( JSON.stringify( view ), { level: 1 } ) );
};
export const readView = ( file ) => JSON.parse( zlib.gunzipSync( fs.readFileSync( file ) ) );

// Presses the page's own add-to-basket button, and waits for the basket to hold the thing.
const addInPage = ( words ) => {
	const shown = ( e ) => e.getClientRects().length && ! e.disabled && 'true' !== e.getAttribute( 'aria-disabled' );
	const all = [ ...document.querySelectorAll( 'main button, main [role=button], main input[type=submit], button' ) ].filter( shown );
	const said = ( e ) => ( e.innerText || e.value || '' ).replace( /\s+/g, ' ' ).trim();
	const b = document.querySelector( '.single_add_to_cart_button,[name="add-to-cart"]' ) ?? all.find( ( e ) => words && said( e ) === words ) ?? all.find( ( e ) => /^add .*(basket|bag|cart)/i.test( said( e ) ) );
	b?.click();
	return b ? said( b ) : null;
};
const fillFrom = ( url ) => async ( page, h ) => {
	await h.goto( url );
	await page.waitForTimeout( 1500 );
	const pressed = await page.evaluate( addInPage, null );
	if ( ! pressed ) {
		throw new Error( `no add-to-basket button on ${ url }` );
	}
	await page.waitForTimeout( 2500 );
};

// { surfaces: [ { key, cfg, draftUrl, liveUrl, before, entries, shopForm } ], missing, close }
export async function siteSurfaces( { repo, client, origin = null, only = null, cookies = null } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const list = readJson( path.join( build, 'surfaces.json' ) );
	if ( ! list ) {
		throw new Error( `${ build } holds no surfaces.json: name the checkout that ran the clone with --repo` );
	}
	const missing = [];
	const out = [];
	for ( const [ key, entry ] of Object.entries( list ) ) {
		if ( only && ! only.includes( key ) ) {
			continue;
		}
		const file = entry.walker && path.join( build, entry.walker );
		if ( ! file || ! fs.existsSync( file ) ) {
			missing.push( { surface: key, state: 'every state', width: null, why: entry.noDraft ? 'the draft has no such page: nothing to compare it with' : 'no walker configuration: this surface was not filled from a draft page' } );
			continue;
		}
		out.push( { key, entry, file, cfg: ( await import( pathToFileURL( file ) ) ).default } );
	}
	// A surface recorded on another site's address is opened on the clone.
	const count = {};
	out.forEach( ( s ) => ( count[ new URL( s.cfg.live.url ).origin ] = ( count[ new URL( s.cfg.live.url ).origin ] ?? 0 ) + 1 ) );
	const home = origin ?? Object.keys( count ).sort( ( a, b ) => count[ b ] - count[ a ] )[ 0 ];
	const servers = new Map();
	const surfaces = [];
	const template = ( s ) => s.entry.target?.template;
	for ( const s of out ) {
		const at = `${ s.entry.draftDir }|${ s.entry.draftIndex ?? '' }`;
		if ( ! servers.has( at ) ) {
			servers.set( at, await serveSurfaceDraft( { repo, client, key: s.key } ) );
		}
		const server = servers.get( at );
		if ( ! server ) {
			missing.push( { surface: s.key, state: 'every state', width: null, why: 'no draft page is recorded for it' } );
			continue;
		}
		const recorded = new URL( s.cfg.draft.url );
		const draftUrl = `${ new URL( server.url ).origin }${ recorded.pathname }${ recorded.search }${ recorded.hash }`;
		const cfg = retargetLive( s.cfg, home );
		surfaces.push( { key: s.key, entry: s.entry, cfg, draftUrl, liveUrl: cfg.live.url, server, cookies, before: null, shopForm: 'checkout' === template( s ), entries: loadDivergences( s.file, s.cfg ), } );
	}
	const product = surfaces.find( ( s ) => 'single-product' === s.entry.target?.template ) ?? null;
	const productEntry = list[ Object.keys( list ).find( ( k ) => 'single-product' === list[ k ].target?.template ) ];
	const productFile = productEntry?.walker && path.join( build, productEntry.walker );
	const productCfg = product?.cfg ?? ( productFile && fs.existsSync( productFile ) ? retargetLive( ( await import( pathToFileURL( productFile ) ) ).default, home ) : null );
	for ( const s of surfaces.filter( ( x ) => /^(cart|checkout)$/.test( x.entry.target?.template ?? '' ) && productCfg ) ) {
		// A page of its own keeps its basket in the browser, filled on the draft's product page; a draft of one page holds its own.
		const own = productEntry.draftIndex !== s.entry.draftIndex && s.entry.draftIndex;
		s.before = { draft: own ? fillFrom( `${ new URL( s.draftUrl ).origin }/${ encodeURIComponent( productEntry.draftIndex ) }` ) : null, clone: fillFrom( productCfg.live.url ) };
	}
	return { surfaces, missing, home, close: () => Promise.all( [ ...servers.values() ].map( ( s ) => s?.close() ) ) };
}
