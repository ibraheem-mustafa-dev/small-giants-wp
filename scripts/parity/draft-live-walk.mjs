// Draft-versus-live parity walker. Drives the design draft and the live site through
// the same states (tabs, steps, open panels, filters, modals) at each width and compares
// named element pairs: rendered text, box size, computed styles, motion (declared and
// running right after each action), hover end states, keyboard focus rings, scroll-in reveals,
// structure (which pairs contain each pair and share its row) and how each state was reached (click
// or URL); page-wide, every painted word, links (dead, broken, or not where the config's table says),
// load entrances judged by paint, and every live icon glyph under 3:1 against its ground at rest or hover (lib/glyph-contrast.mjs).
// Writes report.json, report.md, draft|live side-by-side screenshots and contact.md (every
// shot with its review note), first clearing those an earlier walk left in the folder (lib/captures.mjs). Exits 1 on a config lint problem, a difference that is not
// accepted, or a shot with no review note. The gap classes: scripts/parity/GAP-CHECKLIST.md.
//
// Usage: node scripts/parity/draft-live-walk.mjs <config.mjs> [--out dir] [--widths 1440,768,375,1920]
//        [--states a,b] [--no-accept] [--no-review] [--lint] [--inject-live-css "css"] [--inject-live-js "js"]
//        [--headless] [--self draft|live] [--no-auto] [--dump-auto] [--lean] [--draft-cache file [--draft-dir folder]]
// --lean reads only what a settings writer uses (styles, boxes, hover end states, structure, scroll-ins): no load
// entrances, motion timelines, automatic check, links, reveal sweep, screenshots or focus pass (Spec 48 Solve rounds).
// A state may name `region: { draft: '<selector>', live: '<selector>' }` (a drawer or panel its action opens): its entrance is
// sampled as the action fires and compared as the pair "(region)" (GAP-CHECKLIST.md section 26). A pair may set `lines: true`
// (line counts during the action, section 25) and `active: true` (the pressed state, section 23).
// Every state starts from the page's rest (lib/state-rest.mjs, GAP-CHECKLIST.md section 30): before each state after the first
// the page is loaded afresh (and the config's `open` run again) when the previous state left it off rest, and the state is
// refused when it still is not at rest; a state may set `from: 'previous'` (run on the previous state's page) or `from: 'rest'`
// (always load afresh). A state that finds nothing to trigger on either side is one report line, not one row per property.
// --draft-cache keeps the draft side's reads per width, state list and mode in a file and reuses them. The key also holds a hash of the
// folder the draft is served from (--draft-dir), of this walker's modules and of the config's draft side (lib/draft-cache.mjs::cacheParts),
// so the file may outlive a run: a changed draft file, walker module or draft-side config reads the draft afresh. Without --draft-dir the
// key cannot say the draft's files are unchanged, so reuse is safe only within one run (computed-route solve.mjs).
// A headless walk of a site on this machine walks the widths side by side, and takes more pages from the budget all walkers
// share while the memory free holds them (lib/page-pool.mjs): for the draft and the live side at once, a state that loads afresh each, and on a
// desktop width the inner parts apart. SGS_WALK_LANES fixes the states walked at once on each side instead
// (lib/state-lanes.mjs); 1 walks one page per side, in turn. A page that failed to load is opened again once it fits in what is
// free; a browser call that never answers ends the walk (lib/stall.mjs).
// Runs headed unless --headless is passed. Needs NODE_EXTRA_CA_CERTS set to certifi's bundle for the Hostinger sites.
// --inject-live-css / --inject-live-js are the negative controls: they plant a known difference on the live side
// (the catch-rate benchmark, scripts/parity/benchmark.mjs, replays past gaps this way).
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { DEFAULT_PROPS, PSEUDO_PROPS, resolveFinder, collectPair, collectRunning, hoverStyles } from './lib/collect.mjs';
import { PAINT_SRC } from './lib/paint.mjs';
import { neutralisePass } from './lib/neutralise.mjs';
import { SCROLL_PROPS, scrollInPass, revealSweep, hoverPass, focusPasses, activePass, readInteractives, sampleLines, settledLines, readOpts, declaredAt } from './lib/state-passes.mjs';
import { collectLinks, probeLinks, unseenLabels } from './lib/links.mjs';
import { partsPass, withParts } from './lib/parts.mjs';
import { sampleEntrances, sampleRegion } from './lib/entrances.mjs';
import { isAccepted } from './lib/compare.mjs';
import { compareState } from './lib/compare-state.mjs';
import { everyStateMap } from './lib/state-changes.mjs';
import { atOrigin, draftCacheKey, currentEntries, storeEntry, cacheParts } from './lib/draft-cache.mjs';
import { writeReport, sideBySide } from './lib/report.mjs';
import { clearCaptures, cachedShots, shotsExist } from './lib/captures.mjs';
import { lintRun } from './lib/lint.mjs';
import { collectStructure } from './lib/structure.mjs';
import { writeContactSheet } from './lib/review.mjs';
import { makeHelpers, retargetLive } from './lib/helpers.mjs';
import { sampleTimeline, collectChrome } from './lib/chrome-walk.mjs';
import { withAutoScroll, collectAutoOn, collectTextOn, collectMovesOn, markClipped, liftedExclusions, SPACER_ATTR } from './lib/auto-walk.mjs';
import closeOnExit from '../lib/close-browser-on-exit.js';
import { REF_PROPS, elementPath, traceRef, loadUnmatched, loadMispaired, appendUnmatchedReport } from './lib/ref-trace.mjs';
import { readSavedInPage } from './lib/read-saved.mjs';
import { loadDivergences } from './lib/divergences.mjs';
import { widthLanes } from './lib/width-lanes.mjs';
import { laneCount, stateChains, stateBoard, inLanes, enterWalk, otherWalkers } from './lib/state-lanes.mjs';
import { pagePool, inPool, untilRoom } from './lib/page-pool.mjs';
import { limitPage, limitSession } from './lib/stall.mjs';
import { isLocalOrigin } from './lib/width-lanes.mjs';
import { guardDraft, assertBlockRoot, assertBlocksFound } from './lib/draft-guard.mjs';
import { serveInternet } from '../computed-route/lib/draft-internet.mjs';
import { openDevtools, settleAnimations, settleReveals, declaredValues, WALK_DECLARED, pageDwell } from './lib/devtools.mjs';
import { readRest, toRest, untriggered, unmeasuredRun, appendStateLines } from './lib/state-rest.mjs';
import { primeLive } from './lib/prime.mjs';
import { LIMITS, boxFaultsInPage } from './lib/box-faults.mjs';
import { collectDraftGlyphs, collectGlyphs } from './lib/glyph-contrast.mjs';
import { playwrightIndex } from './lib/playwright-path.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const PLAYWRIGHT = playwrightIndex( { here: HERE } );
if ( ! PLAYWRIGHT ) {
	throw new Error( 'playwright is not installed under plugins/sgs-blocks, $SGS_NODE_PATH or scripts/computed-route (run npm ci in one of them)' );
}
const { chromium, devices } = await import( pathToFileURL( PLAYWRIGHT ).href );

const argv = process.argv.slice( 2 );
const flag = ( name ) => {
	const i = argv.indexOf( name );
	return i === -1 ? null : argv[ i + 1 ];
};
const cfgPath = path.resolve( argv[ 0 ] || '' );
if ( ! argv[ 0 ] || ! fs.existsSync( cfgPath ) ) {
	console.error( 'Usage: node draft-live-walk.mjs <config.mjs> [--out dir] [--widths 1440,768,375,1920] [--states a,b] [--no-accept] [--no-review] [--lint] [--inject-live-css "css"]' );
	process.exit( 2 );
}
// SGS_LIVE_ORIGIN: measure a local mirror of the live site instead (computed-route solve.mjs --site).
const cfg = retargetLive( ( await import( pathToFileURL( cfgPath ).href ) ).default, process.env.SGS_LIVE_ORIGIN );
// The draft cache's key parts are taken from the config as loaded: the walk adds to cfg as it goes, and the key must not see that.
const parts = flag( '--draft-cache' ) ? cacheParts( { cfg, draftDir: flag( '--draft-dir' ), walker: fileURLToPath( import.meta.url ), self: flag( '--self' ) } ) : {};
const onlyStates = flag( '--states' )?.split( ',' );
const problems = lintRun( cfgPath, cfg, onlyStates );
if ( problems.length || argv.includes( '--lint' ) ) {
	console.log( problems.length ? `${ cfg.name }: config lint failed:\n- ${ problems.join( '\n- ' ) }` : `${ cfg.name }: config lint passed.` );
	process.exit( problems.length ? 1 : 0 );
}
const widths = ( flag( '--widths' ) || ( cfg.widths || [ 1440, 768, 375, 1920 ] ).join( ',' ) ).split( ',' ).map( Number );
const accept = argv.includes( '--no-accept' ) ? [] : cfg.accept || [];
const lean = argv.includes( '--lean' );
const draftCache = flag( '--draft-cache' );
// --read: saved values to read on the live page at the first state, at each width (lib/read-saved.mjs).
const savedWanted = flag( '--read' ) ? JSON.parse( fs.readFileSync( flag( '--read' ), 'utf8' ) ) : null;
const draftDir = flag( '--draft-dir' );
const injectCss = flag( '--inject-live-css' );
const injectJs = flag( '--inject-live-js' );
const outDir = path.resolve( flag( '--out' ) || path.join( path.dirname( cfgPath ), 'out', cfg.name ) );
fs.mkdirSync( outDir, { recursive: true } );
const tol = { box: 2, px: 0.5, ...( cfg.tolerance || {} ) };
const RESOLVE = resolveFinder.toString();
// Ref tracing (GAP-CHECKLIST.md section 16): with `refPrefix` every row names its live block and element, and the
// spacing and width a layout setting writes are measured too. The divergence ledger (section 16) accepts intended rows.
const refPrefix = cfg.refPrefix || null;
const TRACE = traceRef.toString();
const PATH = elementPath.toString();
// With refPrefix every pair reads its full CSS (the default list, its own list and the layout properties), so a tool
// writing settings sees every property a setting could fix.
const propsFor = ( p ) => ( refPrefix ? [ ...new Set( [ ...DEFAULT_PROPS, ...( p.props || [] ), ...REF_PROPS ] ) ] : p.props || DEFAULT_PROPS );
const divergences = loadDivergences( cfgPath, cfg );
// The blocks the pairing left unmatched (qa/pairs/<surface>.json, section 21): their rows are dropped and listed, never silent.
const unmatched = refPrefix ? loadUnmatched( cfgPath, cfg ) : new Map();
// The blocks whose two pairings disagree (qa/pairs/<surface>.json `mispaired`): their rows stay, flagged, never written.
const mispaired = refPrefix ? loadMispaired( cfgPath, cfg ) : new Map();
const cb = ( url ) => url.replace( '{cb}', String( Date.now() ) );
// The full checks (GAP-CHECKLIST.md section 11: motion timelines, painted grounds, inventories, hover
// effects, phone widths) run on every page; `mode: 'basic'` turns them off for a quick look.
const header = 'basic' !== cfg.mode;
// A desktop width of a ref-traced walk reads the inner parts on a page of their own (walkSide `pass`; SGS_WALK_SPLIT=0 reads
// them on the same page).
const splitParts = ( width ) => !! refPrefix && header && ! lean && width >= 500 && '0' !== process.env.SGS_WALK_SPLIT;
// --self draft|live points both sides at one side (a negative-control baseline: every check must read 0).
const self = flag( '--self' );
if ( self ) {
	cfg.draft = cfg.live = cfg[ self ];
	cfg.states.forEach( ( st ) => ( st.draft = st.live = st[ self ] ) );
	cfg.pairs.forEach( ( pr ) => ( pr.draft = pr.live = pr[ self ] ) );
	// Per-side roots and exclusions follow too, so both sides look for the same side's elements.
	const both = ( o ) => o && { draft: o[ self ], live: o[ self ] };
	cfg.linkRoot = both( cfg.linkRoot );
	if ( cfg.auto ) {
		cfg.auto = { ...cfg.auto, root: both( cfg.auto.root ), exclude: both( cfg.auto.exclude ) };
	}
}

// The automatic check (GAP-CHECKLIST.md section 12): every word, control and picture compared with no
// config naming it, plus a scrolled state. On with the full checks; `auto: false` or --no-auto turns it off.
const autoOn = header && ! lean && false !== cfg.auto && ! argv.includes( '--no-auto' );
if ( autoOn ) {
	withAutoScroll( cfg );
}

const pairsFor = ( state ) => cfg.pairs.filter( ( p ) => ! p.states || p.states.includes( state.name ) );

// One side of one width. `board` (lib/state-lanes.mjs) is where this side posts each state it has read; `draftBoard`, the live
// side's, is where the draft side's states are waited for (the paint check, lib/neutralise.mjs, and the parts' twins). `lanes`
// is how many states are walked at once, each on a page of its own. `pass` splits a walk in two that run at once (splitParts):
// 'parts' brings each state up and hovers the inner parts of its pairs alone, 'rest' reads everything else, null reads all.
async function walkSide( browser, side, width, { board = null, draftBoard = null, lanes = 1, pass = null } = {} ) {
	const partsOnly = 'parts' === pass;
	// A narrow width runs as a phone (touch, mobile user agent): a site can hide or swap
	// header parts by device, not by width, and a 375px desktop window never shows it.
	const phone = header && width < 500 ? devices[ 'iPhone 13' ] : {};
	const ctx = await browser.newContext( { ...phone, viewport: { width, height: width < 500 ? 812 : 900 } } );
	if ( side === 'live' && injectCss ) {
		await ctx.addInitScript( ( css ) => document.addEventListener( 'DOMContentLoaded', () => {
			const s = document.createElement( 'style' );
			s.textContent = css;
			document.head.appendChild( s );
		} ), injectCss );
	}
	if ( side === 'live' && injectJs ) {
		// Runs before any page script, so it can reset a setting or strip an attribute the page reads.
		await ctx.addInitScript( injectJs );
	}
	// Whether this side reads the draft (with --self both sides read one side). A draft loads parts of itself from the internet:
	// every page of its context takes them from the kept copy (computed-route/lib/draft-internet.mjs).
	const isDraft = 'draft' === ( self || side );
	if ( isDraft ) {
		await serveInternet( ctx );
		// The fixed random number the apply stage reads the draft with (apply-read.mjs::instrument), so two walks agree.
		await ctx.addInitScript( () => {
			Math.random = () => 0.5;
		} );
	}
	// The draft's pictures that never arrived: a walk missing one is compared and not cached.
	const brokenPictures = [];
	// One page with what reads it: the console errors it raises, its helpers and its DevTools sessions.
	const openPage = async () => {
		const tab = { page: await ctx.newPage(), errors: [], tracked: [], regionRoot: null };
		const { page, errors } = tab;
		const what = `${ cfg.name } ${ width }px ${ side }`;
		limitPage( page, what );
		const devtools = async () => limitSession( await openDevtools( page ), what );
		page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
		page.on( 'console', ( m ) => m.type() === 'error' && errors.push( m.location()?.url ? `${ m.text() } (${ m.location().url })` : m.text() ) );
		// Right after each action, concurrently: the motion timeline (30, 120, 250, 450ms), the pairs' line counts at the same
		// instants (GAP-CHECKLIST.md section 25) and, for a state naming a `region` (a drawer or panel its action opens), the
		// region's entrance as it paints in (section 26). The first sample of a region that found blocks is kept.
		const onAction = header && ! lean ? async () => {
			const [ t, ln, reg ] = await Promise.all( [
				sampleTimeline( page, tab.tracked, side, RESOLVE ),
				sampleLines( page, tab.tracked, side, RESOLVE ),
				tab.regionRoot && ! tab.h.region ? sampleRegion( page, side, cfg, tab.regionRoot ) : null,
			] );
			tab.h.timeline = t.samples;
			tab.h.lines = ln.samples;
			if ( reg && Object.keys( reg.blocks ).length ) {
				tab.h.region = reg;
			}
			return Math.max( t.spent, ln.spent, reg ? cfg.regionWindow ?? 1200 : 0 );
		} : null;
		// SGS_WALK_LOAD_MS: the longest a load may take (Playwright's own 30 s when unset).
		if ( process.env.SGS_WALK_LOAD_MS ) {
			page.setDefaultNavigationTimeout( Number( process.env.SGS_WALK_LOAD_MS ) );
		}
		tab.h = makeHelpers( page, side, { cb, RESOLVE, onAction } );
		if ( isDraft ) {
			// Every load of a draft page is proved to have come up (lib/draft-guard.mjs): state reloads and a config's own `open` too.
			tab.draft = guardDraft( page, { what: `${ cfg.name } ${ width }px draft` } );
			const goto = tab.h.goto;
			tab.h.goto = ( url ) => {
				const logged = tab.h.log.length;
				return tab.draft.load( () => {
					tab.h.log.length = logged;
					return goto( url );
				} );
			};
		}
		// Ref-traced walks read through the DevTools protocol too: every pair's forced hover and its declared sizes.
		tab.cdp = refPrefix ? await devtools() : null;
		// Pressed states (section 23): a ref-traced walk reads every pair through that session; a hand config flags pairs
		// `active: true` and gets a session of its own. The automatic check's interactive elements use whichever exists.
		tab.pressCdp = tab.cdp || ( header && ! lean && ( autoOn || cfg.pairs.some( ( q ) => q.active ) ) ? await devtools() : null );
		return tab;
	};
	// Loads a page as every state after the first is loaded afresh: the address, then the config's `open`.
	const load = async ( h ) => {
		await h.goto( cfg[ side ].url );
		if ( cfg[ side ].open ) {
			await cfg[ side ].open( h );
		}
	};
	const firstTab = await openPage();
	// `live.prime` (lib/prime.mjs): the live context sends its prime entries first; the draft side never does.
	if ( 'live' === side ) {
		await primeLive( firstTab.page, cfg.live.prime, cfg.live.url );
	}
	// With the pool every state that loads afresh takes a page of its own, as many at once as the pool gives; the
	// parts page walks its states in turn.
	const chains = stateChains( cfg.states, pool ? ( partsOnly ? 1 : 2 ) : lanes );
	const firstState = cfg.states[ 0 ]?.name;
	let entrances = null;
	const states = {};
	// Every state starts from the page's rest (lib/state-rest.mjs): the rest signature is read before the first state's
	// action; before each later one the page is loaded afresh when it is not at rest, and refused when it still is not.
	// A state scoped to other widths (`widths` on the state) is not run at this one. A state marked `from: 'previous'`
	// whose previous state was refused or not run here is refused too: the page it would run on is not that state's.
	// A group of states with a page of its own loads afresh and is judged against the rest the group before it settled on
	// (`restAfter`, one per group), in group order, whenever each group happens to finish.
	const restAfter = chains.map( () => {
		let publish;
		const promise = new Promise( ( resolve ) => ( publish = resolve ) );
		return { promise, publish };
	} );
	// The first page's load fills the context's cache before the other pages ask for the same files: asked for by several pages
	// at once from an empty cache, a payment or map widget's files take many times as long and a load can run out of time.
	let firstLoaded;
	const firstLoad = new Promise( ( resolve ) => ( firstLoaded = resolve ) );
	// One page's go at a chain's states. `carry.rest` is the rest signature they are judged against, kept for a second go.
	const walkPage = async ( chain, index, tab, carry ) => {
		const { page, h, cdp, pressCdp } = tab;
		let rest = carry.rest;
		let previous = null;
		if ( 0 === index && ( null === rest || ! states[ firstState ] ) ) {
			await h.goto( cfg[ side ].url );
			// Load entrances (GAP-CHECKLIST.md section 15): the page reloaded and sampled as it paints in.
			if ( header && ! lean && ! partsOnly && false !== cfg.entrances && ( ! onlyStates || onlyStates.includes( firstState ) ) ) {
				const sample = () => sampleEntrances( page, side, cfg, { route: h.routed ? h.route : null } );
				entrances = tab.draft ? await tab.draft.load( sample ) : await sample();
			}
			if ( cfg[ side ].open ) {
				await cfg[ side ].open( h );
			}
			firstLoaded();
		} else if ( carry.retried && null !== rest ) {
			await load( h );
		}
		for ( const state of chain ) {
			if ( state.widths && ! state.widths.includes( width ) ) {
				previous = { name: state.name, refused: `not run at ${ width }px` };
				continue;
			}
			h.log = [];
			const chainBroken = null !== rest && 'previous' === state.from && previous?.refused ? { how: 'previous', refused: `its previous state ${ previous.name } was refused (${ previous.refused }), so the page it runs on was never reached` } : null;
			let start = chainBroken;
			if ( ! start && index && null === rest ) {
				// The first state of a later group: its page is loaded now, and judged once the group before has settled its rest.
				await firstLoad;
				await load( h );
				let loaded = await readRest( page );
				const before = await restAfter[ index - 1 ].promise;
				if ( before ) {
					rest = before;
					let reloads = 0;
					start = await toRest( page, { ...state, from: 'rest' }, rest, async () => reloads++ && await load( h ), async () => {
						const read = loaded ?? await readRest( page );
						loaded = null;
						return read;
					} );
				} else {
					rest = loaded;
					start = { how: 'first' };
				}
			}
			start ||= null === rest ? { how: 'first' } : await toRest( page, state, rest, () => load( h ) );
			previous = { name: state.name, refused: start.refused || null };
			// The first rest is read as every later one is (the same floor, two equal reads); a fresh load that reached rest
			// again refreshes it.
			if ( null === rest ) {
				rest = await readRest( page );
			}
			if ( start.rest ) {
				rest = start.rest;
			}
			// The first group's rest is known once read; a later group's once its own load has been judged.
			carry.rest = rest;
			restAfter[ index ].publish( rest );
			if ( start.refused ) {
				if ( ! onlyStates || onlyStates.includes( state.name ) ) {
					states[ state.name ] = { snap: {}, shot: null, log: [], refused: start.refused, start: start.how, ...( start.moved ? { restMoved: start.moved } : {} ) };
					board?.set( state.name, states[ state.name ] );
				}
				continue;
			}
			h.log = [];
			h.timeline = null;
			h.lines = null;
			h.region = null;
			tab.regionRoot = state.region?.[ side ] || null;
			tab.tracked = pairsFor( state );
			if ( state[ side ] ) {
				await state[ side ]( h );
			}
			const log = h.log;
			const pairs = pairsFor( state );
			// A state whose action found nothing to trigger; the live side skips its reads when the draft found nothing either.
			const missed = untriggered( log );
			// The draft side's read of this state (the live side only).
			const drafted = draftBoard ? await draftBoard.get( state.name ) : null;
			if ( missed && drafted?.untriggered ) {
				if ( ! onlyStates || onlyStates.includes( state.name ) ) {
					states[ state.name ] = { snap: {}, shot: null, log, untriggered: missed, unread: true, start: start.how, ...( start.moved ? { restMoved: start.moved } : {} ) };
					board?.set( state.name, states[ state.name ] );
				}
				continue;
			}
			await pageDwell( page, 60 );
			const running = {};
			for ( const p of partsOnly ? [] : pairs ) {
				// A filter that reloads the page can still be navigating here: wait for the new page and read again.
				running[ p.name ] = await page.evaluate( collectRunning, [ p[ side ], RESOLVE ] ).catch( async () => {
					await page.waitForLoadState( 'networkidle' ).catch( () => {} );
					return page.evaluate( collectRunning, [ p[ side ], RESOLVE ] );
				} );
			}
			// Read once the state's animations finish. The floor (a state's `settle`, else 900ms) covers what starts late
			// without a running animation to wait on: a reveal class added on load or after a fetch, a late font or image.
			const settled = await settleAnimations( page, { floor: state.settle ?? 900 } );
			if ( onlyStates && ! onlyStates.includes( state.name ) ) {
				continue;
			}
			// An armed entrance (paused at its start pose) and a reveal a script holds until its element scrolls into view are
			// invisible to that settle: both play before any resting read. An armed one that never plays is a `reveal-unfired` finding.
			const armed = await settleReveals( page );
			const findings = armed.unfired.map( ( d ) => ( { kind: 'reveal-unfired', tag: d.tag, id: d.id, cls: d.cls, animation: d.animation, top: d.top } ) );
			if ( isDraft && state.name === firstState ) {
				await assertBlockRoot( page, pairs, side, `${ cfg.name } ${ width }px draft` );
			}
			const snap = {};
			for ( const p of pairs ) {
				snap[ p.name ] = await page.evaluate( collectPair, [ p[ side ], propsFor( p ), RESOLVE, 'live' === side ? refPrefix : null, TRACE, PATH, PAINT_SRC, refPrefix ? PSEUDO_PROPS : null, readOpts( pairs, p, side, propsFor ) ] );
				snap[ p.name ].running = running[ p.name ];
				if ( cdp && ! partsOnly && ! snap[ p.name ].missing && ! p[ side ].textRun && ! p[ side ].group ) {
					snap[ p.name ].declared = await declaredValues( cdp, p[ side ], RESOLVE, WALK_DECLARED );
					snap[ p.name ].declaredPath = declaredAt( snap[ p.name ] );
				}
			}
			const saved = savedWanted && 'live' === side && state.name === firstState ? await page.evaluate( readSavedInPage, savedWanted ) : null;
			// Layout rows proven inert on the live page in this state (GAP-CHECKLIST 8), before any scroll moves it.
			const inert = 'live' === side && drafted && ! partsOnly ? await neutralisePass( page, pairs, drafted.snap, snap, RESOLVE, PAINT_SRC, refPrefix ) : null;
			// The page's own zero point for positions (the outermost <main>), so a pair's place on the page is compared
			// without the header above it (ref-traced walks only: compare-state.mjs::flowOffsets). Read at the same scroll
			// as the pair boxes above: a sticky header that shrinks on scroll moves <main> after any scroll pass.
			const mainY = refPrefix && ! partsOnly ? await page.evaluate( () => {
				const m = document.querySelector( 'main' );
				return m ? Math.round( m.getBoundingClientRect().top + window.scrollY ) : null;
			} ) : null;
			if ( header && ! partsOnly ) {
				await collectChrome( page, side, pairs, snap, RESOLVE, h.timeline );
			}
			const finders = Object.fromEntries( pairs.filter( ( p ) => p.structure !== false ).map( ( p ) => [ p.name, p[ side ] ] ) );
			const structure = partsOnly ? null : await page.evaluate( collectStructure, [ finders, RESOLVE ] );
			// Scroll-in pairs are read before anything scrolls (a full-page shot reveals them too).
			const scrollIns = pairs.filter( ( q ) => q.scrollIn && ! snap[ q.name ].missing );
			for ( const p of scrollIns ) {
				snap[ p.name ].scroll = { pre: await page.evaluate( hoverStyles, [ p[ side ], SCROLL_PROPS, RESOLVE, PAINT_SRC ] ) };
			}
			// A ref-traced surface inside the header or footer landmark is compared there (auto-walk.mjs::liftedExclusions).
			const lifted = partsOnly ? null : await liftedExclusions( page, side, cfg, pairs, RESOLVE );
			const auto = autoOn && ! partsOnly ? await collectAutoOn( page, side, cfg, lifted ) : null;
			const text = autoOn && ! partsOnly ? await collectTextOn( page, side, cfg, lifted ) : null;
			// Focus and press feedback of the first 60 interactive elements, read now while the page is as collected.
			await readInteractives( page, pressCdp, auto, RESOLVE, { phone: !! phone.isMobile } );
			if ( header && ! lean && ! partsOnly ) {
				await settledLines( page, pairs, side, RESOLVE, snap, h.lines );
			}
			// Links (section 14): the live side's same-origin targets are fetched once per run.
			const links = false === cfg.links || lean || partsOnly ? null : await collectLinks( page, side, cfg, lifted );
			if ( links && 'live' === side ) {
				await probeLinks( ctx, page, links );
			}
			// Scroll-ins first, then (full-page states) the reveal sweep, so the shot shows every revealed section.
			const y = await page.evaluate( () => window.scrollY );
			await scrollInPass( page, scrollIns, side, snap, RESOLVE );
			if ( state.fullPage && ! lean && false !== cfg.revealSweep ) {
				await revealSweep( page, y );
			} else if ( scrollIns.length ) {
				await page.evaluate( ( t ) => window.scrollTo( { top: t, behavior: 'instant' } ), y );
				await pageDwell( page, 600 );
			}
			const shot = lean || partsOnly ? null : path.join( outDir, `${ side }-${ width }-${ state.name }.png` );
			if ( shot ) {
				await page.screenshot( { path: shot, fullPage: !! state.fullPage } );
			}
			if ( auto ) {
				await markClipped( ctx, shot, auto, !! state.fullPage );
				// --dump-auto: the words and controls the automatic check compared, for diagnosing a pairing.
				if ( argv.includes( '--dump-auto' ) ) {
					fs.writeFileSync( path.join( outDir, `auto-${ side }-${ width }-${ state.name }.json` ), JSON.stringify( auto ) );
				}
			}
			if ( ! partsOnly ) {
				await hoverPass( page, pairs, side, snap, { state, h, RESOLVE, full: header, phone: !! phone.isMobile, cdp, propsFor } );
			}
			// A ref-traced walk reads every pair's inner interactive parts and effect layers too (lib/parts.mjs).
			if ( cdp && header && ! lean && 'rest' !== pass ) {
				await partsPass( page, pairs, side, snap, RESOLVE, !! phone.isMobile, 'live' === side ? drafted?.snap : null );
			}
			if ( header && ! lean && ! partsOnly ) {
				await focusPasses( page, pairs, side, snap, RESOLVE, !! phone.isMobile );
				await activePass( page, pairs, side, snap, RESOLVE, pressCdp, { all: !! cdp, propsFor } );
			}
			// The buttons, pills, counts and fields whose contents do not sit right in them, on both sides (lib/box-faults.mjs): read before the glyphs' own hovers.
			const boxes = header && ! lean && ! partsOnly ? await page.evaluate( boxFaultsInPage, { limits: LIMITS } ) : null;
			// Every icon glyph the live page shows, at rest and with the pointer on its link, for the contrast check, and the colours the draft
			// draws its own icons in (lib/glyph-contrast.mjs).
			const glyphs = header && ! lean && ! partsOnly && false !== cfg.glyphContrast ? await ( 'live' === side ? collectGlyphs : collectDraftGlyphs )( page ) : null;
			// Everything that moves on hover, read once: the first state at the widest desktop width.
			const moves = autoOn && header && ! lean && ! partsOnly && ! phone.isMobile && state.name === firstState && width === Math.max( ...widths.filter( ( w ) => w <= 1440 ) ) ? await collectMovesOn( page, side, cfg, lifted ) : null;
			states[ state.name ] = { ...( saved ? { saved } : {} ), start: start.how, ...( start.moved ? { restMoved: start.moved } : {} ), ...( missed ? { untriggered: missed } : {} ), snap, shot, log, structure, auto, text, links, ...( moves ? { moves } : {} ), mainY, region: h.region, entrances: state.name === firstState ? entrances : null, ...( settled.settled ? {} : { unsettled: settled } ), ...( findings.length ? { findings } : {} ), ...( inert ? { inert } : {} ), ...( boxes ? { boxes } : {} ), ...( glyphs ? { glyphs } : {} ) };
			board?.set( state.name, states[ state.name ] );
			if ( state.autoScrolled ) {
				await page.evaluate( ( attr ) => {
					document.querySelectorAll( `[${ attr }]` ).forEach( ( el ) => el.remove() );
					window.scrollTo( { top: 0, behavior: 'instant' } );
				}, SPACER_ATTR );
			}
			}
		brokenPictures.push( ...( tab.draft?.done() ?? [] ) );
	};
	// A page whose load failed every time (loadOnce, loadDraft) gets one fresh page, which walks the states not yet read, from the
	// last one that does not run on the page before it. Only a second failure fails the walk.
	const walkChain = async ( chain, index ) => {
		let tab = 0 === index ? firstTab : await openPage();
		const carry = { rest: null, retried: false };
		try {
			try {
				await walkPage( chain, index, tab, carry );
			} catch ( error ) {
				let from = chain.findIndex( ( state ) => ! states[ state.name ] && ( ! state.widths || state.widths.includes( width ) ) && ( ! onlyStates || onlyStates.includes( state.name ) ) );
				if ( from < 0 || ! ( 'DraftLoadError' === error.name || /^page\.(goto|reload):/.test( error.message ) ) ) {
					throw error;
				}
				while ( from > 0 && 'previous' === chain[ from ].from ) {
					from--;
				}
				console.warn( `${ cfg.name } ${ width }px ${ side }: ${ error.message.split( '\n' )[ 0 ] }; walking from state ${ chain[ from ].name } on a fresh page` );
				brokenPictures.push( ...( tab.draft?.done() ?? [] ) );
				await tab.page.close();
				await untilRoom();
				tab = await openPage();
				carry.retried = true;
				await walkPage( chain.slice( from ), index, tab, carry );
			}
		} finally {
			// A first page that failed to load holds nobody back.
			index || firstLoaded();
			// A group that ran no state here settled no rest of its own: the group before it stands.
			restAfter[ index ].publish( carry.rest ?? ( index ? await restAfter[ index - 1 ].promise : null ) );
			chain.forEach( ( state ) => board?.set( state.name, states[ state.name ] ) );
			index && await tab.page.close();
		}
		return tab.errors;
	};
	const errors = ( pool ? await inPool( chains, walkChain, pool, { weight: work } ) : await inLanes( chains, lanes, walkChain ) ).flat();
	await ctx.close();
	// In the config's state order, whichever page finished first.
	return { states: Object.fromEntries( cfg.states.filter( ( state ) => states[ state.name ] ).map( ( state ) => [ state.name, states[ state.name ] ] ) ), errors, ...( brokenPictures.length ? { brokenPictures: [ ...new Set( brokenPictures ) ] } : {} ) };
}

// Headed by default: the Hostinger sites answer a headless browser with a 403 bot challenge.
// Cloud sessions reach the sites through an HTTPS proxy whose certificate Chromium must trust:
// PARITY_PROXY_SPKI (the proxy CA's SPKI hash) trusts that one key and routes through HTTPS_PROXY;
// PARITY_CHROMIUM points at the installed browser. Unset (a local run), nothing changes.
const cloudProxy = process.env.PARITY_PROXY_SPKI && process.env.HTTPS_PROXY;
const closeBrowser = closeOnExit.closeBrowserOnExit();
// Told before the browser starts, so walkers started together have seen each other when each sets its lanes.
enterWalk();
const origins = { draft: new URL( cb( cfg.draft.url ) ).origin, live: new URL( cb( cfg.live.url ) ).origin };
const local = argv.includes( '--headless' ) && isLocalOrigin( origins.live );
const pool = local && ! process.env.SGS_WALK_LANES ? pagePool() : null;
// How much this walk has to do, so the pool gives the longest walk the most pages.
const work = cfg.states.length * cfg.pairs.length;
const browser = await chromium.launch( {
	headless: argv.includes( '--headless' ),
	args: [ '--hide-scrollbars', ...closeOnExit.browserOwnerArgs(), ...( cloudProxy ? [ '--ignore-certificate-errors-spki-list=' + process.env.PARITY_PROXY_SPKI ] : [] ) ],
	...( cloudProxy ? { proxy: { server: process.env.HTTPS_PROXY } } : {} ),
	...( process.env.PARITY_CHROMIUM ? { executablePath: process.env.PARITY_CHROMIUM } : {} ),
} );
const results = { config: cfg.name, when: new Date().toISOString(), injectCss, injectJs, runs: [], errors: {} };
// Each link problem is reported once per run, in the first state and width that shows it.
const linksSeen = new Set();
const allLiveLinks = [];
const cached = Object.fromEntries( Object.entries( currentEntries( draftCache && fs.existsSync( draftCache ) ? JSON.parse( fs.readFileSync( draftCache, 'utf8' ) ) : {} ) ).filter( ( [ , e ] ) => shotsExist( e ) ) );
const cacheKey = ( width ) => draftCacheKey( { config: cfg.name, width, states: onlyStates || null, lean, self, ...parts } );
// The folder holds only this walk's files (lib/captures.mjs, GAP-CHECKLIST.md section 41): the walker's own shots, reports
// and dumps from an earlier run go first, except the draft shots of the cached draft walks this run reuses.
clearCaptures( outDir, cachedShots( widths.map( ( w ) => cached[ cacheKey( w ) ] ) ) );
// Both sides of every width, in width order (lib/width-lanes.mjs says when the widths are walked side by side, and
// lib/state-lanes.mjs when the two sides and their states are).
const lanes = laneCount( { liveOrigin: origins.live, headless: argv.includes( '--headless' ), others: otherWalkers() } );
const walked = await widthLanes( widths, origins.live, async ( width ) => {
	if ( cfg.notApplicable?.[ width ] ) {
		return { width };
	}
	const board = stateBoard();
	// On a desktop width of a ref-traced walk the inner parts, each hovered in turn with a hold for the page's scripts, are
	// read on a page of their own while another reads everything else.
	// The split takes a page for each side; without both, the width is read in one pass.
	const spare = splitParts( width ) && pool ? [ await pool.tryPage( `split ${ width }`, work ), await pool.tryPage( `split ${ width }`, work ) ] : [];
	pool?.done( `split ${ width }` );
	const split = splitParts( width ) && ( pool ? spare.every( Boolean ) : lanes > 1 );
	split || spare.forEach( ( release ) => release?.() );
	const partsBoard = split ? stateBoard() : null;
	const both = async ( side, opts, partsOpts ) => {
		if ( ! split ) {
			return walkSide( browser, side, width, opts );
		}
		const [ rest, hovered ] = await inLanes( [
			() => walkSide( browser, side, width, { ...opts, pass: 'rest' } ),
			() => walkSide( browser, side, width, { ...partsOpts, pass: 'parts' } ),
		], 2, ( walk ) => walk() );
		return withParts( rest, hovered, `${ cfg.name } ${ width }px ${ side }` );
	};
	const walkDraft = async () => {
		try {
			const saved = cached[ cacheKey( width ) ];
			const kept = saved ? atOrigin( saved, origins.draft ) : null;
			Object.entries( kept?.states || {} ).forEach( ( [ name, record ] ) => ( board.set( name, record ), partsBoard?.set( name, record ) ) );
			const draft = kept || { ...await both( 'draft', { board, lanes }, { board: partsBoard, lanes } ), origin: origins.draft };
			board.end();
			partsBoard?.end();
			// A walk of a draft with a picture missing is compared (the walk's own errors name it) and never kept for a later run.
			if ( draft.brokenPictures ) {
				console.warn( `${ cfg.name } ${ width }px draft: not cached, ${ draft.brokenPictures.length } picture(s) did not arrive: ${ draft.brokenPictures.slice( 0, 4 ).join( ', ' ) }` );
			} else if ( draftCache ) {
				storeEntry( cached, cacheKey( width ), draft );
				fs.mkdirSync( path.dirname( draftCache ), { recursive: true } );
				fs.writeFileSync( draftCache, JSON.stringify( cached ) );
			}
			return draft;
		} catch ( error ) {
			board.end( error );
			partsBoard?.end( error );
			throw error;
		}
	};
	const walkLive = () => both( 'live', { draftBoard: board, lanes }, { draftBoard: partsBoard, lanes } );
	const sides = [ walkDraft, walkLive ];
	const [ draft, live ] = pool ? await inPool( sides, ( walk ) => walk(), pool, { weight: work } ) : await inLanes( sides, lanes > 1 ? 2 : 1, ( walk ) => walk() );
	split && spare.forEach( ( release ) => release?.() );
	return { width, draft, live };
} );
assertBlocksFound( cfg.pairs, walked.map( ( w ) => w.draft?.states ), cfg.name );
// The side-by-side pictures, drawn together once every run is compared (each on a page of its own).
const pictures = [];
for ( const { width, draft, live } of walked ) {
	// A width the config says no visitor to the draft can open the surface at is one run naming the reason, with no pair.
	if ( cfg.notApplicable?.[ width ] ) {
		results.runs.push( { state: cfg.states[ 0 ].name, width, shot: null, pairs: {}, notApplicable: cfg.notApplicable[ width ] } );
		console.log( `${ cfg.name } ${ width }px: not applicable: ${ cfg.notApplicable[ width ] }` );
		continue;
	}
	results.errors[ width ] = { draft: draft.errors, live: live.errors };
	const saved = live.states[ cfg.states[ 0 ]?.name ]?.saved;
	saved && ( ( results.saved ??= {} )[ width ] = saved );
	// What each pair moves in any state at this width, on either side (lib/state-changes.mjs), for the transition rows. A
	// partial run (`--states`) walks only some states, so what the others move is unknown: no map.
	const everyState = everyStateMap( cfg.states, draft.states, live.states, pairsFor, { partial: !! onlyStates } );
	for ( const state of cfg.states.filter( ( s ) => draft.states[ s.name ] ) ) {
		const d = draft.states[ state.name ];
		const l = live.states[ state.name ];
		const bare = { state: state.name, width, shot: null, pairs: {} };
		if ( unmeasuredRun( bare, d, l ) ) {
			results.runs.push( bare );
			continue;
		}
		const shot = d.shot && l.shot ? path.join( outDir, `pair-${ width }-${ state.name }.png` ) : null;
		if ( shot ) {
			pictures.push( [ d.shot, l.shot, shot, width ] );
		}
		// The rest a fresh load replaced the first read with (state-rest.mjs::toRest `moved`), when either side's did.
		const run = { ...bare, shot: shot ? path.basename( shot ) : null, ...( d.restMoved || l.restMoved ? { restMoved: { draft: d.restMoved || null, live: l.restMoved || null } } : {} ) };
		compareState( run, d, l, { state, width, cfg, accept, divergences, tol, header, autoOn, pairsFor, origins, linksSeen, allLiveLinks, unmatched, mispaired, everyState } );
		results.runs.push( run );
	}
}
await inLanes( pictures, lanes, ( picture ) => sideBySide( browser, ...picture ) );
await browser.close();
closeBrowser.disarm();
const measured = results.runs.filter( ( r ) => ! r.notApplicable );
const unseen = false === cfg.links || lean || ! measured.length ? [] : unseenLabels( cfg, allLiveLinks, origins ).filter( ( r ) => ! linksSeen.has( r.key ) );
if ( unseen.length ) {
	const last = measured.at( -1 );
	last.pairs[ '(links)' ] ??= { diffs: [] };
	last.pairs[ '(links)' ].diffs.push( ...unseen.map( ( r ) => ( { ...r, accepted: isAccepted( accept, { pair: '(links)', state: last.state, width: last.width, boxMatches: true }, r )?.reason || null } ) ) );
}
const { open, accepted } = writeReport( outDir, cfg, results );
appendUnmatchedReport( outDir, results );
appendStateLines( outDir, results.runs );
const unreviewed = argv.includes( '--no-review' ) ? 0 : writeContactSheet( outDir, cfg, results.runs );
const liveErrors = Object.values( results.errors ).flatMap( ( e ) => e.live );
console.log( `${ cfg.name }: ${ open } open, ${ accepted } accepted, ${ unreviewed } shots unreviewed, ${ liveErrors.length } live console errors. Report: ${ path.join( outDir, 'report.md' ) }, contact sheet: ${ path.join( outDir, 'contact.md' ) }` );
process.exit( open || unreviewed || liveErrors.length ? 1 : 0 );
