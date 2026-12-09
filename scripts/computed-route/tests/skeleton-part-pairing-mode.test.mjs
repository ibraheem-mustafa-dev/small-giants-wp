// The general pairing (lib/skeleton-part-pairing.mjs::drawnAs): a node in a mode is paired with the parts that mode draws. A
// buy box in Pick a set mode (`buyboxLayout` `configurator`) hides the main layout's variation picker and draws its pick
// groups, which the look holds only as conditional parts; the pairing read the default parts first, so a pick builder's chip
// was paired with the main layout's picker option, whose settings paint nothing in Pick a set mode, and its colours were never
// read (Mama's Build your Zookie: "Root/74#0 is sgs/buybox's part .sgs-buybox__config-col > .sgs-option-picker > ... and no
// setting of that part paints border/radius/padding/background/shadow"). MUST FAIL before the rule: the chip takes the
// hidden picker's option, and a part the mode hides is never a candidate. Negative controls: a node without the mode keeps the
// default picker, and a show/hide switch (a presence key without "=") swaps nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const at = ( tag, width, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', display: 'block', width, height: 'auto', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const OPT = ( k ) => `.col > .picker > .opts > .opt:nth-of-type(${ k })`;
const GOPT = ( k ) => `.col > .pick > .gopts > .gopt:nth-of-type(${ k })`;
const ELEMENTS = {
	'': at( 'div', 'auto' ),
	'.col': at( 'div', 'auto' ),
	'.col > .picker': at( 'fieldset', 'auto' ),
	'.col > .picker > .opts': at( 'div', 'auto', { display: 'grid' } ),
	...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [ [ OPT( k ), at( 'label', '100%', { display: 'flex' } ) ], [ `${ OPT( k ) } > .pill`, at( 'span', '100%' ) ] ] ) ),
};
const COND = {
	'.col > .pick': { tag: 'div' },
	'.col > .pick > .gopts': { tag: 'div' },
	...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [ [ GOPT( k ), { tag: 'label' } ], [ `${ GOPT( k ) } > .pill`, { tag: "span" } ] ] ) ),
};
const SETTINGS = {
	optionBg: { slot: OPT( 1 ), slots: [ OPT( 1 ), OPT( 2 ) ], property: 'background-color' },
	optionBorder: { slot: OPT( 1 ), slots: [ OPT( 1 ), OPT( 2 ) ], property: 'border-top-color' },
	pickBg: { slot: GOPT( 1 ), slots: [ GOPT( 1 ), GOPT( 2 ) ], property: 'background-color' },
	pickBorder: { slot: GOPT( 1 ), slots: [ GOPT( 1 ), GOPT( 2 ) ], property: 'border-top-color' },
};
const MODE = { shows: Object.keys( COND ), hides: [ '.col > .picker' ] };
const cal = ( presence = { 'layout=pick': MODE } ) => ( { elements: ELEMENTS, conditionalParts: COND, settings: SETTINGS, presence } );

const el = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: extra.w ?? 100, h: extra.h ?? 40 } }, position: { 1440: 'static' }, words: extra.words ?? '', attrs: {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );
const chips = () => {
	const buttons = [ 0, 1 ].map( ( i ) => el( `Root/4#${ i }`, 'button', [ el( `Root/5#${ i }`, 'span', [], { w: 22, h: 22 } ) ], { words: [ 'Vanilla', 'Mango' ][ i ], w: 130, h: 48 } ) );
	return { host: el( 'Root/1#0', 'div', [ el( 'Root/3#0', 'div', buttons, { w: 600, h: 48 } ) ], { w: 1240, h: 400 } ), buttons };
};
const pair = ( calibration, attributes ) => {
	const b = chips();
	return pairAbsorbed( { host: b.host, absorbed: b.buttons.map( ( element ) => ( { element, looks: [ 'background', 'border' ] } ) ), kids, calibration, finder, attributes } );
};
const slotOf = ( made, key ) => Object.keys( made.slots ).filter( ( s ) => made.slots[ s ].tpl === key );

test( 'MUST FAIL: a node in a mode pairs its chip with the part that mode draws, not the part it hides', () => {
	const made = pair( cal(), { layout: 'pick' } );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [ GOPT( 1 ) ], JSON.stringify( made ) );
	assert.deepEqual( slotOf( made, 'Root/4#1' ), [ GOPT( 2 ) ] );
} );

test( 'negative control: a node without the mode keeps the default picker', () => {
	const made = pair( cal(), { layout: 'main' } );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [ OPT( 1 ) ], JSON.stringify( made ) );
} );

test( 'negative control: a show/hide switch (a presence key without "=") swaps nothing', () => {
	const made = pair( cal( { layout: MODE } ), { layout: true } );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [ OPT( 1 ) ], JSON.stringify( made ) );
} );

test( 'MUST FAIL: a part the mode hides is never a candidate, even when nothing else fits', () => {
	const made = pair( { ...cal( { 'layout=pick': { shows: [], hides: [ '.col > .picker' ] } } ), conditionalParts: {} }, { layout: 'pick' } );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [], JSON.stringify( made.slots ) );
} );
