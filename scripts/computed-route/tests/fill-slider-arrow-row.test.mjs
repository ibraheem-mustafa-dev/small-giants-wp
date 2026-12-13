// A slider whose draft draws its arrows in the header row above the track (lib/fill-slider-arrow-row.mjs): Mama's product reviews draw two 52px arrows
// in the row beside the section's title, 38px above the track. The block's default draws them beside the track; arrowPlacement header and arrowHeaderGap put them
// where the draft does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sliderArrowRowWrites, rowAt } from '../lib/fill-slider-arrow-row.mjs';

const R = ( x, y, w, h ) => ( { rect: { x, y, w, h } } );
const NAME = 'sgs/testimonial-slider';
const DEFAULTS = { arrowPlacement: 'beside', arrowHeaderGap: '' };
function run( { widths, set = {}, name = NAME, declared = [ 'arrowPlacement', 'arrowHeaderGap' ], gapDefault } = {} ) {
	const nodes = [ { index: 0, name, targets: [ { id: 'track', slot: '' }, { id: 'a1', slot: '.sgs-testimonial-slider__arrow:nth-of-type(1)' }, { id: 'a2', slot: '.sgs-testimonial-slider__arrow:nth-of-type(2)' } ] } ];
	const flat = [ { ref: 's', attributes: { ...set } } ];
	const reads = { widths };
	const out = sliderArrowRowWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, declares: ( b, a ) => NAME === b && declared.includes( a ), defaultOf: ( b, a ) => ( 'arrowHeaderGap' === a ? gapDefault ?? DEFAULTS[ a ] : DEFAULTS[ a ] ) } );
	return { out, attrs: flat[ 0 ].attributes };
}
// Track at y 400, x 100 to 1300; the arrows in the header row, their bottom at y 362 (38px above the track), at the track's end edge.
const header = { track: R( 100, 400, 1200, 500 ), a1: R( 1180, 310, 52, 52 ), a2: R( 1248, 310, 52, 52 ) };
const beside = { track: R( 100, 400, 1000, 500 ), a1: R( 1140, 600, 52, 52 ), a2: R( 1248, 600, 52, 52 ) };

test( 'MUST FAIL: arrows 38px above the track at its end edge write arrowPlacement header and a 38px gap', () => {
	const { out, attrs } = run( { widths: { 1440: header } } );
	assert.equal( attrs.arrowPlacement, 'header' );
	assert.equal( attrs.arrowHeaderGap, '38px' );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.how ] ), [ [ 'arrowPlacement', 'slider-arrow-row' ], [ 'arrowHeaderGap', 'slider-arrow-row' ] ] );
	assert.match( out.notes[ 0 ], /38px above the track at 1440/ );
} );

test( 'the gap is read from the lowest arrow bottom at the widest width, and the placement needs every drawn width to agree', () => {
	const stacked = { ...header, a2: R( 1248, 318, 52, 52 ) };
	assert.equal( run( { widths: { 1440: stacked } } ).attrs.arrowHeaderGap, '30px' );
	const at375 = { track: R( 0, 300, 375, 400 ), a1: R( 250, 230, 44, 44 ), a2: R( 300, 230, 44, 44 ) };
	assert.equal( run( { widths: { 1440: header, 375: at375 } } ).attrs.arrowPlacement, 'header' );
	const mixed = run( { widths: { 1440: header, 375: { track: R( 0, 300, 375, 400 ), a1: R( 250, 710, 44, 44 ), a2: R( 300, 710, 44, 44 ) } } } );
	assert.equal( mixed.attrs.arrowPlacement, undefined, 'arrows below the track at 375 keep one placement for every width: beside' );
	assert.match( mixed.out.notes[ 0 ], /header row at 1440 but not at 375/ );
} );

test( 'negative controls: arrows beside, inside or at the start edge, a set placement, a block without the setting, no arrows and a default gap write nothing or less', () => {
	assert.deepEqual( run( { widths: { 1440: beside } } ).out, { writes: [], notes: [] } );
	assert.equal( run( { widths: { 1440: { ...header, a1: R( 1180, 450, 52, 52 ), a2: R( 1248, 450, 52, 52 ) } } } ).attrs.arrowPlacement, undefined, 'arrows over the track are not in the header row' );
	assert.equal( run( { widths: { 1440: { ...header, a1: R( 100, 310, 52, 52 ), a2: R( 168, 310, 52, 52 ) } } } ).attrs.arrowPlacement, undefined, 'arrows at the start edge: the block puts the row at the end edge' );
	assert.equal( run( { widths: { 1440: header }, set: { arrowPlacement: 'beside' } } ).attrs.arrowHeaderGap, undefined );
	assert.deepEqual( run( { widths: { 1440: header }, declared: [] } ).out, { writes: [], notes: [] } );
	assert.deepEqual( run( { widths: { 1440: { track: header.track } } } ).out, { writes: [], notes: [] }, 'arrows not read' );
	assert.equal( run( { widths: { 1440: header }, set: { arrows: false } } ).attrs.arrowPlacement, undefined );
	const sixteen = run( { widths: { 1440: { ...header, a1: R( 1180, 332, 52, 52 ), a2: R( 1248, 332, 52, 52 ) } }, gapDefault: '16px' } );
	assert.equal( sixteen.attrs.arrowPlacement, 'header' );
	assert.equal( sixteen.attrs.arrowHeaderGap, undefined, 'a gap the block already paints is not written' );
} );

test( 'rowAt: an arrow whose bottom edge touches the track top is in the header row with a zero gap, and a missing read says nothing', () => {
	assert.deepEqual( rowAt( { arrows: [ R( 1200, 348, 52, 52 ) ], track: header.track } ), { above: true, gap: 0 } );
	assert.equal( rowAt( { arrows: [ { missing: true } ], track: header.track } ), null );
} );
