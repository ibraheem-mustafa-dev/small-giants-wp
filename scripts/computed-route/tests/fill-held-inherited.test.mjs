// A held setting's read is a part's resting paint only where it differs from what the calibration page's surroundings give it
// (lib/fill-resolve-state.mjs::variantPaint).
import test from 'node:test';
import assert from 'node:assert/strict';
import { variantPaint } from '../lib/fill-resolve-state.mjs';

const SUMMARY = '.menu__row > .menu__summary';
const LABEL = `${ SUMMARY } > .menu__label`;
const INHERITED_BLACK = 'rgb(0, 0, 0)';
const schema = { rowAction: { default: 'navigate' } };
const held = { rowAction: 'toggle' };
// The unset block draws the row and the summary but never the label: only the held value's read has it.
const look = ( read, { own, prop = 'color', elements } = {} ) => ( {
	elements: elements ?? {
		'': { 1440: { 'border-top-color': INHERITED_BLACK } },
		[ SUMMARY ]: { 1440: { ...( own ? { [ `_own:${ prop }` ]: own } : {} ), _fs: '19px' } },
	},
	discovered: { rowAction: { [ prop ]: { values: { toggle: { [ LABEL ]: { 1440: read } } } } } },
} );
const paint = ( cal, prop = 'color' ) => variantPaint( { cal, schema, attributes: held, slot: LABEL, w: 1440, prop } );

test( 'a colour the part inherits from the calibration page is no baseline', () => {
	assert.equal( paint( look( INHERITED_BLACK ) ), undefined );
} );

test( 'a colour the held value paints over the surroundings is the baseline', () => {
	assert.equal( paint( look( 'rgb(200, 0, 0)' ) ), 'rgb(200, 0, 0)' );
} );

test( 'a part inheriting the colour a part above sets has no baseline of its own', () => {
	assert.equal( paint( look( 'rgb(10, 20, 30)', { own: 'rgb(10, 20, 30)' } ) ), undefined );
	assert.equal( paint( look( INHERITED_BLACK, { own: 'rgb(10, 20, 30)' } ) ), INHERITED_BLACK );
} );

test( 'a glyph size the held value sets is kept, and one the part above shows is not', () => {
	assert.equal( paint( look( '32px', { prop: 'font-size' } ), 'font-size' ), '32px' );
	assert.equal( paint( look( '19px', { prop: 'font-size' } ), 'font-size' ), undefined );
} );

test( 'a part the block colours itself keeps a read that returns it to the surroundings', () => {
	const coloured = look( INHERITED_BLACK, { elements: { '': { 1440: { 'border-top-color': INHERITED_BLACK } }, [ LABEL ]: { 1440: { '_own:color': 'rgb(10, 20, 30)' } } } } );
	assert.equal( paint( coloured ), INHERITED_BLACK );
} );

test( 'a part drawn only in the held state is judged the same way', () => {
	const drawn = look( INHERITED_BLACK, { elements: { '': { 1440: { 'border-top-color': INHERITED_BLACK } }, [ LABEL ]: { 1440: { _fs: '19px' } } } } );
	assert.equal( paint( drawn ), undefined );
} );
