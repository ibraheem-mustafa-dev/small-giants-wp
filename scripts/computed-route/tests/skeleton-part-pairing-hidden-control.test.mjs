// The general pairing (lib/skeleton-part-pairing.mjs::pairAbsorbed): a draft control showing words is never the bare input a
// block hides behind the option it draws. A pick builder's chip (a button holding a colour dot and its name) fitted both the
// option picker's option (a label holding the pill) and the option's hidden radio (an input holding only its ::placeholder), so
// no part was chosen and the chips' colours were never read (Mama's Build your Zookie: "Root/74#0 fits several measured parts
// ... .sgs-option-picker__option:nth-of-type(n) | ... > .sgs-focus-source"). MUST FAIL before the rule: the chip stays
// ambiguous. Negative controls: a wordless control still sees both parts, and an input that holds a part keeps its place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag, width, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', display: 'block', width, height: 'auto', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const OPT = ( k ) => `.col > .picker > .opts > .opt:nth-of-type(${ k })`;
// An option picker as the block draws it: each option a label holding its radio (an input sized by the browser, with the
// ::placeholder it gives it) and its pill of words (a text span holding the option's label).
const elements = ( inputHolds = false ) => ( {
	'': at( 'div', 'auto' ),
	'.col': at( 'div', 'auto' ),
	'.col > .picker': at( 'fieldset', 'auto' ),
	'.col > .picker > .opts': at( 'div', 'auto', { display: 'grid' } ),
	...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [
		[ OPT( k ), at( 'label', '100%', { display: 'flex' } ) ],
		[ `${ OPT( k ) } > .radio`, at( 'input', 'auto' ) ],
		[ `${ OPT( k ) } > .radio::placeholder`, { 1440: { opacity: '1', float: 'none' } } ],
		...( inputHolds ? [ [ `${ OPT( k ) } > .radio > .mark`, at( 'span', 'auto' ) ] ] : [] ),
		[ `${ OPT( k ) } > .pill`, at( 'span', '100%' ) ],
		[ `${ OPT( k ) } > .pill > .text`, at( 'span', 'auto' ) ],
		[ `${ OPT( k ) } > .pill > .text > .label`, at( 'span', 'auto' ) ],
	] ) ),
} );
const SETTINGS = {
	optionBg: { slot: OPT( 1 ), slots: [ OPT( 1 ), OPT( 2 ) ], property: 'background-color' },
	optionBorder: { slot: OPT( 1 ), slots: [ OPT( 1 ), OPT( 2 ) ], property: 'border-top-color' },
	pillFontSize: { slot: `${ OPT( 1 ) } > .pill`, slots: [ `${ OPT( 1 ) } > .pill`, `${ OPT( 2 ) } > .pill` ], property: 'font-size' },
	pillRadius: { slot: `${ OPT( 1 ) } > .pill`, slots: [ `${ OPT( 1 ) } > .pill`, `${ OPT( 2 ) } > .pill` ], property: 'border-radius' },
	labelWeight: { slot: `${ OPT( 1 ) } > .pill > .text > .label`, slots: [ `${ OPT( 1 ) } > .pill > .text > .label` ], property: 'font-weight' },
};
const cal = ( inputHolds ) => ( { elements: elements( inputHolds ), settings: SETTINGS } );

const el = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: extra.w ?? 100, h: extra.h ?? 40 } }, position: { 1440: 'static' }, words: extra.words ?? '', attrs: {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );
// The draft: a row of chips, each a button holding a colour dot and the chip's name.
const chips = ( words = [ 'Vanilla', 'Mango' ] ) => {
	const buttons = [ 0, 1 ].map( ( i ) => el( `Root/4#${ i }`, 'button', [ el( `Root/5#${ i }`, 'span', [], { w: 22, h: 22 } ) ], { words: words[ i ], w: 130, h: 48 } ) );
	const row = el( 'Root/3#0', 'div', buttons, { w: 600, h: 48 } );
	return { host: el( 'Root/1#0', 'div', [ row ], { w: 1240, h: 400 } ), buttons };
};
const pair = ( b, calibration ) => pairAbsorbed( { host: b.host, absorbed: b.buttons.map( ( element ) => ( { element, looks: [ 'background', 'border' ] } ) ), kids, calibration, finder } );
const slotOf = ( made, key ) => Object.keys( made.slots ).filter( ( s ) => made.slots[ s ].tpl === key );

test( 'MUST FAIL: a chip showing words is the option the block draws, never the hidden input inside it', () => {
	const made = pair( chips(), cal( false ) );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [ OPT( 1 ) ], JSON.stringify( made ) );
	assert.deepEqual( slotOf( made, 'Root/4#1' ), [ OPT( 2 ) ] );
	assert.ok( ! made.ambiguous.some( ( a ) => 'Root/4#0' === a.key ), 'the chip is no longer ambiguous' );
} );

test( 'negative control: a wordless control (an icon button) still sees both parts, so it stays unpaired', () => {
	const made = pair( chips( [ '', '' ] ), cal( false ) );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [] );
} );

test( 'negative control: an input that holds a part of its own is no bare input, so both parts still fit', () => {
	const made = pair( chips(), cal( true ) );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [], JSON.stringify( made.slots ) );
} );
