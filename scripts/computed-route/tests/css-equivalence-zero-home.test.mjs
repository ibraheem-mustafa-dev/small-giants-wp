// A zero the draft states is written to the one setting that paints that longhand on the element (lib/css-equivalence/effect.mjs::zeroHome,
// reached through lib/css-equivalence/index.mjs::consult): whatever such a setting emits from a value, 0 emits as 0, so the value needs no
// measured effect (FR-48-76 withholds only values it cannot predict). And a setting a block's part switch turns on holds the property the
// look part's settings paint at the switch's target part (lib/fill-switch-held.mjs::switchHeldBy).
// Tests marked MUST FAIL fail without the code they name. Planted calibrations; the framework DB is the committed one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zeroHome } from '../lib/css-equivalence/effect.mjs';
import { switchHeldBy } from '../lib/fill-switch-held.mjs';
import { allSwitches } from '../lib/skeleton-part-switch.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const BLOCK = 'sgs/nav-drawer-menu';
const ORNAMENT = '.bar > .item:nth-of-type(1) > .link > .ornament';
const set = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], property, state: null, ...extra } );
const cal = ( settings ) => ( { block: BLOCK, settings } );
const GAP = cal( { itemOrnamentGap: set( ORNAMENT, 'margin-right' ) } );
const homes = ( ...attrs ) => attrs.map( ( attr ) => ( { attr, via: 'property', name: 'margin-right' } ) );
const zero = { 375: '0px', 768: '0px' };
const ask = ( over = {} ) => zeroHome( { calibration: GAP, db, homes: homes( 'itemOrnamentGap' ), prop: 'margin-right', perWidth: zero, ...over } );

test( 'MUST FAIL: a zero at every width goes to the one plain-string setting that paints the longhand', () => {
	assert.deepEqual( ask(), { attr: 'itemOrnamentGap', value: '0px' } );
	assert.deepEqual( ask( { perWidth: { 1440: '0px' } } ), { attr: 'itemOrnamentGap', value: '0px' }, 'one stated width is enough' );
} );

test( 'negative controls: a non-zero or mixed value, a state, two homes, a tiered or object setting, a setting that paints more, and no width', () => {
	assert.equal( ask( { perWidth: { 375: '0px', 768: '4px' } } ), null, 'one width not zero' );
	assert.equal( ask( { perWidth: { 375: '8px' } } ), null );
	assert.equal( ask( { perWidth: {} } ), null, 'no width stated' );
	assert.equal( ask( { state: 'hover' } ), null );
	assert.equal( ask( { homes: homes( 'itemOrnamentGap', 'itemTextGap' ) } ), null, 'two settings reach it' );
	assert.equal( ask( { homes: [ { attr: 'itemOrnamentGap', via: 'effect', name: 'margin-right' } ] } ), null, 'a setting reaching it only through a side effect' );
	const object = cal( { itemGap: set( ORNAMENT, 'margin-right' ) } );
	assert.equal( ask( { calibration: object, homes: homes( 'itemGap' ) } ), null, 'itemGap takes a value for each device' );
	const wide = cal( { itemOrnamentGap: set( ORNAMENT, 'margin-right', { properties: [ 'margin-right', 'color' ] } ) } );
	assert.equal( ask( { calibration: wide } ), null, 'the setting paints a colour too' );
	assert.equal( ask( { calibration: cal( { notASetting: set( ORNAMENT, 'margin-right' ) } ), homes: homes( 'notASetting' ) } ), null, 'no such attribute' );
} );

const SW = allSwitches().find( ( s ) => s.block === BLOCK && 'caretBoxOnTrailingIcon' === s.switch );
const TRAIL = `.bar > .item:nth-of-type(1) > .link > ${ SW?.targetSelector }`;
const LOOK = `.bar > .item:nth-of-type(3) > .accordion > ${ SW?.lookSelector }`;
const swCal = cal( { itemCaretColour: set( LOOK, 'color' ), itemCaretSize: set( LOOK, 'width' ) } );
const held = ( over = {} ) => switchHeldBy( { cal: swCal, block: BLOCK, attributes: { caretBoxOnTrailingIcon: true }, slot: TRAIL, prop: 'color', ...over } );

test( 'MUST FAIL: with the switch on, the look setting that paints the property at the look part holds it at the target part', () => {
	assert.ok( SW, 'the committed part switch is on the nav drawer menu' );
	assert.deepEqual( held(), { attr: 'itemCaretColour', switch: 'caretBoxOnTrailingIcon' } );
	assert.deepEqual( held( { prop: 'width' } ), { attr: 'itemCaretSize', switch: 'caretBoxOnTrailingIcon' } );
} );

test( 'negative controls: switch off, another block, another property, a state, or a slot that is not the target part holds nothing', () => {
	assert.equal( held( { attributes: {} } ), null, 'switch off' );
	assert.equal( held( { attributes: { caretBoxOnTrailingIcon: false } } ), null );
	assert.equal( held( { block: 'sgs/nav-drawer' } ), null );
	assert.equal( held( { prop: 'background-color' } ), null, 'no look setting paints it' );
	assert.equal( held( { state: 'hover' } ), null );
	assert.equal( held( { slot: '.bar > .item:nth-of-type(1) > .link' } ), null, 'the row itself' );
	assert.equal( held( { cal: cal( { itemCaretColour: set( LOOK, 'color', { state: 'hover' } ) } ) } ), null, 'a setting of the hover look only' );
} );
