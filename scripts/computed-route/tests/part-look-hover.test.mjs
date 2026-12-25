// The hovered read of located draft parts (lib/part-look-hover.mjs). The pure half is here: an instance key becomes the selector of its
// element. The browser half (each located instance gains its hovered look from the main state reader) is tests/part-look-states.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectorOfKey, withChosen } from '../lib/part-look-hover.mjs';

test( 'MUST FAIL: an instance key is the selector of its element, from the body down', () => {
	assert.equal( selectorOfKey( 'div:0>main:2>button:1' ), 'body > div:nth-child(1) > main:nth-child(3) > button:nth-child(2)' );
	assert.equal( selectorOfKey( 'button:0' ), 'body > button:nth-child(1)' );
} );

test( 'a key that is not tag:index steps gives no selector (negative control)', () => {
	assert.equal( selectorOfKey( '' ), null );
	assert.equal( selectorOfKey( 'div:0>#text' ), null );
	assert.equal( selectorOfKey( 'div:x' ), null );
} );

test( 'MUST FAIL: a hovered part is read with its chosen look, and a part with none adds nothing', () => {
	const locators = { chip: { checkedFrom: 'chipPressed' }, tab: {} };
	assert.deepEqual( withChosen( [ 'chip', 'tab', 'other' ], locators ), [ 'chip', 'tab', 'other', 'chipPressed' ] );
	assert.deepEqual( withChosen( [ 'chip', 'chipPressed' ], locators ), [ 'chip', 'chipPressed' ] );
} );
