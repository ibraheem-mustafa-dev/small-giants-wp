// The effects of the part-look command (part-look.mjs): the framework database rows, the browser read of a served draft, the
// read of a site's saved block settings and the write of settings to a scratch copy. Each effect is a small function so the
// pure pairing (lib/fill-part-look.mjs) and the comparison (lib/part-look-compare.mjs) stay testable on planted inputs.
import { conditionalParts, emptiedNames, renameItemsInPage, sameLines } from './part-look-made-data.mjs';
import { serveInternet } from './draft-internet.mjs';
import { draftUp } from './draft-boot.mjs';
import { tplKeyOf } from '../../parity/lib/collect.mjs';
import { readHolders } from './part-look-layout-gaps.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { blockRows, openDb } from './db.mjs';
import { serveDraft } from './draft.mjs';
import { loadChromium } from './fill-read.mjs';
import { openState } from './fill-open.mjs';
import { fontsMissing } from './page-fonts.mjs';
import { READ_PROPS, WIDTHS, findPartsInPage } from './fill-part-look.mjs';
import { SCRATCH_NAME, assertUnprotected, readTargets, targetOf } from './site-targets.mjs';
import { wpEvalRunner } from './calibration-refs.mjs';
import { productAddressPhp, readLiveFacts } from './template-live-address.mjs';
import { assertSiteContact } from './site-contact.mjs';
import { readHover, selectorOfKey, withChosen } from './part-look-hover.mjs';
import { declaredFromCascade } from './part-look-declared.mjs';
import { readPress } from './part-look-press.mjs';
import { readTick } from './part-look-tick.mjs';
import { readChoose } from './part-look-choose.mjs';
import { readReveal } from './part-look-reveal.mjs';
import { placeOf } from './part-look-modes.mjs';
import { readProducts } from './site-build-cart-content.mjs';
import { pictureOf } from './skeleton-carried.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';
import { idleCentring } from '../../parity/lib/paint.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const REPO = path.resolve( HERE, '..', '..', '..' );

export { blockRows };

// The helper a draft's own logic is reached through (the runtime keeps the live instance on the React component).
const DC_LOGIC = ( name ) => {
	const host = document.querySelector( name ? `[data-sc-name="${ CSS.escape( name ) }"]` : '[data-sc-name]' );
	const k = host && Object.keys( host ).find( ( key ) => key.startsWith( '__reactFiber$' ) );
	let f = k ? host[ k ] : null;
	while ( f && ! ( f.stateNode && f.stateNode.logic ) ) {
		f = f.return;
	}
	return f && f.stateNode.logic;
};

// Runs a surface's opening steps on an open draft page (the client's part-look.json): `route` is the draft's own page change, `init` a
// script run with the live logic `L` and `dcLogic`, for a draft whose basket or drawer is filled by its own logic. Returns null, or why
// the steps could not run.
export async function runOpeningSteps( page, { route = null, init = null } ) {
	return page.evaluate( ( { route: to, init: script, helper } ) => {
		const dcLogic = new Function( `return (${ helper })` )();
		const L = dcLogic();
		if ( ! L ) {
			return 'the draft runtime holds no logic instance to open the surface through';
		}
		if ( to ) {
			'function' === typeof L.go ? L.go( to ) : L.setState( { page: to } );
		}
		if ( script ) {
			new Function( 'L', 'dcLogic', script )( L, dcLogic );
		}
		return null;
	}, { route, init, helper: DC_LOGIC.toString() } );
}

// A draft pulls its runtime and pictures from other hosts (unpkg, a photo library), and a request that hangs keeps the `load` event from
// firing: the page is read once its document is ready and its runtime has mounted `#dc-root` (the next wait), and `load` is given `loadMs`
// more to fire, never held against the read (a client draft's checkout read of 17 December timed out on `load` and decided none of the surface's settings).
// The web fonts a page asked for and does not have (lib/page-fonts.mjs), asked again after an opening step: words that step drew ask for their
// face only then.
export { fontsMissing };

// A page opened and ready to read. A read in a stand-in font states wrong line heights and widths (a hand-written face's 1.25 reads 1.375), so
// a page whose web fonts did not arrive is opened again, and after `tries` opens the read fails.
export async function openPage( browser, { tries = 3, ...o } ) {
	for ( let i = 1; ; i++ ) {
		const opened = await openOnce( browser, o );
		// A draft whose runtime did not start draws nothing, which would read as parts the draft does not have.
		const up = await opened.page.evaluate( draftUp );
		const missing = up ? ( await fontsMissing( opened.page, o.loadMs ?? 30000 ) ) ?? [] : [];
		if ( up && ! missing.length ) {
			return opened;
		}
		await opened.ctx.close();
		if ( i >= tries ) {
			throw new Error( up ? `web fonts did not load after ${ tries } tries, so nothing is read in a stand-in font: ${ [ ...new Set( missing ) ].join( '; ' ) }` : `the draft did not load after ${ tries } tries (its runtime never drew the page), so nothing is read from it` );
		}
	}
}

async function openOnce( browser, { url, width, config, loadMs = 30000 } ) {
	const ctx = await browser.newContext( { viewport: { width, height: 900 } } );
	await serveInternet( ctx );
	const page = await ctx.newPage();
	// The page as it starts, then its opening steps.
	const start = async ( load ) => {
		await load();
		await page.waitForLoadState( 'load', { timeout: loadMs } ).catch( () => {} );
		await page.waitForFunction( () => document.querySelector( '#dc-root' )?.children.length > 0, null, { timeout: 45000 } ).catch( () => {} );
		// `fonts.ready` waits for the document's own load too: a hanging request must not hold the read past `loadMs`.
		await page.evaluate( ( ms ) => Promise.race( [ document.fonts?.ready, new Promise( ( r ) => setTimeout( r, ms ) ) ] ), loadMs );
		await settleAfter( page, 900 );
		if ( config?.route || config?.init ) {
			const failure = await runOpeningSteps( page, { route: config.route || null, init: config.init || null } );
			if ( failure ) {
				await ctx.close();
				throw new Error( failure );
			}
			await settleAfter( page, 900 );
		}
	};
	await start( () => page.goto( url, { waitUntil: 'domcontentloaded', timeout: 60000 } ) );
	if ( config?.renameItems && await page.evaluate( renameItemsInPage ) ) {
		await start( () => page.reload( { waitUntil: 'domcontentloaded', timeout: 60000 } ) );
	}
	// A state the handoff record documents opens as Fill opens its state surfaces (lib/fill-open.mjs::openState: the ways of the opener
	// lib/part-look-opening.mjs::documentedOpenings built, each tried in order); one no way opens fails the open.
	if ( config?.opener ) {
		const verdict = await openState( page, config.opener, width );
		if ( ! verdict.ok ) {
			await ctx.close();
			throw new Error( verdict.reason || `the state ${ config.opener.id ?? '' } did not open` );
		}
		await settleAfter( page, 900 );
	}
	// A visitor's clicks after the opening steps (lib/part-look-opening.mjs: add to the basket, then the basket button), each on the
	// shown element the draft stamps with that template number in one of the components named (`hosts`: the served page's own markup
	// is stamped `Root` or its component's name; `host` names one); one that finds none fails the open.
	// A click naming a stamp per width (`byWidth`) takes this width's; a width with none fails the open.
	for ( const step of config?.clicks || [] ) {
		const click = step.byWidth ? step.byWidth[ width ] ?? { tpl: null, host: `(none at ${ width }px)` } : step;
		const hosts = click.hosts ?? [ click.host ?? null ];
		const done = await page.evaluate( ( { tpl, names } ) => {
			const el = [ ...document.querySelectorAll( `[data-dc-tpl="${ CSS.escape( String( tpl ) ) }"]` ) ].find( ( e ) => names.includes( e.closest( '[data-sc-name]' )?.getAttribute( 'data-sc-name' ) ?? null ) && e.getClientRects().length > 0 );
			el?.click();
			return !! el;
		}, { tpl: click.tpl, names: hosts } );
		if ( ! done ) {
			await ctx.close();
			throw new Error( `no shown element stamped ${ hosts.join( ' or ' ) }/${ click.tpl } to click` );
		}
		await settleAfter( page, 700 );
	}
	return { ctx, page };
}

// The pins of the emptied read at one width: each anchor `spec.emptyPins` names, pinned to the template stamp of the element the first read
// located for its part ({ anchor: { tpl, host } }); an anchor whose part the first read did not locate, or located unstamped, is not pinned.
export function emptyPins( spec, reads, width ) {
	return Object.fromEntries( Object.entries( spec?.emptyPins || {} ).flatMap( ( [ anchor, part ] ) => {
		const el = reads[ part ]?.[ width ]?.[ 0 ];
		return el?.tpl ? [ [ anchor, { tpl: el.tpl, host: el.host ?? null } ] ] : [];
	} ) );
}

// The parts a locator group must locate (`mustLocate`: the basket drawer's panel, which every drawer part is read from) that the read
// located at no width.
export const unlocatedParts = ( group, reads ) => ( group?.mustLocate || [] ).filter( ( part ) => ! Object.values( reads?.[ part ] || {} ).some( ( l ) => l?.length ) );

// The narrowest viewport width at which the draft draws `part` beside `of` (the order summary at the right of the checkout steps), so
// below it the draft stacks them: a width in (lo, hi], or null where the two are not side by side at `hi` or are side by side at `lo`.
// The open page is resized and read again (the draft lays itself out again on resize); the widths between are taken as one switch.
export async function stackWidth( { page, spec, pages, part, of, lo = WIDTHS.at( -1 ), hi = WIDTHS[ 0 ], settle = 350 } ) {
	const besideAt = async ( width ) => {
		await page.setViewportSize( { width, height: 900 } );
		await settleAfter( page, settle );
		const found = await page.evaluate( findPartsInPage, { spec, names: [ part, of ], props: [], pages, pxTol: PX_TOL } );
		const [ mine, ref ] = [ part, of ].map( ( n ) => ( found[ n ] || [] ).find( ( i ) => i.box?.w > 0 && i.box?.h > 0 ) );
		return !! mine && !! ref && 'right' === placeOf( ref.box, mine.box );
	};
	if ( ! await besideAt( hi ) || await besideAt( lo ) ) {
		return null;
	}
	while ( hi - lo > 1 ) {
		const mid = Math.floor( ( lo + hi ) / 2 );
		( await besideAt( mid ) ) ? ( hi = mid ) : ( lo = mid );
	}
	return hi;
}

// Reads every part of a locator group from a served draft at each width: { part: { width: [ { key, tag, text, box, styles } ] } }.
// `files` are tried in order; a part no earlier file located is taken from a later one (the sign-in page's fields for the account).
// `states` is the state vocabulary the main state reader hovers the located parts against, and `hover` names the parts that gain their whole
// hovered look (lib/part-look-hover.mjs).
// A spec with `probe: press` also presses a chip that is not pressed (lib/part-look-press.mjs): the read gains `chip-single` or `chip-multiple`;
// one with `probe: tick` ticks its `probePart` and reads the parts it shows only ticked (lib/part-look-tick.mjs); one with `probe: choose`
// presses the choice cards to tell the chosen one where the draft marks it by its look alone (lib/part-look-choose.mjs).
// A part with `revealedBy` is read only after that part is pressed (lib/part-look-reveal.mjs).
// A surface whose config names an `empty` script (the client's part-look.json: the script that empties the basket, run like `init`) is
// read a second time at each width with that script in place of `init`, taking only the parts the first read did not locate (the
// basket drawer's empty state). A part of a filled basket (`spec.conditional`: { parts, keeps }) is never taken from that read: where the
// filled read did not locate one, the page is opened with its items renamed and it is taken from there (lib/part-look-made-data.mjs). Each anchor the group's `emptyPins` names ({ anchor: part }) is pinned in that read to the element the
// first read located for that part at the same width (its template stamp), so the second read takes the same drawer.
// `stacks` lists { part, of } pairs whose stacking width the surface's mode rules read (stackWidth on the first file): the result's
// `stackBelow` maps `part|of` to that width or null.
export async function readParts( { cache = null, ...asked } ) {
	const o = { ...asked, hover: withChosen( asked.hover ?? [], asked.spec?.parts ) };
	if ( ! cache ) {
		return readPartsFresh( o );
	}
	// The saved read (lib/fill-read-cache.mjs) is keyed on the draft folder's files and on what is asked; the folder is served on a port of this read's own.
	const { draftDir, files, spec, names, pages, config = null, hover = [], states = [], stacks = [], query = '' } = o;
	const served = await serveDraft( draftDir, { index: files[ 0 ] } );
	try {
		return await cache.run( 'part-look read', { folder: draftDir, origin: new URL( served.url ).origin, inputs: { files, spec, names, pages, config, hover, states, stacks, ...( query ? { query } : {} ) }, read: () => readPartsFresh( { ...o, served } ) } );
	} finally {
		await served.close();
	}
}

async function readPartsFresh( { draftDir, files, spec, names, pages, config = null, hover = [], states = [], stacks = [], query = '', headed = false, log = () => {}, served: given = null } ) {
	const { chromium } = await loadChromium();
	const served = given ?? await serveDraft( draftDir, { index: files[ 0 ] } );
	const browser = await chromium.launch( { headless: ! headed, args: [ '--hide-scrollbars' ] } );
	const reads = {};
	const filled = {};
	const stackBelow = {};
	// The layout elements round and between the located parts, per width (lib/part-look-layout-gaps.mjs).
	const holders = {};
	const holdersOf = async ( page, found, width ) => ( ( holders[ width ] ??= [] ).push( ...await readHolders( { page, found, keyOf: tplKeyOf.toString(), selectorOf: selectorOfKey } ) ) );
	try {
		// Each further state the client names (`alsoStates`: { init, route, parts }) is read for the parts it names that nothing above
		// drew: a control the page draws only for some of its items (the product page's quantity control).
		const openings = [
			...files.map( ( file, i ) => ( { file, key: file, opening: 0 === i ? config : null } ) ),
			...( config?.alsoStates ?? [] ).map( ( s, i ) => ( { file: files[ 0 ], key: `${ files[ 0 ] } (state ${ i + 1 })`, opening: { route: s.route ?? config.route ?? null, init: s.init ?? null }, only: s.parts } ) ),
		];
		for ( const { file, key, opening, only } of openings ) {
			// `query`: the address parameters the files are opened with (lib/part-look-record-cards.mjs: the page of another record).
			const url = `${ served.url }${ encodeURIComponent( file ) }${ query }`;
			for ( const width of WIDTHS ) {
				const { ctx, page } = await openPage( browser, { url, width, config: opening } );
				try {
					const found = await page.evaluate( findPartsInPage, { spec, names, props: READ_PROPS, idle: idleCentring.toString(), pages, pxTol: PX_TOL, keyOf: tplKeyOf.toString() } );
					await declaredFromCascade( { page, found, spec } );
					states.length && await readHover( { page, found, parts: hover, rows: states, log } );
					spec.probe && 'press' === spec.probe && await readPress( { page, found, log } );
					'tick' === spec.probe && await readTick( { page, found, spec, names, props: READ_PROPS, pages, log } );
					'choose' === spec.probe && await readChoose( { page, found, spec, pages, log } );
					await readReveal( { page, found, spec, names, props: READ_PROPS, pages, keyOf: tplKeyOf.toString(), log } );
					for ( const [ part, list ] of Object.entries( found ) ) {
						if ( ! list.length || ( filled[ part ] && filled[ part ] !== key ) || ( only && ! only.includes( part ) ) ) {
							continue;
						}
						filled[ part ] = key;
						( reads[ part ] ??= {} )[ width ] = list;
					}
					await holdersOf( page, Object.fromEntries( Object.entries( found ).filter( ( [ part ] ) => filled[ part ] === key ) ), width );
					log( `read ${ file } at ${ width }px: ${ Object.values( found ).filter( ( l ) => l.length ).length } parts located` );
				} finally {
					await ctx.close();
				}
			}
		}
		if ( stacks.length ) {
			const { ctx, page } = await openPage( browser, { url: `${ served.url }${ encodeURIComponent( files[ 0 ] ) }`, width: WIDTHS[ 0 ], config } );
			try {
				for ( const { part, of } of stacks ) {
					stackBelow[ `${ part }|${ of }` ] = await stackWidth( { page, spec, pages, part, of } );
					log( `${ part } beside ${ of } from ${ stackBelow[ `${ part }|${ of }` ] ?? 'no' } px` );
				}
			} finally {
				await ctx.close();
			}
		}
		const missing = conditionalParts( spec.conditional, names, filled );
		for ( const width of missing.length ? WIDTHS : [] ) {
			const { keeps } = spec.conditional;
			const { ctx, page } = await openPage( browser, { url: `${ served.url }${ encodeURIComponent( files[ 0 ] ) }`, width, config: { ...config, renameItems: true } } );
			try {
				const found = await page.evaluate( findPartsInPage, { spec, names: [ ...missing, keeps ], props: READ_PROPS, idle: idleCentring.toString(), pages, pxTol: PX_TOL, keyOf: tplKeyOf.toString() } );
				if ( ! sameLines( reads[ keeps ]?.[ width ], found[ keeps ] ) ) {
					log( `read ${ files[ 0 ] } with its items renamed at ${ width }px: the lines differ, so nothing is taken` );
					continue;
				}
				const taken = Object.fromEntries( missing.filter( ( n ) => found[ n ]?.length ).map( ( n ) => [ n, found[ n ] ] ) );
				await declaredFromCascade( { page, found: taken, spec } );
				states.length && await readHover( { page, found: taken, parts: hover, rows: states, log } );
				for ( const [ part, list ] of Object.entries( taken ) ) {
					( reads[ part ] ??= {} )[ width ] = list;
				}
				await holdersOf( page, taken, width );
				log( `read ${ files[ 0 ] } with its items renamed at ${ width }px: ${ Object.keys( taken ).length } more parts located` );
			} finally {
				await ctx.close();
			}
		}
		missing.filter( ( part ) => reads[ part ] ).forEach( ( part ) => ( filled[ part ] = `${ files[ 0 ] } (items renamed)` ) );
		if ( config?.empty || config?.emptyOpener ) {
			const url = `${ served.url }${ encodeURIComponent( files[ 0 ] ) }`;
			for ( const width of WIDTHS ) {
				const { ctx, page } = await openPage( browser, { url, width, config: { route: config.route || null, init: config.empty || null, opener: config.emptyOpener || null } } );
				try {
					const pins = emptyPins( spec, reads, width );
					const found = await page.evaluate( findPartsInPage, { spec: { ...spec, pins }, names: emptiedNames( names, filled, spec.conditional ), props: READ_PROPS, idle: idleCentring.toString(), pages, pxTol: PX_TOL, keyOf: tplKeyOf.toString() } );
					await declaredFromCascade( { page, found, spec } );
					// The emptied page's parts are read in the same states as the filled page's (an emptied basket's button).
					states.length && await readHover( { page, found, parts: hover, rows: states, log } );
					spec.probe && 'press' === spec.probe && await readPress( { page, found, log } );
					for ( const [ part, list ] of Object.entries( found ) ) {
						if ( list.length ) {
							( reads[ part ] ??= {} )[ width ] = list;
						}
					}
					await holdersOf( page, found, width );
					log( `read ${ files[ 0 ] } emptied at ${ width }px: ${ Object.values( found ).filter( ( l ) => l.length ).length } more parts located` );
				} finally {
					await ctx.close();
				}
			}
			Object.keys( reads ).forEach( ( part ) => ( filled[ part ] ??= `${ files[ 0 ] } (emptied)` ) );
		}
	} finally {
		await browser.close();
		given || await served.close();
	}
	return { reads, filled, stackBelow, holders };
}

const WSL_SITE = /^local-[a-z0-9-]+$/;
const wsl = ( command ) => spawnSync( 'wsl', [ '-d', 'Ubuntu', '-u', 'root', '--', 'bash', '-lc', command ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 } );

// The saved attributes of one block of a post on a local mirror or scratch copy: { attrs, count } (read-only: `wp post get`).
export function readSavedBlock( { site, postId, block } ) {
	if ( ! WSL_SITE.test( site ) ) {
		throw new Error( `--site must be a local mirror or scratch copy (local-<name>), not ${ site }` );
	}
	assertSiteContact( { site, readOnly: true } );
	const r = wsl( `cd /var/www/${ site } && wp --allow-root post get ${ Number( postId ) } --field=post_content` );
	if ( 0 !== r.status || ! r.stdout ) {
		throw new Error( `could not read post ${ postId } on ${ site }: ${ ( r.stderr || '' ).split( '\n' ).filter( ( l ) => l.trim() && ! /Deprecated/.test( l ) ).slice( 0, 3 ).join( ' ' ) || 'empty content' }` );
	}
	return blockAttrsIn( r.stdout, block );
}

// Every `<!-- wp:<block> {json} -->` of a post's content, in order: { attrs (the first block's), count, all (each block's) }.
export function blockAttrsIn( content, block ) {
	const re = new RegExp( `<!-- wp:${ block.replace( '/', '\\/' ) }(?: (\\{.*?\\}))? ?\\/?-->`, 'gs' );
	const all = [ ...content.matchAll( re ) ].map( ( m ) => ( m[ 1 ] ? JSON.parse( m[ 1 ] ) : {} ) );
	return { attrs: all[ 0 ] ?? {}, count: all.length, all };
}

// The hand-written Custom CSS a block's saved settings hold: attribute count, rule count (one per `{`) and bytes.
export function customCssOf( attrs ) {
	const css = 'string' === typeof attrs.sgsCustomCss ? attrs.sgsCustomCss : '';
	return { attributes: css ? 1 : 0, rules: ( css.match( /\{/g ) || [] ).length, bytes: Buffer.byteLength( css, 'utf8' ) };
}

// Whether the route may write `site`: only a scratch copy (local-mediatest*) that is not protected, with the kill switch off.
export function assertMayWrite( site, targets = readTargets() ) {
	if ( ! SCRATCH_NAME.test( String( site ) ) ) {
		throw new Error( `--write is refused: ${ site } is not a scratch copy (local-mediatest-<name>); the route never writes a mirror or a hosted site` );
	}
	assertUnprotected( site, targets );
	assertSiteContact( { site, targets } );
}

// The id of a site's saved block template (wp_template) of a slug: the post the route's own copy of the template lives in.
export function templateIdOf( site, slug ) {
	if ( ! WSL_SITE.test( site ) || ! /^[a-z0-9-]+$/.test( slug ) ) {
		throw new Error( `a template is read from a local mirror or scratch copy (local-<name>) by its slug, not ${ site } ${ slug }` );
	}
	assertSiteContact( { site, readOnly: true } );
	const r = wsl( `cd /var/www/${ site } && wp --allow-root post list --post_type=wp_template --post_status=any --name=${ slug } --field=ID` );
	const id = Number( String( r.stdout || '' ).trim().split( /\s+/ ).pop() );
	if ( ! id ) {
		throw new Error( `${ site } holds no saved template ${ slug }: the route has not built it there` );
	}
	return id;
}

// What the mode rules that name a site product or an uploaded picture read from the site (lib/part-look-modes.mjs::evaluateModes
// `products`, `pictures`): the site's published products, read once and only when a rule asks (read-only: `runPhp` runs a PHP body on
// the site), and the media-map attachment of a draft picture's file. Both null where no site is named, so such a rule is a gap row.
export function modeInputs( { repo = REPO, client, site = null, runPhp = null } ) {
	if ( ! site ) {
		return { products: null, pictures: null };
	}
	return {
		products: () => {
			try {
				return readProducts( runPhp || wpEvalRunner( targetOf( site, readTargets() ), site, REPO, { readOnly: true } ) );
			} catch {
				// A site that cannot be read leaves the products unread: the rule says so as a gap row.
				return null;
			}
		},
		pictures: ( src ) => pictureOf( { repo, client, site, src } ),
	};
}

// The path of the product page a product surface is read on (read-only): the product the draft's route names, else, when the
// draft draws the flow's opener (`flowLinked`), the first real product linked to a choice flow, else the first real product; never
// a calibration fixture or a gift card (lib/template-live-address.mjs::productAddressPhp). `runPhp` runs a PHP body on the site.
export function liveProductPath( { site, productSlugs = [], flowLinked = false, runPhp = null } ) {
	const run = runPhp || wpEvalRunner( targetOf( site, readTargets() ), site, REPO, { readOnly: true } );
	const found = readLiveFacts( run( productAddressPhp( { productSlugs, flowLinked } ) ) ).product;
	if ( ! found ) {
		throw new Error( `${ site } has no real product to read the single-product template on (calibration fixtures and gift cards are not read)` );
	}
	return found;
}
