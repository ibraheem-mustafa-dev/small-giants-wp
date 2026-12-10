// A block that draws the draft's narrow alternative itself switches to it at the width the draft does: the pinned timeline's swipe
// strip is drawn below 1024px (or any other width the draft's code names), and the timeline's own switch width (`collapsePoint`)
// takes that width (lib/fill-width-gate.mjs::alternativeSwitch, written by widthGateWrites; FR-48-50 step 1, no snap, no ledger
// entry). Run against the framework DB (SGS_FRAMEWORK_DB), where sgs/timeline holds `collapsePoint` as a number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthGateWrites, alternativeSwitch, alternativeRanges } from '../lib/fill-width-gate.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const gate = ( key, width, via ) => [ key, { template: { tag: 'sc-if', membership: { scIf: [] } }, logic: { holes: {}, width, via } } ];
const el = ( key, scIf, chain = [] ) => [ key, { template: { tag: 'div', parentChain: chain, membership: { scIf: scIf.map( ( k ) => ( { key: k, value: '{{ x }}' } ) ) } }, logic: { holes: {} } } ];
const factsOf = ( ...pairs ) => ( { elements: Object.fromEntries( pairs ) } );
// Page/36 the pin sc-if, Page/44 the pinned track; Page/55 the strip's sc-if at `narrow`, Page/56 the strip.
const stripFacts = ( narrow ) => factsOf( el( 'Page/20', [] ), gate( 'Page/36', { w: '>=', n: narrow.n }, 'R.pin' ), el( 'Page/44', [ 'Page/36' ], [ 'Page/36', 'Page/20' ] ), gate( 'Page/55', narrow, 'R.noPin' ), el( 'Page/56', [ 'Page/55' ], [ 'Page/55', 'Page/20' ] ) );
const STRIP = [ { key: 'Page/56#0', shown: [ 375, 768 ] } ];
const run = ( name, alts, facts, attributes = {} ) => {
	const flat = [ { name, attributes: { ...attributes }, innerBlocks: [], ref: 'r0' } ];
	const nodes = [ { index: 0, name, parent: null, node: { draftRef: { tpl: 'Page/44#0' }, ...( alts ? { widthAlternatives: alts } : {} ) }, children: [], targets: [] } ];
	return { flat, nodes, ...widthGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts, db, scope: 'about', entries: [], date: '2026-12-10' } ) };
};

test( 'MUST FAIL: a timeline whose strip the draft draws below 1024px takes 1024 as its switch width, and nothing is hidden', () => {
	const r = run( 'sgs/timeline', STRIP, stripFacts( { w: '<', n: 1024 } ) );
	assert.deepEqual( r.flat[ 0 ].attributes, { collapsePoint: 1024 } );
	assert.equal( r.writes.length, 1 );
	assert.equal( r.writes[ 0 ].how, 'width-gate' );
	assert.deepEqual( r.ledger, [], 'the block\'s own setting takes the draft\'s exact width: no snap, no ledger entry' );
} );

test( 'MUST FAIL: a width the draft\'s code names that is no tier is written exactly, not snapped to a tier', () => {
	const r = run( 'sgs/timeline', STRIP, stripFacts( { w: '<', n: 900 } ) );
	assert.deepEqual( r.flat[ 0 ].attributes, { collapsePoint: 900 } );
	assert.deepEqual( r.ledger, [] );
} );

test( 'a strip drawn from 0 to 768 only (the draft switches at the framework\'s own width) writes 768, the width the block already has', () => {
	const r = run( 'sgs/timeline', STRIP, stripFacts( { w: '<', n: 768 } ) );
	assert.deepEqual( r.flat[ 0 ].attributes, { collapsePoint: 768 } );
} );

test( 'with no sc-if on the strip the switch is the tier its read widths fall in (375 and 768 read: below 1024)', () => {
	const r = run( 'sgs/timeline', STRIP, factsOf( el( 'Page/44', [], [] ) ) );
	assert.deepEqual( r.flat[ 0 ].attributes, { collapsePoint: 1024 } );
} );

test( 'a control: a block with no switch setting writes nothing from its alternatives', () => {
	const r = run( 'sgs/container', STRIP, stripFacts( { w: '<', n: 1024 } ) );
	assert.deepEqual( r.flat[ 0 ].attributes, {} );
	assert.equal( alternativeSwitch( { name: 'sgs/container', node: r.nodes[ 0 ].node, facts: stripFacts( { w: '<', n: 1024 } ), db } ), null );
} );

test( 'a control: a timeline with no width alternative takes no switch width; the pin\'s gate hides it on tablet and mobile as before', () => {
	const r = run( 'sgs/timeline', undefined, stripFacts( { w: '<', n: 1024 } ) );
	assert.deepEqual( r.flat[ 0 ].attributes, { sgsHideOnMobile: true, sgsHideOnTablet: true } );
} );

test( 'a control: an alternative drawn only from a width up (a wide alternative) is no narrow form, so no switch is written', () => {
	const facts = stripFacts( { w: '<', n: 1024 } );
	facts.elements[ 'Page/55' ] = gate( 'Page/55', { w: '>=', n: 1280 }, 'R.big' )[ 1 ];
	assert.deepEqual( alternativeRanges( STRIP, facts ), [ [ 1280, Infinity ] ] );
	const r = run( 'sgs/timeline', STRIP, facts );
	assert.equal( r.flat[ 0 ].attributes.collapsePoint, undefined );
} );

test( 'a switch width the node already holds is kept, not written again', () => {
	const r = run( 'sgs/timeline', STRIP, stripFacts( { w: '<', n: 1024 } ), { collapsePoint: 1024 } );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( r.flat[ 0 ].attributes, { collapsePoint: 1024 } );
} );

test( 'a control: an alternative drawn only on tablet widths, or at every width, or both below 768 and above 1280, is no narrow form below one width', () => {
	const tablet = stripFacts( { w: '<', n: 1024 } );
	tablet.elements[ 'Page/55' ] = gate( 'Page/55', { all: [ { w: '>=', n: 768 }, { w: '<', n: 1024 } ] }, 'R.tablet' )[ 1 ];
	assert.equal( run( 'sgs/timeline', STRIP, tablet ).flat[ 0 ].attributes.collapsePoint, undefined, 'drawn from 768 to 1023 only' );
	const always = stripFacts( { w: '<', n: 1024 } );
	always.elements[ 'Page/55' ] = gate( 'Page/55', { w: '>=', n: 0 }, 'R.always' )[ 1 ];
	assert.equal( run( 'sgs/timeline', STRIP, always ).flat[ 0 ].attributes.collapsePoint, undefined, 'drawn at every width' );
	const both = stripFacts( { w: '<', n: 768 } );
	const alts = [ { key: 'Page/56#0', shown: [ 375 ] }, { key: 'Page/57#0', shown: [ 1440 ] } ];
	both.elements[ 'Page/57' ] = el( 'Page/57', [ 'Page/58' ], [ 'Page/58', 'Page/20' ] )[ 1 ];
	both.elements[ 'Page/58' ] = gate( 'Page/58', { w: '>=', n: 1280 }, 'R.big' )[ 1 ];
	assert.equal( run( 'sgs/timeline', alts, both ).flat[ 0 ].attributes.collapsePoint, undefined, 'two ranges' );
} );
