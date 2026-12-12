// A child's inner layout stays on the child; only its own box moves to the block around it (lib/fill-host-holds.mjs::soleChild).
// The sole child's `grid-template-columns` (and display, gaps, flex-*, justify-*, align-*) were handed to the host's setting that
// paints the same box, so the Indus home timeline's 4/2/1 columns were written as gridTemplateColumns on the plain container
// wrapped round it, where the setting changes nothing (the container has one child), and the timeline's own list stayed 4 across at
// 768 (IN-076); Mama's drawer button group's columns went to its wrapper the same way (MM-018). Only the properties that paint the
// child's own box (background, border, shadow, padding, aspect ratio) move. Stubbed resolver, as tests/fill-host-holds.test.mjs.
// The real inputs are the latest Fill runs' host-sole-child writes: Indus home cr-ref-home-74 (timeline in its container), Indus
// brands cr-ref-brands-17 (a media block's aspect ratio, 55 such writes), Mama's drawer-menu cr-ref-drawer-menu-16 (multi-button).
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostHoldsWrites, INNER_LAYOUT } from '../lib/fill-host-holds.mjs';
import { SETTLED, passSettled } from '../lib/fill-report.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const calFor = () => ( { elements: { '': {} }, pathClasses: {}, settings: {} } );
// The host paints none of it: every property at its initial value.
const HOST = { 'background-color': 'rgba(0, 0, 0, 0)', 'grid-template-columns': 'none', display: 'block', 'row-gap': 'normal', 'column-gap': 'normal', 'justify-content': 'normal', 'align-items': 'normal', 'aspect-ratio': 'auto' };
function surface( childStyles, { hostStyles = HOST, child = 'sgs/timeline' } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: 't0', slot: '' } ] }, { index: 1, name: child, parent: 0, targets: [ { id: 't1', slot: '' } ] } ];
	const flat = nodes.map( ( n ) => ( { ref: `n${ n.index }`, attributes: {} } ) );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t0: { styles: hostStyles, rect: { w: 600, h: 400 } }, t1: { styles: childStyles( w ), rect: { w: 600, h: 400 } } } ] ) );
	return { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { t0: {}, t1: {} } ] ) ) } };
}
const row = ( property, value, block = 'sgs/timeline' ) => ( { node: 'n1', block, slot: '', property, value, reason: `no-setting: ${ block } has no setting for ${ property }`, widths: WIDTHS } );
const run = ( s, unmapped ) => {
	const calls = [];
	const resolver = ( ctx ) => {
		calls.push( ctx.prop );
		return { status: 'written', writes: [ { attr: ctx.prop, value: ctx.draft[ 1440 ] } ] };
	};
	return { out: hostHoldsWrites( { ...s, db: null, unmapped, calFor, resolver } ), calls };
};

// The timeline's columns by width: 1, 2 and 4 equal tracks (Indus home, as read at 375, 768 and 1440).
const TIMELINE = { 375: '335px', 768: '342px 342px', 1440: '157.719px 157.719px 157.719px 157.719px' };
const LAYOUT = { display: 'grid', 'grid-template-columns': TIMELINE, 'grid-auto-flow': 'row', 'row-gap': '24px', 'column-gap': '24px', gap: '24px', 'justify-content': 'center', 'align-items': 'center', 'align-self': 'center', 'justify-self': 'center', 'flex-direction': 'column', 'flex-wrap': 'wrap', 'flex-grow': '1', order: '2', 'place-items': 'center' };
const at = ( v, w ) => ( 'object' === typeof v ? v[ w ] : v );

test( 'MUST FAIL: no inner layout property of a sole child (grid tracks, display, gaps, flex, alignment, order) is handed to the host', () => {
	const props = Object.keys( LAYOUT );
	const s = surface( ( w ) => Object.fromEntries( props.map( ( p ) => [ p, at( LAYOUT[ p ], w ) ] ) ), { hostStyles: { ...HOST, 'grid-auto-flow': 'row', gap: 'normal', 'justify-self': 'auto', 'align-self': 'auto', 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'flex-grow': '0', order: '0', 'place-items': 'normal' } } );
	const { out, calls } = run( s, props.map( ( p ) => row( p, at( LAYOUT[ p ], 1440 ) ) ) );
	assert.deepEqual( calls, [], `the host was asked for ${ calls.join( ', ' ) }` );
	assert.equal( out.unmapped.length, props.length, 'every layout row stays a no-setting row' );
	assert.deepEqual( out.answered, [] );
	assert.deepEqual( s.flat[ 0 ].attributes, {}, 'nothing is written on the host' );
} );

test( 'the layout property family is the inner layout and nothing of the box: a box property never matches it', () => {
	for ( const p of Object.keys( LAYOUT ) ) {
		assert.ok( INNER_LAYOUT.test( p ), `${ p } is inner layout` );
	}
	for ( const p of [ 'background-color', 'background-image', 'aspect-ratio', 'padding-top', 'border-top-width', 'box-shadow', 'width', 'height', 'min-height', 'margin-top', 'color', 'opacity' ] ) {
		assert.equal( INNER_LAYOUT.test( p ), false, `${ p } is no inner layout` );
	}
} );

test( 'real input, Indus home: the timeline\'s 1 / 2 / 4 columns stay a row of the timeline, while its background still moves to the container', () => {
	const s = surface( ( w ) => ( { 'grid-template-columns': TIMELINE[ w ], 'background-color': 'rgb(240, 240, 240)', display: 'grid' } ) );
	const { out, calls } = run( s, [ row( 'grid-template-columns', '335px' ), row( 'background-color', 'rgb(240, 240, 240)' ), row( 'display', 'grid' ) ] );
	assert.deepEqual( calls, [ 'background-color' ] );
	assert.deepEqual( out.unmapped.map( ( u ) => u.property ).sort(), [ 'display', 'grid-template-columns' ] );
	assert.equal( out.answered.length, 1 );
} );

test( 'real input, Mama\'s drawer: a multi-button row\'s two equal columns stay on the buttons\' block, not on the wrapper', () => {
	const cols = { 375: '150px 150px', 768: '150px 150px', 1440: '150px 150px' };
	const s = surface( ( w ) => ( { 'grid-template-columns': cols[ w ], display: 'grid', 'column-gap': '10px' } ), { child: 'sgs/multi-button' } );
	const { out, calls } = run( s, [ row( 'grid-template-columns', '150px 150px', 'sgs/multi-button' ), row( 'column-gap', '10px', 'sgs/multi-button' ) ] );
	assert.deepEqual( calls, [] );
	assert.equal( out.unmapped.length, 2 );
} );

test( 'real input, Indus brands: an image box\'s aspect ratio is its own box and still moves to the wrapper (55 such writes)', () => {
	const s = surface( () => ( { 'aspect-ratio': '3 / 2' } ), { child: 'sgs/media' } );
	const { out, calls } = run( s, [ row( 'aspect-ratio', '3 / 2', 'sgs/media' ) ] );
	assert.deepEqual( calls, [ 'aspect-ratio' ] );
	assert.equal( out.unmapped.length, 0 );
	assert.equal( s.flat[ 0 ].attributes[ 'aspect-ratio' ], '3 / 2' );
} );

test( 'control: the child\'s own box (background, border-free padding) still moves with a layout row beside it', () => {
	const s = surface( () => ( { 'background-color': 'rgb(240, 240, 240)', 'padding-top': '16px', 'padding-right': '16px', 'padding-bottom': '16px', 'padding-left': '16px', display: 'flex', 'row-gap': '8px' } ), { hostStyles: { ...HOST, 'padding-top': '0px' } } );
	const { out, calls } = run( s, [ row( 'background-color', 'rgb(240, 240, 240)' ), row( 'padding-top', '16px' ), row( 'display', 'flex' ), row( 'row-gap', '8px' ) ] );
	assert.deepEqual( calls.sort(), [ 'background-color', 'padding-top' ] );
	assert.deepEqual( out.unmapped.map( ( u ) => u.property ).sort(), [ 'display', 'row-gap' ] );
} );

test( 'the report names the pass: host-holds and panel-gap are settled reasons whose rows name their file', () => {
	assert.ok( SETTLED.includes( 'host-holds' ) && SETTLED.includes( 'panel-gap' ) );
	const answered = [ { node: 'n1', block: 'sgs/container', slot: '', property: 'aspect-ratio', value: '3 / 2', widths: WIDTHS } ];
	const [ held ] = passSettled( [ { node: 'n1', slot: '', property: 'aspect-ratio', value: '3 / 2', reason: 'no-setting' } ], [], 'host-holds', answered );
	assert.match( held.detail, /lib\/fill-host-holds\.mjs/ );
	assert.doesNotMatch( held.detail, /undefined/ );
	const [ gap ] = passSettled( [], [], 'panel-gap', answered );
	assert.match( gap.detail, /lib\/fill-panel-gap\.mjs/ );
} );
