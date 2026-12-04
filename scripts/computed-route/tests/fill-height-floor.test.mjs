// A declared height on a block that holds both a height and a minimum height (lib/fill-height-floor.mjs; Bean, 2026-12-04:
// minimum height preferred). The generic resolver is stood in for by a fixture that records what it is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heightFloorWrites } from '../lib/fill-height-floor.mjs';

const calls = [];
const resolver = ( { prop, draft, block } ) => {
	calls.push( { prop, draft, block } );
	if ( 'min-height' !== prop || 'sgs/no-floor' === block ) {
		return { status: 'gap', gap: 'no-setting', detail: `no ${ prop } setting` };
	}
	const tiers = {};
	let carried = null;
	for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
		if ( undefined !== draft[ w ] && draft[ w ] !== carried ) {
			tiers[ tier ] = draft[ w ];
			carried = draft[ w ];
		}
	}
	return { status: 'written', writes: [ { attr: 'minHeight', value: tiers, merge: 'deep' } ], included: draft };
};
// A block whose root has a minimum height setting and a height setting, both at rest.
const CAL = { settings: { minHeight: { slot: '', property: 'min-height' }, boxHeight: { slot: '', property: 'height' } }, elements: {} };
const WIDTHS = [ 375, 768, 1440 ];

// One node (index 0) whose box is `own` px tall per width, declares `declared` per width and holds content `scroll` px tall.
function world( { block = 'sgs/container', own = { 375: 300, 768: 300, 1440: 300 }, declared = { 375: '300px', 768: '300px', 1440: '300px' }, scroll = { 375: 120, 768: 120, 1440: 120 }, overflow = 'visible', height = { desktop: '300px' } } ) {
	const flat = [ { name: block, attributes: { boxHeight: height }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 400, h: own[ w ] }, tag: 'div', scrollHeight: scroll[ w ], styles: { 'overflow-y': overflow, height: `${ own[ w ] }px` } } } ] ) );
	const reads = { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': undefined === declared[ w ] ? {} : { height: declared[ w ] } } ] ) ) };
	const writes = [ { node: 'n0', index: 0, block, slot: '', prop: 'height', attr: 'boxHeight', before: undefined, after: height, widths: WIDTHS, how: 'tiers' } ];
	return { flat, nodes, reads, writes, refOf: ( n ) => n.ref };
}
const run = ( w, o = {} ) => heightFloorWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: null, writes: w.writes, calFor: () => CAL, resolver, ...o } );
const attrs = ( w ) => w.flat[ 0 ].attributes;

test( 'MUST FAIL WITHOUT THE RULE: content that fits a declared height moves the height write to the minimum', () => {
	calls.length = 0;
	const w = world( {} );
	const r = run( w );
	assert.deepEqual( r.dropped, w.writes, 'the height write is dropped' );
	assert.equal( attrs( w ).boxHeight, undefined, 'the height setting is back to unset' );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '300px' } );
	assert.equal( r.writes.length, 1 );
	assert.equal( r.writes[ 0 ].attr, 'minHeight' );
	assert.equal( r.writes[ 0 ].how, 'height-floor' );
	assert.match( r.notes[ 0 ], /n0 sgs\/container height: the draft declares height 300px \/ 300px \/ 300px and the content fits/ );
	assert.deepEqual( calls.map( ( c ) => c.prop ), [ 'min-height' ] );
} );

test( 'per-device heights carry to the minimum per device', () => {
	const w = world( { own: { 375: 200, 768: 260, 1440: 300 }, declared: { 375: '200px', 768: '260px', 1440: '300px' }, height: { desktop: '300px', tablet: '260px', mobile: '200px' } } );
	run( w );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '300px', tablet: '260px', mobile: '200px' } );
	assert.equal( attrs( w ).boxHeight, undefined );
} );

test( 'a viewport height moves too, compared against the rendered box', () => {
	const w = world( { own: { 375: 667, 768: 1024, 1440: 900 }, declared: { 375: '100vh', 768: '100vh', 1440: '100vh' }, scroll: { 375: 400, 768: 400, 1440: 400 }, height: { desktop: '100vh' } } );
	run( w );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '100vh' } );
} );

test( 'content taller than the box at one width keeps the fixed height', () => {
	const w = world( { scroll: { 375: 340, 768: 120, 1440: 120 } } );
	const r = run( w );
	assert.deepEqual( r.dropped, [] );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' } );
	assert.equal( attrs( w ).minHeight, undefined );
	assert.match( r.notes[ 0 ], /the content is 340px at 375 against a box of 300px, so the fixed height stays/ );
} );

test( 'a box that crops or scrolls keeps the fixed height', () => {
	for ( const overflow of [ 'hidden', 'clip', 'auto', 'scroll' ] ) {
		const w = world( { overflow } );
		const r = run( w );
		assert.deepEqual( r.dropped, [], overflow );
		assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' }, overflow );
		assert.match( r.notes[ 0 ], new RegExp( `overflow-y ${ overflow }` ) );
	}
} );

test( 'a percentage, an expression or an undeclared height keeps the fixed height (a minimum does not paint them alike)', () => {
	for ( const value of [ '100%', 'calc(100vh - 80px)', undefined ] ) {
		const w = world( { declared: { 375: value, 768: value, 1440: value } } );
		const r = run( w );
		assert.deepEqual( r.dropped, [], String( value ) );
		assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' } );
	}
} );

test( 'content of unknown height keeps the fixed height', () => {
	const w = world( {} );
	for ( const width of WIDTHS ) {
		delete w.reads.widths[ width ][ '0:' ].scrollHeight;
	}
	const r = run( w );
	assert.deepEqual( r.dropped, [] );
	assert.match( r.notes[ 0 ], /of unknown height/ );
} );

test( 'a block with no minimum height setting on that element, or whose minimum cannot hold the value, keeps the fixed height', () => {
	const none = world( {} );
	assert.deepEqual( run( none, { calFor: () => ( { settings: { boxHeight: { slot: '', property: 'height' } }, elements: {} } ) } ).dropped, [] );
	assert.deepEqual( attrs( none ).boxHeight, { desktop: '300px' } );
	const refused = world( { block: 'sgs/no-floor' } );
	const r = run( refused );
	assert.deepEqual( r.dropped, [] );
	assert.deepEqual( attrs( refused ).boxHeight, { desktop: '300px' } );
	assert.equal( attrs( refused ).minHeight, undefined );
} );

test( 'a minimum the draft already wrote, a hover height and other properties are left alone', () => {
	const w = world( {} );
	w.writes.push( { node: 'n0', index: 0, block: 'sgs/container', slot: '', prop: 'min-height', attr: 'minHeight', before: undefined, after: { desktop: '200px' }, widths: WIDTHS, how: 'tiers' } );
	w.flat[ 0 ].attributes.minHeight = { desktop: '200px' };
	assert.deepEqual( run( w ).dropped, [], 'the draft states its own minimum' );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '200px' } );
	const hover = world( {} );
	hover.writes[ 0 ].state = 'hover';
	assert.deepEqual( run( hover ).dropped, [] );
	const width = world( {} );
	width.writes[ 0 ].prop = 'width';
	assert.deepEqual( run( width ).dropped, [] );
} );
