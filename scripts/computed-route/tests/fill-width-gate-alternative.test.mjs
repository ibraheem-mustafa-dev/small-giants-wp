// A block that draws the draft's width alternative itself is shown wherever that alternative is, and every wrapper holding it is
// widened to match (lib/fill-width-gate.mjs::placedChildWidening, `widthAlternatives` on the node or any node below), whether the
// wrapper is gated by an sc-if or by the live read. The shape is a pinned timeline: its track is drawn from 1024px
// inside a pin wrapper and a sticky stage, and the draft swaps in a touch strip below 1024px that the timeline's own narrow form
// draws. Run against the real framework DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthGateWrites, placedChildWidening, shownOfNode } from '../lib/fill-width-gate.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const gate = ( key, width, via ) => [ key, { template: { tag: 'sc-if', membership: { scIf: [] } }, logic: { holes: {}, width, via } } ];
const el = ( key, scIf, chain = [] ) => [ key, { template: { tag: 'div', parentChain: chain, membership: { scIf: scIf.map( ( k ) => ( { key: k, value: '{{ x }}' } ) ) } }, logic: { holes: {} } } ];
const factsOf = ( ...pairs ) => ( { elements: Object.fromEntries( pairs ) } );
const wide = { w: '>=', n: 1024 };
const narrow = { w: '<', n: 1024 };
// Page/20 the section (ungated); Page/36 the pin sc-if, Page/37 the pin wrapper, Page/38 the sticky stage, Page/44 the track;
// Page/55 the touch sc-if and Page/56 the strip, a sibling of the pin wrapper.
const pinFacts = () => factsOf(
	el( 'Page/20', [] ),
	gate( 'Page/36', wide, 'R.pin' ),
	el( 'Page/37', [ 'Page/36' ], [ 'Page/36', 'Page/20' ] ),
	el( 'Page/38', [ 'Page/36' ], [ 'Page/37', 'Page/36', 'Page/20' ] ),
	el( 'Page/44', [ 'Page/36' ], [ 'Page/38', 'Page/37', 'Page/36', 'Page/20' ] ),
	gate( 'Page/55', narrow, 'R.noPin' ),
	el( 'Page/56', [ 'Page/55' ], [ 'Page/55', 'Page/20' ] ),
	el( 'Page/45', [ 'Page/36' ], [ 'Page/38', 'Page/37', 'Page/36', 'Page/20' ] ),
);
const STRIP = [ { key: 'Page/56#0', shown: [ 375, 768 ] } ];

function skeleton( specs ) {
	const flat = specs.map( ( s, i ) => ( { name: s.name, attributes: {}, innerBlocks: [], ref: `r${ i }` } ) );
	const nodes = specs.map( ( s, index ) => ( { index, name: s.name, parent: s.parent ?? null, node: { draftRef: { tpl: `Page/${ s.n }#0` }, ...( s.alts ? { widthAlternatives: s.alts } : {} ) }, children: [], targets: [] } ) );
	return { flat, nodes };
}
const run = ( specs, facts ) => {
	const { flat, nodes } = skeleton( specs );
	return { flat, nodes, ...widthGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts, db, scope: 'about', entries: [], date: '2026-12-09' } ) };
};
const pinSpecs = ( alts ) => [
	{ name: 'sgs/container', n: 20 },
	{ name: 'sgs/container', n: 37, parent: 0 },
	{ name: 'sgs/container', n: 38, parent: 1 },
	{ name: 'sgs/timeline', n: 44, parent: 2, alts },
];

test( 'MUST FAIL: a timeline that draws the draft\'s touch strip is shown at the strip\'s widths, and the pin wrapper and stage it sits in are not hidden there', () => {
	const r = run( pinSpecs( STRIP ), pinFacts() );
	assert.deepEqual( r.flat.map( ( f ) => f.attributes ), [ {}, {}, {}, { collapsePoint: 1024 } ], 'no hide flag on the timeline or the wrappers holding it; the timeline switches where its strip is drawn (below 1024px)' );
	const g = placedChildWidening( r.nodes, pinFacts() );
	assert.equal( g.has( 1 ), false, 'the pin wrapper is shown at every width' );
	assert.equal( g.has( 3 ), false, 'the timeline is shown at every width' );
	assert.deepEqual( shownOfNode( r.nodes[ 3 ].node, pinFacts() ).shown, [ [ 1024, Infinity ] ], 'its own element is still drawn from 1024px only' );
} );

// The About draft's shape: no sc-if gates the pin; the live read finds the pin wrapper, the stage and the track drawn at 1440
// only (lib/fill-width-gate.mjs::shownByRead), and the timeline sits two wrappers down.
const readOf = ( drawn ) => ( { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, Object.fromEntries( Object.entries( drawn ).map( ( [ id, at ] ) => [ id, at.includes( w ) ? { styles: {}, words: 'x' } : { missing: true } ] ) ) ] ) ) } );
const READ = readOf( { '0:': [ 375, 768, 1440 ], '1:': [ 1440 ], '2:': [ 1440 ], '3:': [ 1440 ], '4:': [ 1440 ] } );
const readRun = ( specs ) => {
	const { flat, nodes } = skeleton( specs );
	nodes.forEach( ( n ) => ( n.targets = [ { id: `${ n.index }:`, slot: '' } ] ) );
	return { flat, ...widthGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts: factsOf( el( 'Page/20', [] ), el( 'Page/37', [], [ 'Page/20' ] ), el( 'Page/38', [], [ 'Page/37', 'Page/20' ] ), el( 'Page/44', [], [ 'Page/38', 'Page/37', 'Page/20' ] ), el( 'Page/45', [], [ 'Page/37', 'Page/20' ] ) ), db, scope: 'about', reads: READ, entries: [], date: '2026-12-09' } ) };
};

test( 'MUST FAIL: a wrapper the read finds drawn at 1440 only is shown wherever a block two levels down draws its width alternatives', () => {
	const r = readRun( pinSpecs( STRIP ) );
	assert.deepEqual( r.flat.map( ( f ) => f.attributes ), [ {}, {}, {}, { collapsePoint: 1024 } ], 'no hide flag on the pin wrapper, the stage or the timeline; the timeline switches below the tier its strip was read in' );
	const ctl = readRun( pinSpecs( undefined ) );
	assert.deepEqual( ctl.flat[ 1 ].attributes, { sgsHideOnMobile: true, sgsHideOnTablet: true }, 'a control: with no alternative the read hides the pin wrapper' );
} );

test( 'a control: with no width alternative the pin wrapper is hidden on tablet and mobile, as the draft draws it from 1024px only', () => {
	const r = run( pinSpecs( undefined ), pinFacts() );
	assert.deepEqual( r.flat[ 1 ].attributes, { sgsHideOnMobile: true, sgsHideOnTablet: true } );
	assert.deepEqual( r.flat[ 3 ].attributes, {}, 'the timeline is hidden with its wrapper' );
} );

test( 'MUST FAIL: only the grown child widens its wrapper; a sibling that relied on the stage\'s gate keeps it', () => {
	const specs = [ ...pinSpecs( STRIP ), { name: 'sgs/text', n: 45, parent: 2 } ];
	const r = run( specs, pinFacts() );
	assert.deepEqual( r.flat[ 2 ].attributes, {}, 'the stage is shown where the timeline is' );
	assert.deepEqual( r.flat[ 4 ].attributes, { sgsHideOnMobile: true, sgsHideOnTablet: true }, 'the stage\'s other child stays a wide-screen piece' );
} );

test( 'a control: an alternative drawn only where the node already is widens nothing', () => {
	const facts = pinFacts();
	facts.elements[ 'Page/55' ] = gate( 'Page/55', { w: '>=', n: 1280 }, 'big' )[ 1 ];
	const r = run( pinSpecs( [ { key: 'Page/56#0', shown: [ 1440 ] } ] ), facts );
	assert.deepEqual( r.flat[ 1 ].attributes, { sgsHideOnMobile: true, sgsHideOnTablet: true } );
} );

test( 'MUST FAIL: a wrapper with no gate of its own between the widened pin and the timeline does not take the pin\'s old gate', () => {
	const facts = pinFacts();
	facts.elements[ 'Page/38' ] = el( 'Page/38', [], [ 'Page/37', 'Page/36', 'Page/20' ] )[ 1 ];
	facts.elements[ 'Page/44' ] = el( 'Page/44', [], [ 'Page/38', 'Page/37', 'Page/36', 'Page/20' ] )[ 1 ];
	const r = run( pinSpecs( STRIP ), facts );
	assert.deepEqual( r.flat.map( ( f ) => f.attributes ), [ {}, {}, {}, { collapsePoint: 1024 } ], 'no hide flag on the wrappers; the timeline switches below 1024px, where its strip is drawn' );
	const sibling = run( [ ...pinSpecs( STRIP ).slice( 0, 2 ), { name: 'sgs/text', n: 38, parent: 1 }, { name: 'sgs/timeline', n: 44, parent: 1, alts: STRIP } ], facts );
	assert.deepEqual( sibling.flat[ 2 ].attributes, { sgsHideOnMobile: true, sgsHideOnTablet: true }, 'a control: a sibling of the timeline with no gate of its own keeps the pin\'s gate' );
} );
