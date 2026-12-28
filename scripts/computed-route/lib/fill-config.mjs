// The walker config Fill generates (FR-47-4 step 4): one pair per skeleton node that has a draftRef, drawn from the
// node's own ref class, with refPrefix 'cr-ref-' and the divergence ledger, so a walk compares every mapped node on every
// property. The pairs themselves are lib/pairs.mjs::configText's (the same generator Solve's full-coverage walker uses):
// Fill writes the small base config that generator spreads, and the generator writes the pairs.
import { configText } from './pairs.mjs';
import { skeletonPairs, tplSelector } from './origin-pairs.mjs';
import { refOf, REF_PREFIX } from './tree.mjs';
import { openerSource, liveOpenerSource } from './fill-open.mjs';
import { paintSlots } from './ledger-paint.mjs';
import { ownPartFinder } from './origin-pairs.mjs';
import { gapMarginOf } from './fill-gap-margin.mjs';
import { stateDraftSource, stateLiveSource } from './walker-states.mjs';

// The widths a generated config walks (the walker's standard run, Spec 48 §3.6 item 2).
export const WALK_WIDTHS = [ 375, 768, 1440, 1920 ];

// The pairs configText takes: { ref, draft } for each node with a draftRef (the finder as the skeleton wrote it, a
// walker finder on the whole draft page), less a node whose draft element does not hold its children's and with each
// width variant's pair scoped to its own words (lib/origin-pairs.mjs::skeletonPairs). tree: the filled tree (refs on
// every node); nodes: skeletonNodes( skeleton ); inventory: the surface's skeleton inventory, which adds a pair for each
// part a block renders whose draft element sits outside the block's (lib/origin-pairs.mjs::outsideSlotPairs).
export function walkerPairs( nodes, tree, inventory = null ) {
	const flat = [];
	const go = ( list ) => list.forEach( ( n ) => {
		flat.push( n );
		go( n.innerBlocks || [] );
	} );
	go( tree );
	return skeletonPairs( nodes, flat.map( ( n ) => refOf( n ) ), { inventory } ).pairs;
}

// The pairs with `liveAt`: the part of the block each property of a block-root pair is read on live, by the clone ledger's own
// rule (lib/ledger-paint.mjs::paintSlots: the part the written setting paints, else the one part holding the block's default
// look). A container's padding sits on its inner band, so read on the wrapper a written 12px is a false 0px row. writes: Fill's
// write rows; calFor( block, node ): the node's setting record and look. A pair on a part of the block already measures that part.
// Where the draft has an element of its own for a part whose look is the block's default, `draftAt` ({ property: finder }) names it and
// the draft side is read there: a question's intro compared with the draft's intro, never with the draft's whole question box.
// A block-root pair also carries `held` ({ property: why }): each property Fill settled `parent-held` on that block's root (a
// block above draws it: the accordion's answer padding round the answer's text, lib/fill-shared-element.mjs), which Solve
// leaves to that block instead of writing it again on this one (solve.mjs::writeRound). settled: Fill's settled rows.
// linePitches ({ ref: { attr, widths: { width: px } } }, lib/fill-resolve.mjs): a block-root pair whose list keeps the draft line's width in its gap
// carries `lineSpace` (the walker accepts a row gap that much over the draft's) and holds `gap` / `row-gap` and that setting's tiers (`heldTiers`) from Solve.
// A block whose margin stands in for its draft parent's gap (lib/fill-gap-margin.mjs::gapMarginOf) carries `gapSpace`, that space per width, which
// the walker accepts over the draft's own margin, and holds `margin-bottom` from Solve.
// `room` names the list's own padding side that holds the line outside its items, held on the root pair.
// Where the width is in the items' padding instead (`slots`, `prop`), each item pair holds that property and the setting's tiers.
export function liveReads( pairs, { nodes, tree, writes, calFor, settled = [], linePitches = {}, inventory = null } ) {
	const flat = [];
	const go = ( list ) => list.forEach( ( n ) => {
		flat.push( n );
		go( n.innerBlocks || [] );
	} );
	go( tree );
	const byRef = new Map( nodes.map( ( n ) => [ refOf( flat[ n.index ] ), n ] ) );
	return pairs.map( ( p ) => {
		const n = p.slot ? null : byRef.get( p.ref );
		const cal = n ? calFor( n.name, n ) : null;
		const moves = cal ? paintSlots( { slot: '' }, writes.filter( ( w ) => w.node === p.ref ), cal, { paint: cal, targetSlots: new Set( [ '', ...n.targets.map( ( t ) => t.slot ) ] ) } ) : new Map();
		const held = p.slot ? [] : settled.filter( ( r ) => r.node === p.ref && '' === ( r.slot ?? '' ) && 'parent-held' === r.reason && ! r.state );
		const draftAt = Object.fromEntries( [ ...moves ].map( ( [ prop, m ] ) => [ prop, 'default paint' === m.from ? ownPartFinder( n, m.slot, inventory ) : null ] ).filter( ( [ , f ] ) => f ) );
		const moved = moves.size ? { ...p, liveAt: Object.fromEntries( [ ...moves ].map( ( [ prop, m ] ) => [ prop, m.slot ] ) ), ...( Object.keys( draftAt ).length ? { draftAt } : {} ) } : p;
		// A split hero lays out the grid its draft wrapper held (lib/fill-host-wrappers.mjs): the walker reads the draft's layout on it.
		const grid = n?.node?.draftHostWrappers?.grid;
		const out = grid ? { ...moved, draftLayoutAt: grid } : moved;
		const line = linePitches[ p.ref ];
		const pitch = p.slot || line?.slots ? null : line;
		const items = line?.items ?? ( line?.slots ? line : null );
		const padded = items?.slots.includes( p.slot ) ? items : null;
		const why = Object.fromEntries( held.map( ( r ) => [ r.property, String( r.detail || r.reason ).slice( 0, 160 ) ] ) );
		pitch && [ 'gap', 'row-gap' ].forEach( ( prop ) => ( why[ prop ] = pitch.why ?? "the gap keeps the draft line's width between the rows" ) );
		pitch?.room && [ 'padding', pitch.room ].forEach( ( prop ) => ( why[ prop ] = "the list's padding holds the line outside its items" ) );
		padded && [ 'padding', ...( padded.props ?? [ padded.prop ] ) ].forEach( ( prop ) => ( why[ prop ] = padded.why ?? "the item padding keeps the draft line's width" ) );
		const gapSpace = n ? gapMarginOf( flat[ n.index ] ) : null;
		gapSpace && ( why[ 'margin-bottom' ] = 'the margin stands in for space the draft puts below this box (its parent\'s gap, or the line the box sits on)' );
		const tiers = pitch || padded;
		return Object.keys( why ).length ? { ...out, held: why, ...( gapSpace ? { gapSpace } : {} ), ...( pitch ? { lineSpace: pitch.widths } : {} ), ...( tiers ? { heldTiers: { ref: p.ref, attr: tiers.attr, widths: Object.keys( tiers.widths ).map( Number ) } } : {} ) } : out;
	} );
}

// The CSS selector of a root's draft element: a selector draftRef as written, a tpl finder's own selector
// (lib/origin-pairs.mjs::tplSelector); null for a finder no selector names (text, js, a tpl copy past the first, a scoped tpl).
const draftSelector = ( f ) => {
	if ( 'string' === typeof f ) {
		return f;
	}
	return f?.within ? null : tplSelector( f?.tpl );
};

// The beside elements (lib/skeleton-inventory.mjs: the root's siblings read with it) a node of the surface is drawn in or
// inside: { used, other } as inventory keys. A strip the skeleton made a row of the surface (a top bar drawn beside the
// <header>) is used; every other sibling (the page's main content, another surface, a fixed layer) is not.
function besideUse( nodes, inventory ) {
	const beside = inventory?.beside || [];
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const top = ( key ) => {
		let k = key;
		while ( byKey.get( k )?.parentKey ) {
			k = byKey.get( k ).parentKey;
		}
		return k;
	};
	const tops = new Set( nodes.flatMap( ( n ) => n.targets.map( ( t ) => t.finder?.tpl ) ).filter( Boolean ).map( top ) );
	return { used: beside.filter( ( b ) => tops.has( b.key ) ).map( ( b ) => b.key ), other: beside.filter( ( b ) => ! tops.has( b.key ) ).map( ( b ) => b.key ) };
}

// The surface's root on each side, the element the walker's automatic text, link and moved-run collection runs inside
// (cfg.auto.root and cfg.linkRoot, both CSS selectors): one root block is its own draft element and its ref class on
// live; several root blocks (a page) are the element holding all of them as children on each side. A root whose
// skeleton also draws rows from elements beside its draft element (inventory.beside) is, on the draft, the element
// holding the root and those strips, less the siblings the surface does not use (`exclude`, draft side). Null when a
// side cannot be named, so the walk keeps the whole page on both sides rather than a root on one.
export function surfaceRoots( nodes, tree, inventory = null ) {
	const roots = nodes.filter( ( n ) => null === n.parent );
	if ( ! roots.length ) {
		return null;
	}
	const { used, other } = besideUse( nodes, inventory );
	const draft = [ ...roots.map( ( r ) => draftSelector( r.node.draftRef ) ), ...used.map( ( k ) => tplSelector( k ) ) ];
	const exclude = used.length ? other.map( ( k ) => tplSelector( k ) ) : [];
	const live = tree.map( ( n ) => ( refOf( n ) ? `.${ refOf( n ) }` : null ) );
	if ( [ ...draft, ...exclude, ...live ].some( ( s ) => ! s ) ) {
		return null;
	}
	const holder = ( sels, inside = () => '' ) => ( 1 === sels.length ? sels[ 0 ] : sels.map( ( s ) => `:has(> :is(${ s })${ inside( s ) })` ).join( '' ) );
	// A root block the site prints as a template part (a checkout's own header, lib/template-frame.mjs) stands one level down on live, in the part's element.
	return { draft: holder( draft ), live: holder( live, ( s ) => `, > .wp-block-template-part > :is(${ s })` ), ...( exclude.length ? { exclude } : {} ) };
}

// The base config: the draft and live pages, the walker states, the divergence ledger (a path relative to the config
// file) and refPrefix. `open` is the regex source of the text a single-page draft's navigation clicks. A local draft
// is served on a fresh port each time, so the draft url may be overridden with SGS_DRAFT_URL. `roots`: surfaceRoots' { draft,
// live, exclude? }, written as auto.root, auto.exclude and linkRoot. `opener` (lib/fill-open.mjs::stateOpener, with a
// state) makes the draft side open the same draft state Fill read, in place of the click-text `open`; the draft url
// already carries the opener's route. With an opener the live side opens its surface at roots.live through the control
// that owns it (lib/fill-open.mjs::liveOpenerSource), at the same widths, so neither side of a pair is compared closed.
// `walk` (lib/walker-states.mjs::walkerStates: { states, component }) is every state the surface maps, each written as a
// walker state with its own draft and live action (statesText); without it the config walks the one state `state` with
// no action.
export function baseConfigText( { surface, draftUrl, liveUrl, open = null, opener = null, divergences = null, state = 'opening', roots = null, walk = null, prime = null, notApplicable = null } ) {
	return [
		`// Generated by scripts/computed-route/fill.mjs for the ${ surface } surface: the draft and live pages, the walker state, and the`,
		'// divergence ledger. The pairs come from the skeleton\'s draftRef finders (lib/pairs.mjs::configText), in the file beside this one.',
		'// A draft served from a local folder listens on a new port per run: set SGS_DRAFT_URL to the address it is on now.',
		'export default {',
		`\tname: ${ JSON.stringify( surface ) },`,
		`\twidths: [ ${ WALK_WIDTHS.join( ', ' ) } ],`,
		`\trefPrefix: ${ JSON.stringify( REF_PREFIX ) },`,
		...( divergences ? [ `\tdivergences: ${ JSON.stringify( divergences ) },` ] : [] ),
		...( roots ? [
			'\t// The surface\'s own element on each side: the automatic text and moved-run collection and the links run inside it.',
			`\tauto: { root: ${ JSON.stringify( { draft: roots.draft, live: roots.live } ) }${ roots.exclude ? `, exclude: ${ JSON.stringify( { draft: roots.exclude } ) }` : '' } },`,
			`\tlinkRoot: ${ JSON.stringify( { draft: roots.draft, live: roots.live } ) },`,
		] : [] ),
		`\tdraft: { url: process.env.SGS_DRAFT_URL || ${ JSON.stringify( draftUrl ) }${ opener?.state ? `, open: ${ openerSource( opener ) }` : open ? `, open: ( h ) => h.clickText( ${ JSON.stringify( open ) }, { wait: 900 } )` : '' } },`,
		`\tlive: { url: ${ JSON.stringify( liveUrl ) }${ prime?.length ? `, prime: ${ JSON.stringify( prime ) }` : '' }${ opener?.state && roots?.live ? `, open: ${ liveOpenerSource( opener, roots.live ) }` : '' } },`,
		...statesText( walk?.states?.length ? walk : { states: [ { name: state, ways: [], widths: null, reach: null, skipAt: [] } ], component: null }, roots ),
		// The mapped states the walker cannot open, each with its reason (lib/walker-check.mjs reports them apart).
		...( walk?.refused?.length ? [ `\tunwalked: ${ JSON.stringify( walk.refused.map( ( r ) => ( { state: r.state, reason: r.reason } ) ) ) },` ] : [] ),
		// The widths no visitor to the draft can open the surface at, each with its reason (lib/opener-offered.mjs): the walker compares nothing there.
		...( Object.keys( notApplicable || {} ).length ? [ `\tnotApplicable: ${ JSON.stringify( notApplicable ) },` ] : [] ),
		'\tpairs: [],',
		'};',
		'',
	].join( '\n' );
}

// The config's `states` lines: one walker state per mapped state, in the surface's order. The first is the walker's rest
// (no `from`); every later one loads afresh (`from: 'rest'`) and carries a draft and a live action, so the walker and the
// state check (lib/state-live.mjs::stateGroups) open it on both sides; `allPairs: true` tells the walker's lint that the
// config's unscoped pairs (every block) look at it. A state that holds at some widths only says so
// with `widths`. A first state with no draft way and no live reach carries no action.
function statesText( walk, roots ) {
	const line = ( st, i ) => {
		const live = stateLiveSource( st, roots?.live || null );
		const acts = i > 0 || st.ways.length || live;
		const parts = [
			`name: ${ JSON.stringify( st.name ) }`,
			'fullPage: true',
			...( i > 0 ? [ 'from: \'rest\'', 'allPairs: true' ] : [] ),
			...( st.widths ? [ `widths: ${ JSON.stringify( st.widths ) }` ] : [] ),
			...( acts ? [ `draft: ${ stateDraftSource( st, walk.component ) }`, `live: ${ live || 'async () => {}' }` ] : [] ),
		];
		return `\t\t{ ${ parts.join( ', ' ) } },`;
	};
	return [ '\tstates: [', ...walk.states.map( line ), '\t],' ];
}

// Both files' names and texts: { baseFile, baseText, fullFile, fullText }. The full file is what Solve and the walker run.
// writes, settled and calFor: the run's write rows, settled rows and setting records, for liveReads.
export function walkerConfigs( { surface, nodes, tree, inventory = null, draftUrl, liveUrl, open, opener = null, notApplicable = null, divergences, state, walk = null, prime = null, writes = [], settled = [], calFor = () => null, linePitches = {} } ) {
	const baseFile = `${ surface }.fill-base.mjs`;
	return {
		baseFile,
		baseText: baseConfigText( { surface, draftUrl, liveUrl, open, opener, notApplicable, divergences, state, walk, prime, roots: surfaceRoots( nodes, tree, inventory ) } ),
		fullFile: `${ surface }.fill.mjs`,
		fullText: configText( baseFile, surface, liveReads( walkerPairs( nodes, tree, inventory ), { nodes, tree, writes, calFor, settled, linePitches, inventory } ) ),
	};
}
