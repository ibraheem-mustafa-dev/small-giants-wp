// An inherited look read on a child block's root (a child tiles field's heading font) is never handed up to the host form; lib/fill-host-holds.mjs::childRoot (through hostHoldsWrites) writes an inherited font look read on a child tiles field's
// root (font-family heading, font-weight 700, line-height) onto the host form's setting that paints the part holding that child,
// so the whole form takes the tile label's bold heading font (Indus contact form, IN-146, IN-151). An inherited property is never
// the child's own to hand up: the row stays a no-setting row and the tiles field's own part settings hold it. Stubbed resolver (as
// tests/fill-host-holds.test.mjs); the host look renders the tiles field at a part of the form.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostHoldsWrites } from '../lib/fill-host-holds.mjs';

const W = 1440;
const TILES = '.sgs-form__fields > .sgs-form-field-tiles';
const formLook = { elements: { '': {}, '.sgs-form__fields': {}, [ TILES ]: {} }, pathClasses: { '': [ 'sgs-form', 'wp-block-sgs-form' ], [ TILES ]: [ 'sgs-form-field-tiles', 'wp-block-sgs-form-field-tiles' ] }, settings: {} };
const calFor = ( b ) => ( 'sgs/form' === b ? formLook : { elements: { '': {} }, pathClasses: {}, settings: {} } );
function surface( styles ) {
	const nodes = [ { index: 0, name: 'sgs/form', parent: null, targets: [ { id: 't0', slot: '' } ] }, { index: 1, name: 'sgs/form-field-tiles', parent: 0, targets: [ { id: 't1', slot: '' } ] } ];
	const flat = nodes.map( ( n ) => ( { ref: `n${ n.index }`, attributes: {} } ) );
	const widths = { [ W ]: { t0: { styles: {}, rect: { w: 600, h: 800 } }, t1: { styles, rect: { w: 600, h: 100 } } } };
	return { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, declared: { [ W ]: { t0: {}, t1: {} } } } };
}
const row = ( property, value ) => ( { node: 'n1', block: 'sgs/form-field-tiles', slot: '', property, value, reason: `no-setting: sgs/form-field-tiles has no setting for ${ property }`, widths: [ W ] } );
const run = ( s, unmapped ) => {
	const calls = [];
	const resolver = ( ctx ) => {
		calls.push( { slot: ctx.slots[ 0 ], prop: ctx.prop } );
		return { status: 'written', writes: [ { attr: `${ ctx.slots[ 0 ] || 'root' }|${ ctx.prop }`, value: ctx.draft[ W ] } ] };
	};
	const out = hostHoldsWrites( { ...s, db: null, unmapped, calFor, resolver } );
	return { out, calls };
};
// The values below are the Indus enquiry form's tiles field root (build record qa/fill/form-enquiry fill-report: font-family heading
// Montserrat, font-weight 700, line-height 20px, padding-top 24px).
const INDUS = { 'font-family': 'Montserrat, sans-serif', 'font-weight': '700', 'line-height': '20px', 'padding-top': '24px' };
const rowsOf = ( out ) => out.unmapped.map( ( r ) => [ r.property, r.value ] );

test( 'the Indus enquiry form: the tiles field heading font stays on the tiles field (no write on the form, the three rows stay no-setting)', () => {
	const s = surface( INDUS );
	const { out, calls } = run( s, [ row( 'font-family', 'Montserrat, sans-serif' ), row( 'font-weight', '700' ), row( 'line-height', '20px' ) ] );
	assert.deepEqual( calls, [], 'no inherited property is handed to the form' );
	assert.deepEqual( out.writes, [] );
	assert.deepEqual( rowsOf( out ), [ [ 'font-family', 'Montserrat, sans-serif' ], [ 'font-weight', '700' ], [ 'line-height', '20px' ] ], 'each row keeps the draft value for the tiles field' );
	assert.deepEqual( out.answered, [] );
} );

test( 'every inherited property is refused, not only the font look (colour, size, spacing, alignment, style)', () => {
	const props = { color: 'rgb(94, 104, 115)', 'font-size': '14px', 'letter-spacing': '0.5px', 'text-align': 'center', 'font-style': 'italic', 'text-transform': 'uppercase' };
	const s = surface( props );
	const { out, calls } = run( s, Object.entries( props ).map( ( [ p, v ] ) => row( p, v ) ) );
	assert.deepEqual( calls, [] );
	assert.deepEqual( rowsOf( out ), Object.entries( props ) );
} );

test( 'an inherited row is refused while a non-inherited row of the same child still goes to the host part that paints it', () => {
	const s = surface( INDUS );
	const { out, calls } = run( s, [ row( 'font-weight', '700' ), row( 'padding-top', '24px' ), row( 'line-height', '20px' ) ] );
	assert.deepEqual( calls, [ { slot: TILES, prop: 'padding-top' } ] );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.after ] ), [ [ `${ TILES }|padding-top`, '24px' ] ] );
	assert.deepEqual( rowsOf( out ), [ [ 'font-weight', '700' ], [ 'line-height', '20px' ] ] );
} );

test( 'negative control: non-inherited looks (padding, a plain background, a declared size) are still written on the host part', () => {
	const styles = { 'padding-top': '24px', 'background-color': 'rgb(1, 2, 3)', width: '600px' };
	const s = surface( styles );
	s.reads.declared[ W ].t1 = { width: '600px' };
	const { calls } = run( s, [ row( 'padding-top', '24px' ), row( 'background-color', 'rgb(1, 2, 3)' ), row( 'width', '600px' ) ] );
	assert.deepEqual( calls.map( ( c ) => c.prop ).sort(), [ 'background-color', 'padding-top', 'width' ] );
	assert.ok( calls.every( ( c ) => TILES === c.slot ) );
} );
