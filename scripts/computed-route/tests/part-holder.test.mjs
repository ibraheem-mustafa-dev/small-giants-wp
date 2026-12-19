// A text look the draft draws apart from the box it sits in is written even when it equals the page's own (lib/part-holder.mjs): an order's
// total in the page's ink inside a grey box.
// Run: SGS_NO_SITE=1 node --test tests/part-holder.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import test from 'node:test';
import { needed } from '../lib/fill-part-css.mjs';
import { cssLooksOf } from '../lib/fill-part-look.mjs';
import { apartFromHolder } from '../lib/part-holder.mjs';

const W = [ 1440, 768, 375 ];
const at = ( key, styles ) => Object.fromEntries( W.map( ( w ) => [ w, [ { key, text: 'x', styles, box: { x: 0, y: 0, w: 10, h: 10 } } ] ] ) );
const INK = 'rgb(20, 20, 20)';
const GREY = 'rgb(94, 88, 79)';

test( 'MUST FAIL: a part differs from the nearest box read round it, not from one further out or beside it', () => {
	const apart = apartFromHolder( { page: at( 'a', { color: INK } ), box: at( 'a>b', { color: GREY } ), total: at( 'a>b>c', { color: INK } ), note: at( 'a>b>d', { color: GREY } ), beside: at( 'a>bc', { color: INK } ) } );
	assert.equal( apart( 'total', 'color' ), true );
	assert.equal( apart( 'note', 'color' ), false );
	assert.equal( apart( 'beside', 'color' ), false, 'a path that only starts with the same letters is not inside' );
	assert.equal( apart( 'page', 'color' ), false, 'nothing is read round it' );
	assert.equal( apart( 'absent', 'color' ), false );
} );

test( 'a line height is compared as its share of the font size', () => {
	const apart = apartFromHolder( { box: at( 'a', { 'font-size': '20px', 'line-height': '30px' } ), small: at( 'a>b', { 'font-size': '10px', 'line-height': '15px' } ), tight: at( 'a>c', { 'font-size': '10px', 'line-height': '10px' } ) } );
	assert.equal( apart( 'small', 'line-height' ), false );
	assert.equal( apart( 'tight', 'line-height' ), true );
} );

test( 'MUST FAIL: such a look is marked and written though it equals the text round the block', () => {
	const build = { noSetting: [ { part: 'total', property: 'color', draft: { 1440: '#141414' } }, { part: 'note', property: 'color', draft: { 1440: '#5E584F' } } ] };
	const rows = cssLooksOf( { block: 'sgs/x', build, reads: { box: at( 'a', { color: GREY } ), total: at( 'a>b', { color: INK } ), note: at( 'a>c', { color: GREY } ) } } );
	assert.deepEqual( rows.map( ( r ) => !! r.apart ), [ true, false ] );
	const of = ( apart ) => needed( { property: 'color', values: { 1440: '#141414' }, own: {}, roots: { 1440: { color: INK } }, apart } );
	assert.deepEqual( [ of( true ), of( false ) ], [ true, false ] );
} );
