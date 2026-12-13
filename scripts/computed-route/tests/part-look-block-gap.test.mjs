// lib/fill-part-look.mjs::primitive (read through readPart): a `gap` read on a draft element that is not a flex or grid container is 0.
// A block-flow column spaces its children by their own margins and has no gap; the clone's part is a flex or grid box with a default gap
// of its own (the buy box's configColGap 12px, the cart item text column's 4px), which adds to the copied margins. Reading the draft's
// gap as 0 lets the setting say so. A flex or grid element still reads its own gap (the direction picks row-gap or column-gap), and an
// element whose display was not read is left alone.
// Real inputs (the three clients' intake fact records, each element's declared style): Mama's Home/11 (column flex, 22px), Home/12 (row
// flex, 8px) and Home/44 (a block div with no display), Indus's Website/10 (flex, 12px) and /227 (block), Eye Care's nav (flex, 24px) and
// Birmingham/8 (block). The buy box column is the recorded card's: a display:block column, row-gap and column-gap normal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readPart } from '../lib/fill-part-look.mjs';

const at = ( list ) => ( { 1440: list, 768: list, 375: list } );
const el = ( key, styles ) => ( { key, tag: 'div', text: key, styles } );
const gapOf = ( styles ) => readPart( 'gap', at( [ el( 'part', styles ) ] ), { css_property: 'gap', attr_name: 'gap' } ).perWidth;
const BLOCK = { display: 'block', 'flex-direction': 'row', 'row-gap': 'normal', 'column-gap': 'normal' };

test( 'MUST FAIL: a block-flow column (the buy box configuration column, and each client\'s block divs) reads its gap as 0 at every width', () => {
	for ( const [ who, styles ] of [
		[ 'buy box column', BLOCK ],
		[ 'Mama\'s Home/44', { ...BLOCK, 'margin-top': '0px', 'margin-bottom': '0px' } ],
		[ 'Indus website/227', { ...BLOCK } ],
		[ 'Eye Care Birmingham/8', { ...BLOCK } ],
	] ) {
		const gap = gapOf( styles );
		assert.deepEqual( [ gap[ 1440 ], gap[ 768 ], gap[ 375 ] ], [ 0, 0, 0 ], `${ who }: gap read ${ JSON.stringify( gap ) }; expected 0 at every width` );
	}
} );

test( 'a grid or flex element still reads its own gap, by its direction', () => {
	const real = [
		[ 'Mama\'s Home/11 (column, 22px)', { display: 'flex', 'flex-direction': 'column', 'row-gap': '22px', 'column-gap': '22px' }, 22 ],
		[ 'Mama\'s Home/12 (row, 8px)', { display: 'flex', 'flex-direction': 'row', 'row-gap': '8px', 'column-gap': '8px' }, 8 ],
		[ 'Indus website/10 (flex, 12px)', { display: 'flex', 'flex-direction': 'row', 'row-gap': '12px', 'column-gap': '12px' }, 12 ],
		[ 'Eye Care nav (flex, 24px)', { display: 'flex', 'flex-direction': 'row', 'row-gap': '24px', 'column-gap': '24px' }, 24 ],
		[ 'a grid, 16px', { display: 'grid', 'row-gap': '16px', 'column-gap': '16px' }, 16 ],
		[ 'a column flex whose gaps differ takes the row gap', { display: 'flex', 'flex-direction': 'column', 'row-gap': '22px', 'column-gap': '5px' }, 22 ],
		[ 'a row flex whose gaps differ takes the column gap', { display: 'flex', 'flex-direction': 'row', 'row-gap': '5px', 'column-gap': '8px' }, 8 ],
	];
	for ( const [ who, styles, expected ] of real ) {
		assert.equal( gapOf( styles )[ 1440 ], expected, who );
	}
} );

test( 'control: an element whose display was not read keeps reading nothing, and a flex box with `normal` gaps is left as it was', () => {
	assert.equal( gapOf( { 'row-gap': 'normal', 'column-gap': 'normal' } )[ 1440 ], null, 'no display read: not this rule\'s' );
	assert.equal( gapOf( { display: 'flex', 'flex-direction': 'row', 'row-gap': 'normal', 'column-gap': 'normal' } )[ 1440 ], null, 'a flex box states no gap: nothing is written' );
} );

test( 'the other length properties of a block element are unchanged: a margin and a row gap still read as they did', () => {
	const m = readPart( 'margin-top', at( [ el( 'a', { display: 'block', 'margin-top': '26px' } ) ] ), { css_property: 'margin-top' } ).perWidth;
	assert.equal( m[ 1440 ], 26 );
} );
