// R149 (IN-149, B2-c): a textarea's character counter. (1) The draft's "0 / 800" counter, a small span inside the textarea's field wrapper,
// is the draft element of the calibrated counter part, so Fill reads its size and colour there (derived kind 'counter'). (2) A draft
// textarea that has a length cap and draws no counter writes showCounter false (the block's default prints one).
// Entry points: lib/fill-derived-slots.mjs::deriveSlotTargets and lib/fill-form.mjs::formFieldWrites. Clone side unverified.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { deriveSlotTargets } from '../lib/fill-derived-slots.mjs';
import { formFieldWrites } from '../lib/fill-form.mjs';
import { openDb } from '../lib/db.mjs';

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const el = ( key, parentKey, tag, words = '', attrs = {} ) => ( { key, parentKey, depth: parentKey ? 1 : 0, tag, template: 'Root', tpl: num( key ), attrs, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: { 375: { x: 0, y: 0, w: 300, h: 100 }, 768: { x: 0, y: 0, w: 300, h: 100 }, 1440: { x: 0, y: 0, w: 300, h: 100 } }, visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} } );
const model = ( elements ) => inventoryModel( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const set = ( slot, property ) => ( { slot, property } );
const COUNTER = '.sgs-form-field__counter';
const TEXTAREA = { settings: { counterFontSize: set( COUNTER, 'font-size' ), counterColour: set( COUNTER, 'color' ) }, elements: { '': {}, [ COUNTER ]: {} } };

test( 'a "0 / 800" span in the textarea\'s field wrapper is the draft element of the counter part', () => {
	const m = model( [ el( 'Root/1#0', null, 'div' ), el( 'Root/2#0', 'Root/1#0', 'textarea' ), el( 'Root/3#0', 'Root/1#0', 'span', '0 / 800' ) ] );
	const nodes = [ { index: 0, name: 'sgs/form-field-textarea', children: [], targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/2#0' }, scoped: false } ] } ];
	const { derived } = deriveSlotTargets( { nodes, calFor: () => TEXTAREA, m } );
	assert.deepEqual( derived.map( ( d ) => [ d.slot, d.kind ] ), [ [ COUNTER, 'counter' ] ], `derived: ${ JSON.stringify( derived ) }` );
	assert.deepEqual( nodes[ 0 ].targets.find( ( t ) => COUNTER === t.slot )?.finder, { tpl: 'Root/3#0' } );
} );

test( 'a textarea with a length cap whose draft draws no counter writes showCounter false', () => {
	const db = openDb();
	const out = formFieldWrites( { db, block: 'sgs/form-field-textarea', attributes: {}, el: { tag: 'textarea', maxlength: '800' } } );
	assert.deepEqual( out.writes.find( ( w ) => 'showCounter' === w.attr ), { attr: 'showCounter', value: false, merge: 'replace' }, `writes: ${ JSON.stringify( out.writes ) }` );
	// Negative control: a draft that draws the counter keeps showCounter on (the default), so nothing is written for it.
	const drawn = formFieldWrites( { db, block: 'sgs/form-field-textarea', attributes: {}, el: { tag: 'textarea', maxlength: '800', counterMax: 800 } } );
	assert.equal( drawn.writes.some( ( w ) => 'showCounter' === w.attr && false === w.value ), false );
} );

test( 'negative control: a leaf whose words are not an "n / max" counter, or one outside the field wrapper, is no counter part', () => {
	const none = ( elements ) => deriveSlotTargets( { nodes: [ { index: 0, name: 'sgs/form-field-textarea', children: [], targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/2#0' }, scoped: false } ] } ], calFor: () => TEXTAREA, m: model( elements ) } ).derived;
	assert.deepEqual( none( [ el( 'Root/1#0', null, 'div' ), el( 'Root/2#0', 'Root/1#0', 'textarea' ), el( 'Root/3#0', 'Root/1#0', 'span', 'Your message' ) ] ), [] );
	// A counter that sits beside another field's control belongs to that field group, not this control's.
	assert.deepEqual( none( [ el( 'Root/1#0', null, 'div' ), el( 'Root/4#0', 'Root/1#0', 'div' ), el( 'Root/2#0', 'Root/4#0', 'textarea' ), el( 'Root/5#0', 'Root/1#0', 'textarea' ), el( 'Root/3#0', 'Root/1#0', 'span', '0 / 800' ) ] ), [] );
} );

test( 'a counter drawn one level above the control (beside the label, not the control) is still the counter part', () => {
	const m = model( [ el( 'Root/1#0', null, 'div' ), el( 'Root/4#0', 'Root/1#0', 'div' ), el( 'Root/2#0', 'Root/4#0', 'textarea' ), el( 'Root/3#0', 'Root/1#0', 'span', '0 / 800' ) ] );
	const nodes = [ { index: 0, name: 'sgs/form-field-textarea', children: [], targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/2#0' }, scoped: false } ] } ];
	deriveSlotTargets( { nodes, calFor: () => TEXTAREA, m } );
	assert.deepEqual( nodes[ 0 ].targets.find( ( t ) => COUNTER === t.slot )?.finder, { tpl: 'Root/3#0' } );
} );
