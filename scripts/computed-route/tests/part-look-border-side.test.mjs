// A border colour setting (`border-color`) holds the colour of the border the draft draws, on whichever side it draws it
// (lib/fill-part-look.mjs::primitive). The basket's item links are underlined by a rule on their bottom side alone (EC-029: the
// draft's Add my prescription and Remove buttons carry `border-bottom: 1px solid`); reading the top side only read them as
// borderless, so the value was dropped as the CSS initial and the clone kept its own underline colour. Planted computed styles.
// Run: node --test tests/part-look-border-side.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import test from 'node:test';
import { noSettingFor, primitive } from '../lib/fill-part-look.mjs';

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const styles = ( drawn = {} ) => Object.fromEntries( SIDES.flatMap( ( s ) => {
	const d = drawn[ s ];
	return [ [ `border-${ s }-width`, d ? `${ d.w ?? 1 }px` : '0px' ], [ `border-${ s }-style`, d ? ( d.style ?? 'solid' ) : 'none' ], [ `border-${ s }-color`, d?.c ?? 'rgb(20, 20, 20)' ] ];
} ) );
const ROW = { css_property: 'border-color', attr_type: 'string' };
const read = ( drawn, keep = false ) => primitive( 'border-color', styles( drawn ), ROW, keep );

test( 'MUST FAIL: a border drawn on the bottom side alone is the border colour the draft draws', () => {
	assert.equal( read( { bottom: { c: 'rgb(230, 225, 218)' } } ), '#E6E1DA' );
	assert.equal( read( { left: { c: 'rgb(10, 126, 168)' } } ), '#0A7EA8', 'any single side' );
} );

test( 'a box border keeps the top side\'s colour, and the sides that are drawn decide, not the ones that are not', () => {
	assert.equal( read( { top: { c: 'rgb(10, 126, 168)' }, right: { c: 'rgb(10, 126, 168)' }, bottom: { c: 'rgb(10, 126, 168)' }, left: { c: 'rgb(10, 126, 168)' } } ), '#0A7EA8' );
	assert.equal( read( { top: { c: 'rgb(1, 2, 3)' }, bottom: { c: 'rgb(9, 9, 9)' } } ), '#010203', 'the first drawn side, top first' );
	assert.equal( read( { top: { w: 0, c: 'rgb(1, 2, 3)' }, bottom: { c: 'rgb(9, 9, 9)' } } ), '#090909', 'a side with no width draws nothing' );
} );

test( 'no border drawn, a transparent one and a zero-width one paint nothing (negative controls)', () => {
	assert.equal( read( {} ), null );
	assert.equal( read( {}, true ), 'transparent', 'a forced read keeps the absence' );
	assert.equal( read( { bottom: { c: 'rgba(0, 0, 0, 0)' } } ), null );
	assert.equal( read( { bottom: { w: 0 } } ), null );
	assert.equal( read( { bottom: { style: 'none' } } ), null, 'a width with no style draws nothing' );
	assert.equal( read( { bottom: { style: 'hidden' } } ), null );
} );

test( 'MUST FAIL: a setting that paints one side reads that side alone, and nothing where no line is drawn on it', () => {
	const one = ( side, drawn, keep = false ) => primitive( `border-${ side }-color`, styles( drawn ), { css_property: `border-${ side }-color`, attr_type: 'string' }, keep );
	const drawn = { top: { c: 'rgb(1, 2, 3)' }, bottom: { c: 'rgb(201, 194, 184)' } };
	assert.equal( one( 'bottom', drawn ), '#C9C2B8', 'the named side, not the first drawn one' );
	assert.equal( one( 'top', drawn ), '#010203' );
	assert.equal( one( 'left', drawn ), null, 'no line on the named side' );
	assert.equal( one( 'left', drawn, true ), null, 'a forced read writes nothing either' );
} );

test( 'a one-side colour setting holds the border colour only where the draft draws no other side', () => {
	const instances = ( drawn ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, [ { key: 'a', styles: styles( drawn ) } ] ] ) );
	const colourRows = ( drawn, rows ) => noSettingFor( { block: 'sgs/x', part: 'p', partRows: rows, instances: instances( drawn ), selector: '.p' } ).filter( ( r ) => 'border-color' === r.property ).length;
	const bottomRow = [ { css_property: 'border-bottom-color' } ];
	assert.equal( colourRows( { bottom: {} }, bottomRow ), 0 );
	assert.equal( colourRows( { bottom: {} }, [] ), 1 );
	assert.equal( colourRows( { top: {}, bottom: {} }, bottomRow ), 1, 'the other drawn side still needs its rule' );
} );
