// A form box the draft names in aria-label without drawing the name (a "What it's about" topic list): the name is the field's label, kept for
// screen readers only, by the field's labelStyle where the block has one, else its Additional CSS (rules.formControl.unseenLabel).
// Fixture: the careers form's inventory with a field's drawn words taken out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodes } from './fix-skeleton-helper.mjs';

// The inventory with the words of `drawn` removed and the control named in aria-label.
const unnamed = ( control, drawn, name ) => {
	const inv = fixture( 'form-field-anchor', 'form-careers.inventory.json' );
	const d = inv.elements.find( ( e ) => e.key === drawn );
	Object.assign( d, { words: '', allText: '' } );
	const c = inv.elements.find( ( e ) => e.key === control );
	c.attrs = { ...c.attrs, ...( name ? { 'aria-label': name } : {} ) };
	return inv;
};
const node = ( inv, key ) => nodes( propose( inv, { client: 'indus', surface: 'form-careers', kind: 'form' } ).skeleton )
	.find( ( n ) => /^sgs\/form-field-/.test( n.name ) && ( n.draftRef?.tpl === key || Object.values( n.draftSlots || {} ).some( ( f ) => f.tpl === key ) ) );

test( 'MUST FAIL: a list named only in aria-label takes the name as its label, hidden for sight by its own CSS', () => {
	const n = node( unnamed( 'Root/562#0', 'Root/556#3', 'What it\'s about' ), 'Root/562#0' );
	assert.equal( n.name, 'sgs/form-field-select' );
	assert.equal( n.attributes.label, 'What it\'s about' );
	assert.match( n.attributes.sgsCustomCss, /^\.sgs-form-field__label \{[^}]*clip: rect\(0, 0, 0, 0\)/ );
	assert.doesNotMatch( n.attributes.sgsCustomCss, /placeholder/, 'a list has no floating label to make room for' );
} );

test( 'MUST FAIL: a text box, whose label floats, also loses the room above it and shows its placeholder', () => {
	const n = node( unnamed( 'Root/560#0', 'Root/556#0', 'Your name' ), 'Root/560#0' );
	assert.equal( n.attributes.label, 'Your name' );
	assert.match( n.attributes.sgsCustomCss, /& \{ padding-top: 0; \}.*::placeholder/ );
} );

test( 'MUST FAIL: a block with its own label setting uses it, with no Additional CSS', () => {
	const n = node( unnamed( 'Root/568#0', 'Root/556#5', 'Your CV' ), 'Root/568#0' );
	assert.equal( n.name, 'sgs/form-field-file' );
	assert.equal( n.attributes.label, 'Your CV' );
	assert.equal( n.attributes.labelStyle, 'hidden' );
	assert.equal( n.attributes.sgsCustomCss, undefined );
} );

test( 'a box with a drawn label keeps it shown, whatever aria-label says', () => {
	const inv = fixture( 'form-field-anchor', 'form-careers.inventory.json' );
	inv.elements.find( ( e ) => 'Root/562#0' === e.key ).attrs[ 'aria-label' ] = 'Something else';
	const n = node( inv, 'Root/562#0' );
	assert.equal( n.attributes.label, 'Team' );
	assert.equal( n.attributes.sgsCustomCss, undefined );
} );

test( 'a box with no drawn label and no aria-label gets none', () => {
	const n = node( unnamed( 'Root/562#0', 'Root/556#3', '' ), 'Root/562#0' );
	assert.equal( n.attributes.label, undefined );
	assert.equal( n.attributes.sgsCustomCss, undefined );
} );
