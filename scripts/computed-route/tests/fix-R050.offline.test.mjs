// Card R050, offline half (the LIVE half is tests/fix-R050.test.mjs, which needs a rebuild of Mama's Help): a loop's copies read their parts
// through one representative copy, so every accordion item's draftSlots name item 2's header (Root/27#1). The walker paired each item's header
// with that one element (lib/origin-pairs.mjs::outsideSlotPairs), so items 3 to 12 owned nothing of their own on the draft side while the
// clone's own header was owned: the draft item root's text came from its eyebrow (12px, pink rgb(142, 52, 68)) and Solve wrote that onto the
// item root. Each copy's parts are now its own. The skeleton and inventory are Mama's Help run's (tests/fixtures/fix-R050/, copied from the
// saved run's build folder, the inventory cut to key and parent).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { skeletonPairs, outsideSlotPairs } from '../lib/origin-pairs.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R050', f ), 'utf8' ) );
const skeleton = read( 'help-accordion.skeleton.json' );
const inventory = read( 'help.inventory.min.json' );
const nodes = skeletonNodes( skeleton );
const refs = nodes.map( ( n ) => `cr-ref-x-${ n.index }` );
const items = nodes.filter( ( n ) => 'sgs/accordion-item' === n.name );

test( 'harness: the Help accordion has 12 items, each reading its header through item 2 (Root/27#1)', () => {
	assert.equal( items.length, 12 );
	assert.ok( items.every( ( n ) => 'Root/27#1' === n.node.draftSlots?.[ '.sgs-accordion-item__header' ]?.tpl ) );
} );

test( 'MUST FAIL: no accordion item\'s part is paired with another copy\'s element', () => {
	const { pairs } = skeletonPairs( nodes, refs, { inventory } );
	const wrong = pairs.filter( ( p ) => p.slot && p.draft?.tpl ).map( ( p ) => `${ p.ref } ${ p.slot } -> ${ p.draft.tpl }` );
	assert.deepEqual( wrong, [], 'every part pair of an item names the item\'s own copy' );
} );

test( 'MUST FAIL: every item\'s header, eyebrow and icon, read through the representative, are its own copy\'s and so no pair', () => {
	const parentOf = new Map( inventory.elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	for ( const it of items ) {
		const own = it.node.draftRef.tpl;
		const r = outsideSlotPairs( { ...it.node, draftSlots: { ...it.node.draftSlots, '.sgs-accordion-item__eyebrow': { tpl: 'Root/29#1' }, '.sgs-accordion-item__icons': { tpl: 'Root/31#1' } } }, refs[ it.index ], parentOf );
		assert.deepEqual( r.pairs, [], `${ own }: its header, eyebrow and icon are inside its own element, so none is a pair` );
		assert.deepEqual( r.left, [], own );
	}
} );

test( 'negative control: a part the draft draws outside the block\'s element still pairs on its own (the burger in another row)', () => {
	const inv = { elements: [ { key: 'R/5#0', parentKey: null }, { key: 'R/3#0', parentKey: 'R/5#0' }, { key: 'R/9#0', parentKey: 'R/5#0' } ] };
	const parentOf = new Map( inv.elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	const r = outsideSlotPairs( { draftRef: { tpl: 'R/3#0' }, draftSlots: { '.sgs-nav__burger': { tpl: 'R/9#0' } } }, 'cr-ref-x-1', parentOf );
	assert.deepEqual( r.pairs, [ { ref: 'cr-ref-x-1', slot: '.sgs-nav__burger', draft: { tpl: 'R/9#0' } } ] );
} );

test( 'negative control: a part inside the loop\'s representative copy is the node\'s own when the node is the representative', () => {
	const rep = items.find( ( n ) => 'Root/26#1' === n.node.draftRef.tpl );
	const parentOf = new Map( inventory.elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	assert.deepEqual( outsideSlotPairs( rep.node, refs[ rep.index ], parentOf ), { pairs: [], left: [] } );
} );

test( 'a copy that draws no such element is left with the reason, never paired with the representative\'s', () => {
	const elements = inventory.elements.filter( ( e ) => 'Root/27#4' !== e.key && 'Root/31#4' !== e.key );
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	const it = items.find( ( n ) => 'Root/26#4' === n.node.draftRef.tpl );
	const r = outsideSlotPairs( it.node, refs[ it.index ], parentOf );
	assert.deepEqual( r.pairs, [] );
	assert.equal( r.left.length, 1 );
	assert.match( r.left[ 0 ].why, /read through another copy of its loop and this copy draws no such element/ );
} );

test( 'a copy holding two elements of one kind takes the one in the same place as the representative\'s', () => {
	const elements = [ [ 'R/0#0', null ], [ 'R/1#0', 'R/0#0' ], [ 'R/2#0', 'R/1#0' ], [ 'R/2#1', 'R/1#0' ], [ 'R/1#1', 'R/0#0' ], [ 'R/2#2', 'R/1#1' ], [ 'R/2#3', 'R/1#1' ], [ 'R/9#0', 'R/0#0' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) );
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	// copy 1 reads its second R/2 through copy 0's (R/2#1): its own second R/2 is R/2#3, inside its element, so no pair; a third part outside every copy still pairs.
	const node = { draftRef: { tpl: 'R/1#1' }, draftSlots: { '.b': { tpl: 'R/2#1' }, '.out': { tpl: 'R/9#0' } } };
	assert.deepEqual( outsideSlotPairs( node, 'cr-ref-x-2', parentOf ), { pairs: [ { ref: 'cr-ref-x-2', slot: '.out', draft: { tpl: 'R/9#0' } } ], left: [] } );
	// the same node with its own copy missing the second R/2 leaves the slot, and one that has it pairs nothing for it
	const short = new Map( [ ...parentOf ].filter( ( [ k ] ) => 'R/2#3' !== k ) );
	assert.equal( outsideSlotPairs( { draftRef: { tpl: 'R/1#1' }, draftSlots: { '.b': { tpl: 'R/2#1' } } }, 'cr-ref-x-2', short ).left.length, 1 );
} );
