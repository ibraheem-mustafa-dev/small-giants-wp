// A draft grid of two buttons, each filling its cell (Mama's drawer: Sign in and Create account, `repeat(2, minmax(0, 1fr))`, 140px
// each at 375), becomes a multi-button, which lays its children out as a flex row with no grid setting. Its `display: grid` and
// `grid-template-columns` rows stayed no-setting rows and the buttons took no width: at 375 the block's own phone column stacked them
// 55px and 112px wide (MM-018, MM-171, IN-232). The host holds the row at every device and each button the filling child sizing
// (lib/fill-host-holds.mjs::gridCells). The buttons' full width (`widthType`) would wrap each onto a line of its own.
// Run: node --test tests/fill-host-holds-grid-cells.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostHoldsWrites } from '../lib/fill-host-holds.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];
const calFor = () => ( { elements: { '': {} }, pathClasses: {}, settings: {} } );
const CELLS = { 375: [ 140, 140 ], 768: [ 175, 175 ], 1440: [ 175, 175 ] };

// A host (multi-button) holding two buttons; the host's grid tracks and each button's box at every width.
function surface( { cells = CELLS, display = 'grid', declared = {}, kids = [ 'sgs/button', 'sgs/button' ], hostAttrs = {}, hug = null, host = 'sgs/multi-button' } = {} ) {
	const nodes = [ { index: 0, name: host, parent: null, targets: [ { id: 't0', slot: '' } ] }, ...kids.map( ( name, i ) => ( { index: i + 1, name, parent: 0, targets: [ { id: `t${ i + 1 }`, slot: '' } ] } ) ) ];
	const flat = nodes.map( ( n ) => ( { ref: `n${ n.index }`, attributes: n.index ? {} : { ...hostAttrs } } ) );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => {
		const cols = cells[ w ];
		const gap = 10;
		const x = ( i ) => cols.slice( 0, i ).reduce( ( n, c ) => n + c + gap, 0 );
		return [ w, {
			t0: { styles: { display, 'grid-template-columns': cols.map( ( c ) => `${ c }px` ).join( ' ' ) }, rect: { x: 0, y: 0, w: cols.reduce( ( n, c ) => n + c + gap, -gap ), h: 52 } },
			...Object.fromEntries( cols.map( ( c, i ) => [ `t${ i + 1 }`, { styles: {}, rect: { x: x( i ), y: 0, w: hug === w ? c / 2 : c, h: 52 } } ] ) ),
		} ];
	} ) );
	return { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t0: {}, t1: {}, t2: {}, ...( declared[ w ] || {} ) } ] ) ) } };
}
const rows = [
	{ node: 'n0', block: 'sgs/multi-button', slot: '', property: 'display', value: 'grid', reason: 'no-setting: no layout setting holds display:grid on sgs/multi-button ""', widths: WIDTHS },
	{ node: 'n0', block: 'sgs/multi-button', slot: '', property: 'grid-template-columns', value: JSON.stringify( { 375: '140px 140px', 768: '175px 175px', 1440: '175px 175px' } ), reason: 'no-setting: sgs/multi-button has no setting for grid-template-columns', widths: WIDTHS },
	{ node: 'n0', block: 'sgs/multi-button', slot: '', property: 'column-gap', value: '10px', reason: 'no-setting: x', widths: WIDTHS },
];
const run = ( s, unmapped = rows ) => hostHoldsWrites( { ...s, db, unmapped, calFor, resolver: () => ( { status: 'gap' } ) } );
const FILL = { desktop: 'fill', tablet: 'fill', mobile: 'fill' };
const ROW = { desktop: 'row', tablet: 'row', mobile: 'row' };

test( 'MUST FAIL: two buttons filling a two-cell grid take the filling child sizing and the host a row at every device', () => {
	const s = surface();
	const out = run( s );
	assert.deepEqual( s.flat[ 0 ].attributes.flexDirection, ROW, 'a multi-button takes a per-device direction: the row is written at every device' );
	assert.deepEqual( s.flat[ 1 ].attributes.sgsChildSizing, FILL );
	assert.deepEqual( s.flat[ 2 ].attributes.sgsChildSizing, FILL );
	assert.equal( s.flat[ 1 ].attributes.widthType, undefined, 'never the full width: it would wrap each button onto its own line' );
	assert.deepEqual( out.answered.map( ( a ) => a.property ).sort(), [ 'display', 'grid-template-columns' ] );
	assert.deepEqual( out.unmapped.map( ( u ) => u.property ), [ 'column-gap' ], 'the gap row is another pass\'s' );
	assert.deepEqual( [ ...new Set( out.writes.map( ( w ) => w.how ) ) ], [ 'grid-cells' ] );
} );

test( 'controls: no write when a width shows no grid, a button declares its width, the cells are uneven, a child is missing or the cells hold two children', () => {
	const none = ( s ) => {
		run( s );
		return [ s.flat[ 0 ].attributes.flexDirection, s.flat[ 1 ].attributes.sgsChildSizing ];
	};
	assert.deepEqual( none( surface( { display: 'block' } ) ), [ undefined, undefined ], 'a draft that is no grid' );
	assert.deepEqual( none( surface( { declared: { 375: { t1: { width: '120px' } } } } ) ), [ undefined, undefined ], 'a declared width is a size of its own' );
	assert.deepEqual( none( surface( { hug: 768 } ) ), [ undefined, undefined ], 'a button that does not fill its cell at one width' );
	assert.deepEqual( none( surface( { kids: [ 'sgs/button' ] } ) ), [ undefined, undefined ], 'a single child: the sole-child pass is the one that judges it' );
	assert.deepEqual( none( surface( { kids: [ 'sgs/button', 'sgs/button', 'sgs/button' ] } ) ), [ undefined, undefined ], 'three children in two tracks' );
	assert.deepEqual( none( surface( { hostAttrs: { flexDirection: { desktop: 'column' } } } ) ), [ { desktop: 'column' }, undefined ], 'a direction the skeleton decided is never written over' );
	assert.deepEqual( none( surface( { kids: [ 'sgs/tab', 'sgs/tab' ] } ) ), [ undefined, undefined ], 'children whose block has no filling sizing' );
} );

test( 'MUST FAIL: the direction written fits the host block\'s own attribute: a container takes one plain string for every device, a multi-button a per-device object', () => {
	const type = ( block ) => db.prepare( "SELECT attr_type FROM block_attributes WHERE block_slug = ? AND attr_name = 'flexDirection'" ).get( block ).attr_type;
	assert.equal( type( 'sgs/container' ), 'string', 'the container block holds one direction' );
	assert.equal( type( 'sgs/multi-button' ), 'object', 'the multi-button holds a direction per device' );
	const onContainer = surface( { host: 'sgs/container' } );
	run( onContainer, rows.map( ( r ) => ( { ...r, block: 'sgs/container' } ) ) );
	assert.equal( onContainer.flat[ 0 ].attributes.flexDirection, 'row', 'a string, as the container accepts: an object is rejected by the build' );
	const onMulti = surface();
	run( onMulti );
	assert.deepEqual( onMulti.flat[ 0 ].attributes.flexDirection, ROW );
	const held = surface( { host: 'sgs/container', hostAttrs: { flexDirection: 'column' } } );
	run( held, rows.map( ( r ) => ( { ...r, block: 'sgs/container' } ) ) );
	assert.equal( held.flat[ 0 ].attributes.flexDirection, 'column', 'a plain direction the skeleton decided is never written over' );
} );

test( 'MUST FAIL: tracks of unequal size are not reproduced as equal shares (a 60/220 split, a logo, nav and actions row of `auto 1fr auto`)', () => {
	const none = ( s ) => {
		run( s );
		return [ s.flat[ 0 ].attributes.flexDirection, s.flat[ 1 ].attributes.sgsChildSizing ];
	};
	const split = { 375: [ 60, 220 ], 768: [ 60, 220 ], 1440: [ 60, 220 ] };
	assert.deepEqual( none( surface( { cells: split } ) ), [ undefined, undefined ], 'each button fills its own cell, but the cells are not equal' );
	const three = { 375: [ 80, 180, 80 ], 768: [ 80, 180, 80 ], 1440: [ 80, 180, 80 ] };
	assert.deepEqual( none( surface( { cells: three, kids: [ 'sgs/button', 'sgs/button', 'sgs/button' ] } ) ), [ undefined, undefined ], 'auto 1fr auto' );
	const even = { 375: [ 100, 101 ], 768: [ 100, 101 ], 1440: [ 100, 101 ] };
	assert.equal( 'row', ( () => { const s = surface( { cells: even } ); run( s, rows ); return s.flat[ 0 ].attributes.flexDirection?.desktop; } )(), 'a pixel of rounding is still equal' );
} );
