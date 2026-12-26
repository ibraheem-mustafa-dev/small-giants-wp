// lib/fill-typed-glyph.mjs: a symbol printed as a typed character takes the draft element's letter size and spacing, never
// the size read off its box. Inventory shapes as the inventory stage writes them (resolved per width).
import test from 'node:test';
import assert from 'node:assert/strict';
import { typedGlyphWrites } from '../lib/fill-typed-glyph.mjs';

const type = ( size, spacing ) => Object.fromEntries( [ '375', '768', '1440' ].map( ( w ) => [ w, { 'font-size': size, ...( spacing ? { 'letter-spacing': spacing } : {} ) } ] ) );
const inventory = ( glyph, resolved ) => ( { elements: [
	{ key: 'Root/1#0', parentKey: null, words: '', resolved: type( '15px' ) },
	{ key: 'Root/2#0', parentKey: 'Root/1#0', words: 'All gifts', resolved: type( '15px' ) },
	{ key: 'Root/3#0', parentKey: 'Root/1#0', words: glyph, resolved },
] } );
const run = ( attributes, inv, writes = [] ) => {
	const node = { name: 'sgs/button', attributes };
	const out = typedGlyphWrites( { nodes: [ { index: 0, name: 'sgs/button', node: { draftRef: { tpl: 'Root/1#0' } } } ], flat: [ node ], refOf: () => 'n0', inventory: inv, writes } );
	return { node, writes: out.writes };
};

test( 'MUST FAIL: the size read off the arrow box is removed, and no letter size is written where the arrow has the button\'s own', () => {
	const { node, writes } = run( { iconCharacter: '→', iconSize: { desktop: 17 } }, inventory( '→', type( '15px' ) ), [ { index: 0, attr: 'iconSize' }, { index: 0, attr: 'iconGap' } ] );
	assert.equal( node.attributes.iconSize, undefined );
	assert.deepEqual( writes.map( ( w ) => w.attr ), [ 'iconGap' ] );
} );

test( 'MUST FAIL: an arrow with a letter size of its own takes it, per device only where it changes', () => {
	const own = { ...type( '18px' ), 375: { 'font-size': '16px' } };
	const { node } = run( { iconCharacter: '→' }, inventory( '→', own ) );
	assert.deepEqual( node.attributes.iconSize, { desktop: 18, mobile: 16 } );
} );

test( 'MUST FAIL: typed stars with their own letter spacing take it', () => {
	const { node } = run( { iconCharacter: '★★★★★' }, inventory( '★★★★★', type( '15px', '1px' ) ) );
	assert.deepEqual( node.attributes.iconLetterSpacing, { desktop: '1px' } );
	assert.equal( node.attributes.iconSize, undefined );
} );

test( 'control: a library icon keeps the size Fill wrote', () => {
	const { node, writes } = run( { icon: 'arrow-right', iconSize: { desktop: 17 } }, inventory( '→', type( '18px' ) ), [ { index: 0, attr: 'iconSize' } ] );
	assert.deepEqual( node.attributes.iconSize, { desktop: 17 } );
	assert.equal( writes.length, 1 );
} );
