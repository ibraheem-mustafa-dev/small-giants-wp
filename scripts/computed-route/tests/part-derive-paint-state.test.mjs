// A part the block's default look draws but the way this node draws it leaves out is no target (lib/part-derive.mjs::deriveSlotTargets
// reads the look as the node draws it, lib/paint-state.mjs::calibrationForNode): a text tile grid with no variant draws the card style,
// which has no overlay caption holding a glyph, so no glyph target is derived for it (Eye Care's brands panel, 2026-12-20).
import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveSlotTargets } from '../lib/part-derive.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const ITEM = '.sgs-card-grid__item:nth-of-type(1)';
const GLYPH = `${ ITEM } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay > .sgs-card-grid__glyph`;
const BODY_TITLE = `${ ITEM } > .sgs-card-grid__body > .sgs-card-grid__title`;
const at = ( slot ) => ( { slot, slots: [ slot ], reaches: [ slot ], property: 'width', state: null, forms: [], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } );
const w = ( v ) => ( { 375: v, 768: v, 1440: v } );
const cal = {
	block: 'sgs/card-grid',
	elements: { '': w( {} ), [ ITEM ]: w( {} ), [ GLYPH ]: w( { _tag: 'img' } ) },
	settings: { glyphSize: at( GLYPH ), titleColour: at( BODY_TITLE ) },
	discovered: {},
	paintStates: { card: { when: { lacks: [ 'variant' ] }, replaces: true, elements: { '': w( {} ), [ ITEM ]: w( {} ), [ BODY_TITLE ]: w( {} ) } } },
};
const nodesOf = ( attributes ) => skeletonNodes( [ { name: 'sgs/card-grid', draftRef: { tpl: 'Root/1#0' }, attributes, innerBlocks: [] } ] );
const derived = ( attributes ) => deriveSlotTargets( { nodes: nodesOf( attributes ), calFor: () => cal } ).derived.map( ( d ) => d.slot );

test( 'MUST FAIL: a node drawing the card style derives no glyph target, a node drawing the overlay style does', () => {
	assert.deepEqual( derived( {} ), [], 'no variant: the card style has no caption glyph' );
	assert.deepEqual( derived( { variant: 'overlay' } ), [ GLYPH ], 'the overlay style draws the glyph' );
} );
