// lib/apply-space.mjs::spaceDiffs: which part a space is measured from. A neighbour is a part above or beside, never one drawn over the
// same line.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spaceDiffs } from '../lib/apply-space.mjs';

const recorded = ( name ) => JSON.parse( fs.readFileSync( new URL( `./fixtures/${ name }.json`, import.meta.url ), 'utf8' ) );
const spaces = ( { draft, clone } ) => Object.fromEntries( Object.entries( spaceDiffs( draft, clone ).delta ).map( ( [ id, v ] ) => [ id, Math.round( v * 10 ) / 10 ] ) );

// A review card on a phone, two lines of it side by side.
const card = recorded( 'space-corner-mark' );
// A form with every error showing: the message box's character counter is drawn over the strip its error line takes.
const form = recorded( 'space-line-drawn-over' );
const no = ( reading, start ) => reading.draft.items.find( ( i ) => i.name.startsWith( start ) ).no;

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

// A photo, a sticker drawn over the strip under it, and a caption on that same strip. The clone draws the caption 4px high.
const captioned = ( under, sticker = true ) => read(
	part( 'words', 'Harvest photo', 0, 0, 300, 120 ),
	...( sticker ? [ part( 'words', 'New', 250, 124, 60, 16 ) ] : [] ),
	part( 'words', 'Picked in June', 0, under, 280, 20 ),
);

test( 'MUST FAIL: invented: a caption is measured from the photo above, not from a sticker drawn over its own line', () => {
	assert.deepEqual( gaps( captioned( 128 ), captioned( 124 ) ), [ [ 'words:Harvest photo > words:Picked in June', 4 ] ] );
} );

test( 'control: invented: with the sticker gone the caption gives the same space', () => {
	assert.deepEqual( gaps( captioned( 128, false ), captioned( 124, false ) ), [ [ 'words:Harvest photo > words:Picked in June', 4 ] ] );
} );
