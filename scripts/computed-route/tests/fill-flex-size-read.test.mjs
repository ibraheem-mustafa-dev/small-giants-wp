// A flex item's grow, shrink and basis are read together (lib/fill-read.mjs::FLEX_SIZE_PROPS): the product card's title beside a
// tag is painted `flex: 1 1 0` by the block, the Eye Care draft keeps it `0 1 auto`, and a lone `flex-grow: 0` left the block's 0
// basis in place, so the title had no width and the card grew from 446px to 574px.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PROPS, FLEX_SIZE_PROPS } from '../lib/fill-read.mjs';
import { undeclaredInitial } from '../lib/fill-prop.mjs';

test( 'the flex basis is read beside the flex grow', () => {
	assert.ok( PROPS.includes( 'flex-grow' ) );
	assert.ok( PROPS.includes( 'flex-basis' ), 'MUST FAIL: a draft basis the block paints another value for is never seen' );
	assert.deepEqual( FLEX_SIZE_PROPS, [ 'flex-basis' ] );
} );

test( 'a basis of auto where the block paints 0% is a value to judge, not an initial value to leave alone', () => {
	const declared = {};
	assert.equal( undeclaredInitial( 'flex-basis', 'auto', declared, '0%' ), false, 'MUST FAIL: the block paints 0%, so the draft auto is stated by what it computes' );
	assert.equal( undeclaredInitial( 'flex-grow', '0', declared, '1' ), false );
} );

test( 'negative control: a basis the block paints the same, or nothing, is left alone', () => {
	assert.equal( undeclaredInitial( 'flex-basis', 'auto', {}, 'auto' ), true );
	assert.equal( undeclaredInitial( 'flex-basis', 'auto', {}, undefined ), true );
	assert.equal( undeclaredInitial( 'flex-basis', 'auto', { 'flex-basis': 'auto' }, '0%' ), false, 'a declared value is judged whatever the paint' );
} );
