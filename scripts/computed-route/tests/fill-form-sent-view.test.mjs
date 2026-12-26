// Spec 48 FR-48-100: the parts of a sent view (lib/fill-form-sent.mjs::readView) in a view the draft draws with h* and p elements,
// and in one it draws in plain boxes, and the settings a typed tick writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { readView, sentViewWrites } from '../lib/fill-form-sent.mjs';

// The parts read from `html`, every element numbered by its data-dc-tpl: each part named by its numbers.
async function parts( html ) {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<div class="sc-host" data-sc-name="Page">${ html }</div>` );
		const tpls = Array.from( { length: 30 }, ( _, i ) => String( i ) );
		const at = await page.evaluate( readView, [ 'Page', tpls, [ '✓', '✉' ] ] );
		return { at, heading: at.heading?.n ?? null, paragraphs: at.paragraphs.map( ( p ) => p.n ), reset: at.reset?.n ?? null, icon: at.icon?.glyph ?? ( at.icon ? 'svg' : null ), panel: !! at.panel };
	} finally {
		await browser.close();
	}
}

const TICK = 'box-sizing:border-box;width:96px;height:96px;border-radius:999px;background:#F9CF6E;border:2px solid #3A2A22;transform:rotate(-8deg);font-size:44px';

test( 'MUST FAIL: a view drawn in plain boxes gives its heading, message, button and typed tick', async () => {
	const got = await parts( `<div data-dc-tpl="1" style="padding:24px 0"><div data-dc-tpl="2" style="${ TICK }">✓</div><div data-dc-tpl="3" style="font-size:30px">message received</div><div data-dc-tpl="4" style="font-size:28px">Thank you! <b data-dc-tpl="5">Zainab</b> will be in touch.</div><button data-dc-tpl="6">Send another</button></div>` );
	assert.deepEqual( { ...got, at: null }, { at: null, heading: '3', paragraphs: [ '4' ], reset: '6', icon: '✓', panel: true } );
	assert.equal( got.at.icon.look.width, 96, 'the box is measured unturned' );
	const writes = Object.fromEntries( sentViewWrites( { block: 'sgs/form', view: { replaces: true, views: { desktop: got.at }, words: {} }, tokenOf: () => null, has: () => true } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( writes.successIcon, 'check' );
	assert.deepEqual( writes.successIconSize, { desktop: 96 } );
	assert.equal( writes.successHeading, 'message received' );
	assert.match( writes.successTextFontFamily, /\S/ );
} );

test( 'negative control: a view drawn with h* and p elements takes those, and no other box\'s words', async () => {
	const got = await parts( `<div data-dc-tpl="1"><span data-dc-tpl="2"><svg width="40" height="40"></svg></span><div data-dc-tpl="7" style="font-size:40px">Step 3 of 3</div><h3 data-dc-tpl="3" style="font-size:34px">Message sent</h3><p data-dc-tpl="4">We will reply.</p><button data-dc-tpl="6">Send another</button></div>` );
	assert.deepEqual( { ...got, at: null }, { at: null, heading: '3', paragraphs: [ '4' ], reset: '6', icon: 'svg', panel: true } );
	const bare = await parts( '<div data-dc-tpl="1"><div data-dc-tpl="7" style="font-size:40px">Step 3 of 3</div><p data-dc-tpl="4">We will reply.</p></div>' );
	assert.deepEqual( [ bare.heading, bare.paragraphs ], [ null, [ '4' ] ], 'as before: the p elements are the message' );
} );

test( 'negative control: plain boxes of one size are all message, and a tick with no box of its own is no icon', async () => {
	const got = await parts( '<div data-dc-tpl="1"><div data-dc-tpl="2">✓</div><div data-dc-tpl="3">We have your note.</div><div data-dc-tpl="4">We reply within a day.</div></div>' );
	assert.deepEqual( [ got.heading, got.paragraphs, got.icon ], [ null, [ '3', '4' ], null ] );
} );

test( 'MUST FAIL: a lone line in a plain span is the message', async () => {
	const got = await parts( '<span data-dc-tpl="1">Thanks, we will come back to you shortly.</span>' );
	assert.deepEqual( [ got.heading, got.paragraphs ], [ null, [ '1' ] ] );
} );
