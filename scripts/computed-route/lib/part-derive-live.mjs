// Derived part locators (Spec 48 FR-48-87; a finder of the one deriver, lib/part-derive.mjs): the shop look finds a part no hand locator names from the block's own markup on the
// clone. The live page names every part's elements by the block's selectors (lib/part-look-verify.mjs::liveSelectorsFor); there, each
// part with settings and no locator takes the first locator, in the finder's own grammar, that finds exactly its elements from a
// part already found (lib/fill-part-look-page.mjs::findPartsInPage `derive`). The same locator then reads the draft: the block's
// structure says where the part sits against the parts the draft is already read for, and `expect` keeps a position only where the
// draft draws as many of that kind as the block does. A hand locator always wins.
import { loadChromium } from './fill-read.mjs';
import { findPartsInPage } from './fill-part-look-page.mjs';
import { openLivePage } from './part-look-verify.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';

// The parts the live page starts from (`seeds`: a hand locator and a selector of the block's) and the parts it derives (`targets`:
// a setting's part with no hand locator and a selector).
export function deriveInputs( { handParts, partNames, selectors } ) {
	return {
		seeds: Object.keys( handParts ).filter( ( p ) => selectors[ p ] ),
		targets: [ ...new Set( partNames ) ].filter( ( p ) => ! handParts[ p ] && selectors[ p ] ),
	};
}

// The spec the live page derives with: each seed found by the block's own markup.
export function liveSpec( { seeds, selectors } ) {
	return { anchors: {}, parts: Object.fromEntries( seeds.map( ( p ) => [ p, { css: selectors[ p ] } ] ) ) };
}

// The draft's spec with the derived locators added under the hand ones.
export function withDerived( spec, derived = {} ) {
	return { ...spec, parts: { ...derived, ...spec.parts } };
}

// The derived parts' targets the block drew on no view of the page at any width: with no hand locator, they cannot be verified there.
export const notDrawnOf = ( derivedParts ) => Object.entries( derivedParts?.why || {} ).filter( ( [ , reason ] ) => NOT_DRAWN === reason ).map( ( [ part ] ) => part );

// The widths a part is derived at, widest first: a part the block draws only on a phone or a tablet (a pill's icon shown only
// below 768) is derived where it is shown, from the parts shown there.
export const DERIVE_WIDTHS = [ 1440, 768, 375 ];

// Derives on an open page at each width in turn: a part derived at one width is a found part at the next, and a part derived at
// none keeps the reason from the widest width that gave one other than "not drawn" (else the last). `tag` marks each derived
// locator (the signed-in order view's `view: 'detail'`).
export async function deriveAcross( page, { selectors, seeds, targets, widths = DERIVE_WIDTHS, derived = {}, tag = {} } ) {
	let why = {};
	for ( const w of widths ) {
		const left = targets.filter( ( t ) => ! derived[ t ] );
		if ( ! left.length ) {
			break;
		}
		if ( page.viewportSize()?.width !== w ) {
			await page.setViewportSize( { width: w, height: 900 } );
			await settleAfter( page, 400 );
		}
		const found = [ ...seeds, ...Object.keys( derived ) ];
		const r = await page.evaluate( findPartsInPage, { spec: liveSpec( { seeds: found, selectors } ), names: [], props: [], pages: {}, derive: { selectors, seeds: found, targets: left }, pxTol: PX_TOL } );
		for ( const [ t, l ] of Object.entries( r.derived ) ) {
			derived[ t ] = { ...l, ...tag };
		}
		why = keepReasons( why, r.why );
	}
	Object.keys( derived ).forEach( ( t ) => delete why[ t ] );
	return { derived, why };
}

export const NOT_DRAWN = 'the block draws no shown element of the part on this page';

// The reasons a part was not derived, merged over widths or views: a later reason replaces one only when the earlier says the part
// was not drawn there, so a part drawn on one view and not on the next keeps the reason the view that draws it gave.
export function keepReasons( why, next ) {
	const out = { ...why };
	for ( const [ t, reason ] of Object.entries( next ) ) {
		out[ t ] = ! out[ t ] || NOT_DRAWN === out[ t ] ? reason : out[ t ];
	}
	return out;
}

// Derives on the live page at each of `widths` (DERIVE_WIDTHS). `open` stands in for openLivePage (tests).
export async function deriveOnLive( { base, pagePath, product = null, openDrawer = false, selectors, seeds, targets, widths = DERIVE_WIDTHS, headed = false, open = openLivePage, chromium: given = null } ) {
	if ( ! targets.length ) {
		return { derived: {}, why: {} };
	}
	const chromium = given ?? ( await loadChromium() ).chromium;
	const browser = await chromium.launch( { headless: ! headed, args: [ '--hide-scrollbars' ] } );
	try {
		const ctx = await browser.newContext( { viewport: { width: widths[ 0 ], height: 900 }, reducedMotion: 'reduce' } );
		const page = await open( await ctx.newPage(), { base, pagePath, product, openDrawer } );
		return await deriveAcross( page, { selectors, seeds, targets, widths } );
	} finally {
		await browser.close();
	}
}

// The signed-in views (an account surface read as the seeded customer): signs in, then derives on the account page, each view its
// menu links to and the seeded order's page, in that order. A part derived on one view is a found part on the next; a part derived
// on the order's page reads only on the draft's item page (`view: 'detail'`, lib/part-look-signed-in.mjs::partsOfView).
export async function deriveOnLiveSignedIn( { base, pagePath, login, orderView = null, selectors, seeds, targets, widths = DERIVE_WIDTHS, headed = false, chromium: given = null } ) {
	const derived = {};
	let why = {};
	if ( ! targets.length ) {
		return { derived, why };
	}
	const { signInLive, liveMenuInPage, liveViewPaths } = await import( './part-look-signed-in.mjs' );
	const chromium = given ?? ( await loadChromium() ).chromium;
	const browser = await chromium.launch( { headless: ! headed, args: [ '--hide-scrollbars' ] } );
	try {
		const ctx = await browser.newContext( { viewport: { width: widths[ 0 ], height: 900 }, reducedMotion: 'reduce' } );
		const page = await ctx.newPage();
		await signInLive( page, base, login );
		await page.goto( `${ base }${ pagePath }`, { waitUntil: 'load', timeout: 60000 } );
		const paths = liveViewPaths( { accountPath: new URL( page.url() ).pathname, menu: await page.evaluate( liveMenuInPage ), orderView } );
		for ( const p of paths ) {
			const left = targets.filter( ( t ) => ! derived[ t ] );
			if ( ! left.length ) {
				break;
			}
			await page.setViewportSize( { width: widths[ 0 ], height: 900 } );
			await page.goto( `${ base }${ p }`, { waitUntil: 'load', timeout: 60000 } );
			await page.evaluate( () => document.fonts && document.fonts.ready ).catch( () => {} );
			await settleAfter( page, 900 );
			const r = await deriveAcross( page, { selectors, seeds, targets: left, widths, derived, tag: p === orderView ? { view: 'detail' } : {} } );
			// A part not drawn on a later view keeps the reason a view that draws it gave.
			why = keepReasons( why, r.why );
		}
	} finally {
		await browser.close();
	}
	Object.keys( derived ).forEach( ( t ) => delete why[ t ] );
	return { derived, why };
}
