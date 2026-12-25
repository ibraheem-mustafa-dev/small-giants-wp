// A draft element that is the form control a block draws inside its wrapper: the control's looks go to the declared part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controlPartSlot } from '../lib/fill-control-part.mjs';
import { openDb } from '../lib/db.mjs';
import { placedBy } from '../lib/fill-part-css.mjs';

const reads = ( tag ) => ( { widths: { 1440: { t1: { form: tag ? { tag } : null } } } } );
const root = { id: 't1', slot: '' };

test( 'the search box declares its input, and the input\'s box looks go there', () => {
	for ( const prop of [ 'background-color', 'border-top-width', 'padding-left', 'border-radius', 'font-size' ] ) {
		assert.equal( controlPartSlot( { block: 'sgs/filter-search', target: root, reads: reads( 'input' ), prop } ), '.sgs-filter-search__input', prop );
	}
} );

test( 'margin and width stay on the wrapper', () => {
	for ( const prop of [ 'margin-bottom', 'width', 'max-width' ] ) {
		assert.equal( controlPartSlot( { block: 'sgs/filter-search', target: root, reads: reads( 'input' ), prop } ), null, prop );
	}
} );

test( 'a draft element that is a box, not a control, stays on the root', () => {
	assert.equal( controlPartSlot( { block: 'sgs/filter-search', target: root, reads: reads( null ), prop: 'background-color' } ), null );
	assert.equal( controlPartSlot( { block: 'sgs/container', target: root, reads: reads( 'input' ), prop: 'background-color', elements: {} } ), null );
} );

test( 'a part target is left alone, and a select goes to its own declared part', () => {
	const elements = { select: { selector: '.sgs-thing__select' } };
	assert.equal( controlPartSlot( { block: 'sgs/thing', target: { id: 't1', slot: '.x' }, reads: reads( 'select' ), prop: 'color', elements } ), null );
	assert.equal( controlPartSlot( { block: 'sgs/thing', target: root, reads: reads( 'select' ), prop: 'color', elements } ), '.sgs-thing__select' );
} );

test( 'a gradient border\'s masked ring holds none of the part\'s own ground, padding or radius', () => {
	const held = placedBy( openDb(), 'sgs/filter-search', [ 'input' ] );
	for ( const prop of [ 'background-color', 'padding', 'border-radius' ] ) {
		assert.equal( held.has( prop ), false, prop );
	}
	assert.equal( held.has( 'border-color' ), true );
	assert.equal( held.has( 'font-size' ), true );
} );
