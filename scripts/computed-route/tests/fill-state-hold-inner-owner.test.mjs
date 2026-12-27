// A resting setting written from another element (lib/fill-ancestor.mjs: a form's field ground, written from a block inside it) is not
// carried into the hold of this element's own state look (lib/fill-state.mjs::holdSlots): Mama's contact
// form, whose fields' cream ground was written on the form, held the fields' focus ground at the form root's transparent one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { holdDefaults } from '../lib/fill-state.mjs';
import { recordOwner } from '../lib/fill-resolve-element.mjs';

const W = [ 375, 768, 1440 ];
const FIELD = '.sgs-form__inner > .sgs-form-field:nth-of-type(2) > .sgs-form-field__input';
const INNER = '.sgs-form__inner';
const at = ( slot, state ) => ( { slot, slots: [ slot ], property: 'background-color', state, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], look: state ? { [ slot ]: { 'background-color': Object.fromEntries( W.map( ( w ) => [ w, 'rgb(255, 255, 255)' ] ) ) } } : {} } );
const cal = { block: 'sgs/form', elements: {}, settings: { fieldBackground: at( FIELD, null ), fieldFocusBackground: at( FIELD, 'focus' ) }, discovered: {} };

// The form's hold with its field ground written from the element at `from`.
function hold( from, target = 0 ) {
	const node = { name: 'sgs/form', attributes: { fieldBackground: '#fffaf0' }, innerBlocks: [] };
	const rec = { index: 0, name: 'sgs/form', targets: [ { id: 't', slot: '' }, { id: 'i', slot: INNER } ] };
	recordOwner( { flat: [ node ], out: {} }, rec, { slot: from }, 'background-color', 'fieldBackground', true );
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { t: { tag: 'form', styles: { 'background-color': 'rgba(0, 0, 0, 0)' } }, i: { tag: 'div', styles: { 'background-color': 'rgb(255, 250, 240)' } } } ] ) ) };
	const snapshot = { palette: [], spacing: [], fontSizes: [] };
	holdDefaults( { node, ref: 'cr-ref-x-0', rec, target: rec.targets[ target ], cal, db: openDb(), snapshot, reads, drafts: new Map(), held: new Set( [ 'focus' ] ), interaction: new Set( [ 'focus' ] ) } );
	return node.attributes.fieldFocusBackground;
}

test( 'MUST FAIL: a setting written for an inner block\'s element is not held at this block\'s own resting value', () => {
	assert.equal( hold( FIELD ), undefined );
	assert.notEqual( hold( '' ), undefined, 'negative control: written from the block\'s own element, its state setting is held' );
	assert.equal( hold( INNER ), undefined, 'written from another element the block reads: that element holds it with its own value (a reviewer\'s initials, whose ground is not the circle\'s or the card\'s)' );
	assert.notEqual( hold( INNER, 1 ), undefined, 'negative control: the element it was written from holds it' );
} );
