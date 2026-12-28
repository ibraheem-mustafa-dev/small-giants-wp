// The content band of a grid or flex box its parent stretches takes the box's height (lib/fill-band-stretch.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bandStretchWrites } from '../lib/fill-band-stretch.mjs';

const WIDTHS = [ 375, 768, 1440 ];

// A parent holding two containers. `held` is the parent's styles, `own` the first box's, `tops` the second box's top per
// width (the first is at 0), `block` the first box's block.
function world( { block = 'sgs/container', held = { display: 'grid' }, own = { display: 'grid' }, tops = { 375: 0, 768: 0, 1440: 0 }, placed = null } = {} ) {
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'n0' }, { name: block, attributes: {}, ref: 'n1' }, { name: 'sgs/container', attributes: {}, ref: 'n2' } ];
	const nodes = flat.map( ( node, index ) => ( { index, name: node.name, parent: index ? 0 : null, node, children: index ? [] : [ 1, 2 ], targets: [ { id: `${ index }:`, index, slot: '', finder: `f${ index }` } ] } ) );
	const rect = ( y ) => ( { x: 0, y, w: 300, h: 400 } );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { rect: rect( 0 ), styles: held }, '1:': { rect: rect( 0 ), styles: own }, '2:': { rect: rect( tops[ w ] ), ...( placed ? { layoutRect: rect( placed[ w ] ) } : {} ), styles: {} } } ] ) );
	return { nodes, flat, refOf: ( n ) => n.ref, reads: { widths } };
}
const written = ( w ) => bandStretchWrites( w ).writes.filter( ( r ) => 'n1' === r.node ).map( ( r ) => [ r.attr, r.after, r.widths ] );

test( 'MUST FAIL: a grid box stretched beside a neighbour hands the height to its content band', () => {
	const w = world();
	assert.deepEqual( written( w ), [ [ 'bandFillsBox', true, WIDTHS ] ] );
	assert.equal( w.flat[ 1 ].attributes.bandFillsBox, true );
} );

test( 'a flex box that grows in a column takes its height with no neighbour in the row', () => {
	const w = world( { held: { display: 'flex', 'flex-direction': 'column' }, own: { display: 'flex', 'flex-grow': '1' }, tops: { 375: 400, 768: 400, 1440: 400 } } );
	assert.deepEqual( written( w ), [ [ 'bandFillsBox', true, WIDTHS ] ] );
} );

test( 'only the widths where a neighbour shares the row are named', () => {
	assert.deepEqual( written( world( { tops: { 375: 400, 768: 0, 1440: 0 } } ) ), [ [ 'bandFillsBox', true, [ 768, 1440 ] ] ] );
} );

test( 'a parent that does not stretch, a plain block box, a stacked box and a block without the setting get nothing', () => {
	assert.deepEqual( written( world( { held: { display: 'grid', 'align-items': 'start' } } ) ), [] );
	assert.deepEqual( written( world( { own: { display: 'block' } } ) ), [] );
	assert.deepEqual( written( world( { tops: { 375: 400, 768: 400, 1440: 400 } } ) ), [] );
	assert.deepEqual( written( world( { block: 'sgs/heading' } ) ), [] );
} );

// A tilt or an entrance moves what is drawn, never where layout places the box, and the row is judged by the place.
test( 'a neighbour drawn lower by a tilt still shares the row it is laid out in', () => {
	assert.deepEqual( written( world( { tops: { 375: 7, 768: 7, 1440: 7 }, placed: { 375: 0, 768: 0, 1440: 0 } } ) ), [ [ 'bandFillsBox', true, WIDTHS ] ] );
} );

test( 'a box laid out on the next row is stacked, whatever a shift paints beside this one', () => {
	assert.deepEqual( written( world( { placed: { 375: 400, 768: 400, 1440: 400 } } ) ), [] );
} );
