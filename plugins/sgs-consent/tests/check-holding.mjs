/**
 * Checks that what the owner held back is not fetched until a visitor agrees, on a running site with something held.
 *
 *   node plugins/sgs-consent/tests/check-holding.mjs <site address> [--page /path/] [--shots <folder>]
 *
 * Every request is logged. Google Maps and video hosts are reached for real once agreed, so the map can be seen;
 * analytics and advert hosts are answered locally, so nothing is counted. Each case has its own fresh browser profile,
 * and accepting adds a test row to the consent record.
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire( path.resolve( process.env.SGS_PLAYWRIGHT_FROM || 'plugins/sgs-blocks/package.json' ) );
const { chromium } = require( 'playwright' );

const args = process.argv.slice( 2 );
const site = args[ 0 ].replace( /\/$/, '' );
const option = ( name ) => ( args.includes( name ) ? args[ args.indexOf( name ) + 1 ] : null );
const where = site + ( option( '--page' ) || '/' );
const shots = option( '--shots' );
const MAPS = /\/\/(maps\.google\.[a-z.]+|maps\.googleapis\.com|maps\.gstatic\.com|(www\.)?google\.[a-z.]+\/maps)/;
const TRACKERS = /\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|doubleclick\.net|connect\.facebook\.net|hotjar\.com|clarity\.ms)\//;

const results = [];
const check = ( name, pass, detail = '' ) => results.push( { name, pass: !! pass, detail: String( detail ) } );
const browser = await chromium.launch();

async function visit( { width = 1440, html, js = true } = {}, run ) {
	const context = await browser.newContext( { viewport: { width, height: 900 }, javaScriptEnabled: js, ignoreHTTPSErrors: true } );
	const seen = { requests: [], errors: [] };
	context.on( 'request', ( request ) => seen.requests.push( request.url() ) );
	await context.route( TRACKERS, ( route ) =>
		route.fulfill( { contentType: 'text/javascript', body: '(window.sgsStub=window.sgsStub||[]).push(document.currentScript.src);' } )
	);
	if ( html ) {
		// One saved copy of the page for every visit, as a page cache serves it.
		await context.route( where, ( route ) => route.fulfill( { contentType: 'text/html; charset=utf-8', body: html } ) );
	}
	const page = await context.newPage();
	page.on( 'pageerror', ( error ) => seen.errors.push( error.message ) );
	const go = async () => {
		await page.goto( where, { waitUntil: 'load', timeout: 60000 } );
		await page.evaluate( () => window.scrollTo( 0, document.body.scrollHeight ) );
		await page.waitForTimeout( 2500 );
	};
	try {
		await run( { page, context, seen, go } );
	} finally {
		await context.close();
	}
}

const state = ( page ) =>
	page.evaluate( () => ( {
		held: Array.from( document.querySelectorAll( '[data-sgs-hold]' ), ( el ) => ( {
			tag: el.tagName,
			key: el.getAttribute( 'data-sgs-hold' ),
			category: el.getAttribute( 'data-sgs-category' ),
			address: el.getAttribute( 'data-sgs-src' ) || el.getAttribute( 'data-sgs-href' ) || '',
		} ) ),
		frames: Array.from( document.querySelectorAll( 'iframe[data-sgs-hold], iframe[data-sgs-released]' ), ( el ) => {
			const box = el.getBoundingClientRect();
			return { src: el.getAttribute( 'src' ), width: Math.round( box.width ), height: Math.round( box.height ) };
		} ),
		ask: window.sgsConsentConfig?.ask,
		banner: ! document.getElementById( 'sgs-consent' )?.hidden,
		stub: window.sgsStub || [],
		stored: localStorage.getItem( 'sgs_consent_v1' ),
	} ) );

// What the page holds, read once: its addresses are what no request may reach before a yes.
let first;
let saved;
await visit( {}, async ( { page, go, context } ) => {
	saved = await ( await context.request.get( where ) ).text();
	await go();
	first = await state( page );
} );
if ( ! first.held.length ) {
	console.error( 'Nothing is held back on this page: choose something to hold under Settings, Cookie consent.' );
	await browser.close();
	process.exit( 2 );
}
const hosts = [ ...new Set( first.held.filter( ( one ) => one.address ).map( ( one ) => new URL( one.address, where ).host ) ) ];
const early = ( requests ) => requests.filter( ( url ) => MAPS.test( url ) || hosts.includes( new URL( url ).host ) );
const maps = ( requests ) => requests.filter( ( url ) => MAPS.test( url ) );
const hasMap = first.held.some( ( one ) => one.key === 'google-maps' );
const mapFrame = 'iframe[data-sgs-hold="google-maps"]';
const scripts = first.held.filter( ( one ) => one.tag === 'SCRIPT' );
console.log( `held on ${ where }: ${ first.held.map( ( one ) => `${ one.tag.toLowerCase() } ${ one.key } (${ one.category })` ).join( ', ' ) }` );

for ( const width of [ 375, 1440 ] ) {
	await visit( { width }, async ( { page, seen, go } ) => {
		await go();
		const now = await state( page );
		check( `${ width }px: nothing held, and no Google Maps host, is asked for before a yes`, early( seen.requests ).length === 0, early( seen.requests ) );
		check( `${ width }px: held scripts have not run`, now.stub.length === 0, now.stub );
		check( `${ width }px: the banner asks about every held category`, now.banner && first.held.every( ( one ) => now.ask.includes( one.category ) ), now.ask );
		if ( ! hasMap ) {
			return;
		}
		await page.click( '[data-sgs-consent="reject"]' );
		const inside = page.frameLocator( mapFrame ).first();
		const button = inside.getByRole( 'button', { name: 'Load map' } );
		const box = await button.boundingBox();
		check( `${ width }px: the Load map button is at least 44px each way`, box && box.width >= 44 && box.height >= 44, JSON.stringify( box ) );
		const link = await inside.locator( 'a' ).getAttribute( 'href' );
		check( `${ width }px: the placeholder links to directions`, link.startsWith( 'https://www.google.com/maps/' ), link );
		const ratio = await inside.locator( 'button' ).evaluate( ( el ) => {
			const light = ( colour ) => {
				const [ r, g, b ] = colour.match( /\d+/g ).slice( 0, 3 ).map( ( n ) => ( n / 255 <= 0.04045 ? n / 255 / 12.92 : ( ( n / 255 + 0.055 ) / 1.055 ) ** 2.4 ) );
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			};
			const pair = ( one, two ) => ( Math.max( light( one ), light( two ) ) + 0.05 ) / ( Math.min( light( one ), light( two ) ) + 0.05 );
			const own = getComputedStyle( el );
			const body = getComputedStyle( el.ownerDocument.body );
			return [ pair( own.color, own.backgroundColor ), pair( body.color, body.backgroundColor ) ];
		} );
		check( `${ width }px: button and text contrast are at least 4.5 to 1`, ratio.every( ( value ) => value >= 4.5 ), ratio );
		const before = ( await state( page ) ).frames[ 0 ];
		if ( shots ) {
			await page.locator( mapFrame ).first().scrollIntoViewIfNeeded();
			await page.screenshot( { path: path.join( shots, `placeholder-${ width }.png` ) } );
		}
		// By keyboard: from the frame, Tab reaches the button and Enter presses it.
		await page.locator( mapFrame ).first().focus();
		await page.keyboard.press( 'Tab' );
		check( `${ width }px: the Tab key reaches the button`, await inside.locator( 'button' ).evaluate( ( el ) => el.ownerDocument.activeElement === el ) );
		check( `${ width }px: still nothing asked for before the press, after Reject`, early( seen.requests ).length === 0, early( seen.requests ) );
		await page.keyboard.press( 'Enter' );
		await page.waitForTimeout( 4000 );
		const after = await state( page );
		check( `${ width }px: the map is asked for after the button`, maps( seen.requests ).length > 0 );
		check( `${ width }px: the map takes the placeholder's place at the same size`, after.frames[ 0 ].src && after.frames[ 0 ].width === before.width && after.frames[ 0 ].height === before.height, JSON.stringify( [ before, after.frames[ 0 ] ] ) );
		check( `${ width }px: the focus stays on the map`, await page.evaluate( () => document.activeElement.hasAttribute( 'data-sgs-released' ) ) );
		check( `${ width }px: the button loads that service only`, after.held.every( ( one ) => one.key !== 'google-maps' ) && after.held.length === first.held.filter( ( one ) => one.key !== 'google-maps' ).length && after.stub.length === 0, JSON.stringify( after.held ) );
		if ( shots ) {
			await page.screenshot( { path: path.join( shots, `map-${ width }.png` ) } );
		}
		seen.requests.length = 0;
		await go();
		check( `${ width }px: the button's choice survives a reload`, maps( seen.requests ).length > 0 && ( await page.locator( mapFrame ).count() ) === 0 );
		await page.locator( 'a[href$="#cookie-settings"]' ).last().click();
		const reloaded = page.waitForEvent( 'load' );
		await page.click( '[data-sgs-consent="reject"]' );
		await reloaded;
		// The old page's map goes on asking until it is gone, so the count starts with a fresh visit.
		seen.requests.length = 0;
		await go();
		check( `${ width }px: Reject under Cookie settings takes the map away again`, ( await page.locator( mapFrame ).count() ) > 0 && maps( seen.requests ).length === 0, maps( seen.requests ) );
		check( `${ width }px: nothing broke on the page`, seen.errors.length === 0, seen.errors );
	} );
}

for ( const [ label, html ] of [ [ 'live page', null ], [ 'one cached copy', saved ] ] ) {
	await visit( { html }, async ( { page, seen, go } ) => {
		await go();
		check( `${ label }: nothing held is asked for before a yes`, early( seen.requests ).length === 0, early( seen.requests ) );
		await page.click( '[data-sgs-consent="accept"]' );
		await page.waitForTimeout( 4000 );
		let now = await state( page );
		check( `${ label }: Accept puts back everything held`, now.held.length === 0, JSON.stringify( now.held ) );
		check( `${ label }: the map is asked for after Accept`, ! hasMap || maps( seen.requests ).length > 0 );
		check( `${ label }: held scripts run after Accept`, ! scripts.length || now.stub.length > 0 || scripts.every( ( one ) => ! one.address ), now.stub );
		seen.requests.length = 0;
		await go();
		now = await state( page );
		check( `${ label }: the yes survives a reload`, ! now.banner && now.held.length === 0 && ( ! hasMap || maps( seen.requests ).length > 0 ), JSON.stringify( now.held ) );
		check( `${ label }: nothing broke`, seen.errors.length === 0, seen.errors );
	} );
	await visit( { html }, async ( { page, seen, go } ) => {
		await go();
		await page.click( '[data-sgs-consent="reject"]' );
		await go();
		const now = await state( page );
		check( `${ label }: after Reject and a reload, nothing held is asked for`, early( seen.requests ).length === 0 && now.held.length === first.held.length && now.stub.length === 0, early( seen.requests ) );
	} );
}

await visit( { js: false }, async ( { page, seen } ) => {
	await page.goto( where, { waitUntil: 'load' } );
	await page.evaluate( () => window.scrollTo( 0, document.body.scrollHeight ) );
	await page.waitForTimeout( 2500 );
	check( 'with JavaScript off, nothing held is asked for', early( seen.requests ).length === 0, early( seen.requests ) );
	if ( hasMap ) {
		const inside = page.frameLocator( mapFrame ).first();
		check( 'with JavaScript off, the directions link shows and no dead button does', ( await inside.locator( 'a' ).isVisible() ) && ! ( await inside.locator( 'button' ).isVisible() ) );
	}
} );

await browser.close();
const failed = results.filter( ( result ) => ! result.pass );
results.forEach( ( result ) => console.log( `${ result.pass ? 'pass' : 'FAIL' }  ${ result.name }${ result.pass ? '' : '  [' + result.detail + ']' }` ) );
console.log( `${ where }: ${ results.length - failed.length } of ${ results.length } passed` );
process.exit( failed.length ? 1 : 0 );
