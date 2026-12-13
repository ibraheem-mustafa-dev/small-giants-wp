// R171: the registry's aliases (wa, fb, ig, twitter, yt) are second-level labels, so a short social address is the brand's
// (lib/brand-registry.mjs::brandOwnsAddress). Negative controls: the alias under another label position stays unowned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { brandBySlug, brandOwnsAddress } from '../lib/brand-registry.mjs';

const owns = ( slug, href ) => brandOwnsAddress( brandBySlug( slug ), href );

test( 'wa.me is WhatsApp\'s address, fb.me Facebook\'s, ig.me Instagram\'s', () => {
	assert.equal( owns( 'whatsapp', 'https://wa.me/447000000000' ), true, 'whatsapp owns https://wa.me/447000000000: got false' );
	assert.equal( owns( 'facebook', 'https://fb.me/page' ), true, 'facebook owns https://fb.me/page' );
	assert.equal( owns( 'instagram', 'https://ig.me/m/someone' ), true, 'instagram owns https://ig.me/m/someone' );
} );

test( 'negative controls: wa.me.evil.example and notwa.me are not WhatsApp, and wa.me is not Facebook\'s', () => {
	assert.equal( owns( 'whatsapp', 'https://wa.me.evil.example/x' ), false );
	assert.equal( owns( 'whatsapp', 'https://notwa.me/x' ), false );
	assert.equal( owns( 'facebook', 'https://wa.me/x' ), false );
	assert.equal( owns( 'whatsapp', 'https://api.whatsapp.com/send?phone=1' ), true, 'positive control: the full domain still works' );
} );
