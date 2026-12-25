// The checkout's gift step shows a character count only where the draft draws one (the block's characterCountText).
// Run: node tools/run-tests.mjs tests/fix-F165-gift-counter.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutDraft, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );

function gift( tweak = ( s ) => s ) {
	const a = readCheckoutArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } );
	return checkoutDraft( { inventory: a.inventory, source: tweak( a.source ), link: () => null } ).gift.attrs;
}

test( 'MUST FAIL: a gift step that draws no count has the block\'s counter emptied', () => {
	assert.equal( gift().characterCountText, '' );
} );

test( 'control: a draft that draws a count gets its words as the block\'s count line', () => {
	const attrs = gift( ( s ) => s.replace( '</textarea>', '</textarea><span>{{ used }} of 200 used</span>' ).replace( /(renderVals\(\) \{[\s\S]*?return \{)/, '$1 used: this.state.msg.length,' ) );
	assert.equal( attrs.characterCountText, '%1$d of %2$d used' );
} );

test( 'a length shown in no readable line keeps the block\'s own counter', () => {
	const attrs = gift( ( s ) => s.replace( '</textarea>', '</textarea><span>{{ msg.length }} {{ unknownThing }}</span>' ) );
	assert.equal( 'characterCountText' in attrs, false );
} );
