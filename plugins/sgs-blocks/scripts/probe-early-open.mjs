#!/usr/bin/env node
/**
 * The menu and bag drawers answer a tap whether or not the page's module scripts have arrived, and stay right when
 * they do (includes/drawer-early.php, src/shared/nav-interactivity/drawer-control.js).
 *
 * For each URL and each of the two buttons on it (menu button, bag button), in three passes:
 *   held      the plugin's and WordPress's module scripts are held back: open, close button, Escape, backdrop tap,
 *             link, scroll lock, focus in and back, aria-expanded, opening animation, reduced motion, double tap;
 *   arriving  the drawer is opened while they are held, then they are released: it stays open, its close button
 *             closes it, and one tap opens it again;
 *   late      the same list as `held`, on a page that has finished loading.
 *
 *   node scripts/probe-early-open.mjs [--slow] [--width=768] <url> [<url>...]
 *
 * --width sets the viewport of the three passes (390 by default): a wider one leaves page beside a side drawer, so
 * the backdrop tap is tested there.
 * --slow adds the slow-phone timing (412px, 4x CPU, slow 4G): a cold load, a tap on the button as soon as it is
 * painted, and the time until the drawer is drawn (limit 500 ms; the median of 3 runs). Exit 1 on any failure.
 */
import { chromium } from 'playwright';

const argv = process.argv.slice( 2 );
const slow = argv.includes( '--slow' );
const urls = argv.filter( ( a ) => ! a.startsWith( '--' ) );
if ( ! urls.length ) {
	console.error(
		'usage: node scripts/probe-early-open.mjs [--slow] [--width=768] <url> [<url>...]'
	);
	process.exit( 2 );
}

const BUTTONS = [
	{
		name: 'menu',
		button: '.sgs-nav-bar-menu__burger',
		dialog: 'dialog.wp-block-sgs-nav-drawer',
	},
	{
		name: 'bag',
		button: '.sgs-cart__trigger[aria-controls]',
		dialog: 'dialog.sgs-cart__panel--drawer',
	},
];
const HELD = /\/sgs-blocks\/build\/|\/script-modules\//;
const width = Number(
	argv.find( ( a ) => a.startsWith( '--width=' ) )?.slice( 8 ) || 390
);
const PHONE = {
	viewport: { width, height: 844 },
	hasTouch: true,
	isMobile: true,
};
const LIMIT_MS = 500;

let failures = 0;
function report( label, ok, detail = '' ) {
	failures += ok ? 0 : 1;
	console.log(
		`${ ok ? 'pass' : 'FAIL' }  ${ label }${
			detail ? `  (${ detail })` : ''
		}`
	);
}

const browser = await chromium.launch();

/** A fresh page on `url`; with `hold`, the module scripts wait until `release()`. */
async function load( url, { hold, reducedMotion = 'no-preference' } ) {
	const context = await browser.newContext( { ...PHONE, reducedMotion } );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( e.message.slice( 0, 160 ) ) );
	const waiting = [];
	let holding = hold;
	await page.route( HELD, ( route ) =>
		holding ? waiting.push( route ) : route.continue()
	);
	const release = async () => {
		holding = false;
		await Promise.all(
			waiting.splice( 0 ).map( ( route ) => route.continue() )
		);
		await page.waitForLoadState( 'load' );
		await page.waitForTimeout( 1500 );
	};
	// The scroll position each tap starts from (the tap itself may bring the button into view).
	await page.addInitScript( () =>
		addEventListener(
			'pointerdown',
			() => ( window.__tappedAt = Math.round( scrollY ) ),
			true
		)
	);
	await page.goto( url, { waitUntil: hold ? 'commit' : 'load' } );
	if ( hold ) {
		await page.waitForFunction(
			() =>
				'loading' !== document.readyState &&
				performance.getEntriesByName( 'first-contentful-paint' ).length,
			null,
			{ timeout: 60000 }
		);
	} else {
		await page.waitForTimeout( 1500 );
	}
	return { context, page, errors, release };
}

/** What the drawer and the page look like now. */
function state( page, { button, dialog } ) {
	return page.evaluate(
		( [ buttonSelector, dialogSelector ] ) => {
			const drawer = document.querySelector( dialogSelector );
			const trigger = document.querySelector( buttonSelector );
			return {
				tappedAt: window.__tappedAt,
				animated: /(^|\s)open(\s|$)/.test(
					drawer?.getAttribute( 'data-sgs-me' ) || ''
				),
				open: !! drawer?.open,
				expanded: trigger?.getAttribute( 'aria-expanded' ),
				locked: 'fixed' === document.body.style.position,
				focusInside:
					!! drawer && drawer.contains( document.activeElement ),
				focusOnTrigger: document.activeElement === trigger,
				motion: drawer?.getAttribute( 'data-sgs-motion-state' ) || '',
				scrollY: Math.round( window.scrollY ),
			};
		},
		[ button, dialog ]
	);
}

const settle = ( page ) => page.waitForTimeout( 900 );

/** Until the drawer's closing motion has finished, or 4 s. */
async function shutAndSettled( page, spec ) {
	await page
		.waitForFunction(
			( s ) => ! document.querySelector( s )?.open,
			spec.dialog,
			{ timeout: 4000 }
		)
		.catch( () => {} );
	await page.waitForTimeout( 300 );
}

async function tapButton( page, spec ) {
	await page.locator( spec.button ).first().tap( { timeout: 5000 } );
}

/** Tap and report whether the drawer opened with every open-state promise kept. */
async function openAndCheck( page, spec, label ) {
	await tapButton( page, spec );
	const opened = await page
		.waitForFunction(
			( s ) => !! document.querySelector( s )?.open,
			spec.dialog,
			{ timeout: 2000 }
		)
		.then(
			() => true,
			() => false
		);
	const animations = opened
		? await page
				.locator( spec.dialog )
				.evaluate(
					( d ) => d.getAnimations( { subtree: true } ).length
				)
		: 0;
	await settle( page );
	const s = await state( page, spec );
	const { tappedAt } = s;
	report(
		`${ label } open: drawer, aria-expanded, scroll lock, focus inside`,
		s.open && 'true' === s.expanded && s.locked && s.focusInside,
		JSON.stringify( s )
	);
	return { opened, animations, state: s, tappedAt };
}

async function closedCheck( page, spec, label, scrollBefore ) {
	await shutAndSettled( page, spec );
	const s = await state( page, spec );
	const ok =
		! s.open &&
		'false' === s.expanded &&
		! s.locked &&
		s.focusOnTrigger &&
		Math.abs( s.scrollY - scrollBefore ) < 2;
	report(
		`${ label } closed: aria-expanded, scroll restored, focus back on the button`,
		ok,
		JSON.stringify( s )
	);
}

/** A point outside the drawer, or null when the drawer covers the screen. */
function outsidePoint( page, dialog ) {
	return page.locator( dialog ).evaluate( ( d ) => {
		const r = d.getBoundingClientRect();
		const points = [
			[ 6, innerHeight / 2 ],
			[ innerWidth - 6, innerHeight / 2 ],
			[ innerWidth / 2, innerHeight - 6 ],
			[ innerWidth / 2, 6 ],
		];
		const hit = points.find(
			( [ x, y ] ) =>
				x < r.left || x > r.right || y < r.top || y > r.bottom
		);
		return hit ? { x: hit[ 0 ], y: hit[ 1 ] } : null;
	} );
}

async function behaviours( page, spec, label ) {
	await page.evaluate( () => window.scrollTo( 0, 30 ) );
	await page.waitForTimeout( 400 );

	const first = await openAndCheck( page, spec, label );
	if ( ! first.opened ) {
		return;
	}
	report(
		`${ label } opening animation runs`,
		first.animations > 0 &&
			( ! first.state.animated || /open/.test( first.state.motion ) ),
		`${ first.animations } animations, motion state "${ first.state.motion }"`
	);

	const close = page
		.locator( `${ spec.dialog } button[class*="close"]:visible` )
		.first();
	if ( await close.count() ) {
		await close.tap( { timeout: 5000 } );
	} else {
		await tapButton( page, spec );
	}
	await closedCheck( page, spec, `${ label } close button:`, first.tappedAt );

	const second = await openAndCheck( page, spec, `${ label } second` );
	await page.keyboard.press( 'Escape' );
	await closedCheck( page, spec, `${ label } Escape:`, second.tappedAt );

	const third = await openAndCheck( page, spec, `${ label } third` );
	const point = await outsidePoint( page, spec.dialog );
	if ( point ) {
		await page.touchscreen.tap( point.x, point.y );
		await closedCheck(
			page,
			spec,
			`${ label } backdrop tap:`,
			third.tappedAt
		);
	} else {
		console.log(
			`n/a   ${ label } backdrop tap: the drawer covers the screen`
		);
		await page.keyboard.press( 'Escape' );
		await shutAndSettled( page, spec );
	}

	await page
		.locator( spec.button )
		.first()
		.evaluate( ( b ) => {
			const r = b.getBoundingClientRect();
			window.__centre = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
		} );
	const centre = await page.evaluate( () => window.__centre );
	await page.touchscreen.tap( centre.x, centre.y );
	await page.waitForTimeout( 60 );
	await page.touchscreen.tap( centre.x, centre.y );
	await page.waitForTimeout( 2000 ); // long enough for a closing drawer to finish its motion
	const twice = await state( page, spec );
	report(
		`${ label } double tap leaves one consistent state`,
		String( twice.open ) === twice.expanded && twice.open === twice.locked,
		JSON.stringify( twice )
	);
	if ( twice.open ) {
		await page.keyboard.press( 'Escape' );
		await shutAndSettled( page, spec );
	}

	await openAndCheck( page, spec, `${ label } fourth` );
	const link = await page.locator( spec.dialog ).evaluate( ( d ) => {
		const found = [ ...d.querySelectorAll( 'a[href]' ) ].find(
			( a ) =>
				a.checkVisibility() &&
				/^http/.test( a.href ) &&
				( ! a.target || '_self' === a.target ) &&
				a.pathname !== window.location.pathname
		);
		found?.setAttribute( 'data-probe-link', '' );
		return found?.href || null;
	} );
	if ( ! link ) {
		console.log(
			`n/a   ${ label } link: the drawer holds no link to another page`
		);
		return;
	}
	// The address, not the request: the browser may already hold the page from a speculative load.
	const left = page
		.waitForURL( link, { timeout: 8000, waitUntil: 'commit' } )
		.then(
			() => true,
			() => false
		);
	await page.locator( '[data-probe-link]' ).tap( { timeout: 5000 } );
	report( `${ label } link goes to its page`, await left, link );
}

/** Cold load on a slow phone; the button is tapped as soon as it is painted. Returns ms until the drawer is drawn. */
async function slowTap( url, spec ) {
	const context = await browser.newContext( {
		viewport: { width: 412, height: 823 },
		deviceScaleFactor: 1.75,
		hasTouch: true,
		isMobile: true,
	} );
	const page = await context.newPage();
	await page.addInitScript( ( { button, dialog } ) => {
		const marks = ( window.__tap = {
			painted: false,
			tapped: null,
			drawn: null,
		} );
		const tick = () => {
			const el = document.querySelector( button );
			marks.painted ||=
				!! el &&
				el.getBoundingClientRect().width > 0 &&
				performance.getEntriesByName( 'first-contentful-paint' )
					.length > 0;
			if (
				null !== marks.tapped &&
				document
					.querySelector( `${ dialog }[open]` )
					?.getBoundingClientRect().height > 0
			) {
				requestAnimationFrame(
					() => ( marks.drawn ??= performance.now() )
				);
				return;
			}
			requestAnimationFrame( tick );
		};
		requestAnimationFrame( tick );
		addEventListener(
			'pointerdown',
			() => ( marks.tapped ??= performance.now() ),
			true
		);
	}, spec );
	const session = await context.newCDPSession( page );
	await session.send( 'Network.enable' );
	await session.send( 'Network.setCacheDisabled', { cacheDisabled: true } );
	await session.send( 'Network.emulateNetworkConditions', {
		offline: false,
		latency: 562.5,
		downloadThroughput: 188743,
		uploadThroughput: 86400,
	} );
	await session.send( 'Emulation.setCPUThrottlingRate', { rate: 4 } );
	await page.goto( url, { waitUntil: 'commit', timeout: 90000 } );
	await page.waitForFunction( () => window.__tap?.painted, null, {
		timeout: 60000,
		polling: 50,
	} );
	const box = await page.locator( spec.button ).first().boundingBox();
	await page.touchscreen.tap( box.x + box.width / 2, box.y + box.height / 2 );
	const ms = await page
		.waitForFunction(
			() =>
				window.__tap.drawn && window.__tap.drawn - window.__tap.tapped,
			null,
			{ timeout: 15000, polling: 50 }
		)
		.then(
			( h ) => h.jsonValue(),
			() => Infinity
		);
	await context.close();
	return Math.round( ms );
}

for ( const url of urls ) {
	const probe = await load( url, { hold: false } );
	const present = [];
	for ( const spec of BUTTONS ) {
		if ( await probe.page.locator( `${ spec.button }:visible` ).count() ) {
			present.push( spec );
		}
	}
	const early = await probe.page.locator( '#sgs-drawer-early-js' ).count();
	await probe.context.close();
	if ( ! present.length ) {
		report(
			`${ url } a page with no drawer button carries no early script`,
			0 === early
		);
		continue;
	}

	for ( const spec of present ) {
		const name = `${ url } ${ spec.name }`;

		const held = await load( url, { hold: true } );
		await behaviours( held.page, spec, `${ name } [held]` );
		report(
			`${ name } [held] no script error`,
			! held.errors.length,
			held.errors.join( '; ' )
		);
		await held.context.close();

		const still = await load( url, {
			hold: true,
			reducedMotion: 'reduce',
		} );
		await openAndCheck(
			still.page,
			spec,
			`${ name } [held, reduced motion]`
		);
		await still.context.close();

		const arriving = await load( url, { hold: true } );
		const opened = await openAndCheck(
			arriving.page,
			spec,
			`${ name } [arriving, before]`
		);
		if ( opened.opened ) {
			await arriving.release();
			const after = await state( arriving.page, spec );
			report(
				`${ name } [arriving] stays open as the scripts arrive`,
				after.open && 'true' === after.expanded && after.locked,
				JSON.stringify( after )
			);
			await arriving.page.keyboard.press( 'Escape' );
			await shutAndSettled( arriving.page, spec );
			await openAndCheck(
				arriving.page,
				spec,
				`${ name } [arriving, one tap after]`
			);
			const close = arriving.page
				.locator( `${ spec.dialog } button[class*="close"]:visible` )
				.first();
			if ( await close.count() ) {
				await close.tap();
				await shutAndSettled( arriving.page, spec );
				const shut = await state( arriving.page, spec );
				report(
					`${ name } [arriving] close button after the scripts`,
					! shut.open && ! shut.locked && 'false' === shut.expanded,
					JSON.stringify( shut )
				);
			}
		}
		report(
			`${ name } [arriving] no script error`,
			! arriving.errors.length,
			arriving.errors.join( '; ' )
		);
		await arriving.context.close();

		const late = await load( url, { hold: false } );
		await behaviours( late.page, spec, `${ name } [late]` );
		report(
			`${ name } [late] no script error`,
			! late.errors.length,
			late.errors.join( '; ' )
		);
		await late.context.close();

		if ( slow ) {
			const runs = [];
			for ( let i = 0; i < 3; i++ ) {
				runs.push( await slowTap( url, spec ) );
			}
			const median = [ ...runs ].sort( ( a, b ) => a - b )[ 1 ];
			report(
				`${ name } [slow phone] tap after paint draws the drawer within ${ LIMIT_MS } ms`,
				median <= LIMIT_MS,
				`median ${ median } ms of ${ runs.join( ', ' ) }`
			);
		}
	}
}

await browser.close();
console.log( `${ failures } failure(s)` );
process.exit( failures ? 1 : 0 );
