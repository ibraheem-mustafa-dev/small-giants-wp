// Every product card names the element the draft draws its picture on (lib/skeleton-child-slots.mjs::nameCardPictures),
// so what the draft does to the photo reaches the card's image part. The records are two cards the reader saved from a
// draft product page; the second draws no photo of its own. Tests marked MUST FAIL fail before every card is named by one function.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameCardPictures } from '../lib/skeleton-child-slots.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const RECORDS = JSON.parse( fs.readFileSync( new URL( './fixtures/card-picture-records.json', import.meta.url ), 'utf8' ) );
const RULE = JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).rules.productTile;
const SLOT = RULE.pictureSlot;
const FIRST = 'Root>Frame Card@542#0/0#0';
const SECOND = 'Root>Frame Card@548#0/0#0';
const PICTURE = { tpl: 'Root>Frame Card@542#0/3#0' };

const model = ( elements = RECORDS.elements ) => inventoryModel( { elements } );
const card = ( draftSlots ) => ( { name: RULE.block, ...( draftSlots ? { draftSlots } : {} ) } );
const nodesOf = ( keys ) => new Map( keys.map( ( k ) => [ k, card() ] ) );

test( 'MUST FAIL: a card with a photo names it, and a card of the same draft component with none borrows it', () => {
	const nodes = nodesOf( [ FIRST, SECOND ] );
	const named = nameCardPictures( { nodes, m: model(), rule: RULE } );
	assert.deepEqual( named.map( ( n ) => n.key ), [ FIRST, SECOND ] );
	assert.deepEqual( nodes.get( FIRST ).draftSlots[ SLOT ], PICTURE );
	assert.deepEqual( nodes.get( SECOND ).draftSlots[ SLOT ], PICTURE );
} );

test( 'a card that already names its picture keeps it, and another block is never given one', () => {
	const held = { tpl: 'Root/1#0' };
	const nodes = new Map( [ [ FIRST, card( { [ SLOT ]: held } ) ], [ SECOND, { name: 'sgs/container' } ] ] );
	assert.deepEqual( nameCardPictures( { nodes, m: model(), rule: RULE } ), [] );
	assert.deepEqual( nodes.get( FIRST ).draftSlots[ SLOT ], held );
	assert.equal( nodes.get( SECOND ).draftSlots, undefined );
} );

test( 'no use of the card\'s component draws a picture: no slot is written', () => {
	const bare = RECORDS.elements.filter( ( e ) => ! String( e.attrs?.style ).includes( 'url(' ) );
	const nodes = nodesOf( [ FIRST, SECOND ] );
	assert.deepEqual( nameCardPictures( { nodes, m: model( bare ), rule: RULE } ), [] );
	assert.equal( nodes.get( SECOND ).draftSlots, undefined );
} );

// An invented draft: a shelf of one component used three times in different places, only the last use drawing an <img>,
// and a different component beside it with a photo of its own.
const el = ( key, parentKey, tag, tpl, template ) => ( { key, parentKey, tag, tpl, template, attrs: {}, visible: { 1440: true } } );
const SHELF = [
	el( 'Root/1#0', null, 'main', 1, 'Root' ),
	el( 'Root>Jar@2#0/0#0', 'Root/1#0', 'div', 0, 'Jar' ),
	el( 'Root>Book@3#0/0#0', 'Root/1#0', 'div', 0, 'Book' ),
	el( 'Root>Book@3#0/1#0', 'Root>Book@3#0/0#0', 'img', 1, 'Book' ),
	el( 'Root>Jar@4#0/0#0', 'Root/1#0', 'div', 0, 'Jar' ),
	el( 'Root>Jar@5#0/0#0', 'Root/1#0', 'div', 0, 'Jar' ),
	el( 'Root>Jar@5#0/1#0', 'Root>Jar@5#0/0#0', 'img', 1, 'Jar' ),
];

test( 'MUST FAIL: the photo is borrowed only from another use of the same component', () => {
	const nodes = nodesOf( [ 'Root>Jar@2#0/0#0', 'Root>Jar@4#0/0#0' ] );
	nameCardPictures( { nodes, m: model( SHELF ), rule: RULE } );
	for ( const node of nodes.values() ) {
		assert.deepEqual( node.draftSlots[ SLOT ], { tpl: 'Root>Jar@5#0/1#0' } );
	}
} );
