// A glyph the draft draws as a text character is the icon too (lib/fill-resolve.mjs::glyphEvidence). The Mama's Product page's
// review cards draw their rating as the characters of five stars in a span, no svg: the card's element reads glyphs 0, and "no svg"
// was taken for "no glyph", which marked every star path of sgs/testimonial absent, so the display step chose the minimal-quote
// variant, which prints no stars or date (R083).
import test from 'node:test';
import assert from 'node:assert/strict';
import { glyphEvidence } from '../lib/fill-resolve.mjs';
import { presenceDecisions } from '../lib/fill-presence.mjs';

const STAR = '.sgs-testimonial > .sgs-testimonial__rating > .sgs-testimonial__star';
const ICON = '.sgs-button > .sgs-button__icon';
const cal = { presence: { showRating: { shows: [], hides: [ STAR, `${ STAR } > svg`, `${ STAR } > svg > path` ] }, showIcon: { shows: [], hides: [ ICON, `${ ICON } > svg` ] } }, elements: {} };
const schema = { showRating: { type: 'boolean', default: true } };
const root = { id: '0:', slot: '' };
const reads = ( words, glyphs = 0 ) => ( t, w ) => ( '0:' === t.id ? { glyphs: null === glyphs ? undefined : glyphs, words, w } : null );
const STAR_ABSENT = { [ STAR ]: false, [ `${ STAR } > svg` ]: false, [ `${ STAR } > svg > path` ]: false };
const ICON_ABSENT = { [ ICON ]: false, [ `${ ICON } > svg` ]: false };
const ABSENT = { ...STAR_ABSENT, ...ICON_ABSENT };
const STARS = String.fromCodePoint( 0x2605 ).repeat( 5 );

test( 'R083: a card whose draft element holds the text glyph run of five stars gives no absent evidence for the star paths, and Fill writes no rating decision', () => {
	const evidence = glyphEvidence( { cal, targets: [ root ], readAt: reads( `${ STARS } Great value, would order again 12 March 2026` ) } );
	assert.deepEqual( evidence, ICON_ABSENT, `expected only the icon paths to stay absent, got ${ JSON.stringify( Object.keys( evidence ) ) }` );
	assert.deepEqual( presenceDecisions( { calibration: { presence: { showRating: cal.presence.showRating }, elements: {} }, schema, evidence } ).writes, [] );
} );

test( 'a text star of any star glyph withdraws the evidence for the star paths only', () => {
	for ( const code of [ 0x2605, 0x2606, 0x2B50, 0x272D, 0x1F31F ] ) {
		const evidence = glyphEvidence( { cal, targets: [ root ], readAt: reads( `Rated ${ String.fromCodePoint( code ) } by our guests` ) } );
		assert.deepEqual( evidence, ICON_ABSENT, `U+${ code.toString( 16 ) } is a star` );
	}
} );

test( 'a button whose words end in an arrow (or hold a tick, caret, phone sign or emoji) keeps its icon-absent evidence: that glyph is the label\'s own, and the block\'s icon would repeat it', () => {
	for ( const code of [ 0x2192, 0x2190, 0x2713, 0x2714, 0x25BE, 0x260E, 0x2706, 0x1F4DE ] ) {
		const evidence = glyphEvidence( { cal, targets: [ root ], readAt: reads( `Checkout securely ${ String.fromCodePoint( code ) }` ) } );
		assert.deepEqual( evidence, ABSENT, `U+${ code.toString( 16 ) } is the label's own glyph, so the block's icon stays absent` );
	}
	assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( 'Have a look in the shop → now' ) } ), ABSENT, 'a Mama\'s link with its arrow typed in the words' );
	assert.deepEqual( glyphEvidence( { cal, targets: [ root ], readAt: reads( '✓ Free delivery over £50' ) } ), ABSENT, 'a tick list item with its tick typed in the words' );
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
	assert.deepEqual( glyphEvidence( { cal, targets: [ half ], readAt: at( 'Help ★ ★', '★' ), others: [ other ] } ), ICON_ABSENT, 'a second star is this half\'s own' );
} );
