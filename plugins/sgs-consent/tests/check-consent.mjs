/**
 * Checks the cookie banner on a running site, as visitors use it.
 *
 *   node plugins/sgs-consent/tests/check-consent.mjs <site address> [--shots <folder>] [--expect statistics,marketing]
 *        [--map <name>=<host>]   (opens a made-up address, for a local copy whose cookies need a real-looking one)
 *
 * Each case runs in its own fresh browser, all at once. Google's own servers are answered locally, so nothing is sent to a real
 * Analytics account; add --real-google to let the tag through (the check to run on a client's site after a switch, with
 * their agreement, because it counts as a visit).
 *
 * It reads the site's own settings from the page, so it works with one category or two and with any tag.
 */
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire( path.resolve( process.env.SGS_PLAYWRIGHT_FROM || 'plugins/sgs-blocks/package.json' ) );
const { chromium } = require( 'playwright' );

const args = process.argv.slice( 2 );
const site = args[ 0 ].replace( /\/$/, '' );
const option = ( name ) => ( args.includes( name ) ? args[ args.indexOf( name ) + 1 ] : null );
const shots = option( '--shots' );
const expect = option( '--expect' );
const realGoogle = args.includes( '--real-google' );
const TRACKERS =
	/googletagmanager\.com|google-analytics\.com|doubleclick\.net|googleadservices\.com|connect\.facebook\.net|clarity\.ms|hotjar\.com|analytics\.tiktok\.com|cookieyes\.com/;
const TRACKING_COOKIE = /^(_ga|_gid|_gcl|_fbp|_fbc|_ttp|_clck|sbjs_)/;

const results = [];
const check = ( name, pass, detail = '' ) => results.push( { name, pass: !! pass, detail: String( detail ) } );

const map = option( '--map' );
const browser = await chromium.launch( map ? { args: [ `--host-resolver-rules=MAP ${ map.replace( '=', ' ' ) }` ] } : {} );

async function visit( { width = 1440, storage, js = true } = {}, run ) {
	const context = await browser.newContext( { viewport: { width, height: 800 }, javaScriptEnabled: js, ignoreHTTPSErrors: true } );
	const seen = { trackers: [], logs: [], errors: [] };
	const page = await context.newPage();
	page.on( 'pageerror', ( error ) => seen.errors.push( error.message ) );
	page.on( 'response', ( response ) => {
		if ( response.url().includes( 'sgs-consent/v1/log' ) ) {
			seen.logs.push( { status: response.status(), body: JSON.parse( response.request().postData() || '{}' ) } );
		}
	} );
	await context.route( TRACKERS, ( route ) => {
		seen.trackers.push( route.request().url() );
		if ( realGoogle ) {
			return route.continue();
		}
		// Stands in for Google's script: sets the cookie the real one would.
		return route.fulfill( { contentType: 'text/javascript', body: 'document.cookie="_ga=GA1.1.1.1;path=/";' } );
	} );
	if ( storage ) {
		await context.addInitScript( ( value ) => {
			if ( ! sessionStorage.getItem( 'seeded' ) ) {
				sessionStorage.setItem( 'seeded', '1' );
				localStorage.setItem( 'sgs_consent_v1', JSON.stringify( value ) );
			}
		}, storage );
	}
	const go = async ( where = '/' ) => {
		await page.goto( site + where, { waitUntil: 'load', timeout: 45000 } );
		await page.waitForTimeout( 700 );
	};
	const state = () =>
		page.evaluate( () => ( {
			open: ! document.getElementById( 'sgs-consent' )?.hidden,
			ask: window.sgsConsentConfig?.ask,
			tag: window.sgsConsentConfig?.tag,
			order: window.sgsConsentConfig?.order,
			days: window.sgsConsentConfig?.days,
			stored: JSON.parse( localStorage.getItem( 'sgs_consent_v1' ) ),
			api: window.wp_has_consent
				? { statistics: window.wp_has_consent( 'statistics' ), marketing: window.wp_has_consent( 'marketing' ) }
				: null,
			attribution: window.wc_order_attribution ? window.wc_order_attribution.params.allowTracking : null,
			google: ( window.dataLayer || [] )
				.filter( ( entry ) => entry[ 0 ] === 'consent' )
				.map( ( entry ) => ( { kind: entry[ 1 ], ...entry[ 2 ] } ) ),
		} ) );
	const cookies = async () => ( await context.cookies() ).map( ( cookie ) => cookie.name );
	/* Waits for the site's own reply, which a busy shop can take seconds over. */
	const recorded = async ( count ) => {
		for ( let i = 0; i < 100 && seen.logs.length < count; i++ ) {
			await page.waitForTimeout( 150 );
		}
	};
	const press = async ( name ) => {
		await page.click( `[data-sgs-consent="${ name }"]` );
		await page.waitForTimeout( 900 );
	};
	try {
		await run( { page, context, seen, go, state, cookies, press, recorded } );
	} finally {
		await context.close();
	}
}

const shoot = ( page, name ) => ( shots ? page.screenshot( { path: path.join( shots, name + '.png' ) } ) : null );
const tracking = ( names ) => names.filter( ( name ) => TRACKING_COOKIE.test( name ) );

const cases = {
	'before any choice': async () =>
		visit( {}, async ( { page, seen, go, state, cookies } ) => {
			await go();
			const now = await state();
			check( 'the banner asks', now.open );
			if ( expect ) {
				check( 'it asks about the expected categories', now.ask.join() === expect, now.ask );
			}
			check( 'no tracker is contacted before a choice', seen.trackers.length === 0, seen.trackers );
			check( 'no tracking or consent cookie is set before a choice', ! ( await cookies() ).some( ( name ) => TRACKING_COOKIE.test( name ) || name.startsWith( 'wp_consent_' ) ), await cookies() );
			check( 'Google starts as denied', now.google[ 0 ]?.kind === 'default' && now.google[ 0 ].analytics_storage === 'denied' && now.google[ 0 ].ad_storage === 'denied' );
			check( 'other plugins are told no', ! now.api || ( ! now.api.statistics && ! now.api.marketing ), JSON.stringify( now.api ) );
			check( 'the shared consent system is running', now.api );
			check( 'shop order tracking is off', ! now.attribution, now.attribution );
			check( 'opening it did not take the focus', await page.evaluate( () => document.activeElement === document.body ) );
			check( 'nothing broke on the page', seen.errors.length === 0, seen.errors );
			await shoot( page, 'desktop' );
		} ),

	reject: async () =>
		visit( {}, async ( { seen, go, state, cookies, press } ) => {
			await go();
			await press( 'reject' );
			check( 'Reject closes the banner', ! ( await state() ).open );
			await go();
			const now = await state();
			check( 'Reject is remembered', ! now.open && now.stored && ! now.stored.statistics && ! now.stored.marketing );
			check( 'after Reject no tracker is contacted', seen.trackers.length === 0, seen.trackers );
			check( 'after Reject no tracking cookie is set', tracking( await cookies() ).length === 0, await cookies() );
			check( 'someone who only rejects is not recorded', seen.logs.length === 0 && ! now.stored.ref );
		} ),

	'accept, then withdraw': async () =>
		visit( {}, async ( { page, seen, go, state, cookies, press, recorded } ) => {
			await go();
			await press( 'accept' );
			let now = await state();
			const asked = now.ask;
			check( 'Accept closes the banner', ! now.open );
			check( 'Accept turns on exactly what was asked', now.ask.every( ( category ) => now.stored[ category ] ) && now.stored.marketing === asked.includes( 'marketing' ) );
			check( 'after Accept the Google tag loads once', ! now.tag || seen.trackers.filter( ( url ) => url.includes( now.tag ) ).length === 1, seen.trackers );
			check( 'other plugins are told yes', now.api && asked.every( ( category ) => now.api[ category ] ) && now.api.marketing === asked.includes( 'marketing' ), JSON.stringify( now.api ) );
			check( 'shop order tracking follows its category', now.attribution === null || !! now.attribution === now.stored[ now.order ], now.attribution );
			await recorded( 1 );
			check( 'the yes is recorded', seen.logs.length === 1 && seen.logs[ 0 ].status === 201, JSON.stringify( seen.logs ) );
			const reference = now.stored.ref;

			seen.trackers.length = 0;
			await go();
			now = await state();
			check( 'on the next page the tag loads without asking', ! now.open && ( ! now.tag || seen.trackers.some( ( url ) => url.includes( now.tag ) ) ) );
			check( 'Google is told yes before any tag runs', now.google[ 1 ]?.kind === 'update' && ( now.google[ 1 ].analytics_storage === 'granted' ) === asked.includes( 'statistics' ) );

			const links = await page.locator( 'a[href$="#cookie-settings"]' ).count();
			check( 'the page has a Cookie settings link', links > 0 );
			await page.locator( 'a[href$="#cookie-settings"]' ).last().click();
			await page.waitForTimeout( 200 );
			check( 'the link reopens the banner and says what was chosen', ( await state() ).open && ( await page.locator( '[data-sgs-consent-now]' ).isVisible() ) );
			check( 'reopening moves the focus to the banner', await page.evaluate( () => document.activeElement.id === 'sgs-consent' ) );
			await page.keyboard.press( 'Escape' );
			check( 'Escape closes it and returns the focus to the link', ! ( await state() ).open && ( await page.evaluate( () => document.activeElement.getAttribute( 'href' )?.endsWith( '#cookie-settings' ) ) ) );

			await page.locator( 'a[href$="#cookie-settings"]' ).last().click();
			seen.trackers.length = 0;
			const reloaded = page.waitForEvent( 'load' );
			await page.click( '[data-sgs-consent="reject"]' );
			await reloaded;
			await page.waitForTimeout( 700 );
			now = await state();
			check( 'withdrawing reloads the page with tracking off', ! now.open && ! now.stored.statistics && ! now.stored.marketing && seen.trackers.length === 0, seen.trackers );
			check( 'withdrawing deletes the tracking cookies', tracking( await cookies() ).length === 0, await cookies() );
			await recorded( 2 );
			check( 'the withdrawal is recorded against the same reference', seen.logs.length === 2 && seen.logs[ 1 ].status === 201 && seen.logs[ 1 ].body.reference === reference && ! seen.logs[ 1 ].body.statistics );
			check( 'the reference is then forgotten by the browser', ! now.stored.ref );
			check( 'nothing broke along the way', seen.errors.length === 0, seen.errors );
		} ),

	'a shop keeps the advert that brought someone': async () =>
		visit( {}, async ( { page, context, go, state, press } ) => {
			// WooCommerce 11.4 stores only the current source, earlier versions the first one too.
			const source = async () => decodeURIComponent( ( await context.cookies() ).find( ( cookie ) => cookie.name === 'sbjs_current' )?.value || '' );
			await go( '/?utm_source=advert&utm_medium=cpc' );
			const now = await state();
			if ( now.attribution === null ) {
				return;
			}
			await press( 'accept' );
			check( 'the advert is stored after Accept', ( await source() ).includes( 'src=advert' ), await source() );
			await page.goto( site + '/', { referer: site + '/' } );
			await page.waitForTimeout( 900 );
			check( 'the advert is still stored on the next page', ( await source() ).includes( 'src=advert' ), await source() );
		} ),

	'two tabs': async () =>
		visit( {}, async ( { page, context, seen, go, press, state } ) => {
			await go();
			const other = await context.newPage();
			await other.goto( site + '/', { waitUntil: 'load' } );
			await other.waitForTimeout( 700 );
			await press( 'accept' );
			check( 'answering in one tab closes the banner in the other', ! ( await other.locator( '#sgs-consent' ).isVisible() ) );
			const there = await other.evaluate( () => ( {
				google: ( window.dataLayer || [] ).filter( ( entry ) => entry[ 0 ] === 'consent' ).map( ( entry ) => entry[ 1 ] ),
				attribution: window.wc_order_attribution ? !! window.wc_order_attribution.params.allowTracking : null,
			} ) );
			const now = await state();
			const loads = seen.trackers.filter( ( url ) => now.tag && url.includes( now.tag ) ).length;
			check( 'and switches on there what was accepted', there.google.includes( 'update' ) && ( there.attribution === null || there.attribution === now.stored[ now.order ] ) && ( ! now.tag || loads === 2 ), JSON.stringify( { ...there, loads } ) );
			await other.reload( { waitUntil: 'load' } );
			await other.waitForTimeout( 700 );
			await page.locator( 'a[href$="#cookie-settings"]' ).last().click();
			const restarts = ( tab ) => tab.waitForEvent( 'domcontentloaded', { timeout: 30000 } ).then( () => true, () => false );
			const reloaded = Promise.all( [ restarts( other ), restarts( page ) ] );
			await page.click( '[data-sgs-consent="reject"]' );
			check( 'withdrawing in one tab restarts the other without tracking', ( await reloaded )[ 0 ] );
			await page.waitForTimeout( 700 );
			check( 'and it stays withdrawn', ! ( await state() ).stored.statistics );
		} ),

	'marketing only': async () =>
		visit( {}, async ( { page, seen, go, state, press, cookies } ) => {
			await go();
			const { ask, tag } = await state();
			if ( ask.length < 2 ) {
				return;
			}
			await page.evaluate( () => [ '_ga', '_ga_TEST', '_gac_TEST' ].forEach( ( name ) => ( document.cookie = name + '=1;path=/' ) ) );
			await press( 'choose' );
			await page.check( '#sgs-consent-choices input[value="marketing"]' );
			await press( 'save' );
			const left = await cookies();
			check( 'refusing Analytics deletes its cookies and keeps the accepted advert ones', left.includes( '_gac_TEST' ) && ! left.includes( '_ga_TEST' ), left );
			if ( ! tag ) {
				return;
			}
			const loads = seen.trackers.some( ( url ) => url.includes( tag ) );
			check( 'an Analytics tag stays off without the Analytics yes; a Tag Manager one loads', loads === tag.startsWith( 'GTM-' ), seen.trackers );
		} ),

	'choosing one of two': async () =>
		visit( { width: 390 }, async ( { page, go, state, press, seen, recorded } ) => {
			await go();
			if ( ( await state() ).ask.length < 2 ) {
				return;
			}
			await press( 'choose' );
			check( 'no box is ticked for the visitor', ( await page.locator( '#sgs-consent-choices input:checked' ).count() ) === 0 );
			await shoot( page, 'phone-choose' );
			await page.check( '#sgs-consent-choices input[value="statistics"]' );
			await press( 'save' );
			const now = await state();
			check( 'saving one choice turns on only that one', now.stored.statistics && ! now.stored.marketing && now.api.statistics && ! now.api.marketing );
			check( 'Google is told the same', now.google.at( -1 ).analytics_storage === 'granted' && now.google.at( -1 ).ad_storage === 'denied' );
			await recorded( 1 );
			check( 'one choice is recorded as one', seen.logs[ 0 ]?.body.statistics === true && seen.logs[ 0 ]?.body.marketing === false );
		} ),

	'an old or partial choice': async () => {
		const day = 864e5;
		const yes = { statistics: true, marketing: true, ref: '00000000-0000-4000-8000-000000000000' };
		await Promise.all( [
			visit( { storage: { ...yes, at: Date.now() - 183 * day, asked: [ 'statistics', 'marketing' ] } }, async ( { page, seen, go, state, press, cookies, recorded } ) => {
				await go();
				check( 'a choice older than six months is asked again, with tracking off', ( await state() ).open && seen.trackers.length === 0, seen.trackers );
				await page.evaluate( () => ( document.cookie = '_ga=GA1.1.old;path=/' ) );
				await press( 'reject' );
				await recorded( 1 );
				check( 'rejecting then deletes the cookies the old yes left', tracking( await cookies() ).length === 0, await cookies() );
				check( 'and is recorded against the old yes', seen.logs[ 0 ]?.body.reference === yes.ref && ! seen.logs[ 0 ].body.statistics, JSON.stringify( seen.logs ) );
			} ),
			visit( { storage: { ...yes, at: Date.now() - 181 * day, asked: [ 'statistics', 'marketing' ] } }, async ( { go, state } ) => {
				await go();
				check( 'a choice under six months old still stands', ! ( await state() ).open );
			} ),
			visit( { storage: { ...yes, at: Date.now(), asked: [] } }, async ( { seen, go, state } ) => {
				await go();
				check( 'a site that starts asking about something new asks again', ( await state() ).open && seen.trackers.length === 0 );
			} ),
		] );
	},

	'phones and small screens': async () => {
		await Promise.all(
			[ 320, 390, 768 ].map( ( width ) =>
				visit( { width }, async ( { page, go } ) => {
					await go();
					const box = await page.evaluate( () => {
						const banner = document.getElementById( 'sgs-consent' ).getBoundingClientRect();
						const buttons = Array.from( document.querySelectorAll( '#sgs-consent [data-sgs-consent]:not([hidden])' ) ).map( ( b ) => b.getBoundingClientRect() );
						return {
							inside: banner.left >= 0 && banner.right <= window.innerWidth && banner.top >= 0 && banner.bottom <= window.innerHeight,
							tall: buttons.every( ( b ) => b.height >= 44 ),
							same: Math.abs( buttons[ 0 ].width - buttons[ 1 ].width ) < 1,
							height: Math.round( banner.height ),
						};
					} );
					check( `at ${ width }px the banner fits, and Reject and Accept are the same size`, box.inside && box.tall && box.same, JSON.stringify( box ) );
					await shoot( page, `phone-${ width }` );
				} )
			)
		);
	},

	'without JavaScript': async () =>
		visit( { js: false }, async ( { page, seen, go } ) => {
			await go();
			check( 'with JavaScript off there is no banner and no tracker', ! ( await page.locator( '#sgs-consent' ).isVisible() ) && seen.trackers.length === 0 );
		} ),

	'the record refuses bad posts': async () => {
		const context = await browser.newContext( { ignoreHTTPSErrors: true } );
		// Requests made outside a page do not know a made-up address, so they go to its host by name.
		const { host, hostname } = new URL( site );
		const reach = ( url ) => ( map ? url.replace( hostname, map.split( '=' )[ 1 ] ) : url );
		const html = await ( await context.request.get( reach( site + '/' ), { headers: { Host: host } } ) ).text();
		const config = JSON.parse( html.match( /window\.sgsConsentConfig=(\{.*?\});\(function/s )[ 1 ] );
		const good = { reference: '11111111-1111-4111-8111-111111111111', wording: config.wording, statistics: true, marketing: false };
		const post = async ( body, origin = new URL( site ).origin ) =>
			( await context.request.post( reach( config.log ), { data: body, headers: { Host: host, ...( origin ? { Origin: origin } : {} ) } } ) ).status();
		const answers = await Promise.all( [
			post( good, 'https://example.com' ),
			post( good, '' ),
			post( { ...good, reference: '<script>' } ),
			post( { ...good, wording: '000000000000' } ),
			post( { ...good, statistics: 'maybe' } ),
		] );
		check( 'it refuses another website, no origin, a bad reference, unknown wording and a bad choice', answers.join() === '401,401,400,400,400' || answers.join() === '403,403,400,400,400', answers );
		check( 'the page does not differ between visitors, so a cache can keep it', ! /"ref"|granted":true/.test( html ) && ! html.includes( good.reference ) );
		await context.close();
	},
};

await Promise.all(
	Object.entries( cases ).map( ( [ name, run ] ) => run().catch( ( error ) => check( `${ name }: finished`, false, error.message.split( '\n' )[ 0 ] ) ) )
);
await browser.close();

const failed = results.filter( ( result ) => ! result.pass );
failed.forEach( ( result ) => console.log( `FAIL  ${ result.name }  [${ result.detail }]` ) );
console.log( `${ site }: ${ results.length - failed.length } of ${ results.length } passed` );
process.exit( failed.length ? 1 : 0 );
