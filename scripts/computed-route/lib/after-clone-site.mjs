// What the check after a clone needs of a site before a page is opened: its surfaces with their walker configurations, one draft server
// per draft page, the clone's own address, and how a basket is filled. Reads the records of the checkout that ran the clone, writes nothing there.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { pathToFileURL } from 'url';
import { retargetLive } from '../../parity/lib/helpers.mjs';
import { loadDivergences } from '../../parity/lib/divergences.mjs';
import { serveSurfaceDraft } from './solve-draft.mjs';
import { holdSends, openSide } from './after-clone-read.mjs';
import { recordViews, recordUrls, setRecord } from './record-views.mjs';

const readJson = ( f ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : null );
export const saveView = ( dir, name, view ) => {
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, `${ name }.json.gz` ), zlib.gzipSync( JSON.stringify( view ), { level: zlib.constants.Z_BEST_SPEED } ) );
};
export const readView = ( file ) => JSON.parse( zlib.gunzipSync( fs.readFileSync( file ) ) );

// Presses the page's own add-to-basket button, and waits for the basket to hold the thing.
const addInPage = ( words ) => {
	const shown = ( e ) => e.getClientRects().length && ! e.disabled && 'true' !== e.getAttribute( 'aria-disabled' );
	const all = [ ...document.querySelectorAll( 'main button, main [role=button], main input[type=submit], button' ) ].filter( shown );
	const said = ( e ) => ( e.innerText || e.value || '' ).replace( /\s+/g, ' ' ).trim();
	const b = all.find( ( e ) => e.matches( '.single_add_to_cart_button,[name="add-to-cart"]' ) ) ?? all.find( ( e ) => words && said( e ) === words ) ?? all.find( ( e ) => /^add .*(basket|bag|cart)/i.test( said( e ) ) );
	b?.click();
	return b ? said( b ) : null;
};
// In the page: the products a basket page of the draft lists, each with the words of its line. A line starts with the thing's name and
// holds the controls of a line (one fewer, one more, remove) before the next one starts.
const listed = ( names ) => {
	const lines = ( document.querySelector( 'main' ) ?? document.body ).innerText.split( '\n' ).map( ( l ) => l.trim() ).filter( Boolean );
	const starts = lines.flatMap( ( l, i ) => {
		const name = names.filter( ( n ) => l.toLowerCase() === n.toLowerCase() || l.toLowerCase().startsWith( `${ n.toLowerCase() } ` ) ).sort( ( a, b ) => b.length - a.length )[ 0 ];
		return name && lines.slice( i + 1, i + 9 ).some( ( x ) => /^(remove|[−–-]|\+)$/i.test( x ) ) ? [ { name, i } ] : [];
	} );
	return [ ...new Set( starts.map( ( s ) => s.name ) ) ];
};
const press = async ( page, url ) => {
	await page.goto( url, { waitUntil: 'load' } );
	await page.waitForTimeout( 1200 );
	const pressed = await page.evaluate( addInPage, null );
	if ( ! pressed ) {
		throw new Error( `no add-to-basket button on ${ url }` );
	}
	return pressed;
};
const count = ( page ) => page.evaluate( () => fetch( '/wp-json/wc/store/v1/cart' ).then( ( r ) => r.json() ).then( ( j ) => j.items_count ).catch( () => 0 ) );

// A draft of one page forgets its basket when it loads: its product page's own button is pressed in the page itself, its panel closed again,
// and the page's own state is set after that.
export const fillInPage = ( state ) => async ( page, h ) => {
	await state( h );
	await page.waitForTimeout( 500 );
	await page.evaluate( addInPage, null );
	await page.waitForTimeout( 500 );
	await page.keyboard.press( 'Escape' );
};

// The filled basket of both sides, the same products in each: { draft(), clone( fresh ) }, each a browser's saved storage to open a page
// with. The draft's basket is its own, or is filled on its product page; the clone's is filled by pressing the add button of each product
// the draft's basket page lists, in its order. Pages that only look at the basket share one; a page that changes it asks for a `fresh` one.
function basketOf( { home, product, draftProduct, draftState, cart } ) {
	const memo = {};
	// A basket that could not be filled is filled anew for the next page that asks.
	const once = ( k, make ) => ( memo[ k ] ??= make().catch( ( e ) => {
		delete memo[ k ];
		throw e;
	} ) );
	const products = () => fetch( `${ home }/wp-json/wc/store/v1/products?per_page=100` ).then( ( r ) => r.json() ).then( ( l ) => l.map( ( p ) => ( { name: p.name.replace( /&#?\w+;/g, ' ' ).trim(), url: p.permalink } ) ) ).catch( () => [] );
	const draft = ( browser ) => once( 'draft', async () => {
		const before = draftProduct ? async ( page, h ) => {
			await h.goto( draftProduct );
			await page.waitForTimeout( 1200 );
			await page.evaluate( addInPage, null );
			await page.waitForTimeout( 1500 );
		} : null;
		const o = await openSide( browser, { cfg: cart.cfg, url: cart.draftUrl, side: 'draft', width: 1440, state: cart.cfg.states[ 0 ], before, first: draftState && fillInPage( draftState ) } );
		try {
			await o.page.waitForTimeout( 800 );
			const list = await products();
			const names = await o.page.evaluate( listed, list.map( ( p ) => p.name ) );
			return { storage: draftProduct ? await o.page.context().storageState() : null, wanted: names.map( ( n ) => list.find( ( p ) => p.name === n ) ) };
		} finally {
			await o.close();
		}
	} );
	const fill = async ( browser ) => {
		const { wanted } = await draft( browser );
		const ctx = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
		try {
			const page = await ctx.newPage();
			await holdSends( page );
			let held = 0;
			for ( const url of wanted.length ? wanted.map( ( p ) => p.url ) : [ product ] ) {
				const pressed = await press( page, url );
				let now = held;
				for ( let i = 0; i < 24 && now <= held; i++ ) {
					await page.waitForTimeout( 400 );
					now = await count( page );
				}
				if ( now <= held ) {
					throw new Error( `the basket did not take the product after pressing "${ pressed }" on ${ url }` );
				}
				held = now;
			}
			return await ctx.storageState();
		} finally {
			await ctx.close();
		}
	};
	return { first: draftState ? fillInPage( draftState ) : null, draft: async ( browser ) => ( await draft( browser ) ).storage, clone: ( browser, fresh ) => ( fresh ? fill( browser ) : once( 'clone', () => fill( browser ) ) ) };
}

// The other records of a shared template that draw a view of their own (lib/record-views.mjs), each with its own two addresses
// and, where the draft picks a record by a state key, the step that sets it.
function recordsOf( { repo, client, key, draftUrl, liveUrl } ) {
	const view = recordViews( { repo, client, key, liveUrl } );
	return ( view?.records || [] ).map( ( r ) => ( { id: r.id, ...recordUrls( view, r, { draftUrl, liveUrl } ), state: view.stateKey ? { name: `the ${ r.id } record`, draft: ( h ) => setRecord( h.page, view, r ), live: async () => {} } : null } ) );
}

// { surfaces: [ { key, cfg, draftUrl, liveUrl, basket, entries, shopForm, records } ], missing, close }
const HEADER = /(^|\/)sgs_header\//;
const SHOP_PAGE = /^(cart|checkout)$/;
// The header's basket panel with goods in it, where a run that was asked for the header leaves it shut: goods are put in only by way of the
// basket or the checkout page. A draft whose basket has a page of its own draws no such panel. `list`: surfaces.json, `only`: the pages asked for.
export function bagLeftShut( list, only ) {
	const all = Object.entries( list );
	const product = all.find( ( [ , e ] ) => 'single-product' === e.target?.template )?.[ 1 ];
	const shops = all.filter( ( [ , e ] ) => e.walker && SHOP_PAGE.test( e.target?.template ?? '' ) );
	const cart = shops.find( ( [ , e ] ) => 'cart' === e.target.template ) ?? shops[ 0 ];
	const own = cart?.[ 1 ].draftIndex && product?.draftIndex !== cart[ 1 ].draftIndex;
	if ( ! only || ! product?.walker || ! cart || own || shops.some( ( [ k ] ) => only.includes( k ) ) ) {
		return [];
	}
	return all.filter( ( [ k, e ] ) => only.includes( k ) && HEADER.test( e.tree ?? '' ) ).map( ( [ surface ] ) => ( { surface, state: 'with goods in the basket', width: null, why: `the panel the header's basket button opens was not opened with goods in it: this run was not asked for a page that fills the basket. Add ${ cart[ 0 ] } to --surfaces, or open it by hand` } ) );
}

export async function siteSurfaces( { repo, client, origin = null, only = null, cookies = null } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const list = readJson( path.join( build, 'surfaces.json' ) );
	if ( ! list ) {
		throw new Error( `${ build } holds no surfaces.json: name the checkout that ran the clone with --repo` );
	}
	const missing = bagLeftShut( list, only );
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
		surfaces.push( { key: s.key, entry: s.entry, cfg, draftUrl, liveUrl: cfg.live.url, server, cookies, basket: null, shopForm: 'checkout' === template( s ), entries: loadDivergences( s.file, s.cfg ), records: 'single-product' === template( s ) ? recordsOf( { repo, client, key: s.key, draftUrl, liveUrl: cfg.live.url } ) : [] } );
	}
	const product = surfaces.find( ( s ) => 'single-product' === s.entry.target?.template ) ?? null;
	const productEntry = list[ Object.keys( list ).find( ( k ) => 'single-product' === list[ k ].target?.template ) ];
	const productFile = productEntry?.walker && path.join( build, productEntry.walker );
	const productCfg = product?.cfg ?? ( productFile && fs.existsSync( productFile ) ? retargetLive( ( await import( pathToFileURL( productFile ) ) ).default, home ) : null );
	const shops = surfaces.filter( ( x ) => SHOP_PAGE.test( x.entry.target?.template ?? '' ) && productCfg );
	const cart = shops.find( ( x ) => 'cart' === template( x ) ) ?? shops[ 0 ];
	if ( cart ) {
		// A page of its own keeps its basket in the browser, filled on the draft's product page; a draft of one page is filled in the page.
		const own = productEntry.draftIndex !== cart.entry.draftIndex && cart.entry.draftIndex;
		const basket = basketOf( { home, cart, product: productCfg.live.url, draftProduct: own ? `${ new URL( cart.draftUrl ).origin }/${ encodeURIComponent( productEntry.draftIndex ) }` : null, draftState: own ? null : productCfg.states[ 0 ]?.draft ?? null } );
		shops.forEach( ( s ) => ( s.basket = basket ) );
		// A basket the draft fills in the page is one with no page of its own: with goods in it, it is drawn only by the header's own button.
		basket.first && surfaces.filter( ( s ) => HEADER.test( s.entry.tree ?? '' ) ).forEach( ( s ) => ( s.bag = basket ) );
	}
	return { surfaces, missing, home, close: () => Promise.all( [ ...servers.values() ].map( ( s ) => s?.close() ) ) };
}
