// A slider's visible card count is judged by each card's layout box, not by where a tilt paints a corner (Mama's testimonial slider: 1240px track, cards of 398.67px with a 22px gap).
// cards are rotated (transform: rotate -1.5 to 1.5 degrees), so the first card's painted box (`rect`) starts at x 97 against the track's
// left edge x 100, 3px beyond the 2px tolerance, and lib/fill-visible-count.mjs::visibleCount drops it: 2 cards where the layout shows 3
// (cards of 398.67px with a 22px gap in the 1240px track) and slidesVisible is written 2 (MM-061, MM-062). The read already carries
// `layoutRect` (the border box with transforms off, lib/fill-read-collect.mjs::collectMany): the count judges by it, and by `rect`
// where a read has none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleCount } from '../lib/fill-visible-count.mjs';

const R = ( x, y, w, h = 200 ) => ( { x, y, w, h } );
const track = { rect: R( 100, 0, 1240, 300 ) };
const W = 398.67;
const LAYOUT = [ 100, 100 + W + 22, 100 + 2 * ( W + 22 ) ];
// The first card's tilt paints its left corner 3px outside its layout box (x 97); the others' painted boxes stay inside it.
const tilted = ( x, over = x === LAYOUT[ 0 ] ? 3 : 0 ) => ( { rect: R( x - over, -3, W + over, 206 ), layoutRect: R( x, 0, W ), inFlow: true } );

test( 'MUST FAIL: three tilted cards that lay out inside the track are three visible cards', () => {
	assert.equal( visibleCount( track, LAYOUT.map( ( x ) => tilted( x ) ) ), 3 );
} );

test( 'negative control: cards with no layoutRect fall back to their painted rect (the existing rule)', () => {
	const plain = LAYOUT.map( ( x ) => ( { rect: R( x, 0, W ), inFlow: true } ) );
	assert.equal( visibleCount( track, plain ), 3 );
	assert.equal( visibleCount( track, [ ...plain, { rect: R( 100 + 3 * ( W + 22 ), 0, W ), inFlow: true } ] ), 3, 'a fourth card past the track is not visible' );
} );

test( 'cards tilted at every corner (each painted box leaves its layout box by 3px both sides) are still three', () => {
	const cards = LAYOUT.map( ( x ) => ( { rect: R( x - 3, -3, W + 6, 206 ), layoutRect: R( x, 0, W ), inFlow: true } ) );
	assert.equal( visibleCount( track, cards ), 3 );
} );

test( 'control: a card whose layout box lies past the track is not visible, however its tilt paints it', () => {
	const past = 100 + 3 * ( W + 22 );
	const cards = [ ...LAYOUT.map( ( x ) => tilted( x ) ), { rect: R( past - 3, -3, W + 3, 206 ), layoutRect: R( past, 0, W ), inFlow: true } ];
	assert.equal( visibleCount( track, cards ), 3 );
} );

test( 'control: a tilted card whose layout box is inside the track but whose paint sits past it is still counted', () => {
	const cards = LAYOUT.map( ( x ) => ( { rect: R( x + 6, 0, W ), layoutRect: R( x, 0, W ), inFlow: true } ) );
	assert.equal( visibleCount( track, cards ), 3 );
} );

test( 'control (Indus testimonial fade slider: one card at every width): stacked cards, one tilted, are one visible card', () => {
	const stacked = [ 0, 1, 2 ].map( ( i ) => ( { rect: R( 100 - ( 0 === i ? 3 : 0 ), 0, 1240 ), layoutRect: R( 100, 0, 1240 ), inFlow: true } ) );
	assert.equal( visibleCount( track, stacked ), 1 );
} );

test( 'mobile: one card fills the track, and a tilted second card past the track edge is not counted', () => {
	const m = { rect: R( 0, 0, 375, 300 ) };
	const first = { rect: R( 16 - 2, -2, 343 + 2, 204 ), layoutRect: R( 16, 0, 343 ), inFlow: true };
	const second = { rect: R( 379, 0, 343 ), layoutRect: R( 381, 0, 343 ), inFlow: true };
	assert.equal( visibleCount( m, [ first, second ] ), 1 );
} );
