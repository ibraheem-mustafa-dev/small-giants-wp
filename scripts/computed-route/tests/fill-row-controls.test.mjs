// A scroll row's own arrows and dots take what no look setting holds: typed arrow characters, the bar's layout and the
// draft's look under the pointer, and the pace of the current dot's change (lib/fill-row-controls.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollRow } from '../lib/fill-scroll-row.mjs';
import { barCss } from '../lib/fill-row-controls.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const NAV = '.sgs-container__scroll-nav';
const SLOTS = { root: '', prev: `${ NAV } > .sgs-container__arrow:nth-of-type(1)`, next: `${ NAV } > .sgs-container__arrow:nth-of-type(2)`, dots: `${ NAV } > .sgs-container__dots`, dot: `${ NAV } > .sgs-container__dots > .sgs-container__dot:nth-of-type(2)::before` };
const box = ( x, y, w, h ) => ( { x, y, w, h } );
const PACE = { 'transition-property': 'width, background', 'transition-duration': '0.3s', 'transition-timing-function': 'ease', 'transition-delay': '0s' };
const button = ( rect, extra = {} ) => ( { rect, words: '←', glyphs: 0, styles: { 'font-size': '20px', 'font-family': 'Karla', 'line-height': 'normal', 'font-weight': '400' }, ...extra } );

// The draft draws its bar 6px under a full-width row: dots at the left edge's 20px, two arrows ending 20px from the right.
function run( { block = 'sgs/container', attributes = {}, arrow = {}, dotsX = 20, looks = {}, states = true, pace = PACE } = {} ) {
	const flat = [ { name: block, attributes: { scrollArrows: true, scrollDots: true, dotSize: { mobile: '12px' }, arrowShadow: '3px 3px 0px 0px #111111', ...attributes }, innerBlocks: [] } ];
	const rec = { index: 0, name: block, targets: Object.entries( SLOTS ).map( ( [ id, slot ] ) => ( { id, slot } ) ), children: [] };
	const at375 = {
		root: { rect: box( 0, 0, 375, 400 ), styles: {} },
		prev: button( box( 249, 406, 48, 48 ), arrow ),
		next: button( box( 307, 406, 48, 48 ), { words: '→', ...arrow } ),
		dots: { rect: box( dotsX, 424, 94, 12 ), styles: {} },
		dot: { rect: box( 62, 424, 12, 12 ), styles: pace },
	};
	const hidden = { root: { rect: box( 0, 0, 700, 400 ), styles: {} } };
	const st = { db, flat, nodes: [ rec ], reads: { widths: { 375: at375, 768: hidden, 1440: hidden }, states: states ? { 375: { looks, unreached: [] } } : undefined }, out: { writes: [], unmapped: [], settled: [] } };
	scrollRow( st, rec, 'r', {} );
	const attrs = flat[ 0 ].attributes;
	return { attrs, css: attrs.sgsCustomCss || '' };
}

test( 'MUST FAIL: typed arrows, the bar\'s layout and a still hover are written for the widths that draw the bar', () => {
	const { attrs, css } = run();
	assert.match( css, /@media \(max-width: 767px\)/ );
	assert.match( css, /arrow:nth-of-type\(1\)::before \{ content: "←"; font-family: Karla; font-size: 20px;/ );
	assert.match( css, /arrow:nth-of-type\(2\)::before \{ content: "→";/ );
	assert.match( css, /margin-block-start: 6px; padding-inline-start: 20px; padding-inline-end: 20px; gap: 10px;/ );
	assert.match( css, /__dots \{ order: -1; margin-inline-end: auto; \}/ );
	assert.match( css, /arrow:nth-of-type\(2\):hover:not\(:disabled\) \{ transform: none; \}/ );
	assert.match( css, /__dot:hover::before \{ transform: none; \}/ );
	assert.equal( attrs.arrowShadowHover, '3px 3px 0px 0px #111111' );
	assert.deepEqual( attrs.dotButtonSize, { mobile: '12px' } );
} );

test( 'a drawn icon stays, and a hover the draft declares is the one written', () => {
	const looks = { next: [ { states: [ 'hover' ], declared: { transform: 'translateY(-2px)', 'box-shadow': '5px 5px 0 #111111' } } ], prev: [ { states: [ 'hover' ], declared: { 'box-shadow': 'none' } } ] };
	const { attrs, css } = run( { arrow: { words: '', glyphs: 1 }, looks } );
	assert.doesNotMatch( css, /content:|svg \{ display: none/ );
	assert.match( css, /arrow:nth-of-type\(2\):hover:not\(:disabled\) \{ transform: translateY\(-2px\); \}/ );
	assert.equal( attrs.arrowShadowHover, undefined );
} );

test( 'dots drawn between or after the arrows keep the block\'s order, and an unread hover writes nothing', () => {
	const { attrs, css } = run( { dotsX: 260, states: false } );
	assert.doesNotMatch( css, /order: -1|:hover/ );
	assert.equal( attrs.arrowShadowHover, undefined );
} );

test( 'a row with no controls of its own is left alone', () => {
	const { attrs, css } = run( { attributes: { scrollArrows: false, scrollDots: false } } );
	assert.doesNotMatch( css, /scroll-nav/ );
	assert.equal( attrs.dotButtonSize, undefined );
} );

test( 'MUST FAIL: the current dot changes at the draft\'s pace, and at once where the visitor asks for less motion', () => {
	const { css } = run();
	assert.match( css, /@media \(prefers-reduced-motion: no-preference\) and \(max-width: 767px\) \{ [^@]*__dot::before \{ transition: width 0\.3s ease, min-width 0\.3s ease, background-color 0\.3s ease; \}/ );
	assert.match( css, /__dot \{ transition: min-width 0\.3s ease; \}/ );
	assert.match( css, /__dot:not\(\.sgs-container__dot--active\) \{ min-width: 12px; \}/ );
} );

test( 'dots the draft changes at once are left to change at once', () => {
	const { css } = run( { pace: {} } );
	assert.doesNotMatch( css, /transition|reduced-motion|dot--active/ );
} );

// A gift row's cards, two arrows and dots as the reader drew them on a phone: the bar starts 6px under the row.
const GIFT = { row: { rect: box( 0, 4022.9, 375, 395.3 ) }, arrows: [ { rect: box( 249, 4424.2, 48, 48 ) }, { rect: box( 307, 4424.2, 48, 48 ) } ], dots: { rect: box( 20, 4442.2, 94, 12 ) } };
const moved = ( by ) => ( { ...GIFT, arrows: GIFT.arrows.map( ( a ) => ( { rect: { ...a.rect, y: a.rect.y + by } } ) ), dots: { rect: { ...GIFT.dots.rect, y: GIFT.dots.rect.y + by } } } );
const written = ( { row, arrows, dots } ) => barCss( row, arrows, dots ).match( /margin-block-start: ([^;]+);/ )?.[ 1 ] ?? null;

test( 'MUST FAIL: the bar\'s margin is the draft\'s space under the row, with nothing added', () => {
	assert.equal( written( GIFT ), '6px' );
} );

test( 'the margin follows the space drawn, touching included, and a bar drawn above its row takes none', () => {
	assert.equal( written( moved( 18 ) ), '24px' );
	assert.equal( written( moved( -6 ) ), '0px' );
	assert.equal( written( moved( -500 ) ), null );
} );
