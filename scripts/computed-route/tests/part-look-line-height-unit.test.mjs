// A line height the draft states as a ratio (22.8px on a 19px name: 1.2) is written to a setting whose unit companion has no stored
// default as the ratio 1.2, because the block reads an absent line-height unit as the plain multiplier (includes/helpers-typography.php:
// `lineHeightUnit ... unitless when empty`). Before, the resolver assumed an absent unit was px and wrote 22.8, which the block read
// as 22.8 times the font size (a 433px line). Planted rows and reads, no browser; the framework database is read-only.
// A letter spacing is the same fault with another unit: the block reads an absent letter-spacing unit as em, so 1.9px on a 19px name is 0.1.
// Turns red under tests/part-look-line-height-unit.mutations.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';
import { partResolver } from '../lib/part-look-resolve.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const BLOCK = 'woocommerce/cart';
const PART = 'line-item-name';
const rows = db.prepare( "SELECT * FROM block_attributes WHERE block_slug = ? AND ( css_element = ? OR attr_name IN ( 'sgsItemNameLineHeightUnit', 'sgsItemNameLetterSpacingUnit' ) )" ).all( BLOCK, PART );
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
Object.assign( BASE, { color: 'rgb(58, 42, 34)', 'background-color': 'rgba(0, 0, 0, 0)', 'font-size': '19px', 'font-weight': '400', 'font-style': 'normal', 'line-height': '22.8px', 'letter-spacing': 'normal', 'text-transform': 'none' } );
const reads = Object.fromEntries( [ [ PART, Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key: 'k', tag: 'div', text: 'Zookies', styles: { ...BASE } } ] ] ) ) ] ] );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } );
const cal = { elements: { '': {} }, settings: { sgsItemNameLineHeight: setting( 'line-height' ), sgsItemNameFontSize: setting( 'font-size' ), sgsItemNameLetterSpacing: setting( 'letter-spacing' ) } };
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const LOC = { anchors: {}, parts: { [ PART ]: { from: 'page', match: {} } } };

test( 'MUST FAIL: a ratio line height beside a unit setting with no stored default is written as the ratio, not as a px count the block reads as a multiplier', () => {
	assert.ok( rows.some( ( r ) => 'sgsItemNameLineHeightUnit' === r.attr_name ), 'the block has the unit setting' );
	const out = buildLook( { block: BLOCK, rows, names: rows.map( ( r ) => r.attr_name ), locators: LOC, reads, snapshot, resolver: partResolver( { block: BLOCK, cal, db, snapshot } ) } );
	const w = out.writes.find( ( x ) => 'sgsItemNameLineHeight' === x.attr );
	assert.notEqual( w, undefined, 'the line height is written' );
	assert.equal( w.value, 1.2, `the ratio 22.8 / 19 (got ${ JSON.stringify( w.value ) })` );
	const unit = out.writes.find( ( x ) => 'sgsItemNameLineHeightUnit' === x.attr );
	assert.ok( ! unit || '' === unit.value, 'no px unit companion' );
} );

test( 'MUST FAIL: a letter spacing beside a unit setting with no stored default is written in em, the unit the block reads an absent one as', () => {
	const spaced = JSON.parse( JSON.stringify( reads ).replaceAll( '"letter-spacing":"normal"', '"letter-spacing":"1.9px"' ) );
	const out = buildLook( { block: BLOCK, rows, names: rows.map( ( r ) => r.attr_name ), locators: LOC, reads: spaced, snapshot, resolver: partResolver( { block: BLOCK, cal, db, snapshot } ) } );
	const unit = out.writes.find( ( x ) => 'sgsItemNameLetterSpacingUnit' === x.attr )?.value ?? '';
	const value = out.writes.find( ( x ) => 'sgsItemNameLetterSpacing' === x.attr )?.value;
	assert.deepEqual( [ value, unit || 'em' ], [ 0.1, 'em' ] );
	assert.equal( out.writes.find( ( x ) => 'sgsItemNameFontSize' === x.attr )?.value, 19, 'a size beside an absent unit stays the px count' );
} );

test( 'MUST FAIL: a line height with no unit setting beside it is written as the ratio, the one form such a setting paints', () => {
	const block = 'sgs/form-field-textarea';
	const own = db.prepare( "SELECT * FROM block_attributes WHERE block_slug = ? AND attr_name = 'inputLineHeight'" ).all( block );
	const part = own[ 0 ].css_element;
	const out = buildLook( { block, rows: own, names: [ 'inputLineHeight' ], locators: { anchors: {}, parts: { [ part ]: { from: 'page', match: {} } } }, reads: { [ part ]: reads[ PART ] }, snapshot, resolver: partResolver( { block, cal: { elements: { '': {} }, settings: { inputLineHeight: setting( 'line-height' ) } }, db, snapshot } ) } );
	const held = out.writes.find( ( x ) => 'inputLineHeight' === x.attr )?.value;
	assert.equal( held, '1.2', `22.8 / 19, never "22.8px" (got ${ JSON.stringify( held ) })` );
} );
