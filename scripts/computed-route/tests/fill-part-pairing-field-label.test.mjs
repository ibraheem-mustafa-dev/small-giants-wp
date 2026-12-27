// lib/fill-part-pairing.mjs::unpairedPart on a form field's label: the field's own element is its control, so what is read there
// (a text input's 16px/400, its line box, its ink) is never a label setting. The label is read through the label finder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { reaskWithoutRefused, unpairedPart } from '../lib/fill-part-pairing.mjs';

const db = openDb();
const LABEL = '.sgs-form-field__label';
const INPUT = '.sgs-form-field__input';
const THREE = [ 375, 768, 1440 ];
const paint = () => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'font-size': '16px', 'font-weight': '400' } ] ) );
const at = ( slot, property ) => ( { slot, slots: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const calFor = ( block ) => ( { block, elements: { '': paint(), [ LABEL ]: paint() }, settings: { labelFontSize: at( LABEL, 'font-size' ), labelFontWeight: at( LABEL, 'font-weight' ) }, discovered: {} } );
const TEXT = 'sgs/form-field-text';
const finder = { from: 'fields', nth: 0 };
const INPUT_TARGETS = [ { id: '0:', slot: '', finder }, { id: `0:${ INPUT }`, slot: INPUT, finder } ];
const ask = ( { block = TEXT, attr = 'labelFontSize', readSlot = '', prop = 'font-size', value = '16px', targets = INPUT_TARGETS } = {} ) =>
	unpairedPart( { db, block, cal: calFor( block ), attr, readSlot, prop, value, targets } );

test( 'MUST FAIL: the input\'s own size is written to the label\'s size setting', () => {
	assert.match( String( ask() ), /^unpaired-part: labelFontSize paints the label part/ );
} );

test( 'second field: a message box\'s weight is not its label\'s', () => {
	assert.match( String( ask( { block: 'sgs/form-field-textarea', attr: 'labelFontWeight', prop: 'font-weight', value: '400' } ) ), /^unpaired-part/ );
} );

test( 'opposite: a value read at the label itself is written', () => {
	assert.equal( ask( { readSlot: LABEL, value: '15px', targets: [ ...INPUT_TARGETS, { id: `0:${ LABEL }`, slot: LABEL } ] } ), null );
} );

test( 'invented: an element the skeleton names as the field and its label at once is read for both', () => {
	assert.equal( ask( { targets: [ { id: '0:', slot: '', finder }, { id: `0:${ LABEL }`, slot: LABEL, finder } ] } ), null );
} );

test( 'opposite: a button\'s own element still carries its words\' setting', () => {
	const cal = { block: 'sgs/button', elements: { '': paint(), '.sgs-button__label': paint() }, settings: { labelFontSize: at( '.sgs-button__label', 'font-size' ) }, discovered: {} };
	assert.equal( unpairedPart( { db, block: 'sgs/button', cal, attr: 'labelFontSize', readSlot: '', prop: 'font-size', value: '16px', targets: [ { id: '0:', slot: '' } ] } ), null );
} );

test( "a field control's line height goes to the control's own setting when the label's is refused, its unit beside it or not", () => {
	const slots = [ '', '.sgs-form-field__label', '.sgs-form-field__input' ];
	const cal = { settings: {} };
	const label = { status: 'written', slot: '.sgs-form-field__label', writes: [ { attr: 'labelLineHeight', value: { desktop: 1.2 } }, { attr: 'labelLineHeightUnit', value: '' } ] };
	const input = { status: 'written', slot: '.sgs-form-field__input', writes: [ { attr: 'inputLineHeight', value: '1.2' } ] };
	const ask = ( left ) => ( left.includes( '.sgs-form-field__label' ) ? label : input );
	const res = reaskWithoutRefused( { res: label, slots, cal, refuses: ( w ) => 'labelLineHeight' === w.attr, ask } );
	assert.deepEqual( res, input );
} );
