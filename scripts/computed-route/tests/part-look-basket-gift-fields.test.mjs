// R212: Fill writes the basket and checkout part settings that already exist. Planted pages carry the markup of Mama's drafts
// (Basket.dc.html item row; Checkout.dc.html "Who's it for?" gift fields), read with lib/fill-part-look.mjs::findPartsInPage and
// data/part-locators.json as part-look reads a page. Two faults, both "the part is never found, so the setting is never written":
//   - the basket's `line-item-cell` (sgsItemCellPadding) has no draft element on the Basket page ("line-item-cell: the draft has no
//     element for the part (unpaired)" in the 2026-12-12 cart shop-look report);
//   - the gift fields: `field` (giftInputMinHeight, fieldBorderRadius: the name box) and `note` (giftNoteMinHeight: the note box)
//     are both located as the first textarea after a tick box (`note` is `sameAs: field`), so the draft's name input (54px) is never
//     read and the checkout's gift fields, which have no tick box, are not found at all.
// Run: bash E:/sgs-tmp/fix-tests/live.sh tests/fix-R212.test.mjs (node --test; needs Chromium)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups;
let browser;
let context;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	context = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
} );
after( async () => {
	await browser?.close();
} );
const read = async ( html, group, names ) => {
	const page = await context.newPage();
	await page.setContent( html );
	const r = await page.evaluate( findPartsInPage, { spec: { anchors: LOC[ group ].anchors, parts: LOC[ group ].parts }, names, props: READ_PROPS, pages: {} } );
	await page.close();
	return r;
};

const ROW = ( name ) => `<div style="display:grid;grid-template-columns:120px 1fr auto;gap:16px;align-items:center;background:#FFFAF0;border:2px solid #3A2A22;border-radius:24px;padding:14px">
  <div style="width:120px;height:120px;border-radius:16px;border:2px solid #3A2A22;background:#F9D5D3"></div>
  <div style="min-width:0;display:flex;flex-direction:column;gap:4px"><div style="font-family:serif;font-size:19px;line-height:1.2">${ name }</div><div style="font-size:14px;color:#5E4A3D">Box of 4</div>
    <div style="display:flex;align-items:center;gap:12px;margin-top:6px;flex-wrap:wrap"><div style="display:inline-flex;align-items:center;border:2px solid #3A2A22;border-radius:999px;height:44px"><button aria-label="One fewer" style="width:42px;height:40px;border:0;background:transparent;font-size:20px">−</button><span style="min-width:22px;text-align:center;font-weight:700">2</span><button aria-label="One more" style="width:42px;height:40px;border:0;background:transparent;font-size:20px">+</button></div><button style="border:0;background:none;font-size:14px;font-weight:700;text-decoration:underline;padding:10px 0">Remove</button></div></div>
  <div style="font-family:serif;font-size:20px;text-align:right;align-self:start">£18.00</div></div>`;
const BASKET = `<!doctype html><body style="margin:0;font:16px sans-serif"><main style="width:900px"><div style="display:flex;flex-direction:column;gap:16px">${ ROW( 'Taster Trio' ) }${ ROW( 'Build your box' ) }</div></main></body>`;
const GIFT = `<!doctype html><body style="margin:0;font:16px sans-serif"><style>*{box-sizing:border-box}</style><main style="width:600px"><fieldset style="display:flex;flex-direction:column;gap:14px;border:0;padding:0">
  <label style="display:flex;flex-direction:column;gap:6px;font-weight:700;font-size:15px">Her name<input autocomplete="off" style="height:54px;border:2px solid #3A2A22;border-radius:14px;padding:0 16px;font-size:16px;background:#FFFFFF;width:100%;min-width:0"></label>
  <label style="display:flex;flex-direction:column;gap:6px;font-weight:700;font-size:15px">Your note<textarea rows="3" placeholder="Congratulations, mama!" style="border:2px solid #3A2A22;border-radius:14px;padding:12px 16px;background:#FFFFFF;resize:vertical;font-family:'Caveat',cursive;font-size:24px;line-height:1.2"></textarea></label>
  </fieldset></main></body>`;

test( 'the basket item row\'s cell (sgsItemCellPadding) is found on the Mama\'s basket row markup', async () => {
	const r = await read( BASKET, 'wc', [ 'line-item', 'line-item-cell' ] );
	assert.ok( r[ 'line-item-cell' ]?.length >= 1, `line-item-cell found ${ r[ 'line-item-cell' ]?.length ?? 0 } times (line-item found ${ r[ 'line-item' ]?.length ?? 0 })` );
} );

test( 'the gift name box and note box are two parts: field is the input (54px), note the textarea (114px)', async () => {
	const r = await read( GIFT, 'gift', [ 'field', 'note' ] );
	assert.equal( r.field?.[ 0 ]?.tag, 'input', `field is the name input (got ${ r.field?.[ 0 ]?.tag ?? 'nothing found' })` );
	assert.equal( r.note?.[ 0 ]?.tag, 'textarea', `note is the textarea (got ${ r.note?.[ 0 ]?.tag ?? 'nothing found' })` );
	assert.equal( Math.round( r.field?.[ 0 ]?.box?.h ), 54 );
	assert.ok( Math.abs( r.note[ 0 ].box.h - 114 ) <= 2, `note box height ${ r.note?.[ 0 ]?.box?.h }` );
} );

test( 'the item row\'s cell reads the row\'s own padding (14px) where the draft draws no divider rule between rows', async () => {
	const r = await read( BASKET, 'wc', [ 'line-item-cell' ] );
	assert.deepEqual( r[ 'line-item-cell' ].map( ( i ) => i.styles[ 'padding-top' ] ), [ '14px', '14px' ] );
} );

test( 'control: rows split by a divider rule keep the rule as their cell, as before', async () => {
	const rows = [ 'Taster Trio', 'Build your box' ].map( ROW ).join( '<hr style="border:0;border-top:1px solid #3A2A22;margin:0">' );
	const r = await read( BASKET.replace( /<div style="display:flex;flex-direction:column;gap:16px">[\s\S]*<\/div><\/main>/, `<div style="display:flex;flex-direction:column;gap:16px">${ rows }</div></main>` ), 'wc', [ 'line-item-cell' ] );
	assert.ok( r[ 'line-item-cell' ].length >= 1 );
	assert.ok( r[ 'line-item-cell' ].every( ( i ) => 'hr' === i.tag ), JSON.stringify( r[ 'line-item-cell' ].map( ( i ) => i.tag ) ) );
} );

test( 'the basket\'s gift switch: its note box (a textarea after the tick) is the note; with no name input before it the field is that same box, as the block field part styles both', async () => {
	const page = '<!doctype html><body style="margin:0"><main style="width:600px"><label><input type="checkbox" checked> This is a gift</label><textarea rows="3" style="display:block;width:100%;box-sizing:border-box"></textarea></main></body>';
	const r = await read( page, 'gift', [ 'field', 'note' ] );
	assert.equal( r.note?.[ 0 ]?.tag, 'textarea' );
	assert.equal( r.field?.[ 0 ]?.tag, 'textarea' );
} );

test( 'a text input that follows the note box is not the name box (the field falls back to the note box)', async () => {
	const r = await read( GIFT.replace( /(<label[^>]*>Her name<input[^>]*><\/label>)([\s\S]*?)(<label[^>]*>Your note[\s\S]*?<\/label>)/, '$3$2$1' ), 'gift', [ 'field', 'note' ] );
	assert.equal( r.note?.[ 0 ]?.tag, 'textarea' );
	assert.equal( r.field?.[ 0 ]?.tag, 'textarea' );
} );

// The space above what the gift switch shows (giftFieldGap): Mama's Basket.dc.html puts it in the note's own top margin.
const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const SWITCH = '<label style="display:flex;align-items:center;min-height:52px"><input type="checkbox" checked> This is a gift</label>';
const NOTE = ( margin = '0' ) => `<textarea rows="3" style="display:block;width:100%;box-sizing:border-box;margin:${ margin }"></textarea>`;
const fieldGap = async ( inside, box = '' ) => {
	const r = await read( `<!doctype html><body style="margin:0"><main style="width:600px"><div style="${ box }">${ inside }</div></main></body>`, 'gift', [ 'fields', 'switch' ] );
	const reads = Object.fromEntries( Object.entries( r ).map( ( [ part, list ] ) => [ part, { 1440: list, 768: list, 375: list } ] ) );
	const out = evaluateModes( { block: 'sgs/gift-order', rules: MODES.blocks[ 'sgs/gift-order' ].rules, rows: [ { attr_name: 'giftFieldGap', tier_shape: 'tier_object' } ], reads } );
	return { tag: r.fields?.[ 0 ]?.tag, value: out.writes.find( ( w ) => 'giftFieldGap' === w.attr )?.value };
};

test( 'MUST FAIL: the space above the gift note is the drawn one, whether a margin or the box\'s gap makes it', async () => {
	assert.deepEqual( await fieldGap( SWITCH + NOTE( '6px 0 4px' ) ), { tag: 'textarea', value: { desktop: '6px' } } );
	assert.deepEqual( ( await fieldGap( SWITCH + NOTE(), 'display:flex;flex-direction:column;gap:14px' ) ).value, { desktop: '14px' } );
} );

test( 'a note under a label of its own: the space ends at the label, not at the box', async () => {
	assert.deepEqual( await fieldGap( `${ SWITCH }<div style="margin-top:10px"><label style="display:block;height:24px">Your note</label>${ NOTE() }</div>` ), { tag: 'div', value: { desktop: '10px' } } );
} );

test( 'control: a page with no gift switch writes no space', async () => {
	assert.equal( ( await fieldGap( NOTE( '6px 0 4px' ) ) ).value, undefined );
} );

// MM-191: the draft draws no "via" line under Delivery, so the shipping-via part (the shipping method line of the summary, which WooCommerce
// shrinks twice) is read from the summary's own secondary text, the lines' 13px metadata.
import { serveDraft } from '../lib/draft.mjs';
import { fileURLToPath } from 'node:url';

test( 'the checkout summary\'s shipping-via part is the summary\'s own 13px item metadata text on Mama\'s Checkout draft', async () => {
	const served = await serveDraft( fileURLToPath( new URL( '../../../sites/mamas-munches-redesign/handoff/', import.meta.url ) ) );
	try {
		const page = await context.newPage();
		await page.goto( `${ served.url }Checkout.dc.html` );
		await page.waitForFunction( () => document.querySelector( 'aside' ), null, { timeout: 15000 } );
		const g = LOC.wc;
		const r = await page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts }, names: [ 'shipping-via', 'summary-item-metadata' ], props: READ_PROPS, pages: {} } );
		await page.close();
		assert.ok( r[ 'summary-item-metadata' ].length >= 1 );
		assert.deepEqual( r[ 'shipping-via' ].map( ( i ) => i.styles[ 'font-size' ] ), r[ 'summary-item-metadata' ].map( ( i ) => i.styles[ 'font-size' ] ) );
		assert.equal( r[ 'shipping-via' ][ 0 ].styles[ 'font-size' ], '13px' );
	} finally {
		served.close();
	}
} );

// A row drawn as a boxed card with no rule between rows stands in for the item cell (`fallback`): its padding is the cell's, and the
// separators the draft does not draw are still hidden (sgsItemHideSeparators true).
const CELL_ROWS = [
	{ attr_name: 'sgsItemCellPadding', attr_type: 'object', role: 'layout', css_property: 'padding', css_element: 'line-item-cell', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null },
	{ attr_name: 'sgsItemHideSeparators', attr_type: 'boolean', role: 'boolean-visibility', css_property: 'border-top-width', css_element: 'line-item-cell', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null },
];
const SWITCHES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-switches.json', import.meta.url ), 'utf8' ) );
const cellLook = async ( html ) => {
	const r = await read( html, 'wc', [ 'line-item', 'line-item-cell' ] );
	const reads = Object.fromEntries( Object.entries( r ).map( ( [ part, list ] ) => [ part, { 1440: list, 768: list, 375: list } ] ) );
	return { r, built: buildLook( { block: 'woocommerce/cart', rows: CELL_ROWS, names: CELL_ROWS.map( ( x ) => x.attr_name ), locators: LOC.wc, reads, switches: SWITCHES } ) };
};

test( 'a boxed-card row with no rule between rows gives the cell padding 14px and still writes sgsItemHideSeparators true', async () => {
	const { r, built } = await cellLook( BASKET );
	assert.ok( r[ 'line-item-cell' ].length >= 1 && r[ 'line-item-cell' ].every( ( i ) => true === i.fallback ), 'the cell is the row itself, flagged as a stand-in' );
	const pad = built.writes.find( ( w ) => 'sgsItemCellPadding' === w.attr );
	assert.deepEqual( pad?.value?.desktop, { top: '14px', right: '14px', bottom: '14px', left: '14px' }, JSON.stringify( built.settings.sgsItemCellPadding ) );
	assert.equal( built.writes.find( ( w ) => 'sgsItemHideSeparators' === w.attr )?.value, true, JSON.stringify( built.settings.sgsItemHideSeparators ) );
} );

test( 'control: rows divided by a drawn rule are the cell as before (no fallback flag) and keep their separators', async () => {
	const rows = `<div style="display:flex;flex-direction:column">${ [ 'Taster Trio', 'Build your box' ].map( ( n ) => `<div style="display:grid;grid-template-columns:120px 1fr auto;gap:16px;padding:14px 0;border-bottom:1px solid #ccc"><div style="width:120px;height:120px;background:#eee"></div><div><div>${ n }</div><div>Box of 4</div><button>Remove</button></div><div>£18.00</div></div>` ).join( '' ) }</div>`;
	const { r, built } = await cellLook( `<!doctype html><body style="margin:0;font:16px sans-serif"><main style="width:900px">${ rows }</main></body>` );
	assert.ok( r[ 'line-item-cell' ].length >= 1, 'the divided rows are found as the cell' );
	assert.ok( r[ 'line-item-cell' ].every( ( i ) => ! i.fallback ), JSON.stringify( r[ 'line-item-cell' ].map( ( i ) => i.fallback ) ) );
	assert.equal( built.writes.find( ( w ) => 'sgsItemHideSeparators' === w.attr ), undefined, 'a drawn rule keeps the block\'s separators' );
	assert.equal( built.settings.sgsItemHideSeparators.code, 'drawn' );
} );

// The draft draws no box round what the switch opens, so the wrapper part borrows the note box: its ground and line are the note's.
const WRAP_ROWS = [ [ 'giftFieldsBackground', 'string', 'background-color' ], [ 'giftFieldsBorderColour', 'string', 'border-color' ], [ 'giftFieldsPadding', 'object', 'padding' ] ]
	.map( ( [ attr_name, attr_type, css_property ] ) => ( { attr_name, attr_type, role: 'layout', css_property, css_element: 'fields', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null } ) );
const wrapperLook = async ( inside ) => {
	const r = await read( `<!doctype html><body style="margin:0"><main style="width:600px">${ inside }</main></body>`, 'gift', [ 'fields' ] );
	const reads = { fields: { 1440: r.fields, 768: r.fields, 375: r.fields } };
	const built = buildLook( { block: 'sgs/gift-order', rows: WRAP_ROWS, names: WRAP_ROWS.map( ( x ) => x.attr_name ), locators: LOC.gift, reads } );
	return { borrowed: r.fields.every( ( i ) => true === i.borrowed ), written: built.writes.map( ( w ) => w.attr ).sort() };
};
const BOXED_NOTE = '<textarea rows="3" style="display:block;width:100%;box-sizing:border-box;background:#fff;border:2px solid #3A2A22;padding:12px 16px"></textarea>';

test( 'MUST FAIL: a wrapper that borrows the note box is given its space, never its ground or line', async () => {
	const out = await wrapperLook( SWITCH + BOXED_NOTE );
	assert.equal( out.borrowed, true );
	assert.deepEqual( out.written, [ 'giftFieldsPadding' ] );
} );

test( 'control: a box the draft draws round what the switch opens gives the wrapper its ground and line', async () => {
	const out = await wrapperLook( `${ SWITCH }<div style="background:#FBF3E4;border:2px solid #3A2A22;padding:10px">${ BOXED_NOTE }</div>` );
	assert.equal( out.borrowed, false );
	assert.deepEqual( out.written, [ 'giftFieldsBackground', 'giftFieldsBorderColour', 'giftFieldsPadding' ] );
} );
