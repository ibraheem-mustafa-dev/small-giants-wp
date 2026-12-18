// A part-look value of a calibrated block is Fill's own pairing's only while Fill read the element it paints. A setting Fill's report
// lists as unread (no draftSlots finder names its element: the buy box's main photo frame, its picker box) was never read, so
// part-look is its only reader and its value is written (lib/fill-part-look-modes.mjs::pairedByFill `unread`). Turns red under
// tests/fill-part-look-unread.mutations.json (from scripts/computed-route: node tools/mutate.mjs . tests/fill-part-look-unread.mutations.json
// tests/fill-part-look-unread.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { modeWrites, pairedByFill } from '../lib/fill-part-look-modes.mjs';

const look = ( attr, value, part, property, extra = {} ) => ( { attr, value, part, property, draft: { 1440: value }, defaultNotRead: true, ...extra } );
const CAL = { settings: { mainBorderColour: { slot: '.frame' }, mainBorderColourHover: { slot: '.frame' }, titleFontSize: { slot: '.title' }, pickerBoxRadius: { slot: '.box' } } };
const UNREAD = [ { block: 'sgs/buybox', kind: 'element', slot: '.frame', settings: [ 'mainBorderColour', 'mainBorderColourHover' ] }, { block: 'sgs/other', kind: 'element', slot: '.box', settings: [ 'pickerBoxRadius' ] } ];

test( 'MUST FAIL: pairedByFill is false for a calibrated setting Fill\'s report lists as unread on a node of the block, true for one it read', () => {
	const w = ( attr, extra = {} ) => ( { attr, ...extra } );
	assert.equal( pairedByFill( 'sgs/buybox', CAL, w( 'titleFontSize' ), UNREAD ), true, 'read by Fill: Fill\'s own pairing\'s' );
	assert.equal( pairedByFill( 'sgs/buybox', CAL, w( 'mainBorderColour' ), UNREAD ), false, 'listed unread: part-look is the only reader' );
	assert.equal( pairedByFill( 'sgs/buybox', CAL, w( 'mainBorderColourUnit', { companionOf: 'mainBorderColour' } ), UNREAD ), false, 'and so is its companion' );
	assert.equal( pairedByFill( 'sgs/buybox', CAL, w( 'pickerBoxRadius' ), UNREAD ), true, 'another block\'s unread row does not count' );
	assert.equal( pairedByFill( 'sgs/buybox', CAL, w( 'mainBorderColour' ) ), true, 'with no unread list the calibration alone decides' );
} );

test( 'MUST FAIL: the buy box\'s unread frame look is written and its read title look is left to Fill', () => {
	const nodes = [ { index: 0, name: 'sgs/buybox', node: {} } ];
	const flat = [ { name: 'sgs/buybox', attributes: {} } ];
	const results = { product: { block: 'sgs/buybox', build: { writes: [
		look( 'mainBorderColour', 'mm-cocoa', 'main-photo-frame', 'border-color' ),
		look( 'titleFontSize', { desktop: 20 }, 'title', 'font-size' ),
	], gaps: [] } } };
	const out = modeWrites( { results, wanted: [ { surface: 'product', block: 'sgs/buybox', cross: false } ], nodes, flat, refOf: () => 'cr-ref-0', attrExists: () => true, pairedByFill: ( block, w ) => pairedByFill( block, CAL, w, UNREAD ) } );
	assert.deepEqual( out.writes.map( ( x ) => `${ x.attr }=${ JSON.stringify( x.after ) }` ), [ 'mainBorderColour="mm-cocoa"' ] );
	assert.equal( flat[ 0 ].attributes.titleFontSize, undefined );
} );
