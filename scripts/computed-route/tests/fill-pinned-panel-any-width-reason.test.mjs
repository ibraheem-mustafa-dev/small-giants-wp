// A draft edge panel's width becomes the drawer's side and panel size whatever reason string the width row carries
// (lib/fill-dimensions.mjs::dimensionWrites sends a pinned panel's width row to lib/fill-drawer-geometry.mjs::pinnedPanel). A draft that
// declares a plain length at each width (Indus's site menu: `position: fixed; top: 0; right: 0; bottom: 0; width: 440px`, 100% below
// tablet) leaves a `no-setting` or `not-plain` row, which used to reach the width ladder cut at the wrong step (IN-008).
// Real framework database; the node, reads and rows are made up in Fill's shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { PANEL_POSITION, PANEL_SIZE } from '../lib/fill-drawer-geometry.mjs';

const db = openDb();
const FINDER = { tpl: 'Root/56#0' };
const RIGHT = { position: 'fixed', top: '0px', right: '0px', left: 'auto', bottom: '0px' };
const LEFT = { position: 'fixed', top: '0px', left: '0px', right: 'auto', bottom: '0px' };
const VALUE = '{"375":"375px","768":"440px","1440":"440px"}';
const REASONS = [ 'no-setting: no width setting on sgs/nav-drawer paints ""', 'not-plain: the draft declares {"375":"100%","768":"440px"}', 'used-value: width is the box\'s used size, not a declared value' ];

function setup( block, declaredAt, held = {} ) {
	const flat = [ { name: block, attributes: { className: 'cr-ref-d-0', ...held } } ];
	const nodes = [ { index: 0, name: block, parent: null, targets: [ { id: '0:', slot: '', finder: FINDER } ] } ];
	const reads = { widths: {}, declared: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': declaredAt( w ) } ] ) ) };
	return { flat, nodes, reads, refOf: ( n ) => n.attributes.className };
}
function run( { reason, block = 'sgs/nav-drawer', declaredAt, held, property = 'width', state } ) {
	const s = setup( block, declaredAt, held );
	const row = { node: 'cr-ref-d-0', slot: '', property, value: VALUE, reason, ...( state ? { state } : {} ) };
	const res = dimensionWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf, reads: s.reads, db, unmapped: [ row ], calFor: () => ( { elements: {} } ), scope: 'nav', date: '2026-12-12' } );
	return { attrs: s.flat[ 0 ].attributes, res };
}
const rightPanel = ( w ) => ( { ...RIGHT, width: 375 === w ? '100%' : '440px' } );

for ( const reason of REASONS ) {
	test( `a width row with the reason "${ reason.split( ':' )[ 0 ] }" becomes the drawer's side and panel size`, () => {
		const { attrs, res } = run( { reason, declaredAt: rightPanel } );
		assert.deepEqual( attrs[ PANEL_POSITION ], { desktop: 'side-end', mobile: 'full-screen' } );
		assert.deepEqual( attrs[ PANEL_SIZE ], { desktop: '440px' } );
		assert.deepEqual( res.unmapped, [], 'the row is answered, not left for the ladder' );
	} );
}

test( 'a panel pinned to the left edge takes side-start at every reason', () => {
	for ( const reason of REASONS ) {
		const { attrs } = run( { reason, declaredAt: ( w ) => ( { ...LEFT, width: 375 === w ? '100%' : '320px' } ) } );
		assert.equal( attrs[ PANEL_POSITION ].desktop, 'side-start', reason );
		assert.deepEqual( attrs[ PANEL_SIZE ], { desktop: '320px' }, reason );
	}
} );

test( 'control: a block with no edge-panel settings keeps the ladder (no anchor, no panel size)', () => {
	const { attrs } = run( { reason: REASONS[ 0 ], block: 'sgs/container', declaredAt: rightPanel } );
	assert.equal( attrs[ PANEL_POSITION ], undefined );
	assert.equal( attrs[ PANEL_SIZE ], undefined );
} );

test( 'control: a drawer the draft covers the screen with at every width is not given a side', () => {
	const full = () => ( { position: 'fixed', top: '0px', right: '0px', left: '0px', bottom: '0px', width: '100%' } );
	const { attrs } = run( { reason: REASONS[ 0 ], declaredAt: full } );
	assert.equal( attrs[ PANEL_SIZE ], undefined );
} );

test( 'control: a box that is not pinned (static) is not an edge panel', () => {
	const { attrs } = run( { reason: REASONS[ 0 ], declaredAt: () => ( { position: 'static', width: '440px' } ) } );
	assert.equal( attrs[ PANEL_POSITION ], undefined );
	assert.equal( attrs[ PANEL_SIZE ], undefined );
} );

test( 'control: a row in a state is not the panel\'s width', () => {
	const { attrs } = run( { reason: REASONS[ 0 ], declaredAt: rightPanel, state: 'hover' } );
	assert.equal( attrs[ PANEL_POSITION ], undefined );
} );

test( 'a drawer whose anchor and panel size are already held raises instead of overwriting', () => {
	const { attrs, res } = run( { reason: REASONS[ 1 ], declaredAt: rightPanel, held: { [ PANEL_POSITION ]: { desktop: 'side-start' }, [ PANEL_SIZE ]: { desktop: '300px' } } } );
	assert.deepEqual( attrs[ PANEL_POSITION ], { desktop: 'side-start' } );
	assert.deepEqual( attrs[ PANEL_SIZE ], { desktop: '300px' } );
	assert.ok( res.unmapped.some( ( u ) => /already hold/.test( u.reason ) ), JSON.stringify( res.unmapped ) );
} );

test( 'control: a non-width property of the panel is not turned into the panel size', () => {
	const { attrs } = run( { reason: REASONS[ 0 ], declaredAt: rightPanel, property: 'height' } );
	assert.equal( attrs[ PANEL_SIZE ], undefined );
} );
