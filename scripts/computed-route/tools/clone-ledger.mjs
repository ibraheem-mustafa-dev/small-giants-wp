#!/usr/bin/env node
// The clone difference ledger: every difference between a cloned surface and its draft at each width, element by element
// (boxes and the full painted look), each put down to exactly one pipeline stage with the record row that shows it.
//   node scripts/computed-route/tools/clone-ledger.mjs <client> --surface <slug> --site <scratch copy | http address>
//        [--records <build dir>] [--fill <fill run dir>] [--out <dir>] [--widths 375,768,1440]
//        [--draft-url <url>] [--live-url <url>] [--route <draft route>] [--build-diff <wp-build-page diff file>]
//        [--config <ledger-run.json>] [--states a,b] [--no-states] [--prime-site <scratch copy address> | --no-prime] [--no-hover]
//        [--run <run.jsonl> | --no-run]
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
// Writes <out>/ledger.json and <out>/LEDGER.md (default out: <records>/qa/ledger/<surface>/). Exit 0 (a report), 2 usage.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isFormOrder, oneRowPerPartLook, partMissing, partTargets } from '../lib/ledger-parts.mjs';
import { ledgerTargets, unpairedDraft, builtAttributes, refsOfContent, applyIndex, pairingMismatches } from '../lib/ledger-pairs.mjs';
import { readPage } from '../lib/ledger-page.mjs';
import { pairDiffs, paintsOf, TOLERANCE } from '../lib/ledger-diff.mjs';
import { stageOf, fillIndex, unpairedStage } from '../lib/ledger-stage.mjs';
import { mergeWidths, innermostText, summarise, ledgerMarkdown } from '../lib/ledger-report.mjs';
import { markFollows } from '../lib/ledger-follow.mjs';
import { PROPS as FILL_PROPS, loadChromium } from '../lib/fill-read.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { paintSlots, paintedRead, unreadRecords } from '../lib/ledger-paint.mjs';
import { hoverPlan, hoverDiffs } from '../lib/ledger-hover.mjs';
import { oneRowPerFact } from '../lib/ledger-fold.mjs';
import { asRunRow } from '../lib/ledger-row.mjs';
import { inventoryHolds } from '../lib/ledger-records.mjs';
import { findRunLedger, readRunLedger, runCoverage } from '../lib/run-ledger.mjs';
import { runIndex, rowsForDiff, stageFromRun, compareStages } from '../lib/ledger-run.mjs';
import { LOOK_PROPS } from '../lib/ledger-page.mjs';
import { sameValue } from '../../parity/lib/compare.mjs';
import { withRoute } from '../lib/fill-open.mjs';
import { readTargets, targetOf, siteUrl, SCRATCH_NAME } from '../lib/site-targets.mjs';
import { loadWalkerConfig, surfaceStates, stateAt, stateAct, composeState, stateOnly, notApplicableAt, REST } from '../lib/ledger-states.mjs';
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
const prime = argv.includes( '--no-prime' ) ? null : ( cfg?.live?.prime?.length ? cfg.live.prime : null );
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

// The draft address.
let served = null;
let draftUrl = flag( '--draft-url' );
if ( ! draftUrl ) {
	served = await serveDraft( path.join( recordsRepo, entry.draftDir ), { index: entry.draftIndex } );
	// A state-page draft (intake.json routing) has no URL for a route: its state route is the hash readPage applies; any other draft is routed by its own hash.
	const route = flag( '--route' ) || ( pageRow && 'home' !== pageRow.route ? pageRow.route : null );
	draftUrl = withRoute( served.url, route, maybe( path.join( records, 'intake', 'intake.json' ) )?.routing ?? null );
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
const targets = [ ...nodeTargets, ...parts.targets ];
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
const liveItems = targets.map( ( t, n ) => ( { n, liveRoot: t.liveRoot, liveSlot: t.liveSlot, ...( isPart( t ) ? { liveNth: t.liveNth } : {} ) } ) );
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
// The hover reads at a width: the settings' hovers at every width, and (a desktop width, where a pointer hovers) every other paired element a :hover rule reaches.
const defaultHovers = withHover ? defaultHoverPlan( targets, hovers ) : new Map();
const hoverItemsAt = ( w ) => ( w >= 1024 ? [ ...hoverItems, ...[ ...defaultHovers ].map( ( [ n, h ] ) => ( { n, ...h } ) ) ] : hoverItems );
// Each state's reads: { st, widths, reads: { [width]: { draft, live } } }.
const stateReads = [];
try {
	for ( const st of states ) {
		const stWidths = widths.filter( ( w ) => stateAt( cfg, st, w ) );
		const reads = {};
		for ( const w of stWidths ) {
			const t0 = Date.now();
			const opts = ( side ) => ( { hover: hoverItemsAt( w ), act: stateAct( { cfg, st, side } ), ...( 'live' === side && prime ? { prime } : {} ) } );
			reads[ w ] = { draft: await readPage( browser, draftUrl, w, draftItems, opts( 'draft' ) ), live: await readPage( browser, st.live ? `${ base }${ st.live }` : liveUrl, w, liveItems, opts( 'live' ) ) };
			console.error( `read ${ REST === st.name ? '' : `${ st.name } ` }${ w }: ${ Math.round( ( Date.now() - t0 ) / 1000 ) }s` );
		}
		stateReads.push( { st, widths: stWidths, reads } );
	}
} finally {
	await browser.close();
	await served?.close();
}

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
			// A part the draft does not show at this width and state has nothing to compare; one the live page shows no element for is one row.
			if ( isPart( t ) && ( ! d?.shown || ! l?.found ) ) {
				if ( d?.shown ) {
					const lost = partMissing( t, l?.drawn || 0 );
					wRaw.push( { id: t.id, index: t.index, ref: t.ref, block: t.block, slot: t.slot, draftKey: t.draftKey, kind: 'presence', key: 'element', width: w, draft: 'present', live: 'missing', ...lost } );
				}
				return;
			}
			const diffs = pairDiffs( d, l, null === pn ? null : draft[ pn ], null === pn ? null : paintedAll[ pn ].read );
			const hd = draft.__hover?.[ n ];
			const hl = live.__hover?.[ n ];
			diffs.push( ...hoverDiffs( hd, hl, ( p, a, b ) => sameValue( p, String( a ), String( b ), TOLERANCE.px ) ) );
			if ( hd?.why || hl?.why ) {
				hoverFailed.push( `${ t.ref }${ t.slot ? ` ${ t.slot }` : '' } at ${ w }: ${ hd?.why || hl?.why }` );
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
				const derived = stageOf( { ...df, width: w }, t, { ...ctx, live: liveAt } );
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
	return { draftKey: u.key, snippet: String( u.element.snippet || '' ).slice( 0, 120 ), widths: shownAt, paints, stage, proof, box: Object.fromEntries( shownAt.map( ( w ) => [ w, reads[ w ].draft[ `u${ i }` ]?.snap?.box || reads[ w ].draft[ `u${ i }` ]?.box || null ] ) ) };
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
fs.writeFileSync( path.join( out, 'ledger.json' ), JSON.stringify( { client, surface, site: base, liveUrl, draftUrl, widths, seconds, fillRun: fillDir, records: recordsHeld, ...( runAccount ? { run: runAccount } : {} ), summary, pairing: { checked: targets.filter( ( t ) => t.draftFinder && '' === t.slot ).length, mismatched: [ ...mispaired.values() ] }, rows: rows.map( ( r ) => asRunRow( r, { surface, fill: fillName } ) ), unpaired: unpairedRows, notes }, null, 1 ) );
fs.writeFileSync( path.join( out, 'LEDGER.md' ), ledgerMarkdown( { client, surface, site: base, widths, seconds, summary, rows, unpaired: unpairedRows, notes } ) );
console.log( `${ surface }: ${ rows.length } rows (${ Object.entries( summary.byStage ).map( ( [ s, n ] ) => `${ s } ${ n }` ).join( ', ' ) }); ${ seconds }s; ${ path.join( out, 'LEDGER.md' ) }` );
