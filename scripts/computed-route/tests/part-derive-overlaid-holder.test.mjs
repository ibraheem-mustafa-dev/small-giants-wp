// A holder whose other parts lie over one in-flow part (a card photo with a badge and a button over it), inside a block that
// holds more below it: the holder is read at that part's box, not at the block's own element (lib/part-derive.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveSlotTargets } from '../lib/part-derive.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const W = [ 375, 768, 1440 ];
const at = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const WRAP = '.sgs-card__media-wrap';
const CARD = {
	settings: { imageBackground: { slot: WRAP, property: 'background-color' } },
	elements: { '': at( { height: '400px', width: '300px' } ), [ WRAP ]: at( { height: '300px', width: '300px' } ), [ `${ WRAP } > a` ]: {}, [ `${ WRAP } > .sgs-card__badge` ]: {}, [ `${ WRAP } > .sgs-card__save` ]: {}, '.sgs-card__body': {} },
};
const inv = ( rows ) => inventoryModel( { elements: rows.map( ( [ key, parentKey, position = 'static' ] ) => ( { key, parentKey, tag: 'div', attrs: {}, position: at( position ), resolved: at( {} ) } ) ) } );
const target = ( slot, tpl ) => ( { id: `0:${ slot }`, index: 0, slot, finder: { tpl }, scoped: true, state: null } );
const run = ( rows ) => {
	const nodes = [ { index: 0, name: 'sgs/card', children: [], targets: [ target( '', 'Root/1#0' ), target( `${ WRAP } > a`, 'Root/2#0' ), target( `${ WRAP } > .sgs-card__badge`, 'Root/4#0' ), target( `${ WRAP } > .sgs-card__save`, 'Root/3#0' ) ] } ];
	deriveSlotTargets( { nodes, calFor: () => CARD, m: inv( rows ), isBlock: () => false } );
	return { holder: nodes[ 0 ].targets.find( ( t ) => WRAP === t.slot ), photo: nodes[ 0 ].targets.find( ( t ) => `${ WRAP } > a` === t.slot ), root: nodes[ 0 ].targets[ 0 ] };
};
const ROWS = [ [ 'Root/1#0', null, 'relative' ], [ 'Root/2#0', 'Root/1#0', 'relative' ], [ 'Root/3#0', 'Root/2#0', 'absolute' ], [ 'Root/4#0', 'Root/1#0', 'absolute' ], [ 'Root/5#0', 'Root/1#0' ] ];

test( 'MUST FAIL before: the holder reads the box its other parts lie over, and that part leaves those properties to it', () => {
	const { holder, photo, root } = run( ROWS );
	assert.deepEqual( holder.finder, { tpl: 'Root/2#0' } );
	assert.ok( holder.only.includes( 'background-color' ) );
	assert.equal( holder.sharedWith, `${ WRAP } > a` );
	assert.ok( photo.drop.includes( 'background-color' ) );
	assert.equal( root.drop, undefined );
} );

test( 'negative control: parts in a box that holds nothing else read the block\'s own element', () => {
	assert.deepEqual( run( ROWS.filter( ( r ) => 'Root/5#0' !== r[ 0 ] ) ).holder.finder, { tpl: 'Root/1#0' } );
} );

test( 'negative control: two parts in flow read the block\'s own element', () => {
	assert.deepEqual( run( ROWS.map( ( r ) => ( 'Root/4#0' === r[ 0 ] ? [ 'Root/4#0', 'Root/1#0' ] : r ) ) ).holder.finder, { tpl: 'Root/1#0' } );
} );
