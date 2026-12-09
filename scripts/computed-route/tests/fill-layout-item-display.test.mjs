// A layout setting calibration discovered painting `display` is asked at the element laying out the block's children, never
// at one copy of a repeated item (lib/fill-resolve-state.mjs::alternateSlots). Indus's "How to open a trade account" steps are a
// three-column grid; process steps' `list` layout paints each step `display: grid`, so the root's grid was written as the
// vertical list layout (2026-11-19).
import test from 'node:test';
import assert from 'node:assert/strict';
import { alternateSlots } from '../lib/fill-resolve-state.mjs';

const ITEM = ( n ) => `.sgs-process-steps__step:nth-of-type(${ n })`;
const cal = { discovered: {
	layout: { display: { slots: [ ITEM( 1 ), ITEM( 2 ), ITEM( 3 ) ], values: { list: { 1440: 'grid' } } } },
	columns: { display: { slots: [ '.sgs-x__grid' ], values: { grid: { 1440: 'grid' } } } },
} };

test( 'MUST FAIL: a repeated item\'s display is never an alternate slot for the read element\'s display', () => {
	assert.deepEqual( alternateSlots( cal, 'display', { 1440: 'grid' } ), [ '.sgs-x__grid' ] );
} );

test( 'negative control: the element laying out the children stays an alternate, and a hide keeps none', () => {
	assert.ok( alternateSlots( cal, 'display', { 1440: 'grid' } ).includes( '.sgs-x__grid' ) );
	assert.deepEqual( alternateSlots( cal, 'display', { 375: 'none', 1440: 'grid' } ), [] );
	assert.deepEqual( alternateSlots( { discovered: { a: { display: { slots: [ '.inner:nth-of-type(2) > .grid' ] } } } }, 'display', { 1440: 'flex' } ), [ '.inner:nth-of-type(2) > .grid' ], 'an element inside an item is not the item' );
} );

// An accordion's closed row is one block box holding its header, a flex row: the read of the row's layout follows that single
// child (parity/lib/paint.mjs::layoutElement) and gives the header's `align-items: center` and `justify-content: space-between`.
// The block's alignItems and justifyContent paint its root, the list holding every row; written there, the closed rows shrank
// to their content (Mama's Munches home and contact FAQs, 2026-12-09: 457px against the draft's 706px).
const ROW = '.sgs-container:nth-of-type(2)';
const list = { settings: {
	alignItems: { slot: '', slots: [ '' ], property: 'align-items', state: null, forms: [], effects: [], tiers: [ [] ] },
	justifyContent: { slot: '', slots: [ '' ], property: 'justify-content', state: null, forms: [], effects: [], tiers: [ [] ] },
	gap: { slot: '.sgs-accordion__content-band', slots: [ '.sgs-accordion__content-band' ], property: 'column-gap', state: null, forms: [], effects: [], tiers: [ [] ] },
	fontSize: { slot: '', slots: [ '' ], property: 'font-size', state: null, forms: [], effects: [], tiers: [ [] ], reaches: [ '', ROW ] },
}, elements: {} };

test( 'MUST FAIL: a layout property read on a part is never written on a slot holding that part', () => {
	assert.deepEqual( alternateSlots( list, 'align-items', { 1440: 'center' }, [ '', ROW ], ROW ), [] );
	assert.deepEqual( alternateSlots( list, 'justify-content', { 1440: 'space-between' }, [ '', ROW, `${ ROW } > .sgs-accordion-item__header` ], `${ ROW } > .sgs-accordion-item__header` ), [] );
} );

test( 'negative controls: a layout read on the root still reaches an inner part, an inherited property still reaches its ancestor, and one box stays one box', () => {
	assert.deepEqual( alternateSlots( list, 'column-gap', { 1440: '16px' }, [ '' ], '' ), [ '.sgs-accordion__content-band' ] );
	assert.ok( alternateSlots( list, 'font-size', { 1440: '19px' }, [ '', ROW ], ROW ).includes( '' ), 'an inherited value set on an ancestor reaches the part' );
	const band = { ...list, elements: { '': { 375: { width: '300px', height: '40px' }, 768: { width: '600px', height: '40px' }, 1440: { width: '900px', height: '40px' } }, '.sgs-x__inner': { 375: { width: '300px', height: '40px' }, 768: { width: '600px', height: '40px' }, 1440: { width: '900px', height: '40px' } } } };
	assert.deepEqual( alternateSlots( band, 'align-items', { 1440: 'center' }, [ '', '.sgs-x__inner' ], '.sgs-x__inner' ), [ '' ], 'a wrapper and its content band measured as one box' );
} );

// A holder below the root (a list wrapper) is a holder too, and a read on a slot is never cut from that slot's own setting.
const LIST = '.sgs-accordion__list';
const nested = { settings: {
	alignItems: { slot: '', slots: [ '' ], property: 'align-items', state: null, forms: [], effects: [], tiers: [ [] ] },
	listAlign: { slot: LIST, slots: [ LIST ], property: 'align-items', state: null, forms: [], effects: [], tiers: [ [] ] },
}, elements: {} };

test( 'MUST FAIL: an inner wrapper holding the read part is no alternate either', () => {
	assert.deepEqual( alternateSlots( nested, 'align-items', { 1440: 'center' }, [ '', `${ LIST } > .row` ], `${ LIST } > .row` ), [] );
} );

test( 'negative control: a layout read on a slot keeps the setting on that slot', () => {
	assert.ok( alternateSlots( nested, 'align-items', { 1440: 'center' }, [ '' ], '' ).includes( '' ), 'the root read keeps the root setting' );
	assert.ok( alternateSlots( nested, 'align-items', { 1440: 'center' }, [ '', LIST ], LIST ).includes( LIST ), 'the list read keeps the list setting' );
} );
