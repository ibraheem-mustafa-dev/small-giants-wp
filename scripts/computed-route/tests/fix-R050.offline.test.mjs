// Card R050, offline half (the LIVE half is tests/fix-R050.live.mjs, which needs a rebuild of Mama's Help): a loop's copies read their parts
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

test( 'MUST FAIL: every accordion item pairs its header with its OWN copy, never another copy\'s element', () => {
	const { pairs } = skeletonPairs( nodes, refs, { inventory } );
	for ( const it of items ) {
		const copy = /#(\d+)$/.exec( it.node.draftRef.tpl )[ 1 ];
		const mine = pairs.filter( ( p ) => p.ref === refs[ it.index ] && p.slot );
		assert.deepEqual( mine, [
			{ ref: refs[ it.index ], slot: '.sgs-accordion-item__header', draft: { tpl: `Root/27#${ copy }` } },
			{ ref: refs[ it.index ], slot: '.sgs-accordion-item__eyebrow', draft: { tpl: `Root/29#${ copy }` } },
		], `${ it.node.draftRef.tpl }: a header pair and an eyebrow pair, both on its own copy; the icons inside the header are the header's` );
	}
} );

test( 'MUST FAIL: the representative copy pairs its own header too, so a copy\'s own text is owned whichever copy it is', () => {
	const rep = items.find( ( n ) => 'Root/26#1' === n.node.draftRef.tpl );
	const parentOf = new Map( inventory.elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	// the other copies read their header through Root/27#1, so the copy that holds it owns it (`through`, as skeletonPairs finds it)
	assert.deepEqual( outsideSlotPairs( rep.node, refs[ rep.index ], parentOf, new Set( [ 'Root/27#1' ] ) ).pairs, [ { ref: refs[ rep.index ], slot: '.sgs-accordion-item__header', draft: { tpl: 'Root/27#1' } } ] );
} );

test( 'MUST FAIL: a loop copy\'s inner element that no other copy reads through is no part pair (a file input inside a form field\'s file zone)', () => {
	const elements = [ [ 'R/0#0', null ], [ 'R/1#0', 'R/0#0' ], [ 'R/2#0', 'R/1#0' ], [ 'R/1#1', 'R/0#0' ], [ 'R/2#1', 'R/1#1' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) );
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	const node = { draftRef: { tpl: 'R/1#0' }, draftSlots: { '.sgs-form-field__file-zone > input:nth-of-type(2)': { tpl: 'R/2#0' } } };
	assert.deepEqual( outsideSlotPairs( node, 'cr-ref-x-1', parentOf ), { pairs: [], left: [] } );
	assert.deepEqual( outsideSlotPairs( node, 'cr-ref-x-1', parentOf, new Set( [ 'R/2#0' ] ) ).pairs.length, 1, 'the same slot, read through by another copy, is the representative\'s own part' );
} );

test( 'negative control: a part the draft draws outside the block\'s element still pairs on its own (the burger in another row)', () => {
	const inv = { elements: [ { key: 'R/5#0', parentKey: null }, { key: 'R/3#0', parentKey: 'R/5#0' }, { key: 'R/9#0', parentKey: 'R/5#0' } ] };
	const parentOf = new Map( inv.elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	const r = outsideSlotPairs( { draftRef: { tpl: 'R/3#0' }, draftSlots: { '.sgs-nav__burger': { tpl: 'R/9#0' } } }, 'cr-ref-x-1', parentOf );
	assert.deepEqual( r.pairs, [ { ref: 'cr-ref-x-1', slot: '.sgs-nav__burger', draft: { tpl: 'R/9#0' } } ] );
} );

test( 'negative control: a block that is no loop copy owns its inner parts through its own pair (no part pair)', () => {
	const elements = [ [ 'R/0#0', null ], [ 'R/1#0', 'R/0#0' ], [ 'R/2#0', 'R/1#0' ], [ 'R/3#0', 'R/0#0' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) );
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	assert.deepEqual( outsideSlotPairs( { draftRef: { tpl: 'R/1#0' }, draftSlots: { '.a': { tpl: 'R/2#0' } } }, 'cr-ref-x-1', parentOf ), { pairs: [], left: [] } );
} );

test( 'negative control: a loop copy whose slot sits outside every copy keeps its one pair, unchanged', () => {
	const elements = [ [ 'R/0#0', null ], [ 'R/1#0', 'R/0#0' ], [ 'R/1#1', 'R/0#0' ], [ 'R/2#0', 'R/1#0' ], [ 'R/9#0', 'R/0#0' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) );
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	assert.deepEqual( outsideSlotPairs( { draftRef: { tpl: 'R/1#1' }, draftSlots: { '.out': { tpl: 'R/9#0' } } }, 'cr-ref-x-2', parentOf ).pairs, [ { ref: 'cr-ref-x-2', slot: '.out', draft: { tpl: 'R/9#0' } } ] );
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
	// copy 1 reads its second R/2 through copy 0's (R/2#1): its own second R/2 is R/2#3, which it pairs (its own copy's element, never copy 0's); a third part outside every copy pairs as before.
	const node = { draftRef: { tpl: 'R/1#1' }, draftSlots: { '.b': { tpl: 'R/2#1' }, '.out': { tpl: 'R/9#0' } } };
	assert.deepEqual( outsideSlotPairs( node, 'cr-ref-x-2', parentOf ), { pairs: [ { ref: 'cr-ref-x-2', slot: '.b', draft: { tpl: 'R/2#3' } }, { ref: 'cr-ref-x-2', slot: '.out', draft: { tpl: 'R/9#0' } } ], left: [] } );
	// the same node with its own copy missing the second R/2 leaves the slot
	const short = new Map( [ ...parentOf ].filter( ( [ k ] ) => 'R/2#3' !== k ) );
	assert.equal( outsideSlotPairs( { draftRef: { tpl: 'R/1#1' }, draftSlots: { '.b': { tpl: 'R/2#1' } } }, 'cr-ref-x-2', short ).left.length, 1 );
} );

test( 'negative control: a loop copy\'s pseudo-element or `>` special slot is no part pair from inside its element', () => {
	const elements = [ [ 'R/0#0', null ], [ 'R/1#0', 'R/0#0' ], [ 'R/2#0', 'R/1#0' ], [ 'R/3#0', 'R/1#0' ], [ 'R/4#0', 'R/1#0' ], [ 'R/1#1', 'R/0#0' ], [ 'R/2#1', 'R/1#1' ], [ 'R/3#1', 'R/1#1' ], [ 'R/4#1', 'R/1#1' ] ].map( ( [ key, parentKey ] ) => ( { key, parentKey } ) );
	const parentOf = new Map( elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	const node = { draftRef: { tpl: 'R/1#1' }, draftSlots: { '::before': { tpl: 'R/3#0' }, '>reveal-image': { tpl: 'R/4#0' }, '.part': { tpl: 'R/2#0' } } };
	assert.deepEqual( outsideSlotPairs( node, 'cr-ref-x-2', parentOf ).pairs, [ { ref: 'cr-ref-x-2', slot: '.part', draft: { tpl: 'R/2#1' } } ] );
} );

test( 'a copy with no category text, or none drawn inside its header, gets no eyebrow pair', () => {
	const it = items.find( ( n ) => 'Root/26#3' === n.node.draftRef.tpl );
	const swap = ( attrs, elements = inventory.elements ) => skeletonPairs( nodes.map( ( n ) => ( n === it ? { ...n, node: { ...n.node, attributes: { ...n.node.attributes, ...attrs } } } : n ) ), refs, { inventory: { elements } } ).pairs.filter( ( p ) => p.ref === refs[ it.index ] && '.sgs-accordion-item__eyebrow' === p.slot );
	assert.equal( swap( {} ).length, 1 );
	assert.deepEqual( swap( { category: '' } ), [] );
	assert.deepEqual( swap( {}, inventory.elements.filter( ( e ) => 'Root/29#3' !== e.key ) ), [] );
} );

test( 'MUST FAIL: a block that is no loop copy pairs nothing of the parts its loop items read through (the accordion\'s own unit slots)', () => {
	const parentOf = new Map( inventory.elements.map( ( e ) => [ e.key, e.parentKey ] ) );
	const acc = { draftRef: { tpl: 'Root/23#0' }, draftSlots: { '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header': { tpl: 'Root/27#1' } } };
	assert.deepEqual( outsideSlotPairs( acc, 'cr-ref-x-acc', parentOf, new Set( [ 'Root/27#1' ] ) ), { pairs: [], left: [] } );
} );
