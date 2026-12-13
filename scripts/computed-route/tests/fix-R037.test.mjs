// Fix card R037: a held setting's calibration read is kept per slot, so a strip's max-width is written. The record of sgs/brand-strip
// holds ONE read per setting value for the union of the slots the value changed (lib/calibrate.mjs::discoverEffects keeps the last
// slot's read; tools/site-look-bridge.mjs::foldReadings stores values[value] = that read), so lib/equal-context.mjs::heldPainters hands
// the item slots' max-width `none` to the root, whose true cap is calc(columns x tile cap ...): Fill judges the draft's `none` equal and
// the strip stays 1298px (IN-062). The record keeps each slot's own read, discovered[attr][prop].values[value][slot] = { width: read },
// and heldPainters takes the read for the node's own slot: the root has none, each item has its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heldPainters } from '../lib/equal-context.mjs';

const ROOT = '';
const ITEM1 = '.sgs-brand-strip__list > .sgs-brand-strip__item:nth-of-type(1)';
const ITEM2 = '.sgs-brand-strip__list > .sgs-brand-strip__item:nth-of-type(2)';
const CAP = 'calc(5 * 150px + 4 * 24px)';
// brandDisplay 'logo-else-text' changed the two item slots only (max-width none there); the root keeps its static-mode cap.
const cal = { discovered: { brandDisplay: { 'max-width': { slots: [ ROOT, ITEM1, ITEM2 ], values: { 'logo-else-text': { [ ITEM1 ]: { 1440: 'none' }, [ ITEM2 ]: { 1440: 'none' } } } } } } };
const schema = { brandDisplay: { default: 'logo' } };
const held = { brandDisplay: 'logo-else-text' };

test( 'MUST FAIL: the held setting\'s read is the item slot\'s own: an item gets the `none` it was read painting', () => {
	const got = heldPainters( cal, schema, held, ITEM1, 'max-width', 1440, CAP );
	assert.equal( got.length, 1, `heldPainters at the item slot returned ${ JSON.stringify( got ) }` );
	assert.equal( got[ 0 ].attr, 'brandDisplay' );
} );

test( 'negative control: the root, which no slot read painted, takes no read from the items', () => {
	const got = heldPainters( cal, schema, held, ROOT, 'max-width', 1440, CAP );
	assert.deepEqual( got, [], `heldPainters at the root returned ${ JSON.stringify( got ) }` );
} );

test( 'negative control: a held setting left at its default has no read at any slot', () => {
	assert.deepEqual( heldPainters( cal, schema, { brandDisplay: 'logo' }, ITEM1, 'max-width', 1440, CAP ), [] );
} );
