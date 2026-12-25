// A block that draws its content band only once a width or band padding is set (the default look holds no band element):
// the band is placed from the block's width rows (lib/setting-record.mjs::withUndrawnBand), read at the draft element that
// holds the block's items, for what the band's settings paint alone (lib/part-derive.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { withUndrawnBand } from '../lib/setting-record.mjs';
import { deriveSlotTargets, dropSharedReads } from '../lib/part-derive.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const BAND = '.sgs-container__inner';
const LOOK = { elements: { '': { 1440: { _tag: 'div' } } }, pathClasses: {} };

test( 'the band the default look does not draw is added at its class', () => {
	const look = withUndrawnBand( LOOK, new Set( [ 'sgs-container__inner' ] ) );
	assert.deepEqual( look.pathClasses[ BAND ], [ 'sgs-container__inner' ] );
	assert.ok( look.elements[ BAND ] );
} );

test( 'control: a block with no band, or a look that draws its band, is left alone', () => {
	assert.equal( withUndrawnBand( LOOK, new Set() ), null );
	assert.equal( withUndrawnBand( { elements: { [ BAND ]: {} }, pathClasses: { [ BAND ]: [ 'sgs-container__inner' ] } }, new Set( [ 'sgs-container__inner' ] ) ), null );
} );

const row = ( key, parentKey ) => ( { key, parentKey, tag: 'div', words: '', visible: { 1440: true }, box: { 1440: { w: 100, h: 20 } } } );
const CAL = {
	block: 'sgs/trust-bar', elements: { '': { 1440: { _tag: 'div' } }, [ BAND ]: { 1440: { _tag: 'div' } } }, undrawnBand: BAND,
	settings: { contentWidth: { slot: BAND, property: 'max-width' }, padding: { slot: BAND, property: 'padding-top' } },
};
const derive = ( cal ) => {
	const node = { index: 0, name: 'sgs/trust-bar', node: { attributes: {}, draftItemHolder: { tpl: 'Root/2#0' } }, children: [], targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/1#0' }, scoped: false } ] };
	deriveSlotTargets( { nodes: [ node ], calFor: () => cal, m: inventoryModel( { elements: [ row( 'Root/1#0', null ), row( 'Root/2#0', 'Root/1#0' ) ] } ) } );
	return node;
};

test( 'the element holding the items is read as the band, keeping only what the band settings paint', () => {
	const node = derive( CAL );
	const band = node.targets.find( ( t ) => BAND === t.slot );
	assert.equal( band.derived, 'band' );
	assert.ok( band.only.includes( 'max-width' ) && band.only.includes( 'padding-top' ) );
	const reads = { widths: { 1440: { [ band.id ]: { styles: { 'max-width': '1240px', 'margin-left': '100px', 'background-color': 'rgba(0, 0, 0, 0)' } } } } };
	dropSharedReads( reads, [ node ] );
	assert.deepEqual( reads.widths[ 1440 ][ band.id ].styles, { 'max-width': '1240px' } );
} );

test( 'control: a record naming no undrawn band derives none', () => {
	const { undrawnBand, ...none } = CAL;
	assert.equal( derive( none ).targets.length, 1 );
} );
