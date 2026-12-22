// A panel the draft pins to one screen edge with a declared width (lib/fill-drawer-geometry.mjs, Spec 48 FR-48-8): the drawer's
// own CSS is `position: fixed; top: 0; left: 0; bottom: 0; width: min(88vw, 400px)`. The generic resolver refused that width as
// the box's used size, so the clone's drawer kept the block's full-screen default (Mama's MM-012, Indus IN-008). The block that
// places edge panels by its own settings (a `panelPosition` offering side-start and side-end, a per-device `panelSize`) takes the pinned
// side and the declared width. Real framework database; the node, reads and rows are made up in Fill's shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { pinnedPanel, pinnedSide, PANEL_POSITION, PANEL_SIZE } from '../lib/fill-drawer-geometry.mjs';

const db = openDb();
const BODY = '.sgs-nav-drawer__body';
const PIN = { position: 'fixed', top: '0px', left: '0px', bottom: '0px', width: 'min(88vw, 400px)' };
const FINDER = { tpl: 'Root/56#0' };
const USED = '{"375":"330px","768":"400px","1440":"400px"}';
const rowOf = ( o = {} ) => ( { node: 'cr-ref-d-0', slot: '', property: 'width', value: USED, reason: 'used-value: width is the box\'s used size, not a declared value (the draft declares {"375":"min(88vw, 400px)"})', ...o } );

function setup( { declared = {}, attrs = {}, block = 'sgs/nav-drawer', db: own = db } = {} ) {
	const flat = [ { name: block, attributes: { className: 'cr-ref-d-0', ...attrs } } ];
	const nodes = [ { index: 0, name: block, parent: null, targets: [ { id: '0:', slot: '', finder: FINDER }, { id: '0:b', slot: BODY, finder: FINDER } ] } ];
	const by = ( w ) => ( 'function' === typeof declared ? declared( w ) : declared );
	const reads = { widths: {}, declared: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': { ...PIN, ...by( w ) }, '0:b': { ...PIN, ...by( w ) } } ] ) ) };
	return { flat, nodes, reads, refOf: ( n ) => n.attributes.className, db: own, out: { writes: [], unmapped: [], answered: [], notes: [], ledger: [] }, memo: new Map() };
}
const run = ( s, row = rowOf() ) => pinnedPanel( { row, ...s } );

test( 'MUST FAIL: a panel fixed to the left edge with a declared width is the block\'s side-start position and that panel size; the body part\'s width row is answered by the same write', () => {
	const s = setup();
	assert.deepEqual( run( s ), { answered: [ 375, 768, 1440 ] } );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_POSITION ], { desktop: 'side-start' }, 'one value holds every tier' );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_SIZE ], { desktop: 'min(88vw, 400px)' }, 'the declared expression, never the used pixels' );
	assert.deepEqual( run( s, rowOf( { slot: BODY } ) ), { answered: [ 375, 768, 1440 ] } );
	assert.deepEqual( s.out.writes.map( ( w ) => w.attr ), [ PANEL_POSITION, PANEL_SIZE ], 'written once' );
} );

test( 'MUST FAIL: pinned to the right edge is side-end, and a width that changes at a tier is written at that tier only', () => {
	const s = setup( { declared: ( w ) => ( { left: 'auto', right: '0px', width: 1440 === w ? '440px' : 'min(88vw, 400px)' } ) } );
	assert.deepEqual( run( s ), { answered: [ 375, 768, 1440 ] } );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_POSITION ], { desktop: 'side-end' } );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_SIZE ], { desktop: '440px', tablet: 'min(88vw, 400px)' }, 'mobile inherits tablet' );
} );

test( 'MUST FAIL: a panel that covers the screen at a phone width and is pinned to the right edge above it is side-end there and full-screen below (Indus IN-008)', () => {
	const s = setup( { declared: ( w ) => ( { left: 'auto', right: '0px', width: 375 === w ? '100%' : '440px' } ) } );
	assert.deepEqual( run( s ), { answered: [ 375, 768, 1440 ] } );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_POSITION ], { desktop: 'side-end', mobile: 'full-screen' } );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_SIZE ], { desktop: '440px' }, 'no size where the panel covers the screen' );
} );

test( 'MUST FAIL: a width where the panel is pinned to both sides covers the screen, so a panel pinned to the left above it is side-start there and full-screen below', () => {
	const s = setup( { declared: ( w ) => ( 375 === w ? { right: '0px', width: 'auto' } : {} ) } );
	assert.deepEqual( run( s ), { answered: [ 375, 768, 1440 ] } );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_POSITION ], { desktop: 'side-start', mobile: 'full-screen' } );
} );

test( 'MUST FAIL: the dimension pass sends a used-value width row of the drawer to the rule', () => {
	const s = setup();
	const res = dimensionWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf, reads: s.reads, db, unmapped: [ rowOf(), rowOf( { slot: BODY } ) ], calFor: () => ( { elements: {} } ) } );
	assert.equal( res.answered.length, 2, JSON.stringify( res.unmapped ) );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_POSITION ], { desktop: 'side-start' } );
} );

test( 'NEGATIVE: not fixed, no top pin, a top offset, both sides, full width, no width, one width pinned, another block and a state row are no side panel', () => {
	const none = ( o, label ) => assert.equal( run( setup( { declared: o } ) ), null, label );
	none( { position: 'absolute' }, 'a box that is not fixed' );
	none( { top: 'auto' }, 'not pinned to the top' );
	none( { top: '80px' }, 'hangs below a header' );
	none( { right: '0px' }, 'pinned to both sides covers the screen: the block\'s default' );
	none( { left: 'auto' }, 'pinned to neither side' );
	none( { width: '100%' }, 'a full-width panel is the block\'s default' );
	none( ( w ) => ( 1440 === w ? { left: 'auto', right: '0px', width: '400px' } : {} ), 'pinned to the right at one width and the left at the others' );
	none( { width: '' }, 'no declared width' );
	none( ( w ) => ( 375 === w ? { position: 'static' } : {} ), 'pinned at some widths only: tiers cannot say so' );
	assert.equal( run( setup( { block: 'sgs/trust-bar' } ) ), null, 'a block with no edge-panel settings' );
	assert.equal( run( setup(), rowOf( { state: 'hover' } ) ), null, 'a state row' );
	assert.equal( run( setup(), rowOf( { property: 'height' } ) ), null, 'another property' );
	assert.equal( pinnedSide( { ...PIN, top: '0px', bottom: 'auto', height: '100dvh' } )?.side, 'side-start', 'a full-height box needs no bottom offset' );
	assert.equal( pinnedSide( { ...PIN, bottom: 'auto', height: '300px' } ), null );
} );

test( 'NEGATIVE: a node that already holds a panel position or a panel size keeps it, with a reason', () => {
	const s = setup( { attrs: { [ PANEL_POSITION ]: { desktop: 'trigger' } } } );
	assert.match( run( s ).raise, /panelPosition already hold/ );
	assert.deepEqual( s.flat[ 0 ].attributes[ PANEL_POSITION ], { desktop: 'trigger' } );
	assert.equal( s.out.writes.length, 0 );
} );

test( 'NEGATIVE: a block whose panel position offers no side panel, or whose panel size is not set per device, takes no write', () => {
	const stub = ( position, size ) => ( { prepare: () => ( { get: ( block, attr ) => ( 'panelPosition' === attr ? position : size ) } ) } );
	const SIDE = { attr_name: 'panelPosition', attr_type: 'object', enum_values: '["full-screen","side-start","side-end"]' };
	const SIZE = { attr_name: 'panelSize', attr_type: 'object', tier_shape: 'tier_object' };
	assert.deepEqual( run( setup( { db: stub( SIDE, SIZE ) } ) ), { answered: [ 375, 768, 1440 ] }, 'the stub is the real shape' );
	assert.equal( run( setup( { db: stub( { ...SIDE, enum_values: '["full-screen","header"]' }, SIZE ) } ) ), null, 'no side panel on offer' );
	assert.equal( run( setup( { db: stub( { ...SIDE, enum_values: '["full-screen","side-start"]' }, SIZE ) } ) ), null, 'only one side on offer' );
	assert.equal( run( setup( { db: stub( SIDE, { ...SIZE, tier_shape: null } ) } ) ), null, 'a panel size that is not per device' );
} );

test( 'NEGATIVE: a width row on another element of the node is not the panel\'s', () => {
	const s = setup();
	s.nodes[ 0 ].targets[ 1 ] = { id: '0:b', slot: BODY, finder: { tpl: 'Root/57#0' } };
	assert.equal( run( s, rowOf( { slot: BODY } ) ), null );
} );
