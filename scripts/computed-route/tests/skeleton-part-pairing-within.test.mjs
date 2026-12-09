// The general pairing (lib/skeleton-part-pairing.mjs::pairAbsorbed): an element lies inside a part its holder may be, even while
// the holder fits several parts. A pick builder's chip (a button the option and its focus ring both fit) holds a colour dot; the
// dot was paired with a dot the block draws elsewhere (a stock line's), and the row of chips, holding that dot, was then paired
// with the block's whole options column, so Fill wrote the chip row's `flex-direction: row` onto the column and the column's
// words were cut at 375. MUST FAIL before the fix: the dot pairs with the stock dot and the chip row with the column. Negative
// controls: a holder paired with one part still bounds what it holds, and an element whose holder fits one part is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag, width, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: `${ width }px`, 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const OPT = ( k ) => `.col > .picker > .opt:nth-of-type(${ k })`;
const LINE = ( k ) => `.col > p:nth-of-type(${ k })`;
// A buy box's options column: an option picker whose options each hold a focus ring and their words, and stock lines each with
// a coloured dot.
const ELEMENTS = {
	'': at( 'div', 1240 ),
	'.col': at( 'div', 600 ),
	'.col > .picker': at( 'div', 600 ),
	...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [
		[ OPT( k ), at( 'label', 140, { 'border-top-width': '2px' } ) ],
		[ `${ OPT( k ) } > .focus`, at( 'button', 120, { 'background-color': 'rgb(250, 250, 250)' } ) ],
		[ `${ OPT( k ) } > .text`, at( 'span', 60 ) ],
		[ LINE( k ), at( 'p', 600 ) ],
		[ `${ LINE( k ) } > .dot`, at( 'span', 10, { 'background-color': 'rgb(0, 128, 0)' } ) ],
	] ) ),
};
const SETTINGS = {
	colGap: { slot: '.col', property: 'gap' },
	optionBg: { slot: OPT( 1 ), slots: [ OPT( 1 ), OPT( 2 ) ], property: 'background-color' },
	focusBg: { slot: `${ OPT( 1 ) } > .focus`, slots: [ `${ OPT( 1 ) } > .focus`, `${ OPT( 2 ) } > .focus` ], property: 'background-color' },
	dotBg: { slot: `${ LINE( 1 ) } > .dot`, slots: [ `${ LINE( 1 ) } > .dot`, `${ LINE( 2 ) } > .dot` ], property: 'background-color' },
};
const CAL = { elements: ELEMENTS, settings: SETTINGS };

const el = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: extra.w ?? 100, h: extra.h ?? 40 } }, position: { 1440: 'static' }, words: extra.words ?? '', attrs: {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );
// The draft: a group (heading and a row of chips), each chip a button holding a colour dot before its words.
const builder = ( chip = ( i, dot ) => el( `Root/4#${ i }`, 'button', [ dot ], { words: [ 'Classic oat', 'Vegan oat' ][ i ], w: 130 } ) ) => {
	const dots = [ 0, 1 ].map( ( i ) => el( `Root/5#${ i }`, 'span', [], { w: 22, h: 22 } ) );
	const chips = dots.map( ( d, i ) => chip( i, d ) );
	const row = el( 'Root/3#0', 'div', chips, { w: 600, h: 48 } );
	const group = el( 'Root/2#0', 'div', [ el( 'Root/6#0', 'div', [], { words: '1 · Base', w: 600, h: 20 } ), row ], { w: 600, h: 80 } );
	return { host: el( 'Root/1#0', 'div', [ group ], { w: 1240, h: 400 } ), row, chips, dots };
};
const pair = ( b, calibration = CAL ) => pairAbsorbed( { host: b.host, absorbed: [ { element: b.row, looks: [ 'layout' ] }, ...b.chips.map( ( c ) => ( { element: c, looks: [ 'background' ] } ) ), ...b.dots.map( ( d ) => ( { element: d, looks: [ 'background' ] } ) ) ], kids, calibration, finder } );

test( 'MUST FAIL: a colour dot inside a chip that two nested parts fit pairs with no part outside both, so the chip row is not the options column', () => {
	const made = pair( builder() );
	const slotOf = ( key ) => Object.keys( made.slots ).filter( ( s ) => made.slots[ s ].tpl === key );
	assert.deepEqual( slotOf( 'Root/5#0' ), [], 'the chip\'s dot is not the stock line\'s dot' );
	assert.ok( ! Object.keys( made.slots ).some( ( s ) => s.includes( 'p:nth-of-type' ) ), JSON.stringify( made.slots ) );
	assert.deepEqual( slotOf( 'Root/3#0' ), [], 'the row of chips is not the options column' );
	assert.ok( ! ( '.col' in made.slots ), JSON.stringify( made.slots ) );
} );

test( 'negative control: a dot whose holder is a single part (the stock line drawn as a line of words) still pairs with that part\'s dot', () => {
	const b = builder();
	const line = el( 'Root/7#0', 'p', [ el( 'Root/8#0', 'span', [], { w: 10, h: 10 } ) ], { words: 'In stock', w: 600, h: 20 } );
	const copy = el( 'Root/7#1', 'p', [ el( 'Root/8#1', 'span', [], { w: 10, h: 10 } ) ], { words: 'In stock', w: 600, h: 20 } );
	b.host.kids.push( line, copy );
	const made = pairAbsorbed( { host: b.host, absorbed: [ line, copy, line.kids[ 0 ], copy.kids[ 0 ] ].map( ( element ) => ( { element, looks: [ 'background' ] } ) ), kids, calibration: CAL, finder } );
	assert.deepEqual( made.slots[ `${ LINE( 1 ) } > .dot` ], { tpl: 'Root/8#0' }, JSON.stringify( made.slots ) );
} );

test( 'negative control: a chip that one part fits keeps its dot bound to that part, as before', () => {
	const one = { elements: Object.fromEntries( Object.entries( ELEMENTS ).filter( ( [ k ] ) => ! k.includes( '.focus' ) ) ), settings: Object.fromEntries( Object.entries( SETTINGS ).filter( ( [ k ] ) => 'focusBg' !== k ) ) };
	const made = pair( builder(), one );
	assert.ok( ! Object.keys( made.slots ).some( ( s ) => s.includes( 'p:nth-of-type' ) ), JSON.stringify( made.slots ) );
} );

// A timeline's entries: a line holding a node and a body, the body a title; the draft's entry wraps its date and title in one box.
const TL = ( k ) => `.col > .lines > .line:nth-of-type(${ k })`;
const TIMELINE = {
	elements: { '': at( 'div', 1240 ), '.col': at( 'div', 600 ), '.col > .lines': at( 'div', 600 ), ...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [
		[ TL( k ), at( 'div', 600, { 'border-top-width': '1px' } ) ],
		[ `${ TL( k ) } > .node`, at( 'div', 40, { 'background-color': 'rgb(1, 1, 1)' } ) ],
		[ `${ TL( k ) } > .body`, at( 'div', 500, { 'background-color': 'rgb(2, 2, 2)' } ) ],
		[ `${ TL( k ) } > .date`, at( 'span', 50 ) ],
		[ `${ TL( k ) } > .body > .title`, at( 'h3', 400 ) ],
	] ) ) },
	settings: Object.fromEntries( [ [ 'lineBorder', '', 'border-top-color' ], [ 'nodeBg', ' > .node', 'background-color' ], [ 'bodyBg', ' > .body', 'background-color' ], [ 'dateColour', ' > .date', 'color' ] ].map( ( [ n, sub, property ] ) => [ n, { slot: `${ TL( 1 ) }${ sub }`, slots: [ `${ TL( 1 ) }${ sub }`, `${ TL( 2 ) }${ sub }` ], property } ] ) ),
};

test( 'negative control: a wrapper that is no button bounds nothing while several parts fit it (its contents settle it), so a timeline entry pairs as before', () => {
	const items = [ 0, 1 ].map( ( i ) => el( `Root/2#${ i }`, 'div', [ el( `Root/3#${ i }`, 'div', [ el( `Root/4#${ i }`, 'span', [], { words: '1999', w: 50, h: 20 } ), el( `Root/5#${ i }`, 'h3', [], { words: 'Founded', w: 400, h: 30 } ) ], { w: 500, h: 80 } ) ], { w: 600, h: 100 } ) );
	const host = el( 'Root/1#0', 'div', items, { w: 600, h: 300 } );
	const made = pairAbsorbed( { host, absorbed: items.flatMap( ( i ) => [ i, i.kids[ 0 ], ...i.kids[ 0 ].kids ] ).map( ( element ) => ( { element, looks: [ 'background' ] } ) ), kids, calibration: TIMELINE, finder } );
	assert.deepEqual( [ made.slots, made.ambiguous.map( ( a ) => a.key ).sort() ], [ {}, [ 'Root/2#0', 'Root/2#1', 'Root/3#0', 'Root/3#1', 'Root/4#0', 'Root/4#1', 'Root/5#0', 'Root/5#1' ] ] );
} );
