// lib/apply-space.mjs::spaceDiffs: which part a space is measured from. A neighbour is a part above or beside, never one drawn over the
// same line, and a part stands over another only where the two share a column.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spaceDiffs } from '../lib/apply-space.mjs';

const recorded = ( name ) => JSON.parse( fs.readFileSync( new URL( `./fixtures/${ name }.json`, import.meta.url ), 'utf8' ) );
const spaces = ( { draft, clone } ) => Object.fromEntries( Object.entries( spaceDiffs( draft, clone ).delta ).map( ( [ id, v ] ) => [ id, Math.round( v * 10 ) / 10 ] ) );

// A review card on a phone: a mark in its top right corner, over the date's line on neither side of it.
const card = recorded( 'space-corner-mark' );
// A form with every error showing: the message box's character counter is drawn over the strip its error line takes.
const form = recorded( 'space-line-drawn-over' );
const no = ( reading, start ) => reading.draft.items.find( ( i ) => i.name.startsWith( start ) ).no;

test( 'MUST FAIL: a mark in a corner is not what a line in the other column stands under', () => {
	const found = spaces( card );
	const date = no( card, '2 years ago' );
	const mark = card.draft.items.find( ( i ) => 'picture' === i.kind ).no;
	assert.equal( found[ `gapy${ mark }>${ date }` ], undefined );
	// The date is measured from the lowest edge above it: the avatar's.
	assert.equal( found[ `gapy${ card.draft.items[ 1 ].no }>${ date }` ], 1 );
} );

test( 'MUST FAIL: a line with a counter drawn over it is measured from the box above them both', () => {
	const box = form.draft.items.find( ( i ) => 'field' === i.kind && i.h > 100 ).no;
	assert.equal( spaces( form )[ `gapy${ box }>${ no( form, 'Tell us' ) }` ], 2 );
} );

test( 'control: a line with nothing drawn over it, and parts side by side, are measured as before', () => {
	const field = form.draft.items.find( ( i ) => 'field' === i.kind && i.h < 100 ).no;
	assert.equal( spaces( form )[ `gapy${ field }>${ no( form, 'Enter a valid' ) }` ], 0 );
	assert.equal( spaces( card )[ `gapx${ card.draft.items[ 1 ].no }>${ no( card, 'Anonymous' ) }` ], 0 );
} );

const part = ( kind, name, x, y, w, h ) => ( { kind, name, x, y, w, h, lh: 'words' === kind ? h : 0, nested: false, parked: false, look: {}, sel: '.x', tag: 'div', variant: '', state: '', top: false, part: 'x' } );
const read = ( ...items ) => ( { root: { x: 0, y: 0, w: 360, h: 300 }, wide: false, bare: false, inside: {}, holds: [], items } );
const gaps = ( draft, clone ) => spaceDiffs( draft, clone ).fix.filter( ( s ) => 'gap' === s.mode && 'y' === s.axis ).map( ( s ) => [ s.said, s.delta ] );

// A product card: a title, a price under it, a "Sale" flag in the corner and a delivery line under the price. The clone draws the delivery
// line 6px high.
const product = ( under, flag = true ) => read(
	part( 'words', 'Seed tin', 0, 0, 180, 30 ),
	part( 'words', 'Nine pounds', 0, 40, 100, 20 ),
	...( flag ? [ part( 'words', 'Sale', 300, 30, 40, 16 ) ] : [] ),
	part( 'words', 'Sent on Friday', 0, under, 160, 20 ),
);

test( 'MUST FAIL: invented: a line under a price is measured from the price, not from a flag in the other corner', () => {
	assert.deepEqual( gaps( product( 72 ), product( 66 ) ), [ [ 'words:Nine pounds > words:Sent on Friday', 6 ] ] );
} );

// Two columns over the delivery line: the title reaches lowest in the draft, the stock note lowest in the clone.
test( 'MUST FAIL: invented: each side is measured from its own lowest edge', () => {
	const two = ( title, stock ) => read(
		part( 'words', 'Seed tin', 0, title, 150, 30 ),
		part( 'words', 'In stock', 180, stock, 100, 20 ),
		part( 'words', 'Sale', 300, 20, 40, 16 ),
		part( 'words', 'Sent on Friday', 0, 90, 150, 20 ),
	);
	assert.deepEqual( gaps( two( 30, 20 ), two( 10, 34 ) ), [ [ 'words:In stock > words:Sent on Friday', -6 ] ] );
} );

test( 'control: invented: with the flag gone the same card gives the same space', () => {
	assert.deepEqual( gaps( product( 72, false ), product( 66, false ) ), [ [ 'words:Nine pounds > words:Sent on Friday', 6 ] ] );
} );
