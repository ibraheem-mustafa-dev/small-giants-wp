// Fix card R058 (MM-098): the accordion root must not take a child's flex layout. Mama's draft lays out each question row (the item's header)
// as a flex row, `align-items: center` on the item and `justify-content: space-between` on the header. Early runs wrote both onto the
// accordion ROOT (readSlot the item, the header), which would have laid out the whole accordion as a flex row. The setting records now
// tie `alignItems` and `justifyContent` to the block's inner part (css_element `inner`; they were unset, where only `display` was guarded),
// so lib/fill-part-pairing.mjs::unpairedPart refuses a read from any element but the part the setting paints. This pins that:
// the real accordion record (tests/fixtures/records/mamas-munches-redesign), the real framework DB. Passes before and after this branch
// (the cause was fixed on main by the setting records and the part guard); it keeps the case from returning.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';
import { calOf, db } from './fixtures/fix-pipeline-world.mjs';

const BLOCK = 'sgs/accordion';
const cal = calOf( BLOCK );
const ITEM = '.sgs-container:nth-of-type(1)';
const HEADER = `${ ITEM } > .sgs-accordion-item__header`;
const refuse = ( attr, readSlot, prop, value ) => unpairedPart( { db, block: BLOCK, cal, attr, readSlot, prop, value } );

test( 'the accordion record measures alignItems and justifyContent at the block root and the framework ties them to an inner part', () => {
	assert.equal( cal.settings.alignItems.slot, '' );
	assert.equal( cal.settings.justifyContent.slot, '' );
	const rows = db.prepare( "SELECT attr_name, css_element FROM block_attributes WHERE block_slug = ? AND attr_name IN ('alignItems','justifyContent')" ).all( BLOCK );
	assert.equal( rows.length, 2 );
	assert.ok( rows.every( ( r ) => 'inner' === r.css_element ), JSON.stringify( rows ) );
} );

test( 'a row\'s flex alignment read from an item or its header is never written to the accordion\'s own setting', () => {
	for ( const [ attr, prop, value ] of [ [ 'alignItems', 'align-items', 'center' ], [ 'justifyContent', 'justify-content', 'space-between' ] ] ) {
		for ( const readSlot of [ ITEM, HEADER ] ) {
			assert.match( String( refuse( attr, readSlot, prop, value ) ), /^unpaired-part: /, `${ attr } read from ${ readSlot }` );
		}
	}
} );

test( 'negative control: the same value read from the block\'s own element is the setting\'s', () => {
	assert.equal( refuse( 'alignItems', '', 'align-items', 'center' ), null );
	assert.equal( refuse( 'justifyContent', '', 'justify-content', 'space-between' ), null );
} );
