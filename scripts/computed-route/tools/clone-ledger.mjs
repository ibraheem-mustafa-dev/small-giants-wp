#!/usr/bin/env node
// The clone difference ledger: every difference between a cloned surface and its draft at each width, element by element
// (boxes and the full painted look), each put down to exactly one pipeline stage with the record row that shows it.
//   node scripts/computed-route/tools/clone-ledger.mjs <client> --surface <slug> --site <scratch copy | http address>
//        [--records <build dir>] [--fill <fill run dir>] [--out <dir>] [--widths 375,768,1440]
//        [--draft-url <url>] [--live-url <url>] [--route <draft route>] [--build-diff <wp-build-page diff file>]
//        [--config <ledger-run.json>] [--states a,b] [--no-states] [--prime-site <scratch copy address> | --no-prime] [--no-hover]
//        [--run <run.jsonl> | --no-run] [--focus-active] [--expand] [--scrolled] [--motion] [--cart] [--visible] [--bisect lo-hi,lo-hi] [--pages n]
// --records: the client's build folder holding skeleton/, qa/fill/, qa/apply/ and surfaces.json (default
// sites/<client>/build of this checkout); the draft is served from that checkout's handoff folder unless --draft-url names
// it. --fill: the Fill run whose report and Filled tree were built (default the newest run holding fill-report.json).
// --build-diff: the build's read-back (wp-build-page.js writes <tmp>/wp-build-page-<post id>-diff.json when the editor
// changed what it saved); without it the default file is used when it is newer than the Fill run, else the Filled tree is
// taken as built. --site: a scratch copy (local-mediatest*) named in calibration-targets, or an http address; the ledger
// only views pages there (no editor, no write).
// Which part of a block paints each setting, and the block's default paint, come from its setting record and the client's site look
// (lib/cache.mjs::loadCalibration); an SGS block with no record or no look stops the read, because every property would then be compared
// on the block's outer element. --cache <dir>: a test's fixture records. --no-hover: the rest look only.
// Pairing (lib/ledger-pairs.mjs): skeleton node i is the live block printing cr-ref-<surface>-<i>; its draftRef and draftSlots
// are its draft elements; inside a block that draws a whole draft region, the parts Fill's reader located are the pairs
// (lib/ledger-parts.mjs, from the Fill run's part-look/report.json). Painted element (lib/ledger-paint.mjs::paintSlots): each property is compared on the live part the
// block paints it on. Comparison (lib/ledger-diff.mjs): the parity walker's collector and comparePair; hover
// (lib/ledger-hover.mjs). Stage (lib/ledger-stage.mjs): from the inventory, proposal, Fill report, built tree and apply plan.
// One row per fact (lib/ledger-fold.mjs). ledger.json's rows take the run ledger's row shape (lib/ledger-row.mjs::asRunRow).
// The run ledger file (lib/run-ledger.mjs; --run <file>, default the run.jsonl of the Fill run read, --no-run to ignore it):
// where it exists, a difference's stage is the one the stages' own rows name (lib/ledger-run.mjs::stageFromRun), the
// re-derived stage kept beside it as derivedStage; a box key, and a look no row decides, keep the re-derived stage. ledger.json
// then carries `run`: the file, its rows by stage, the comparison of the two judges and the coverage check
// (lib/run-ledger.mjs::runCoverage: each painted property of a named draft element with no row of any stage).
// --focus-active: also read each paired element under keyboard focus and while pressed (:focus-visible and :active rules, lib/ledger-hover.mjs::
// ELEMENT_STATES), rows `state: focus` and `state: active`. --expand: also read the surface with each of its collapsed expanders opened, one
// state `expand-<i>` each (a drawer's levels, a header's mega triggers, an accordion's rows; lib/ledger-states.mjs::expanderStates), at the widths
// where either side has an ith expander. ledger.json then also carries `reads` (per state and width: what was compared, which element states
// were read, and the `signature`: each paired element's shown, display, position and grid track count on each side, for the sweep's flip check,
// tools/sweep-matrix.mjs) and `paired` (the targets with a draft element, in the signature's order).
// --scrolled: also read a surface that is on the page (not an overlay) with the page scrolled 700px, state `scrolled`, unless the walker already has a scroll state.
// --motion: also sample what moves on the surface as it paints in, on both sides at each width, with the walker's entrance sampler and comparison
// (lib/ledger-motion.mjs); ledger.json then carries `motion` ({ [width]: { draftBlocks, liveBlocks, moved, loops, rows } }).
// --visible: also compare what a visitor sees (lib/sweep-visible.mjs), element by element from the page and not from the targets: at rest everything shown in
// the surface's root, in an opened or changed state everything it newly shows, and the dimming behind a panel; ledger.json then carries `visible`
// ({ [state]: { [width]: { things, loose, compared, rows } } }).
// Writes <out>/ledger.json and <out>/LEDGER.md (default out: <records>/qa/ledger/<surface>/). Exit 0 (a report), 2 usage.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isFormOrder, oneRowPerPartLook, partMissing, partTargets, finderGap } from '../lib/ledger-parts.mjs';
import { twinPlan, twinItems, twinMissing } from '../lib/ledger-twins.mjs';
import { cartStates, basketFor, basketLinesInPage } from '../lib/ledger-cart.mjs';
import { HOVER_FROM, lookKey } from '../lib/sweep-pointer.mjs';
import { bisectFlip } from '../lib/sweep-breakpoints.mjs';
import { statusEvidence } from '../lib/sweep-matrix.mjs';
import { ledgerTargets, unpairedDraft, builtAttributes, refsOfContent, applyIndex, pairingMismatches } from '../lib/ledger-pairs.mjs';
import { readPage, drewNothing, withLimit, UnreadError, READ_LIMIT_MS } from '../lib/ledger-page.mjs';
import { pageSlots, pageCeiling, SLOT_DIR_VAR } from '../lib/page-slots.mjs';
import { pairDiffs, paintsOf, TOLERANCE } from '../lib/ledger-diff.mjs';
import { stageOf, fillIndex, unpairedStage } from '../lib/ledger-stage.mjs';
import { mergeWidths, innermostText, summarise, ledgerMarkdown } from '../lib/ledger-report.mjs';
import { markFollows } from '../lib/ledger-follow.mjs';
import { PROPS as FILL_PROPS, loadChromium } from '../lib/fill-read.mjs';
import { notOfferedBeyondFill } from '../lib/opener-offered.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { paintSlots, paintedRead, unreadRecords } from '../lib/ledger-paint.mjs';
import { hoverPlan, hoverDiffs, statePlan, withoutHoverRepeats } from '../lib/ledger-hover.mjs';
import { oneRowPerFact } from '../lib/ledger-fold.mjs';
import { asRunRow } from '../lib/ledger-row.mjs';
import { inventoryHolds } from '../lib/ledger-records.mjs';
import { visibleState, rowKey } from '../lib/sweep-visible.mjs';
import { findRunLedger, readRunLedger, runCoverage } from '../lib/run-ledger.mjs';
import { runIndex, rowsForDiff, stageFromRun, compareStages } from '../lib/ledger-run.mjs';
import { LOOK_PROPS } from '../lib/ledger-page.mjs';
import { sameValue } from '../../parity/lib/compare.mjs';
import { withRoute } from '../lib/fill-open.mjs';
import { readTargets, targetOf, siteUrl, SCRATCH_NAME } from '../lib/site-targets.mjs';
import { readEntrances, compareMotion, holdsNotHeld, unrooted } from '../lib/ledger-motion.mjs';
import { loadWalkerConfig, surfaceStates, stateAt, stateAct, composeState, stateOnly, notApplicableAt, isOverlay, declaredStates, expanderRun, expanderRootsOf, expanderStates, cloneOnlyExpanders, nestedStates, hoverOpeners, hoverStates, EXPANDER_MAX_STATES, SCROLLED_STATE, REST } from '../lib/ledger-states.mjs';
import { defaultHoverPlan } from '../lib/ledger-hover.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const argv = process.argv.slice( 2 );
const flag = ( name, dflt = null ) => {
	const i = argv.indexOf( name );
	return -1 === i ? dflt : argv[ i + 1 ];
};
const client = argv[ 0 ] && ! argv[ 0 ].startsWith( '--' ) ? argv[ 0 ] : null;
const surface = flag( '--surface' );
const site = flag( '--site' );
if ( ! client || ! surface || ! site ) {
	console.error( 'usage: clone-ledger.mjs <client> --surface <slug> --site <scratch copy | url> [--records <dir>] [--fill <dir>] [--out <dir>] [--widths 375,768,1440] [--draft-url <url>] [--live-url <url>] [--route <draft route>] [--build-diff <file>]' );
	process.exit( 2 );
}
const records = path.resolve( flag( '--records', path.join( REPO, 'sites', client, 'build' ) ) );
const recordsRepo = path.resolve( records, '../../..' );
const widths = flag( '--widths', '375,768,1440' ).split( ',' ).map( Number );
const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const maybe = ( f ) => ( fs.existsSync( f ) ? readJson( f ) : null );
const cacheDir = flag( '--cache' ) ? path.resolve( flag( '--cache' ) ) : null;
const slotMaps = new Map();
const slotMapOf = ( block ) => {
	if ( ! slotMaps.has( block ) ) {
		slotMaps.set( block, loadCalibration( cacheDir, block, client ) );
	}
	return slotMaps.get( block );
};
const withHover = ! argv.includes( '--no-hover' );
const withFocusActive = argv.includes( '--focus-active' );
const withExpand = argv.includes( '--expand' ) && ! argv.includes( '--no-states' );
const withMotion = argv.includes( '--motion' );
const withVisible = argv.includes( '--visible' );
// The longest one page read may take, in seconds (lib/ledger-page.mjs::READ_LIMIT_MS).
const limitMs = Number( flag( '--read-limit' ) || READ_LIMIT_MS / 1000 ) * 1000;
// The pages held open at once (--pages, default what the machine's free memory holds; lib/page-slots.mjs): every state at every width is a
// read of its own and they run side by side up to this many. A sweep's processes share the slots through the folder it names.
const slot = pageSlots( { max: Number( flag( '--pages' ) ) || pageCeiling(), dir: process.env[ SLOT_DIR_VAR ] || null } );
// The reads that did not answer: each is a missing cell of the sweep's matrix, never a stalled run.
const unread_ = [];
const unanswered = ( state, width ) => ( e ) => {
	if ( ! ( e instanceof UnreadError ) ) {
		throw e;
	}
	unread_.push( { state, width, reason: e.message } );
	console.error( `UNREAD ${ state } ${ width }: ${ e.message }` );
	return null;
};

const started = Date.now();
const entry = readJson( path.join( records, 'surfaces.json' ) )[ surface ];
if ( ! entry ) {
	console.error( `${ surface } is not in ${ path.join( records, 'surfaces.json' ) }` );
	process.exit( 2 );
}
const skel = ( ext ) => path.join( records, 'skeleton', `${ surface }.${ ext }.json` );
const inventory = readJson( skel( 'inventory' ) );
const proposal = maybe( skel( 'proposal' ) );
const skeleton = readJson( skel( 'skeleton' ) );
const fillRoot = path.join( records, 'qa', 'fill', surface );
const fillDir = flag( '--fill' ) ? path.resolve( flag( '--fill' ) ) : fs.readdirSync( fillRoot ).sort().reverse().map( ( d ) => path.join( fillRoot, d ) ).find( ( d ) => fs.existsSync( path.join( d, 'fill-report.json' ) ) );
const report = readJson( path.join( fillDir, 'fill-report.json' ) );
const filled = readJson( path.join( fillDir, 'filled.tree.json' ) );
const applyPlan = maybe( path.join( records, 'qa', 'apply', `${ surface }.plan.json` ) );
const notes = [ `records ${ records }; Fill run ${ path.basename( fillDir ) }; apply plan ${ applyPlan ? 'read' : 'none' }` ];
// The walker config the Fill run wrote (lib/ledger-states.mjs): the states, the overlay's openers, the basket's prime and the pages each side is read at. --no-states reads the page at rest only.
const cfg = argv.includes( '--no-states' ) ? null : await loadWalkerConfig( fillDir, surface );
const onlyStates = flag( '--states' )?.split( ',' ) ?? null;
// The client's ledger run config (qa/ledger-run.json, or --config): the states it declares for this surface (lib/ledger-states.mjs::declaredStates).
const runConfig = maybe( flag( '--config' ) ? path.resolve( flag( '--config' ) ) : path.join( records, 'qa', 'ledger-run.json' ) );
const states = surfaceStates( cfg, { only: onlyStates, declared: argv.includes( '--no-states' ) ? [] : runConfig?.surfaces?.[ surface ]?.states ?? [] } );
const withScrolled = argv.includes( '--scrolled' ) && ! argv.includes( '--no-states' ) && ! isOverlay( cfg ) && ! states.some( ( x ) => /scroll/i.test( x.name ) );
withScrolled && ( ! onlyStates || onlyStates.includes( SCROLLED_STATE.name ) ) && states.push( ...declaredStates( [ SCROLLED_STATE ] ) );
// The basket states (lib/ledger-cart.mjs: the basket control opened, and opened with items in it), on a surface that is on the page and whose elements print a basket count (lib/sweep-matrix.mjs::statusEvidence).
const withCart = argv.includes( '--cart' ) && ! argv.includes( '--no-states' ) && statusEvidence( inventory.elements ).length > 0;
withCart && ! isOverlay( cfg ) && states.push( ...declaredStates( cartStates() ).filter( ( x ) => ! onlyStates || onlyStates.includes( x.name ) ) );
// --mock-basket <n>: the live side's basket read is answered in the browser with n items on every read of a surface whose walker config primes a product (lib/ledger-cart.mjs), so no product is primed and nothing is written to the site.
const mockBasket = basketFor( cfg, flag( '--mock-basket' ) );
const prime = argv.includes( '--no-prime' ) || mockBasket ? null : ( cfg?.live?.prime?.length ? cfg.live.prime : null );
// Priming posts a product into a basket, which WooCommerce keeps as a session row in the site's database: a surface that needs one is read
// only on a scratch copy made for it (--prime-site <address>, scratch-mirror.sh create), never on the copy the other surfaces are read on.
const primeSite = flag( '--prime-site' );
if ( prime && ! primeSite ) {
	console.error( `${ surface } needs a basket (the walker config primes the live side with a product), and priming writes a session to the site: pass --prime-site <a scratch copy's address>, or --no-prime to read it with an empty basket` );
	process.exit( 3 );
}
notes.push( cfg ? `walker config ${ surface }.fill-base.mjs: states read ${ states.map( ( x ) => x.name ).join( ', ' ) }${ prime ? `; live basket primed with ${ prime.length } entr${ 1 === prime.length ? 'y' : 'ies' }` : '' }` : 'no walker config: the page is read at rest only' );
// The run ledger file the stages wrote for this Fill run.
const runFile = argv.includes( '--no-run' ) ? null : ( flag( '--run' ) ? path.resolve( flag( '--run' ) ) : findRunLedger( records, surface, path.basename( fillDir ) ) );
const runRows = readRunLedger( runFile );
const runIdx = runRows.length ? runIndex( runRows ) : null;
notes.push( runIdx ? `run ledger ${ runFile }: ${ runRows.length } rows; a difference's stage is the one its stage rows name` : 'no run ledger file: every stage is re-derived from the stages\' records' );

// The build's read-back, when it is newer than the Fill run.
const postId = entry.target?.postId;
const diffFile = flag( '--build-diff' ) || ( postId ? path.join( process.env.TMP || process.env.TEMP || '/tmp', `wp-build-page-${ postId }-diff.json` ) : null );
let lastLoad = null;
if ( diffFile && fs.existsSync( diffFile ) && ( flag( '--build-diff' ) || fs.statSync( diffFile ).mtimeMs > fs.statSync( path.join( fillDir, 'fill-report.json' ) ).mtimeMs ) ) {
	lastLoad = refsOfContent( readJson( diffFile ).lastLoad, surface );
	notes.push( `built tree: the build's read-back ${ diffFile } (${ lastLoad.size } refs) over the Filled tree` );
} else {
	notes.push( 'built tree: the Filled tree (the build saved no read-back newer than this Fill run), with the apply plan\'s written operations laid over it' );
}

// The live address.
let base = site;
if ( ! /^https?:\/\//.test( site ) ) {
	if ( ! SCRATCH_NAME.test( site ) ) {
		console.error( `${ site } is not a scratch copy (local-mediatest*): the ledger reads only scratch copies or an address you name` );
		process.exit( 2 );
	}
	base = siteUrl( targetOf( site, readTargets() ), REPO );
}
base = base.replace( /\/+$/, '' );
const pageMap = maybe( path.join( records, 'page-map.json' ) ) || [];
// The page the surface is: its page-map row by post id (a header, footer or drawer is no page and is read on the home page).
const pageRow = entry.target?.postId ? pageMap.find( ( r ) => r.id === entry.target.postId && [ 'page', 'post' ].includes( r.postType ) ) : null;
// The page each side is read at: --live-url, else the walker config's (a checkout, the order confirmation, a named product), else the page-map's.
const liveBase = prime ? primeSite.replace( /\/+$/, '' ) : base;
const cfgLive = cfg?.live?.url && /^https?:/.test( cfg.live.url ) ? `${ liveBase }${ new URL( cfg.live.url ).pathname }${ new URL( cfg.live.url ).search }` : null;
// --live-url names a page of the site read; a primed surface is read at that page of the scratch copy.
const liveFlag = flag( '--live-url' ) && prime ? `${ liveBase }${ new URL( flag( '--live-url' ) ).pathname }${ new URL( flag( '--live-url' ) ).search }` : flag( '--live-url' );
const liveUrl = liveFlag || cfgLive || ( pageRow && 'home' !== pageRow.route ? `${ base }/${ pageRow.slug }/` : `${ base }/` );
// The routing of a state-page draft (intake.json), which says how a route is written into its address.
const routing = maybe( path.join( records, 'intake', 'intake.json' ) )?.routing ?? null;

// The draft address.
let served = null;
let draftUrl = flag( '--draft-url' );
if ( ! draftUrl ) {
	served = await serveDraft( path.join( recordsRepo, entry.draftDir ), { index: entry.draftIndex } );
	// A state-page draft (intake.json routing) has no URL for a route: its state route is the hash readPage applies; any other draft is routed by its own hash.
	const route = flag( '--route' ) || ( pageRow && 'home' !== pageRow.route ? pageRow.route : null );
	draftUrl = withRoute( served.url, route, routing );
	// A surface with no page route of its own (a checkout, an order confirmation) is read at the route the walker config names.
	const cfgHash = String( cfg?.draft?.url ?? '' ).includes( '#' ) ? String( cfg.draft.url ).slice( String( cfg.draft.url ).indexOf( '#' ) ) : '';
	if ( ! route && cfgHash ) {
		draftUrl = `${ served.url.split( '#' )[ 0 ] }${ cfgHash }`;
	}
}
notes.push( `draft ${ draftUrl }; live ${ liveUrl }` );

// Targets and read items.
const nodeTargets = ledgerTargets( skeleton, surface );
const parts = partTargets( { report: maybe( path.join( fillDir, 'part-look', 'report.json' ) ), targets: nodeTargets, keys: ( inventory.elements || [] ).map( ( e ) => e.key ) } );
const baseTargets = [ ...nodeTargets, ...parts.targets ];
// Draft elements no node, slot or located part names, that paint something: each is paired to its node (the proposal row names the node's block), or looked for
// inside the block of its nearest paired ancestor by its words, else its tag and size (lib/ledger-twins.mjs); the ones the route removes on purpose are not applicable.
const twins = twinPlan( { list: unpairedDraft( inventory, proposal, baseTargets ), targets: baseTargets, inventory } );
twins.adopt.forEach( ( a ) => Object.assign( a.target, { draftFinder: { tpl: a.key }, draftKey: a.key } ) );
const targets = [ ...baseTargets, ...twins.twins ];
twins.adopt.length && notes.push( `${ twins.adopt.length } skeleton nodes with no draft element of their own take the draft element their proposal row names: ${ twins.adopt.map( ( a ) => `${ a.target.ref } ${ a.target.block } <- ${ a.key }` ).join( '; ' ) }` );
twins.twins.length && notes.push( `${ twins.twins.length } draft elements no node or slot names are looked for inside the live block of their nearest paired ancestor, by their own words or their tag and size (lib/ledger-twins.mjs)` );
twins.notApplicable.length && notes.push( `${ twins.notApplicable.length } painted draft elements the route removes on purpose have no clone element to read` );
const isPart = ( t ) => undefined !== t.liveNth;
parts.targets.length && notes.push( `${ parts.targets.length } draft elements inside a block that draws a whole region are paired by the part Fill's reader located (lib/ledger-parts.mjs)${ parts.unselected.length ? `; located parts with no live selector, so not compared: ${ parts.unselected.join( ', ' ) }` : '' }` );
parts.unrecorded && notes.push( `PARTS: the Fill run's part-look report names no draft element for ${ parts.unrecorded } located parts (the draft's template does not name them, or the report is from before it recorded them: then run Fill again), so they are not compared` );
const unpaired = unpairedDraft( inventory, proposal, targets );
const draftItems = [];
const rootN = new Map();
targets.forEach( ( t, n ) => {
	if ( ! t.draftFinder ) {
		return;
	}
	if ( '' === t.slot ) {
		rootN.set( t.index, n );
	}
	draftItems.push( { n, finder: t.draftFinder, ...( null !== t.scope ? { scopeN: rootN.get( t.index ), scope: t.scope } : {} ) } );
} );
unpaired.forEach( ( u, i ) => draftItems.push( { n: `u${ i }`, finder: { tpl: u.key } } ) );
const liveItems = targets.map( ( t, n ) => ( { n, liveRoot: t.liveRoot, liveSlot: t.liveSlot, ...( isPart( t ) ? { liveNth: t.liveNth } : {} ) } ) ).filter( ( _, n ) => ! targets[ n ].twin );
// The part each property is compared on (lib/ledger-paint.mjs::paintSlots), each moved-to part read as a live item `n@part`.
const nodeWrites = new Map();
( report.writes || [] ).forEach( ( w ) => ( nodeWrites.get( w.node ) || nodeWrites.set( w.node, [] ).get( w.node ) ).push( w ) );
const nodeSlots = new Map();
targets.filter( ( t ) => t.draftFinder ).forEach( ( t ) => ( nodeSlots.get( t.ref ) || nodeSlots.set( t.ref, new Set() ).get( t.ref ) ).add( t.slot || '' ) );
const moves = targets.map( ( t ) => ( t.draftFinder && ! isPart( t ) ? paintSlots( t, nodeWrites.get( t.ref ), slotMapOf( t.block ), { paint: slotMapOf( t.block ), targetSlots: nodeSlots.get( t.ref ) } ) : new Map() ) );
moves.forEach( ( m, n ) => [ ...new Set( [ ...m.values() ].map( ( x ) => x.slot ) ) ].forEach( ( slot ) => liveItems.push( { n: `${ n }@${ slot }`, liveRoot: targets[ n ].liveRoot, liveSlot: slot } ) ) );
const missingSlotMaps = [ ...new Set( targets.map( ( t ) => t.block ) ) ].filter( ( b ) => ! slotMapOf( b ) );
const unread = unreadRecords( targets.map( ( t ) => t.block ), slotMapOf );
if ( unread.length ) {
	console.error( `the ledger cannot tell which part of these blocks paints a property: ${ unread.join( '; ' ) }` );
	process.exit( 2 );
}
// The hover reads: the same properties on the paired draft element and the live element.
const hovers = withHover ? hoverPlan( targets, slotMapOf ) : new Map();
const hoverItems = [ ...hovers ].map( ( [ n, h ] ) => ( { n, ...h } ) );

const { chromium } = await loadChromium();
const browser = await chromium.launch();
// A state-opened surface at a width Fill did not read is not applicable where the draft offers no control for it (lib/opener-offered.mjs):
// the state can still be set there, though no visitor can reach it and the clone has nothing to open it by.
const opener = maybe( path.join( fillDir, 'opener.json' ) );
if ( cfg && opener ) {
	// A root component's own file is the draft's entry page.
	const dc = opener.dc ?? ( 'Root' === opener.component ? entry.draftIndex.replace( /\.dc\.html$/, '' ) : opener.component );
	const root = /data-dc-tpl="(\d+)"/.exec( cfg.auto?.root?.draft ?? '' )?.[ 1 ] ?? null;
	const beyond = await notOfferedBeyondFill( browser, { url: draftUrl, opener: { ...opener, dc }, root, folder: path.join( recordsRepo, entry.draftDir ), widths } );
	cfg.notApplicable = { ...beyond, ...cfg.notApplicable };
}
// The hover reads, at every width: the settings' hovers, and every other paired element a :hover rule reaches (below the pointer widths its
// difference counts only where the draft states one, lib/ledger-hover.mjs::hoverDiffs).
const defaultHovers = withHover ? defaultHoverPlan( targets, hovers ) : new Map();
const hoverItemsAll = [ ...hoverItems, ...[ ...defaultHovers ].map( ( [ n, h ] ) => ( { n, ...h } ) ) ];
// The keyboard focus and the pressed reads: every paired element, touched only where a focus or active rule reaches it.
const focusItems = withFocusActive ? [ ...statePlan( targets, 'focus' ) ].map( ( [ n, h ] ) => ( { n, ...h } ) ) : [];
const activeItems = withFocusActive ? [ ...statePlan( targets, 'active' ) ].map( ( [ n, h ] ) => ( { n, ...h } ) ) : [];
// The expanders each side draws at each width, read once from the surface as its first state leaves it (lib/ledger-states.mjs::expanderRun):
// each becomes a state `expand-<i>`, read where either side has an ith one.
const expanderCounts = {};
const expanderNames = {};
const expanderRoots = expanderRootsOf( cfg, entry.tree );
// What an expander state's last click revealed on one side: the fresh expanders its `expanders` log entry counts.
const revealedBy = ( read ) => ( read?.__act?.log || [] ).find( ( e ) => 'expanders' === e.type );
const revealed = ( read ) => revealedBy( read )?.nested ?? 0;
if ( withExpand ) {
	const roots = expanderRoots;
	const first = states[ 0 ];
	await Promise.all( widths.filter( ( x ) => stateAt( cfg, first, x ) ).map( async ( w ) => {
		const probe = ( side, url ) => readPage( browser, url, w, [], { side, slot, limitMs, label: `${ surface }, expander probe`, act: stateAct( { cfg, st: first, side } ), evaluate: [ expanderRun, [ roots[ side ], null, 'probe' ] ], ...( 'live' === side && prime ? { prime } : {} ) } ).then( ( r ) => r.__eval, unanswered( 'expander probe', w ) );
		const [ d, l ] = await Promise.all( [ probe( 'draft', draftUrl ), probe( 'live', liveUrl ) ] );
		expanderCounts[ w ] = { draft: d?.count ?? 0, live: l?.count ?? 0 };
		expanderNames[ w ] = { draft: d?.names ?? [], live: l?.names ?? [] };
		console.error( `expanders ${ w }: draft ${ expanderCounts[ w ].draft }, live ${ expanderCounts[ w ].live }` );
	} ) );
	states.push( ...declaredStates( expanderStates( expanderCounts, roots, expanderNames ) ).filter( ( x ) => ! onlyStates || onlyStates.includes( x.name ) ) );
	const cloneOnly = cloneOnlyExpanders( expanderCounts, expanderNames );
	cloneOnly.length && notes.push( `clone-only expanders (the draft offers fewer at that width, so no draft state is read for them): ${ cloneOnly.map( ( c ) => `${ c.width }px draft ${ c.draft }, clone ${ c.live } (${ c.names.join( ', ' ) || 'unnamed' })` ).join( '; ' ) }` );
	notes.push( `expanders: ${ Object.entries( expanderCounts ).map( ( [ w, c ] ) => `${ w }px draft ${ c.draft }, live ${ c.live }` ).join( '; ' ) }; states read ${ states.map( ( x ) => x.name ).join( ', ' ) }` );
}
// The current-page state of a site header or drawer (no page of its own): both sides read on a page its own links name, so the current item is drawn.
if ( withVisible && ! pageRow && /^trees\/sgs_(?:header|drawer)\//.test( String( entry.tree ) ) && ! argv.includes( '--no-states' ) && ( ! onlyStates || onlyStates.includes( 'current-page' ) ) && widths.some( ( w ) => stateAt( cfg, states[ 0 ], w ) ) ) {
	const probe = await readPage( browser, liveUrl, widths.find( ( w ) => stateAt( cfg, states[ 0 ], w ) ), [], { slot, limitMs, label: `${ surface }, current page probe`, evaluate: [ () => [ ...document.querySelectorAll( 'header a[href], nav a[href]' ) ].map( ( a ) => new URL( a.href ).pathname ), null ] } ).catch( unanswered( 'current page probe', 0 ) );
	const row = pageMap.find( ( r ) => 'page' === r.postType && 'home' !== r.route && ( probe?.__eval ?? [] ).includes( `/${ r.slug }/` ) );
	if ( row ) {
		states.push( { name: 'current-page', declared: true, state: null, live: `/${ row.slug }/`, draftUrl: withRoute( draftUrl, row.route, routing ) } );
		notes.push( `current page: both sides are also read on /${ row.slug }/ (draft route ${ row.route })` );
	}
}
// The panels a pointer alone opens, probed on the draft at its first desktop width: each a state `hover-<name>` (lib/ledger-states.mjs::hoverOpeners).
if ( withVisible && ! isOverlay( cfg ) && ! argv.includes( '--no-states' ) && ! argv.includes( '--no-hover' ) ) {
	const desktop = widths.filter( ( w ) => w >= HOVER_FROM && stateAt( cfg, states[ 0 ], w ) );
	if ( desktop.length ) {
		const probe = await readPage( browser, draftUrl, desktop[ 0 ], [], { side: 'draft', slot, limitMs, label: `${ surface }, hover openers probe`, act: async ( page ) => ( { names: await hoverOpeners( page, expanderRoots.draft ) } ) } ).catch( unanswered( 'hover openers probe', desktop[ 0 ] ) );
		const names = probe?.__act?.names ?? [];
		names.length && notes.push( `controls that open a panel under the pointer: ${ names.join( ', ' ) }` );
		states.push( ...declaredStates( hoverStates( names, desktop ) ).filter( ( x ) => ! onlyStates || onlyStates.includes( x.name ) ) );
	}
}
// A target's layout signature on one side (shown, display, position, grid track count): the sweep's flip check and the bisect compare it.
const tracks = ( v ) => ( v && 'none' !== v ? String( v ).trim().split( /\s+/ ).length : 0 );
const sigOf = ( r ) => ( r?.found ? `${ r.shown ? 1 : 0 }|${ r.snap?.styles?.display ?? '' }|${ r.snap?.styles?.position ?? '' }|${ tracks( r.snap?.styles?.[ 'grid-template-columns' ] ) }` : '-' );
// Each state's reads: { st, widths, reads: { [width]: { draft, live } } }.
const stateReads = [];
const motionReads = {};
const bisected = [];
// The controls whose pointer looks the first state read, per side and width: later states read only what is new (lib/sweep-pointer.mjs::pointerLooks).
const readControls = { draft: {}, live: {} };
try {
	// What the first state's reads leave for the later ones, per side and width (lib/ledger-hover.mjs::readHover's cache).
	const hoverCaches = new Map();
	const hoverCache = ( side, w, record ) => ( { map: hoverCaches.get( `${ side } ${ w }` ) ?? hoverCaches.set( `${ side } ${ w }`, new Map() ).get( `${ side } ${ w }` ), record } );
	// The first state's read at each width: every other state's read of that width waits for it, and then reads only what it did not.
	const firstRead = {};
	const readWidth = async ( st, w ) => {
		const t0 = Date.now();
		const first = st === states[ 0 ];
		// The draft's filled basket says what the clone's mocked one holds.
		let lines = null;
		const opts = ( side ) => ( { side, slot, limitMs, label: `${ surface }, state ${ st.name }, ${ side }`, hover: hoverItemsAll, focus: focusItems, active: activeItems, hoverCache: hoverCache( side, w, first ), act: stateAct( { cfg, st, side } ), ...( withVisible ? { visible: { root: expanderRoots[ side ], known: first || st.draftUrl ? null : readControls[ side ][ w ], keepPointer: /^hover-/.test( st.name ), noLooks: ! withHover } } : {} ), ...( 'live' === side && prime ? { prime } : {} ), ...( 'draft' === side && st.mockCart ? { evaluate: [ basketLinesInPage, null ] } : {} ), ...( 'live' === side && ( st.mockCart || mockBasket ) ? { mockCart: lines?.length ? lines : st.mockCart || mockBasket } : {} ) } );
		const atLive = st.live ? `${ base }${ st.live }` : liveUrl;
		// A twin is looked for on the live page by what the draft shows of it at this width (its words, else its tag and size).
		const liveList = ( draftRead ) => [ ...liveItems, ...twinItems( targets, draftRead ) ];
		// The two sides are read side by side: the live read starts as soon as the draft's items are read, which name its twins.
		// A state that fills a basket with the draft's lines reads the draft first, to the end.
		let named;
		const draftItemsRead = new Promise( ( r ) => ( named = r ) );
		const draft = readPage( browser, st.draftUrl ?? draftUrl, w, draftItems, { ...opts( 'draft' ), onBatch: ( read ) => named( read ) } ).finally( () => named( null ) );
		draft.catch( () => {} );
		let early = null;
		if ( ! st.mockCart ) {
			early = draftItemsRead.then( ( read ) => {
				if ( ! read ) {
					return null;
				}
				const list = liveList( read );
				return { list, read: readPage( browser, atLive, w, list, opts( 'live' ) ).then( ( r ) => ( { r } ), ( e ) => ( { e } ) ) };
			} );
		}
		let draftRead = await draft;
		// A draft that drew none of the surface's elements was not ready: read once more before the state counts as showing nothing.
		const again = drewNothing( draftRead, draftItems );
		again && ( draftRead = await readPage( browser, st.draftUrl ?? draftUrl, w, draftItems, opts( 'draft' ) ) );
		lines = st.mockCart ? draftRead.__eval ?? null : null;
		const started_ = await early;
		let live;
		if ( started_ && ! again ) {
			const { r, e } = await started_.read;
			if ( e ) {
				throw e;
			}
			live = r;
		} else {
			started_ && await started_.read;
			live = await readPage( browser, atLive, w, liveList( draftRead ), opts( 'live' ) );
		}
		console.error( `read ${ REST === st.name ? '' : `${ st.name } ` }${ w }: ${ Math.round( ( Date.now() - t0 ) / 1000 ) }s` );
		return { draft: draftRead, lines: lines?.length ?? 0, live };
	};
	const readState = async ( st ) => {
		const stWidths = widths.filter( ( w ) => stateAt( cfg, st, w ) );
		const reads = {};
		let broke = null;
		await Promise.all( stWidths.map( async ( w ) => {
			const first = st === states[ 0 ];
			const work = first || ! firstRead[ w ] ? readWidth( st, w ) : firstRead[ w ].then( () => readWidth( st, w ) );
			const done = work.then( ( read ) => {
				reads[ w ] = read;
				if ( first ) {
					for ( const side of [ 'draft', 'live' ] ) {
						readControls[ side ][ w ] = new Set( ( read[ side ].__visible?.things || [] ).filter( ( t ) => t.looks ).map( lookKey ) );
					}
				}
			} ).catch( ( e ) => {
				try {
					unanswered( st.name, w )( e );
				} catch ( other ) {
					broke ||= other;
				}
			} );
			first && ( firstRead[ w ] = done );
			await done;
		} ) );
		if ( broke ) {
			throw broke;
		}
		return { st, stWidths, reads };
	};
	// Every state is started as soon as it is known; the results are taken in the states' own order, so the ledger is the same whichever ends first.
	const running = [];
	const start = () => {
		while ( running.length < states.length ) {
			running.push( readState( states[ running.length ] ).then( ( done ) => ( { done } ), ( failed ) => ( { failed } ) ) );
		}
	};
	start();
	for ( let i = 0; i < running.length; i++ ) {
		const { done, failed } = await running[ i ];
		if ( failed ) {
			throw failed;
		}
		const { st, stWidths, reads } = done;
		stateReads.push( { st, widths: stWidths.filter( ( w ) => reads[ w ] ), reads } );
		// Opening an expander can reveal more of them (a drawer's level inside a level): each is a state of its own, `<parent>.<j>`, read where either side revealed it, down to the depth guard.
		if ( withExpand && st.path ) {
			const nested = Object.fromEntries( stWidths.map( ( w ) => [ w, { draft: revealed( reads[ w ]?.draft ), live: revealed( reads[ w ]?.live ), draftNames: revealedBy( reads[ w ]?.draft )?.freshNames, liveNames: revealedBy( reads[ w ]?.live )?.freshNames } ] ) );
			const room = EXPANDER_MAX_STATES - states.filter( ( x ) => x.path ).length;
			const kids = declaredStates( nestedStates( st, nested, expanderRoots ) ).filter( ( x ) => ! onlyStates || onlyStates.includes( x.name ) );
			states.push( ...kids.slice( 0, Math.max( 0, room ) ) );
			kids.length > room && notes.push( `expanders: ${ kids.length - Math.max( 0, room ) } nested levels below ${ st.name } were not opened (${ EXPANDER_MAX_STATES } expander states is the most one surface reads)` );
			start();
		}
	}
	// The surface's entrances as it paints in, on the first state at each width it is read at (lib/ledger-motion.mjs).
	if ( withMotion ) {
		await Promise.all( stateReads[ 0 ].widths.map( async ( w ) => {
			const side = ( s, url, sampled = cfg, overlay = isOverlay( cfg ) ) => slot( () => withLimit( readEntrances( browser, url, w, { side: s, cfg: sampled, act: stateAct( { cfg, st: stateReads[ 0 ].st, side: s } ), overlay, ...( 'live' === s && prime ? { prime } : {} ) } ), limitMs, `${ url } at ${ w }px, ${ surface }, entrances` ) ).catch( ( e ) => ( { error: String( e.message || e ).split( '\n' )[ 0 ] } ) );
			const [ d, l ] = await Promise.all( [ side( 'draft', draftUrl ), side( 'live', liveUrl ) ] );
			const account = compareMotion( d?.error ? null : d, l?.error ? null : l );
			// A block the draft moves and the surface's own root does not hold may stand elsewhere on the clone's page (a root drawn wider on the draft than
			// on the clone): the whole page tells a still one from a missing one. An overlay is only itself.
			const wider = ! isOverlay( cfg ) && holdsNotHeld( account ) ? await side( 'live', liveUrl, unrooted( cfg ), false ) : null;
			motionReads[ w ] = { ...( wider && ! wider.error ? compareMotion( d, l, wider ) : account ), ...( d?.error || l?.error ? { error: `draft: ${ d?.error ?? 'ok' }; live: ${ l?.error ?? 'ok' }` } : {} ) };
			console.error( `motion ${ w }: draft ${ motionReads[ w ].moved.draft } of ${ motionReads[ w ].draftBlocks } blocks move, live ${ motionReads[ w ].moved.live } of ${ motionReads[ w ].liveBlocks }, ${ motionReads[ w ].rows.length } differ` );
		} ) );
	}
	// The exact width of each value step the sweep only bracketed (--bisect lo-hi,lo-hi: the 16 px intervals of the Fill run's breakpoints.json): on each side the layout
	// signature of the first state is read at the middle of the interval, again and again, until the two widths are one pixel apart. The flip is the first width after
	// the switch, as lib/sweep-breakpoints.mjs::flipWidth defines it. A side whose signature is the same at both edges has no flip in the interval (`flip: null`).
	const first = stateReads[ 0 ];
	const ranges = ( flag( '--bisect' ) || '' ).split( ',' ).filter( Boolean ).map( ( r ) => r.split( '-' ).map( Number ) ).filter( ( [ lo, hi ] ) => hi - lo > 1 );
	const own = targets.map( ( t, n ) => ( { t, n } ) ).filter( ( { t } ) => t.draftFinder && ! t.twin );
	const sigOfRead = ( read ) => own.map( ( { n } ) => sigOf( read[ n ] ) ).join( ',' );
	const sigRead = async ( side, w ) => sigOfRead( await readPage( browser, 'draft' === side ? draftUrl : liveUrl, w, 'draft' === side ? draftItems : liveItems, { side, slot, limitMs, label: `${ surface }, bisect ${ side }`, act: stateAct( { cfg, st: first.st, side } ), ...( 'live' === side && prime ? { prime } : {} ) } ) );
	for ( const [ lo0, hi0 ] of ranges ) {
		const entry = { range: [ lo0, hi0 ] };
		for ( const side of [ 'draft', 'live' ] ) {
			const edge = [ lo0, hi0 ].map( ( w ) => ( first.reads[ w ] ? sigOfRead( first.reads[ w ][ side ] ) : null ) );
			if ( edge.includes( null ) ) {
				entry[ side ] = { read: false };
				continue;
			}
			if ( edge[ 0 ] === edge[ 1 ] ) {
				entry[ side ] = { read: true, flip: null };
				continue;
			}
			const found = await bisectFlip( { lo: lo0, hi: hi0, at: ( w ) => sigRead( side, w ), edge: edge[ 0 ] } ).catch( unanswered( `bisect ${ lo0 }-${ hi0 } ${ side }`, lo0 ) );
			if ( ! found ) {
				entry[ side ] = { read: false };
				continue;
			}
			const { flip } = found;
			entry[ side ] = { read: true, flip };
			console.error( `bisect ${ lo0 }-${ hi0 } ${ side }: flips at ${ flip }` );
		}
		bisected.push( entry );
	}
} finally {
	await browser.close();
	await served?.close();
}

// What each state read at each width compared, for the sweep's matrix (tools/sweep-matrix.mjs): the targets with a draft element, how many of
// them each side drew, the element states read (hover, focus, active: the items looked at and those a rule of the state reached on each
// side), what a click found nothing to press, and each target's layout signature (shown, display, position, grid tracks) on each side.
const stateOf = ( reads, mode ) => ( w ) => ( { items: ( reads[ w ].draft[ mode ] ? Object.keys( reads[ w ].draft[ mode ] ).length : 0 ), draftReached: Object.values( reads[ w ].draft[ mode ] || {} ).filter( ( x ) => undefined !== x.hover ).length, liveReached: Object.values( reads[ w ].live[ mode ] || {} ).filter( ( x ) => undefined !== x.hover ).length } );
const pairedTargets = targets.map( ( t, n ) => ( { t, n } ) ).filter( ( { t } ) => t.draftFinder );
const readsMap = stateReads.map( ( sr ) => ( {
	state: sr.st.name,
	widths: sr.widths,
	closed: widths.filter( ( w ) => ! sr.widths.includes( w ) && ! unread_.some( ( u ) => u.state === sr.st.name && u.width === w ) ).map( ( w ) => ( { width: w, reason: notApplicableAt( cfg, w ) ?? ( sr.st.path ? `the draft offers no expander ${ sr.st.path.join( '.' ) } at ${ w }px${ expanderCounts[ w ] ? ` (it draws ${ expanderCounts[ w ].draft } here; the clone ${ expanderCounts[ w ].live })` : '' }, so there is no draft state to read` : sr.st.state?.widths && ! sr.st.state.widths.includes( w ) ? 'the state is read only at the widths its definition names' : 'the state is not read at this width' ) } ) ),
	perWidth: Object.fromEntries( sr.widths.map( ( w ) => {
		const { draft, live } = sr.reads[ w ];
		const act = [ 'draft', 'live' ].map( ( side ) => sr.reads[ w ][ side ].__act );
		const exp = [ 'draft', 'live' ].map( ( side ) => ( sr.reads[ w ][ side ].__act?.log || [] ).find( ( e ) => 'expanders' === e.type ) );
		return [ w, {
			targets: pairedTargets.length,
			draftShown: pairedTargets.filter( ( { n } ) => draft[ n ]?.shown ).length,
			liveShown: pairedTargets.filter( ( { n } ) => live[ n ]?.found && live[ n ]?.shown ).length,
			hover: stateOf( sr.reads, '__hover' )( w ),
			focus: stateOf( sr.reads, '__focus' )( w ),
			active: stateOf( sr.reads, '__active' )( w ),
			missed: act.flatMap( ( a, i ) => ( a?.missed || [] ).map( ( m ) => `${ i ? 'live' : 'draft' } ${ m }` ) ),
			...( exp[ 0 ] || exp[ 1 ] ? { expander: { draft: exp[ 0 ] ? { name: exp[ 0 ].name, nested: exp[ 0 ].nested } : null, live: exp[ 1 ] ? { name: exp[ 1 ].name, nested: exp[ 1 ].nested } : null } } : {} ),
			signature: { draft: pairedTargets.map( ( { n } ) => sigOf( draft[ n ] ) ), live: pairedTargets.map( ( { n } ) => sigOf( live[ n ] ) ) },
		} ];
	} ) ),
} ) );

// The proof of a stage the run file names: the deciding row, in the shape lib/ledger-row.mjs::outcomeOf reads.
function runProof( row, live ) {
	const o = row.outcome || {};
	return { record: `run ${ row.stage } ${ row.record?.section ?? '' }`.trim(), reason: o.reason ?? null, baseline: o.baseline ?? null, why: o.reason ?? null, into: o.into ?? null, row: { attr: o.setting ?? null, after: o.value ?? null }, run: { stage: row.stage, outcome: o, record: row.record }, live };
}

// Differences and stages.
const ctx = {
	fill: fillIndex( report ),
	built: builtAttributes( filled, surface, applyPlan, lastLoad ),
	apply: applyIndex( applyPlan ),
	inventory: new Map( ( inventory.elements || [] ).map( ( e ) => [ e.key, e ] ) ),
	fillProps: new Set( FILL_PROPS ),
};
const rootOf = new Map( targets.map( ( t, n ) => [ t, n ] ).filter( ( [ t ] ) => '' === t.slot ).map( ( [ t, n ] ) => [ t.index, n ] ) );
const parentOf = ( index ) => targets.find( ( t ) => t.index === index && '' === t.slot )?.parent ?? null;
const liveSel = ( t ) => isPart( t ) ? `${ t.liveRoot } ${ t.liveSlot }` : `${ t.liveRoot }${ t.slot ? ` > ${ t.slot }` : '' }`;
const lacks = new Map();
const paintMissing = new Set();
const hoverFailed = [];
const holders = new Set();
let byOrder = 0;
let sameLook = 0;
// Whether a record of Fill names the row's part and property, so that part is the one a shared draft element's difference is put on.
const fillNames = ( r ) => [ 'writes', 'unmapped' ].some( ( sec ) => ( ctx.fill.get( r.ref )?.[ sec ] || [] ).some( ( f ) => ( f.slot ?? '' ) === r.slot && ( f.prop ?? f.property ) === r.key ) );
// The differences of one state's reads: the raw rows and the folded facts (one row per fact, a width each).
function diffState( reads, stWidths ) {
	let raw = [];
	for ( const w of stWidths ) {
		const { draft, live } = reads[ w ];
		// Each target's live read on the parts its block paints (lib/ledger-paint.mjs::paintedRead): the enclosing pair's place
		// is read the same way, so a slot's place is measured inside the part that stands for its node.
		const partsShown = new Map();
		const wRaw = [];
		const paintedAll = targets.map( ( t, n ) => paintedRead( live[ n ], new Map( [ ...new Set( [ ...moves[ n ].values() ].map( ( x ) => x.slot ) ) ].map( ( slot ) => [ slot, live[ `${ n }@${ slot }` ] ] ) ), moves[ n ] ) );
		targets.forEach( ( t, n ) => {
			// A slot target whose node has no root target of its own (the root is a link root or band wrapper the skeleton folds away) has no enclosing pair to place it in: it is compared on its own.
			const pn = null === t.parent ? null : ( ( t.slot ? rootOf.get( t.index ) : rootOf.get( t.parent ) ) ?? null );
			const d = t.draftFinder ? draft[ n ] : undefined;
			const painted = paintedAll[ n ];
			const l = painted.read;
			painted.missing.forEach( ( slot ) => paintMissing.add( `${ t.ref } ${ slot }` ) );
			if ( ! t.draftFinder ) {
				// A block the route added that draws compared parts of the draft's region is how the region is built, not an extra element.
				if ( l?.holds ) {
					holders.add( t.ref );
				} else if ( l?.found && l.shown ) {
					wRaw.push( { id: t.id, index: t.index, ref: t.ref, block: t.block, slot: t.slot, draftKey: null, kind: 'presence', key: 'element', width: w, draft: 'no draft element', live: 'present', stage: 'no-node', proof: { record: 'skeleton', why: `skeleton node ${ t.index } (${ t.block }) carries no draftRef: the route added it with no draft element`, live: { selector: liveSel( t ), box: l.snap?.box || l.box || null } } } );
				}
				return;
			}
			// A twin is read for what it paints: one the draft draws with no text, picture, ground, border or shadow is a layout wrapper, with no row of its own.
			if ( t.twin && ! paintsOf( d ).length ) {
				return;
			}
			// A part the draft does not show at this width and state has nothing to compare; one the live page shows no element for is one row.
			if ( isPart( t ) && ( ! d?.shown || ! l?.found ) ) {
				if ( d?.shown ) {
					const lost = t.twin ? twinMissing( t ) : partMissing( t, l?.drawn || 0 );
					wRaw.push( { id: t.id, index: t.index, ref: t.ref, block: t.block, slot: t.slot, draftKey: t.draftKey, kind: 'presence', key: 'element', width: w, draft: 'present', live: 'missing', ...lost } );
				}
				return;
			}
			const diffs = pairDiffs( d, l, null === pn ? null : draft[ pn ], null === pn ? null : paintedAll[ pn ].read ).map( ( df ) => finderGap( t, df ) );
			for ( const [ mode, key ] of [ [ 'hover', '__hover' ], [ 'focus', '__focus' ], [ 'active', '__active' ] ] ) {
				const hd = draft[ key ]?.[ n ];
				const hl = live[ key ]?.[ n ];
				// A press is read with the pointer still over the element, so a look the hover row already names is not named again by the pressed row.
				const rowsOf = hoverDiffs( hd, hl, ( p, a, b ) => sameValue( p, String( a ), String( b ), TOLERANCE.px ), mode, { draftStates: 'hover' === mode && w < HOVER_FROM && defaultHovers.has( n ) } );
				diffs.push( ...( 'active' === mode ? withoutHoverRepeats( diffs, rowsOf ) : rowsOf ) );
				if ( hd?.why || hl?.why ) {
					hoverFailed.push( `${ mode } ${ t.ref }${ t.slot ? ` ${ t.slot }` : '' } at ${ w }: ${ hd?.why || hl?.why }` );
				}
			}
			const inv = t.draftKey ? ctx.inventory.get( t.draftKey ) : null;
			const outOfFlow = [ d, l ].every( ( x ) => [ 'absolute', 'fixed' ].includes( x?.snap?.styles?.position ) );
			isPart( t ) && ( partsShown.get( t.draftKey ) || partsShown.set( t.draftKey, new Set() ).get( t.draftKey ) ).add( t.id );
			for ( const df of diffs ) {
				if ( isFormOrder( t, df.key, d?.snap?.text, l?.snap?.text ) ) {
					byOrder += 1;
					continue;
				}
				if ( inv && 'style' === df.kind && ! df.pseudo && ! df.state && undefined === inv.resolved?.[ w ]?.[ df.key ] ) {
					lacks.set( df.key, ( lacks.get( df.key ) || 0 ) + 1 );
				}
				const on = df.pseudo || df.state ? null : ( painted.paintedOn.get( df.key ) ?? ( painted.boxOn && [ 'w', 'h', 'x', 'y' ].includes( df.key ) ? painted.boxOn : null ) );
				const liveAt = { selector: null === on ? liveSel( t ) : `${ t.liveRoot } ${ on }`, ...( null === on ? {} : { paintedOn: on } ), box: ( null === on ? l : live[ `${ n }@${ on }` ] )?.snap?.box || l?.box || null, value: df.live, ...( t.top ? { parent: l?.parent || null } : {} ) };
				const derived = t.twin ? { stage: t.twin.verdict.stage, proof: { ...t.twin.verdict.proof, live: liveAt } } : stageOf( { ...df, width: w }, t, { ...ctx, live: liveAt } );
				// The skeleton's row for a part says only which block draws it; the part's own rows decide.
				const run = runIdx && ! df.pseudo ? stageFromRun( rowsForDiff( runIdx, { ref: t.ref, slot: t.slot, paintedOn: on, draftKey: isPart( t ) ? null : t.draftKey, key: df.key, state: df.state } ), df.key ) : null;
				const stage = run?.stage ?? derived.stage;
				const proof = run ? runProof( run.row, liveAt ) : derived.proof;
				wRaw.push( { id: t.id, index: t.index, ref: t.ref, block: t.block, slot: t.slot, draftKey: t.draftKey, kind: df.kind, key: df.key, ...( runIdx ? { derivedStage: derived.stage, runStage: run?.stage ?? null } : {} ), ...( df.pseudo ? { pseudo: df.pseudo } : {} ), ...( df.state ? { state: df.state } : {} ), ...( null === on ? {} : { paintedOn: on } ), ...( l?.byPart ? { byPart: true } : {} ), ...( outOfFlow ? { outOfFlow } : {} ), selector: liveAt.selector, ...( liveAt.box ? { box: liveAt.box } : {} ), width: w, draft: df.draft, live: df.live, stage, proof } );
			}
		} );
		const one = oneRowPerPartLook( wRaw, partsShown, fillNames );
		sameLook += one.folded;
		raw.push( ...one.rows );
	}
	const inner = innermostText( raw, parentOf );
	raw = markFollows( inner.rows, targets );
	if ( inner.dropped ) {
		notes.push( `${ inner.dropped } words rows of an element whose inner paired element has its own words row were folded into the inner row` );
	}
	const fact = oneRowPerFact( raw );
	if ( fact.folded ) {
		notes.push( `${ fact.folded } rows restating another row's difference (a longhand beside its shorthand, a computed width or height beside the box, sides of one family with one stage) were folded into it (\`covers\`)` );
	}
	return { raw, fact };
}
let allRaw = [];
const rows = [];
let baseFacts = null;
for ( const sr of stateReads ) {
	const { raw, fact } = diffState( sr.reads, sr.widths );
	allRaw.push( ...raw );
	let kept = fact.rows;
	if ( null === baseFacts ) {
		baseFacts = fact.rows;
	} else {
		const only = stateOnly( kept, baseFacts );
		kept = only.rows;
		notes.push( `state ${ sr.st.name }: ${ only.shared } rows already shown at ${ stateReads[ 0 ].st.name } were left to that read; ${ kept.length } are the state's` );
	}
	// A row's state is the surface state, then the element state after it (lib/ledger-states.mjs::composeState).
	rows.push( ...mergeWidths( kept ).map( ( r ) => {
		const { state, ...rest } = r;
		const composed = composeState( sr.st.name, state );
		return composed ? { ...rest, state: composed } : rest;
	} ) );
	for ( const w of sr.widths ) {
		const act = [ 'draft', 'live' ].flatMap( ( side ) => ( sr.reads[ w ][ side ].__act?.missed || [] ).map( ( m ) => `${ side } ${ m }` ) );
		act.length && notes.push( `state ${ sr.st.name } at ${ w }: a click found nothing to press (${ act.slice( 0, 6 ).join( '; ' ) })` );
	}
	const closed = sr.widths.length < widths.length ? widths.filter( ( w ) => ! sr.widths.includes( w ) ).map( ( w ) => `${ w }${ notApplicableAt( cfg, w ) ? ` (${ String( notApplicableAt( cfg, w ) ).slice( 0, 80 ) })` : '' }` ) : [];
	closed.length && notes.push( `state ${ sr.st.name } not read at ${ closed.join( ', ' ) }` );
}
// The pairing's own check: each node's live block is the block the skeleton names (lib/ledger-pairs.mjs::pairingMismatches); a row of a ref that fails it says so.
const mispaired = new Map();
stateReads.forEach( ( sr ) => sr.widths.forEach( ( w ) => pairingMismatches( targets, sr.reads[ w ].live ).forEach( ( m ) => mispaired.set( m.ref, m ) ) ) );
rows.forEach( ( r ) => r.ref && mispaired.has( r.ref ) && ( r.mispaired = mispaired.get( r.ref ).live ) );
mispaired.size && notes.push( `PAIRING: ${ mispaired.size } skeleton nodes are not the live block of their number (${ [ ...mispaired.values() ].slice( 0, 8 ).map( ( m ) => `${ m.ref } ${ m.block } is ${ m.live.join( ' ' ) }` ).join( '; ' ) }); their rows are marked mispaired` );
const raw = allRaw;
// What a visitor sees in each state (lib/sweep-visible.mjs); a state keeps only what the first read does not already show.
const visible = withVisible ? Object.fromEntries( stateReads.map( ( sr ) => [ sr.st.name, visibleState( sr.reads, sr.widths, { mock: !! ( sr.st.mockCart || mockBasket ), lines: !! sr.st.mockCart } ) ] ) ) : null;
if ( visible ) {
	const [ base_, ...others ] = Object.values( visible );
	for ( const state of others ) {
		for ( const [ w, v ] of Object.entries( state ) ) {
			const shared = new Set( ( base_[ w ]?.rows || [] ).map( rowKey ) );
			v.rows && ( v.rows = v.rows.filter( ( r ) => ! shared.has( rowKey( r ) ) ) );
		}
	}
}
// An opener the clone has no control of the same name for was opened on the draft only: the two sides are not in one state, so nothing of it is
// compared. Where the draft's press drew nothing of its own it was a link, not an opener.
for ( const sr of stateReads.filter( ( x ) => visible && null === x.st.livePath ) ) {
	for ( const [ w, v ] of Object.entries( visible[ sr.st.name ] ) ) {
		const drew = ( sr.reads[ w ].draft.__visible?.things || [] ).some( ( t ) => ! t.outside );
		visible[ sr.st.name ][ w ] = drew && ! v.error ? { error: 'the clone has no control named like the draft\'s, so the state was opened on the draft only', uncompared: v.things.draft } : { skipped: 'the draft\'s control of this name opens nothing on the surface and the clone has none that does' };
	}
}
parts.targets.length && notes.push( `parts: ${ sameLook } rows of a draft element that is several parts were folded (a look one of the parts draws as the draft does is drawn; else one row); ${ byOrder } words, kinds, widths and places of repeated parts were left out (the two forms order their fields differently)` );
holders.size && notes.push( `${ holders.size } blocks the route added hold compared parts of the draft's region, so they are no rows of their own: ${ [ ...holders ].join( ', ' ) }` );
// The state the unpaired draft elements and the per-width counts below are read from: the first.
const reads = stateReads[ 0 ].reads;
const readWidths = stateReads[ 0 ].widths;
const baseState = composeState( stateReads[ 0 ].st.name );
const moved = raw.filter( ( r ) => r.paintedOn );
notes.push( `compared on the part the block paints (lib/ledger-paint.mjs::paintSlots, from the setting records${ cacheDir ? ` in ${ cacheDir }` : '' }): ${ moved.length } difference rows were read on another part than the paired element${ moved.length ? ` (${ [ ...new Set( moved.map( ( r ) => `${ r.block } ${ r.key } on ${ r.paintedOn }` ) ) ].slice( 0, 12 ).join( '; ' ) })` : '' }` );
if ( missingSlotMaps.length ) {
	notes.push( `no setting record for ${ missingSlotMaps.join( ', ' ) }: their properties are compared on the paired element` );
}
if ( paintMissing.size ) {
	notes.push( `a part the slot map names is not printed on the live block, so the paired element was read: ${ [ ...paintMissing ].slice( 0, 12 ).join( '; ' ) }` );
}
notes.push( withHover ? `hover: ${ hoverItems.length } targets are painted by a hover setting; each side is hovered where a :hover rule reaches the element; ${ raw.filter( ( r ) => r.state ).length } hover difference rows${ hoverFailed.length ? `; hover failed on ${ hoverFailed.slice( 0, 8 ).join( '; ' ) }` : '' }` : 'hover not read (--no-hover)' );
const byPart = [ ...new Set( raw.filter( ( r ) => r.byPart ).map( ( r ) => `${ r.ref } ${ r.slot }` ) ) ];
if ( byPart.length ) {
	notes.push( `paired by part (the slot path's sibling position is not on the live block, so its first element of the same part is read): ${ byPart.join( '; ' ) }` );
}

// Unpaired draft elements.
const unpairedRows = unpaired.map( ( u, i ) => {
	const shownAt = readWidths.filter( ( w ) => reads[ w ].draft[ `u${ i }` ]?.shown );
	const paints = [ ...new Set( shownAt.flatMap( ( w ) => paintsOf( reads[ w ].draft[ `u${ i }` ] ) ) ) ];
	const { stage, proof } = unpairedStage( u.row, u.owner, u.problems );
	const na = twins.notApplicable.find( ( x ) => x.key === u.key );
return { draftKey: u.key, snippet: String( u.element.snippet || '' ).slice( 0, 120 ), widths: shownAt, paints, stage, proof, ...( na ? { notApplicable: na.reason } : {} ), box: Object.fromEntries( shownAt.map( ( w ) => [ w, reads[ w ].draft[ `u${ i }` ]?.snap?.box || reads[ w ].draft[ `u${ i }` ]?.box || null ] ) ) };
} ).filter( ( u ) => u.widths.length );
const painted = unpairedRows.filter( ( u ) => u.paints.length );
for ( const u of painted ) {
	const live = u.proof.drawnBy ? `not paired: absorbed into ${ u.proof.drawnBy.block } ${ u.proof.drawnBy.ref }, and no finder locates it as a part of that block, so Fill never read its look (the block may still draw it)` : 'no live element';
	rows.push( { id: `draft:${ u.draftKey }`, ref: null, ...( baseState ? { state: baseState } : {} ), block: u.proof.drawnBy?.block || u.proof.block || null, slot: '', draftKey: u.draftKey, kind: 'presence', key: 'element', widths: u.widths, draft: `paints ${ u.paints.join( ', ' ) }`, live, stage: u.stage, proof: u.proof } );
}
notes.push( `${ unpairedRows.length } draft elements shown at some width are read by no target; ${ painted.length } of them paint something (a row each), ${ unpairedRows.length - painted.length } are layout-only wrappers (listed below, no row)` );
if ( lacks.size ) {
	notes.push( `the inventory lacks (no \`resolved\` value at that width) the property of ${ [ ...lacks.values() ].reduce( ( s, n ) => s + n, 0 ) } style differences, read from the served draft instead: ${ [ ...lacks ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) }` );
}
notes.push( `tolerances: a colour per channel within 2/255 and alpha 0.02, a length within ${ TOLERANCE.px }px, a box within ${ TOLERANCE.box }px (the parity walker's sameValue and comparePair); x and y are the element's place inside its enclosing pair` );

// What the saved records hold: an inventory too old to hold the draft's look is named, so a run reads it again.
const inventoryFile = skel( 'inventory' );
const recordsHeld = { inventory: { file: inventoryFile, written: fs.statSync( inventoryFile ).mtime.toISOString(), ...inventoryHolds( inventory, LOOK_PROPS, widths ) } };
notes.push( `inventory ${ recordsHeld.inventory.tooOld ? 'TOO OLD' : 'current' }: ${ recordsHeld.inventory.why } (generated ${ recordsHeld.inventory.generated }, file written ${ recordsHeld.inventory.written })` );

// The run ledger's own account: its rows by stage, the two judges compared and the coverage check.
const runAccount = runIdx ? ( () => {
	const coverage = runCoverage( { inventory, skeleton, proposal, rows: runRows } );
	const byStage = runRows.reduce( ( o, r ) => ( { ...o, [ r.stage ]: ( o[ r.stage ] || 0 ) + 1 } ), {} );
	const compare = compareStages( raw.filter( ( r ) => r.derivedStage ) );
	notes.push( `run ledger: ${ compare.fromRun } of ${ compare.judged } difference rows judged from the run file (${ compare.agree } agree with the re-derived stage${ Object.keys( compare.differ ).length ? `; differ: ${ Object.entries( compare.differ ).map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) }` : '' }); coverage ${ coverage.covered } of ${ coverage.pairs } painted properties of ${ coverage.elements } named draft elements have a stage row (${ coverage.missing.length } without)` );
	return { file: runFile, rows: runRows.length, byStage, compare, coverage: { elements: coverage.elements, pairs: coverage.pairs, covered: coverage.covered, without: coverage.missing.length, byProperty: coverage.byProperty, missing: coverage.missing.slice( 0, 300 ) } };
} )() : null;
const summary = summarise( rows );
const seconds = Math.round( ( Date.now() - started ) / 1000 );
const out = path.resolve( flag( '--out', path.join( records, 'qa', 'ledger', surface ) ) );
fs.mkdirSync( out, { recursive: true } );
const fillName = path.basename( fillDir );
fs.writeFileSync( path.join( out, 'ledger.json' ), JSON.stringify( { client, surface, site: base, liveUrl, draftUrl, widths, seconds, fillRun: fillDir, records: recordsHeld, ...( runAccount ? { run: runAccount } : {} ), summary, pairing: { checked: targets.filter( ( t ) => t.draftFinder && '' === t.slot ).length, mismatched: [ ...mispaired.values() ] }, reads: readsMap, unread: unread_, paired: pairedTargets.map( ( { t } ) => ( { draftKey: t.draftKey ?? null, ref: t.ref, slot: t.slot } ) ), twins: { adopted: twins.adopt.map( ( a ) => ( { ref: a.target.ref, block: a.target.block, draftKey: a.key } ) ), looked: twins.twins.map( ( t ) => ( { draftKey: t.draftKey, how: t.twin.kind, inside: t.liveRoot, block: t.block } ) ), notApplicable: twins.notApplicable }, expanders: withExpand ? { counts: expanderCounts, names: expanderNames } : null, bisect: bisected, options: { hover: withHover, focusActive: withFocusActive, expand: withExpand, scrolled: withScrolled, motion: withMotion, cart: withCart, visible: withVisible, states: onlyStates }, ...( withMotion ? { motion: motionReads } : {} ), ...( visible ? { visible } : {} ), propsRead: LOOK_PROPS.length, propsList: LOOK_PROPS, rows: rows.map( ( r ) => asRunRow( r, { surface, fill: fillName } ) ), unpaired: unpairedRows, notes }, null, 1 ) );
fs.writeFileSync( path.join( out, 'LEDGER.md' ), ledgerMarkdown( { client, surface, site: base, widths, seconds, summary, rows, unpaired: unpairedRows, notes } ) );
console.log( `${ surface }: ${ rows.length } rows (${ Object.entries( summary.byStage ).map( ( [ s, n ] ) => `${ s } ${ n }` ).join( ', ' ) }); ${ seconds }s; ${ path.join( out, 'LEDGER.md' ) }` );
