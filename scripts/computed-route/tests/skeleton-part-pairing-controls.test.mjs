// The controls a block draws itself (block.json builtinButtons and carouselDots) in the general pairing
// (lib/skeleton-part-pairing.mjs::withoutUnprintedControls): a draft element is one only where the node prints it. Each test
// names the mutation that makes it fail (skeleton-part-pairing-controls.mutations.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pairAbsorbed, withoutUnprintedControls } from '../lib/skeleton-part-pairing.mjs';
import { calPartsFor } from '../lib/skeleton-context.mjs';
import { declaredControls } from '../lib/fill-builtin-button.mjs';
import { writeRecordFixture } from '../lib/setting-record.mjs';

const at = ( tag ) => ( { 1440: { _tag: tag, _position: 'static', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px' } } );
const el = ( key, tag, kids = [], words = '' ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: 100, h: 40 } }, position: { 1440: 'static' }, words } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );

const NAV = '.sgs-container__scroll-nav';
const ARROW = ( k ) => `${ NAV } > .sgs-container__arrow:nth-of-type(${ k })`;
// The row's look as the setting record holds it: arrows only a page that switches them on draws.
const ROW = {
	elements: { '': at( 'div' ), '.sgs-container__inner': at( 'div' ) },
	conditionalParts: { [ NAV ]: { tag: 'div' }, [ ARROW( 1 ) ]: { tag: 'button' }, [ ARROW( 2 ) ]: { tag: 'button' }, [ `${ ARROW( 1 ) } > svg` ]: { tag: 'svg' } },
	settings: { arrowColourBackground: { slot: ARROW( 1 ), slots: [ ARROW( 1 ), ARROW( 2 ) ], property: 'background-color' } },
	text: {}, controls: declaredControls( 'sgs/container' ),
};
const pair = ( host, buttons, attributes, calibration = ROW ) => pairAbsorbed( { host, absorbed: buttons.map( ( element ) => ( { element, looks: [ 'background' ] } ) ), kids, calibration, attributes, finder } );
const arrowSlots = ( made ) => Object.keys( made.slots ).filter( ( s ) => s.includes( '__arrow' ) );

test( 'a stack of filter chips is not the row arrows, and each chip is named unpaired (MUST FAIL when every control is offered)', () => {
	const chips = [ 'Baby shower', 'Just had a baby', 'Sending love', 'The first 40 days' ].map( ( w, i ) => el( `Root/19#${ i }`, 'button', [], w ) );
	const made = pair( el( 'Root/17#0', 'div', [ el( 'Root/18#0', 'div', chips ) ] ), chips, { layout: 'stack' } );
	assert.deepEqual( arrowSlots( made ), [] );
	assert.deepEqual( made.unmatched.map( ( u ) => u.key ), chips.map( ( c ) => c.key ) );
} );

test( 'a filter side panel of buttons is not the row arrows (MUST FAIL when every control is offered)', () => {
	const buttons = [ 'Frame shape', 'Clear all' ].map( ( w, i ) => el( `Root/277#${ i }`, 'button', [], w ) );
	const made = pair( el( 'Root/269#0', 'aside', buttons ), buttons, { tagName: 'aside' } );
	assert.deepEqual( arrowSlots( made ), [] );
	assert.equal( made.unmatched.length, 2 );
} );

test( 'a row a rule switched the arrows on for takes the draft previous and next buttons as them (negative control, MUST FAIL when a switched-on control is dropped)', () => {
	const buttons = [ '←', '→' ].map( ( w, i ) => el( `Root/15${ i }#0`, 'button', [], w ) );
	const made = pair( el( 'Root/132#0', 'div', buttons ), buttons, { layout: 'grid', scrollArrows: true } );
	assert.deepEqual( arrowSlots( made ), [ ARROW( 1 ), ARROW( 2 ) ] );
} );

test( 'a control a mode draws is one in that mode only, and a text it needs is what the element gives (MUST FAIL when the mode is ignored)', () => {
	const cal = { elements: { '': at( 'div' ), '.sgs-gallery__arrow': at( 'button' ), '.sgs-gallery__dot': at( 'button' ) }, controls: declaredControls( 'sgs/gallery' ) };
	assert.deepEqual( Object.keys( withoutUnprintedControls( cal, { layout: { desktop: 'grid' } } ).elements ), [ '' ] );
	assert.deepEqual( Object.keys( withoutUnprintedControls( cal, { layout: { desktop: 'carousel' } } ).elements ), Object.keys( cal.elements ) );
	const flow = { elements: { '.sgs-choice-flow__skip': at( 'button' ), '.sgs-choice-flow__close': at( 'button' ) }, controls: declaredControls( 'sgs/choice-flow' ) };
	assert.deepEqual( Object.keys( withoutUnprintedControls( flow, {} ).elements ), [ '.sgs-choice-flow__skip' ] );
	assert.deepEqual( Object.keys( withoutUnprintedControls( flow, { showHeader: true } ).elements ), Object.keys( flow.elements ) );
} );

test( 'the arrows and dots wrappers go with the controls they hold, and a wrapper with a printed control stays (MUST FAIL when an empty wrapper is kept)', () => {
	const DOTS = `${ NAV } > .sgs-container__dots`;
	const cal = { ...ROW, conditionalParts: { ...ROW.conditionalParts, [ DOTS ]: { tag: 'div' }, [ `${ DOTS } > .sgs-container__dot:nth-of-type(1)` ]: { tag: 'button' } } };
	assert.deepEqual( Object.keys( withoutUnprintedControls( cal, {} ).conditionalParts ), [] );
	assert.deepEqual( Object.keys( withoutUnprintedControls( cal, { scrollArrows: true } ).conditionalParts ), Object.keys( ROW.conditionalParts ) );
	assert.deepEqual( Object.keys( withoutUnprintedControls( cal, {} ).elements ), Object.keys( ROW.elements ) );
} );

test( 'the parts a proposal pairs with carry the controls their block declares (MUST FAIL when they are not passed)', () => {
	const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sgs-ctrl-' ) );
	try {
		writeRecordFixture( dir, 'sgs/container', { block: 'sgs/container', settings: {}, elements: { '': at( 'div' ) } }, 'client-a' );
		assert.deepEqual( calPartsFor( 'client-a', dir )( 'sgs/container' ).controls.map( ( c ) => c.className ), [ 'sgs-container__arrow', 'sgs-container__dot' ] );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
