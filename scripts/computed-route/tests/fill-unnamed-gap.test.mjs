// A node with no draft element takes the gap the draft draws between its children (lib/fill-unnamed-gap.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { unnamedGapWrites } from '../lib/fill-unnamed-gap.mjs';

const WIDTHS = [ 375, 768, 1440 ];

// A node holding two children. `ys` is the second child's top per width (the first spans 0 to 100), `block` the parent's
// block, `named` gives the parent a draft element, `styles` the children's styles.
function world( { block = 'sgs/site-footer-row', ys = { 375: 100, 768: 100, 1440: 100 }, named = false, styles = [ {}, {} ], attributes = {} } = {} ) {
	const flat = [ { name: block, attributes, ref: 'n0' }, { name: 'sgs/container', attributes: {}, ref: 'n1' }, { name: 'sgs/container', attributes: {}, ref: 'n2' } ];
	const nodes = flat.map( ( node, index ) => ( { index, name: node.name, children: index ? [] : [ 1, 2 ], targets: index || named ? [ { id: `${ index }:`, index, slot: '' } ] : [] } ) );
	const rect = ( y ) => ( { x: 0, y, w: 300, h: 100 } );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '1:': { rect: rect( 0 ), styles: styles[ 0 ] }, '2:': { rect: rect( ys[ w ] ), styles: styles[ 1 ] } } ] ) );
	return { nodes, flat, refOf: ( n ) => n.ref, reads: { widths } };
}
const written = ( w ) => unnamedGapWrites( w ).writes.map( ( r ) => [ r.node, r.attr, r.after, r.widths ] );

test( 'MUST FAIL: two sections the draft draws touching are not pushed apart by the block default', () => {
	const w = world();
	assert.deepEqual( written( w ), [ [ 'n0', 'gap', { desktop: '0px' }, WIDTHS ] ] );
	assert.deepEqual( w.flat[ 0 ].attributes.gap, { desktop: '0px' } );
} );

test( 'each width takes the space drawn there, less the margins the children hold', () => {
	assert.deepEqual( written( world( { ys: { 375: 116, 768: 124, 1440: 140 }, styles: [ { 'margin-bottom': '8px' }, { 'margin-top': '8px' } ] } ) ), [ [ 'n0', 'gap', { desktop: '24px', tablet: '8px', mobile: '0px' }, WIDTHS ] ] );
} );

test( 'the default space, side by side children, a node with a draft element, a gap already held and a block with no default gap get nothing', () => {
	assert.deepEqual( written( world( { ys: { 375: 132, 768: 148, 1440: 148 } } ) ), [] );
	assert.deepEqual( written( world( { ys: { 375: 0, 768: 0, 1440: 0 } } ) ), [] );
	assert.deepEqual( written( world( { named: true } ) ), [] );
	assert.deepEqual( written( world( { attributes: { gap: { desktop: '48px' } } } ) ), [] );
	assert.deepEqual( written( world( { block: 'sgs/container' } ) ), [] );
} );
