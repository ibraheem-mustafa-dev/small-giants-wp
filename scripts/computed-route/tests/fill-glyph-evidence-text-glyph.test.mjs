// A glyph the draft draws as a text character is the icon too (lib/fill-resolve.mjs::glyphEvidence). The Mama's Product page's
// review cards draw their rating as the characters of five stars in a span, no svg: the card's element reads glyphs 0, and "no svg"
// was taken for "no glyph", which marked every star path of sgs/testimonial absent, so the display step chose the minimal-quote
// variant, which prints no stars or date (R083).
import test from 'node:test';
import assert from 'node:assert/strict';
import { glyphEvidence } from '../lib/fill-resolve.mjs';
import { presenceDecisions } from '../lib/fill-presence.mjs';

const STAR = '.sgs-testimonial > .sgs-testimonial__rating > .sgs-testimonial__star';
const cal = { presence: { showRating: { shows: [], hides: [ STAR, `${ STAR } > svg`, `${ STAR } > svg > path` ] } }, elements: {} };
const schema = { showRating: { type: 'boolean', default: true } };
const root = { id: '0:', slot: '' };
const reads = ( words, glyphs = 0 ) => ( t, w ) => ( '0:' === t.id ? { glyphs: null === glyphs ? undefined : glyphs, words, w } : null );
const ABSENT = { [ STAR ]: false, [ `${ STAR } > svg` ]: false, [ `${ STAR } > svg > path` ]: false };
const STARS = String.fromCodePoint( 0x2605 ).repeat( 5 );

test( 'R083: a card whose draft element holds the text glyph run of five stars gives no absent-glyph evidence, and Fill writes no rating decision', () => {
	const evidence = glyphEvidence( { cal, targets: [ root ], readAt: reads( `${ STARS } Great value, would order again 12 March 2026` ) } );
	assert.deepEqual( evidence, {}, `expected no evidence for a card holding the text stars, got ${ Object.keys( evidence ).length } absent paths` );
	assert.deepEqual( presenceDecisions( { calibration: cal, schema, evidence } ).writes, [] );
} );

test( 'a text glyph of any icon kind counts: tick, arrow, caret, phone sign, emoji, at the end of the words or in the middle', () => {
	for ( const code of [ 0x2713, 0x2714, 0x2192, 0x2190, 0x25BE, 0x260E, 0x2706, 0x2B50, 0x1F4DE ] ) {
		const words = `Sign in ${ String.fromCodePoint( code ) }`;
		assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( words ) } ), {}, `U+${ code.toString( 16 ) } is an icon` );
	}
	assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( 'Have a look in the shop → now' ) } ), {}, 'a Mama\'s link with its arrow typed in the words' );
} );

test( 'controls: words with only letters, digits and ordinary punctuation or marks still give the absent evidence (real strings from the Indus and Eye Care drafts)', () => {
	const plain = [
		'Great value, would order again 12 March 2026',
		'0121 771 4330',
		'Sending…',
		'We’ll reply by email within one working day',
		'Ward End Eye Care — designer eyewear storefront',
		'© 2026 Indus Foods™, ® 18°C £5 × 2 • open',
		'',
	];
	for ( const words of plain ) {
		assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( words ) } ), ABSENT, `"${ words }" holds no icon` );
	}
} );

test( 'controls: an inline svg still counts, an unread count still gives no evidence, a path a target names keeps its own evidence', () => {
	assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( 'Great value', 1 ) } ), {} );
	assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( 'Great value', null ) } ), {} );
	assert.equal( glyphEvidence( { cal, targets: [ root, { id: '0:s', slot: STAR } ], readAt: reads( 'Great value' ) } )[ STAR ], undefined );
} );

test( 'a text glyph inside another node\'s element is that node\'s, not this block\'s', () => {
	const half = { id: '9:', slot: '', finder: { tpl: 'Root/31#0' } };
	const other = { id: '10:', slot: '', finder: { tpl: 'Root/33#0' } };
	const box = ( x, w ) => ( { x, y: 60, w, h: 40 } );
	const at = ( ownWords, otherWords ) => ( t, w ) => ( { '9:': { glyphs: 0, words: ownWords, rect: box( 900, 500 ), w }, '10:': { glyphs: 0, words: otherWords, rect: box( 900, 100 ) } }[ t.id ] ?? null );
	assert.deepEqual( glyphEvidence( { cal, targets: [ half ], readAt: at( 'Help ★', '★' ), others: [ other ] } ), ABSENT, 'the star is the other block\'s' );
	assert.deepEqual( glyphEvidence( { cal, targets: [ half ], readAt: at( 'Help ★ ★', '★' ), others: [ other ] } ), {}, 'a second star is this half\'s own' );
} );
