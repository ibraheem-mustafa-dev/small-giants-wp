// Spec 48 FR-48-100: the parts of a sent view (lib/fill-form-sent.mjs::readView) in a view the draft draws with h* and p elements,
// and in one it draws in plain boxes, and the settings a typed tick writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { buttonRowGap, readView, sentViewWrites } from '../lib/fill-form-sent.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';

// The parts read from `html`, every element numbered by its data-dc-tpl: each part named by its numbers.
async function parts( html ) {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<div class="sc-host" data-sc-name="Page">${ html }</div>` );
		const tpls = Array.from( { length: 30 }, ( _, i ) => String( i ) );
		const at = await page.evaluate( readView, [ 'Page', tpls, [ '✓', '✉' ], PX_TOL ] );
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

test( 'MUST FAIL: a row of word boxes in a sent view is built as blocks in the sent view\'s child, and no word of it is left over', async () => {
	const card = ( n, number, title ) => `<div data-dc-tpl="${ n }" style="background:#F7F9FA;border-radius:20px;padding:20px"><div data-dc-tpl="${ n + 1 }" style="font-size:15px">${ number }</div><div data-dc-tpl="${ n + 2 }" style="font-size:17px;margin-top:6px">${ title }</div></div>`;
	const got = await parts( `<div data-dc-tpl="1" style="text-align:center"><h2 data-dc-tpl="3">Application received</h2><p data-dc-tpl="4">Thanks.</p><div data-dc-tpl="10" style="display:grid;grid-template-columns:repeat(2,1fr);gap:14px;margin-top:30px;text-align:left">${ card( 11, '01', 'We review' ) }${ card( 14, '02', 'We call you' ) }</div><button data-dc-tpl="6">Again</button></div>` );
	assert.equal( got.at.groups.length, 1 );
	assert.deepEqual( got.at.rest, [] );
	const out = sentViewWrites( { block: 'sgs/form', view: { replaces: true, views: { desktop: got.at }, words: {} }, tokenOf: () => null, has: () => true } );
	const [ child ] = out.blocks;
	assert.equal( child.name, 'sgs/form-sent' );
	const grid = child.innerBlocks[ 0 ];
	assert.deepEqual( [ grid.attributes.gridTemplateColumns, grid.attributes.gap, grid.attributes.margin, grid.attributes.textAlign ], [ { desktop: 'repeat(2, minmax(0px, 1fr))' }, { desktop: '14px' }, { desktop: { top: '30px' } }, { desktop: 'left' } ] );
	assert.deepEqual( grid.innerBlocks[ 1 ].innerBlocks.map( ( k ) => k.attributes.text ), [ '02', 'We call you' ] );
	assert.deepEqual( grid.innerBlocks[ 0 ].innerBlocks[ 1 ].attributes.margin, { desktop: { top: '6px', bottom: '0px' } } );
	// Negative control: a view with no such row holds no blocks.
	const bare = await parts( '<div data-dc-tpl="1"><h2 data-dc-tpl="3">Sent</h2><p data-dc-tpl="4">Thanks.</p><button data-dc-tpl="6">Again</button></div>' );
	assert.equal( sentViewWrites( { block: 'sgs/form', view: { replaces: true, views: { desktop: bare.at }, words: {} }, tokenOf: () => null, has: () => true } ).blocks, undefined );
} );

test( 'a message on a button\'s line is read as beside it', async () => {
	const row = await parts( '<div style="display:flex;gap:14px"><button data-dc-tpl="20">Send</button><span data-dc-tpl="1">Thanks, I will come back to you shortly.</span></div>' );
	assert.equal( row.at.beside, true );
	const under = await parts( '<div><button data-dc-tpl="20">Send</button><p data-dc-tpl="1">Thanks, I will come back to you shortly.</p></div>' );
	assert.equal( under.at.beside, false );
} );

test( 'the space in the submit button row is read once the sent line stands beside the button, and written as the row gap', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	let gap;
	try {
		const page = await browser.newPage();
		await page.setContent( '<div class="sc-host" data-sc-name="Page"><div data-dc-tpl="1"><input><div style="display:flex;flex-wrap:wrap;gap:14px;width:400px"><button style="width:120px">Send</button><p id="sent" hidden style="margin:0;width:200px">Thank you.</p></div></div></div>' );
		assert.equal( await page.evaluate( buttonRowGap, [ 'Page', [ '1' ] ] ), null, 'one item: nothing to separate' );
		await page.evaluate( () => { document.querySelector( '#sent' ).hidden = false; } );
		gap = await page.evaluate( buttonRowGap, [ 'Page', [ '1' ] ] );
	} finally {
		await browser.close();
	}
	assert.equal( gap, 14 );
	const view = { replaces: false, views: { desktop: { heading: null, paragraphs: [], rest: [] } }, words: {}, rowGaps: { desktop: gap, tablet: gap, mobile: gap } };
	const writes = ( attributes ) => sentViewWrites( { block: 'sgs/form', attributes, view, tokenOf: () => null, has: () => true } ).writes.filter( ( w ) => 'actionsGap' === w.attr );
	assert.deepEqual( writes( {} ).map( ( w ) => w.value ), [ { desktop: '14px' } ] );
	assert.deepEqual( writes( { actionsGap: { desktop: '8px' } } ), [] );
} );

test( 'MUST FAIL: a typed mark is printed as its character at the draft\'s type; a drawn one writes no rule', () => {
	const view = ( icon ) => ( { replaces: true, words: {}, views: { desktop: { heading: null, paragraphs: [], icon }, mobile: { heading: null, paragraphs: [], icon: icon && { ...icon, look: { ...icon.look, 'font-size': '36px' } } } } } );
	const look = { width: 96, color: 'rgb(58, 42, 34)', 'background-color': 'rgb(249, 207, 110)', 'font-family': 'Karla', 'font-size': '44px', 'font-weight': '700' };
	const css = sentViewWrites( { block: 'sgs/form', view: view( { n: '2', glyph: '✓', look, colour: look.color } ), tokenOf: () => null, has: () => true } ).css;
	assert.equal( css, '& .sgs-form__sent-icon > svg { display: none; } & .sgs-form__sent-icon::before { content: "\\2713 "; line-height: 1; font-family: Karla; font-size: 44px; font-weight: 700; } @media (max-width: 767px) { & .sgs-form__sent-icon::before { font-family: Karla; font-size: 36px; font-weight: 700; } }' );
	const drawn = sentViewWrites( { block: 'sgs/form', view: view( { n: '2', markup: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>', look, colour: look.color } ), tokenOf: () => null, has: () => true } ).css;
	assert.equal( drawn, undefined );
} );
