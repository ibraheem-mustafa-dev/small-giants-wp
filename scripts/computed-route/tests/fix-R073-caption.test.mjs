// Fix card R073, half 2: the caption's placement is the block's own (lib/fill-residual-css.mjs::layerPlaced).
// Eye Care home's "Start with a shape" tiles hold a caption span `position: relative; margin-top: auto; width: 100%` at the foot of a
// flex-column button (probed live on the draft, 1440: margin-top auto computes to 163.562px). sgs/card-grid draws that caption as
// `.sgs-card-grid__overlay`, a layer over the image wrap (position absolute, inset 0, justify-content flex-end: record elements
// ".sgs-card-grid__item:nth-of-type(n) > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay"). Fill copied the draft's `position:
// relative` (the layer back into the flow) and the used pixels of the auto margin (107px / 166px / 163px, the free space of the
// draft's box at each read width) as scoped Custom CSS, so the overlay sat below the picture frame and the titles clipped out of sight.
// Inputs: Eye Care's checked-in sgs/card-grid record (tests/fixtures/records/eye-care-ward-end) and the draft's declared values
// (reads.declared: margin-top auto). Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { world, row, runResidual, css, calOf, db, snapshot } from './fixtures/fix-pipeline-world.mjs';
import { layerPlaced, residualCssWrites } from '../lib/fill-residual-css.mjs';

const CLIENT = 'eye-care-ward-end';
const BLOCK = 'sgs/card-grid';
const OVERLAY = '.sgs-card-grid__item:nth-of-type(1) > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay';
const TITLE = `${ OVERLAY } > .sgs-card-grid__title`;
const W = [ 375, 768, 1440 ];

// The overlay's draft element: declared `margin-top: auto` and `position: relative` at every width (the caption span).
function captionWorld( slot, declared = { 'margin-top': 'auto', position: 'relative' } ) {
	const w = world( { block: BLOCK, slots: [ slot ] } );
	w.reads.declared = Object.fromEntries( W.map( ( x ) => [ x, Object.fromEntries( w.nodes[ 0 ].targets.map( ( t ) => [ t.id, t.slot === slot ? declared : {} ] ) ) ] ) );
	return w;
}
// A copy-free pair of parts for the controls (a slot with an :nth-of-type step is one copy of a repeated part, which the writer refuses by
// itself): the record's overlay and title measurements under bare class slots.
const LAYER = '.sgs-card-grid__overlay';
const FLOW = '.sgs-card-grid__title';
const bare = () => {
	const cal = structuredClone( calOf( BLOCK, CLIENT ) );
	cal.elements[ LAYER ] = cal.elements[ OVERLAY ];
	cal.elements[ FLOW ] = cal.elements[ TITLE ];
	return cal;
};
const run = ( slot, rows, declared, { plain = false } = {} ) => {
	const w = captionWorld( slot, declared );
	const out = plain
		? residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows( w ), calFor: () => bare(), snapshot, scope: 'fix', date: '2026-12-13' } )
		: runResidual( w, rows( w ), { client: CLIENT } );
	return { w, out, text: css( w ) ?? '' };
};

test( 'harness: the record paints the overlay as an absolute layer and the title in flow', () => {
	const cal = calOf( BLOCK, CLIENT );
	assert.equal( cal.elements[ OVERLAY ][ 1440 ].position, 'absolute' );
	assert.notEqual( cal.elements[ TITLE ][ 1440 ].position, 'absolute' );
} );

test( 'MUST FAIL: the caption\'s position: relative and the used pixels of its auto margin are not written onto the overlay layer', () => {
	const { out, text } = run( OVERLAY, ( w ) => [ row( w, OVERLAY, 'position', 'relative' ), row( w, OVERLAY, 'margin-top', '163.562px' ) ] );
	assert.doesNotMatch( text, /position\s*:/, text );
	assert.doesNotMatch( text, /margin-top\s*:/, text );
	assert.deepEqual( out.refused.map( ( r ) => r.property ).sort(), [ 'margin-top', 'position' ] );
	assert.ok( out.refused.every( ( r ) => /overlay|layer|absolute/.test( r.reason ) ), JSON.stringify( out.refused ) );
} );

test( 'the same refusal on the layer under a bare class slot (a loop copy written once on every copy)', () => {
	const { out, text } = run( LAYER, ( w ) => [ row( w, LAYER, 'position', 'relative' ), row( w, LAYER, 'margin-top', '163.562px' ) ], undefined, { plain: true } );
	assert.equal( text, '', text );
	assert.deepEqual( out.refused.map( ( r ) => r.property ).sort(), [ 'margin-top', 'position' ] );
} );

test( 'the refusal is a note naming the block\'s own placement, for each property', () => {
	const { out } = run( OVERLAY, ( w ) => [ row( w, OVERLAY, 'position', 'relative' ), row( w, OVERLAY, 'margin-top', '163.562px' ) ] );
	assert.ok( out.notes.some( ( n ) => /position relative.*absolute/.test( n ) ), JSON.stringify( out.notes ) );
	assert.ok( out.notes.some( ( n ) => /margin-top.*auto/.test( n ) ), JSON.stringify( out.notes ) );
} );

test( 'negative control: a margin-top the draft states as a length is still written on the layer (a real offset)', () => {
	const { text, out } = run( LAYER, ( w ) => [ row( w, LAYER, 'margin-top', '12px' ) ], { 'margin-top': '12px' }, { plain: true } );
	assert.match( text, /margin-top: 12px/, JSON.stringify( out.refused ) );
} );

test( 'negative control: the same two rows on a part the block draws in flow (the title) are still written', () => {
	const { text, out } = run( FLOW, ( w ) => [ row( w, FLOW, 'margin-top', '9px' ), row( w, FLOW, 'position', 'relative' ) ], { 'margin-top': 'auto', position: 'relative' }, { plain: true } );
	assert.match( text, /margin-top: 9px/, JSON.stringify( out.refused ) );
	assert.match( text, /position: relative/, JSON.stringify( out.refused ) );
} );

test( 'negative control: a hover look row on the layer is not the resting placement (this rule judges resting rows only)', () => {
	const { out } = run( LAYER, ( w ) => [ row( w, LAYER, 'margin-top', '10px', 'hover' ) ], { 'margin-top': 'auto' }, { plain: true } );
	assert.ok( out.refused.every( ( r ) => ! /free space|layer/.test( r.reason ) ), JSON.stringify( out.refused ) );
} );

test( 'negative control: an absolute or fixed position the draft states on the layer is not this rule\'s (refused by the placement rule, not as a copied relative)', () => {
	const { out } = run( OVERLAY, ( w ) => [ row( w, OVERLAY, 'position', 'absolute' ) ] );
	assert.ok( out.refused.every( ( r ) => ! /would put it back/.test( r.reason ) ), JSON.stringify( out.refused ) );
} );

test( 'layerPlaced: a layer at every measured width; each stated width must be the in-flow position or a declared auto', () => {
	const cal = calOf( BLOCK, CLIENT );
	const ask = ( o ) => layerPlaced( { cal, slot: OVERLAY, prop: 'position', values: { 1440: 'relative' }, declared: () => ( {} ), ...o } );
	assert.ok( ask( {} ), 'relative over an absolute paint' );
	assert.ok( ask( { values: { 375: 'static', 768: 'relative', 1440: 'relative' } } ) );
	assert.equal( ask( { values: { 1440: 'sticky' } } ), null, 'a sticky position is another placement' );
	assert.equal( ask( { values: { 375: 'relative', 1440: 'fixed' } } ), null, 'one width states a layer position' );
	assert.equal( ask( { values: {} } ), null );
	const rooted = structuredClone( cal );
	W.forEach( ( w ) => ( rooted.elements[ '' ][ w ].position = 'absolute' ) );
	assert.equal( ask( { slot: '', cal: rooted } ), null, 'a block root is not a part: placementHost judges it' );
	const oneWidth = structuredClone( cal );
	oneWidth.elements[ OVERLAY ][ 375 ].position = 'relative';
	assert.equal( ask( { cal: oneWidth } ), null, 'a part that is a layer at some widths only' );
	assert.equal( ask( { slot: TITLE } ), null, 'a part drawn in flow' );
	assert.equal( ask( { slot: '.sgs-card-grid__nothing' } ), null, 'a part the record does not hold' );
	const margin = ( o ) => ask( { prop: 'margin-top', values: { 375: '107px', 768: '166px', 1440: '163px' }, declared: ( w ) => ( { 'margin-top': 'auto' } ), ...o } );
	assert.ok( margin( {} ), 'an auto margin at every stated width' );
	assert.equal( margin( { declared: ( w ) => ( 1440 === w ? { 'margin-top': 'auto' } : {} ) } ), null, 'auto declared at one width only' );
	assert.equal( margin( { declared: () => ( { 'margin-top': '12px' } ) } ), null, 'a declared length is the draft\'s own value' );
	assert.equal( margin( { declared: () => undefined } ), null, 'declared values not read' );
	assert.equal( margin( { prop: 'padding-top', declared: () => ( { 'padding-top': 'auto' } ) } ), null, 'a margin or a position only' );
	assert.equal( ask( { prop: 'margin-top', values: { 1440: 'relative' } } ), null, 'a relative position is a position only' );
	assert.equal( margin( { prop: 'margin-top', slot: TITLE } ), null, 'a part drawn in flow keeps the draft\'s margin' );
} );

test( 'MUST FAIL: the start edge of a column pushed to the foot is not written onto the layer, which would lift the caption to the top', () => {
	const foot = { 'margin-top': 'auto', 'flex-direction': 'column' };
	const { text } = run( LAYER, ( w ) => [ row( w, LAYER, 'justify-content', 'flex-start' ) ], foot, { plain: true } );
	assert.doesNotMatch( text, /justify-content/, text );
	const cal = calOf( BLOCK, CLIENT );
	const ask = ( declared, value = 'flex-start' ) => layerPlaced( { cal, slot: OVERLAY, prop: 'justify-content', values: { 1440: value }, declared: () => declared } );
	assert.ok( ask( foot ) );
	assert.ok( ask( foot, 'normal' ) );
	assert.equal( ask( foot, 'center' ), null, 'a centred column states where its items go' );
	assert.equal( ask( { ...foot, height: '100%' } ), null, 'a column with a height of its own has free space to place in' );
	assert.equal( ask( { ...foot, 'flex-direction': 'row' } ), null, 'a row places across, where the box is full width' );
	assert.equal( ask( { 'flex-direction': 'column' } ), null, 'a column left in the flow is not pushed to the foot' );
} );
