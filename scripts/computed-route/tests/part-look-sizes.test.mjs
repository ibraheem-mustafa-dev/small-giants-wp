// Part-look's stated sizes (shop investigation F-15, lib/fill-part-look.mjs::statedSize): a min-height setting takes the draft's declared
// height (a pay button drawn `height:66px`), a min-width setting its declared width (a tick box drawn `width:18px`, EC-204), a max-width setting whose draft max-width is a viewport cap takes the declared width
// (`width:440px;max-width:100vw`, 100% where the width is the whole viewport), a width setting takes the element's track of a two-track
// grid whose declared columns hold a fraction (`1.35fr 1fr`, measured in the page) only where its part is the live grid's column (the
// sidebar, never the summary card paired with the same draft element: lib/fill-part-look.mjs::holdsColumn), and a button's browser padding (1px 6px) the draft
// never states is not written. Planted rows and readings, and one planted page for the in-page reads: no site, no draft.
// Run: SGS_NO_SITE=1 node --test tests/part-look-sizes.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, buildLook, findPartsInPage, heightPadded, holdsColumn, widthOnlyFromTrack } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { partResolver } from '../lib/part-look-resolve.mjs';
import { lengthLeavesOf } from '../lib/setting-record.mjs';
import { openDb } from '../lib/db.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const el = ( styles = {} ) => ( { key: 'k', tag: 'div', text: 'x', styles: { ...BASE, ...styles } } );
const at = ( byWidth ) => Object.fromEntries( Object.entries( byWidth ).map( ( [ w, styles ] ) => [ w, [ el( styles ) ] ] ) );
const all = ( styles ) => at( { 1440: styles, 768: styles, 375: styles } );
const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'object', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null, ...extra } );
const run = ( rows, reads, extra = {} ) => buildLook( { block: 'woocommerce/checkout', rows, names: rows.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: Object.fromEntries( rows.map( ( r ) => [ r.css_element, { from: 'page', match: {} } ] ) ) }, reads, ...extra } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

test( 'MUST FAIL: a min-height setting takes the height the draft declares when it declares no min-height', () => {
	const out = run( [ row( 'aButtonMinHeight', 'min-height', 'button' ) ], { button: all( { height: '66px', 'min-height': '0px', 'decl:height': '66px' } ) } );
	assert.deepEqual( writeOf( out, 'aButtonMinHeight' ).value, { desktop: '66px' } );
} );

test( 'negative control: a declared min-height wins over the height, and a height in another unit is no size the setting reads', () => {
	const own = run( [ row( 'aButtonMinHeight', 'min-height', 'button' ) ], { button: all( { height: '66px', 'min-height': '56px', 'decl:min-height': '56px', 'decl:height': '66px' } ) } );
	assert.deepEqual( writeOf( own, 'aButtonMinHeight' ).value, { desktop: '56px' } );
	const em = run( [ row( 'aButtonMinHeight', 'min-height', 'button' ) ], { button: all( { height: '48px', 'decl:height': '3em' } ) } );
	assert.equal( writeOf( em, 'aButtonMinHeight' ), undefined );
	const none = run( [ row( 'aButtonMinHeight', 'min-height', 'button' ) ], { button: all( { height: '66px' } ) } );
	assert.equal( none.settings.aButtonMinHeight.code, 'undeclared' );
} );

test( 'MUST FAIL: a min-width setting takes the width the draft declares when it declares no min-width (a tick box drawn 18px wide)', () => {
	const out = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '18px', 'min-width': 'auto', 'decl:width': '18px' } ) } );
	assert.deepEqual( writeOf( out, 'aTickMinWidth' ).value, { desktop: '18px' } );
} );

test( 'MUST FAIL: a min-width of 0 the draft declares beside a px width is a flex reset, so the tick box still takes 18px as its minimum, and a min-height of 0 beside a px height the same (EC-204)', () => {
	const tick = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '18px', 'min-width': '0px', 'decl:min-width': '0px', 'decl:width': '18px' } ) } );
	assert.deepEqual( writeOf( tick, 'aTickMinWidth' ).value, { desktop: '18px' } );
	const button = run( [ row( 'aButtonMinHeight', 'min-height', 'button' ) ], { button: all( { height: '66px', 'min-height': '0px', 'decl:min-height': '0', 'decl:height': '66px' } ) } );
	assert.deepEqual( writeOf( button, 'aButtonMinHeight' ).value, { desktop: '66px' } );
} );

test( 'negative control: a min-width of 0 beside no px width, or a min-width of 8px beside a width, stays what the draft declares', () => {
	for ( const decl of [ { 'decl:width': '100%' }, {} ] ) {
		const out = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '300px', 'min-width': '0px', 'decl:min-width': '0px', ...decl } ) } );
		assert.equal( writeOf( out, 'aTickMinWidth' ), undefined, JSON.stringify( decl ) );
		assert.equal( out.settings.aTickMinWidth.code, 'undeclared', JSON.stringify( decl ) );
	}
	const eight = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '18px', 'min-width': '8px', 'decl:min-width': '8px', 'decl:width': '18px' } ) } );
	assert.deepEqual( writeOf( eight, 'aTickMinWidth' ).value, { desktop: '8px' } );
} );

test( 'negative control: a declared min-width wins over the width, and a width of 100%, in another unit or undeclared is no min-width', () => {
	const own = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '18px', 'min-width': '16px', 'decl:min-width': '16px', 'decl:width': '18px' } ) } );
	assert.deepEqual( writeOf( own, 'aTickMinWidth' ).value, { desktop: '16px' } );
	for ( const declared of [ '100%', '2em' ] ) {
		const out = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '300px', 'decl:width': declared } ) } );
		assert.equal( writeOf( out, 'aTickMinWidth' ), undefined, declared );
	}
	const none = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '18px' } ) } );
	assert.equal( none.settings.aTickMinWidth.code, 'undeclared' );
	const height = run( [ row( 'aTickMinWidth', 'min-width', 'tick' ) ], { tick: all( { width: '18px', 'decl:height': '18px' } ) } );
	assert.equal( writeOf( height, 'aTickMinWidth' ), undefined, 'a declared height is no width' );
} );

test( 'MUST FAIL: a max-width setting whose draft max-width is a viewport cap takes the declared width, and 100% where the width is the whole viewport', () => {
	const wide = { 'max-width': '100vw', 'decl:max-width': '100vw', 'decl:width': '440px', width: '440px' };
	const out = run( [ row( 'panelMaxWidth', 'max-width', 'panel' ) ], { panel: at( { 1440: wide, 768: wide, 375: { ...wide, 'decl:width': '100vw', width: '375px' } } ) } );
	assert.deepEqual( writeOf( out, 'panelMaxWidth' ).value, { desktop: '440px', mobile: '100%' } );
} );

test( 'negative control: a max-width in pixels is read as it is, and a viewport cap with no declared width is no px size', () => {
	const px = run( [ row( 'panelMaxWidth', 'max-width', 'panel' ) ], { panel: all( { 'max-width': '480px', 'decl:max-width': '480px', 'decl:width': '440px' } ) } );
	assert.deepEqual( writeOf( px, 'panelMaxWidth' ).value, { desktop: '480px' } );
	const capped = run( [ row( 'panelMaxWidth', 'max-width', 'panel' ) ], { panel: all( { 'max-width': '100vw', 'decl:max-width': '100vw' } ) } );
	assert.equal( writeOf( capped, 'panelMaxWidth' ), undefined );
} );

// The draft's grid (`main`) and its side column (`main>aside`), located as the parts `layout`, `sidebar` and `summary` (one draft
// element, two parts); on the live page the sidebar is the layout's direct child and the summary is a card inside it.
const keyed = ( key, byWidth ) => Object.fromEntries( Object.entries( byWidth ).map( ( [ w, list ] ) => [ w, list.map( ( i ) => ( { ...i, key } ) ) ] ) );
const SIDE = { 1440: { width: '477px', 'track:width': '477px' }, 768: { width: '700px', 'track:width': '' }, 375: { width: '343px', 'track:width': '' } };
const GRID_READS = () => ( { layout: keyed( 'body:0>main:0', all( {} ) ), sidebar: keyed( 'body:0>main:0>aside:1', at( SIDE ) ), summary: keyed( 'body:0>main:0>aside:1', at( SIDE ) ) } );
const LIVE = { layout: '.layout', sidebar: '.layout.is-large > .sidebar', summary: '.sidebar .summary-block' };
const columnRows = [ row( 'sgsSidebarWidth', 'width', 'sidebar' ), row( 'sgsSummaryWidth', 'width', 'summary' ) ];

test( 'MUST FAIL: a width setting takes the element\'s track of a two-track fraction grid where the grid has two columns', () => {
	const out = run( columnRows, GRID_READS(), { liveSelectors: LIVE } );
	assert.deepEqual( writeOf( out, 'sgsSidebarWidth' ).value, { desktop: '477px' } );
} );

test( 'MUST FAIL: a grid track\'s width goes only to the part that is the live grid\'s column, never to a card the same draft element pairs with', () => {
	const out = run( columnRows, GRID_READS(), { liveSelectors: LIVE } );
	assert.equal( writeOf( out, 'sgsSummaryWidth' ), undefined, 'the summary card fills the column; 477px on it cascades to the stacked phone layout' );
	assert.equal( out.settings.sgsSummaryWidth.code, 'notColumn' );
} );

test( 'negative control: a card that states its own width keeps it, and a part is no column without a child selector of the grid\'s live element', () => {
	const own = { 1440: { width: '400px', 'decl:width': '400px', 'track:width': '477px' }, 768: { width: '400px', 'decl:width': '400px' }, 375: { width: '343px', 'decl:width': '343px' } };
	const reads = { ...GRID_READS(), summary: keyed( 'body:0>main:0>aside:1', at( own ) ) };
	assert.deepEqual( writeOf( run( columnRows, reads, { liveSelectors: LIVE } ), 'sgsSummaryWidth' ).value, { desktop: '400px', mobile: '343px' } );
	const descendant = run( columnRows, GRID_READS(), { liveSelectors: { ...LIVE, sidebar: '.layout.is-large .sidebar' } } );
	assert.equal( writeOf( descendant, 'sgsSidebarWidth' ), undefined, 'a descendant selector does not name the grid\'s column' );
	const lookalike = run( columnRows, GRID_READS(), { liveSelectors: { ...LIVE, sidebar: '.layout-x > .sidebar' } } );
	assert.equal( writeOf( lookalike, 'sgsSidebarWidth' ), undefined, 'a class that only starts with the grid\'s class is another element' );
	assert.equal( writeOf( run( columnRows, GRID_READS() ), 'sgsSidebarWidth' ), undefined, 'with no live selectors no part is known to be the column' );
} );

test( 'MUST FAIL: the column is the child of the part located at the draft element\'s parent, not of any part', () => {
	assert.equal( holdsColumn( 'sidebar', GRID_READS(), LIVE ), true );
	assert.equal( holdsColumn( 'sidebar', { ...GRID_READS(), layout: keyed( 'body:0>section:1', all( {} ) ) }, LIVE ), false, 'the layout part is not this element\'s grid' );
	assert.equal( holdsColumn( 'sidebar', GRID_READS(), { ...LIVE, sidebar: '.layout.is-large > .sidebar, .other' } ), true, 'one selector of a list naming the child is enough' );
	assert.equal( holdsColumn( 'sidebar', GRID_READS(), { layout: '.block .layout', sidebar: '.block .layout.is-large > .sidebar' } ), true, 'the parent side is compared by its last compound' );
	assert.equal( widthOnlyFromTrack( { 1440: [ el( { 'track:width': '477px', 'decl:flex-basis': '40%' } ) ] } ), false, 'a flex basis of its own is the part\'s own width' );
	assert.equal( widthOnlyFromTrack( { 1440: [ el( { 'track:width': '477px' } ) ], 375: [ el( {} ) ] } ), true );
} );

test( 'negative control: a width with no declaration and no track stays the layout\'s', () => {
	const out = run( [ row( 'sgsSidebarWidth', 'width', 'sidebar' ) ], { sidebar: all( { width: '477px', 'track:width': '' } ) } );
	assert.equal( out.settings.sgsSidebarWidth.code, 'undeclared' );
} );

const pad = ( t, r ) => ( { 'padding-top': t, 'padding-right': r, 'padding-bottom': t, 'padding-left': r } );
test( 'MUST FAIL: a button\'s browser padding (1px 6px) the draft never states is not written', () => {
	const out = run( [ row( 'aPadding', 'padding', 'button', { attr_type: 'object', tier_shape: 'tier_object' } ) ], { button: all( pad( '1px', '6px' ) ) } );
	assert.equal( writeOf( out, 'aPadding' ), undefined );
} );

test( 'negative control: the same padding the draft states is written, and an undeclared padding of another size is too', () => {
	const stated = run( [ row( 'aPadding', 'padding', 'button' ) ], { button: all( { ...pad( '1px', '6px' ), 'decl:padding-top': '1px' } ) } );
	assert.deepEqual( writeOf( stated, 'aPadding' ).value, { desktop: { top: '1px', right: '6px', bottom: '1px', left: '6px' } } );
	const other = run( [ row( 'aPadding', 'padding', 'button' ) ], { button: all( pad( '12px', '24px' ) ) } );
	assert.deepEqual( writeOf( other, 'aPadding' ).value, { desktop: { top: '12px', right: '24px', bottom: '12px', left: '24px' } } );
} );

test( 'MUST FAIL: a part whose locator marks its padding as drawn takes the browser padding the draft never states', () => {
	const reads = { tile: all( pad( '1px', '6px' ) ) };
	const locators = { anchors: {}, parts: { tile: { from: 'page', match: {}, paddingDrawn: true } } };
	const out = run( [ row( 'aTilePadding', 'padding', 'tile' ) ], reads, { locators } );
	assert.deepEqual( writeOf( out, 'aTilePadding' ).value, { desktop: { top: '1px', right: '6px', bottom: '1px', left: '6px' } } );
} );

// The in-page reads: the track of a two-column grid whose declared columns hold a fraction, and the declared padding sides.
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

async function readSide( cols ) {
	await page.setContent( `<!doctype html><body style="margin:0"><main style="display:grid;width:1100px;grid-template-columns:${ cols }"><section style="height:20px"></section><aside style="height:20px"></aside></main><button style="padding:8px 14px">A</button><button>B</button></body>` );
	return page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { side: { from: 'page', match: { tag: [ 'aside' ] } }, buttons: { from: 'page', match: { tag: [ 'button' ] } } } }, names: [ 'side', 'buttons' ], props: READ_PROPS, pages: {} } );
}

test( 'MUST FAIL: the page read measures the element\'s track of a two-column fraction grid and the padding sides the draft states', async () => {
	const found = await readSide( '1.35fr 1fr' );
	assert.equal( found.side[ 0 ].styles[ 'track:width' ], '468.1px' );
	assert.deepEqual( found.buttons.map( ( b ) => b.styles[ 'decl:padding-top' ] ), [ '8px', '' ] );
} );

test( 'negative control: fixed columns, one column or no grid give no track', async () => {
	assert.equal( ( await readSide( '600px 500px' ) ).side[ 0 ].styles[ 'track:width' ], '' );
	assert.equal( ( await readSide( '1fr' ) ).side[ 0 ].styles[ 'track:width' ], '' );
} );

test( 'MUST FAIL: equal fractions, a fixed track beside a fluid one and the larger fraction\'s column give no track', async () => {
	assert.equal( ( await readSide( '1fr 1fr' ) ).side[ 0 ].styles[ 'track:width' ], '', 'two equal columns are no sidebar' );
	assert.equal( ( await readSide( '80px 1fr' ) ).side[ 0 ].styles[ 'track:width' ], '', 'a fluid content column beside a fixed one states no width' );
	assert.equal( ( await readSide( '1fr 1.35fr' ) ).side[ 0 ].styles[ 'track:width' ], '', 'the larger fraction is the main column, not the side one' );
	assert.equal( ( await readSide( '2fr 1fr 1fr' ) ).side[ 0 ].styles[ 'track:width' ], '', 'three columns are no sidebar split' );
} );

test( 'MUST FAIL: a height of 100% is no min-height the draft states, and 100% passes through only to a max-width setting', () => {
	const tall = run( [ row( 'aButtonMinHeight', 'min-height', 'button' ) ], { button: all( { height: '66px', 'decl:height': '100%' } ) } );
	assert.equal( writeOf( tall, 'aButtonMinHeight' ), undefined );
	const wide = run( [ row( 'aWidth', 'width', 'box' ) ], { grid: keyed( 'g:0', all( {} ) ), box: keyed( 'g:0>b:0', all( { width: '440px', 'track:width': '100%' } ) ) }, { liveSelectors: { grid: '.g', box: '.g > .b' } } );
	assert.equal( writeOf( wide, 'aWidth' ), undefined );
} );

// F-21: the space between cards a stack draws with its gap (Mama's basket lines: a flex column with `gap:16px`) is the space below each
// copy, which the cart's sgsItemGap paints as margin-bottom. Only a part whose locator opts in (`stackGap`: the line items, the checkout
// steps, the fields in a step and the account form rows) reads it.
async function readStack( parent, cards = 2, own = '', optIn = true, shapes = null ) {
	const card = ( inner = '<span>a</span><b>b</b>' ) => `<article style="height:40px;${ own }">${ inner }</article>`;
	await page.setContent( `<!doctype html><body style="margin:0"><div style="${ parent }">${ shapes ? shapes.map( card ).join( '' ) : card().repeat( cards ) }<p>after</p></div></body>` );
	return page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { card: { from: 'page', match: { tag: [ 'article' ] }, ...( optIn ? { stackGap: true } : {} ) } } }, names: [ 'card' ], props: READ_PROPS, pages: {} } );
}

test( 'MUST FAIL: a part whose locator does not opt in reads no stack gap, so its margin-bottom setting keeps its own 0 (FP-9)', async () => {
	const found = await readStack( 'display:flex;flex-direction:column;gap:16px', 2, '', false );
	assert.deepEqual( found.card.map( ( c ) => c.styles[ 'stack:gap' ] ), [ '', '' ] );
	const out = run( [ row( 'headingSpaceBelow', 'margin-bottom', 'card', { attr_type: 'string', is_responsive: 0, tier_shape: null } ) ], { card: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, found.card ] ) ) } );
	assert.equal( writeOf( out, 'headingSpaceBelow' ).value, '0px' );
	// The line items, the checkout steps (the step, the spaced step and the delivery, options and payment steps of their own), the fields in a step, the payment options, the summary's rows, the account form rows and the wallet group's closing divider opt in (data/part-locators.json); no other part does.
	const L = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
	const opted = Object.entries( L.groups ).flatMap( ( [ g, grp ] ) => Object.entries( grp.parts ).filter( ( [ , p ] ) => p.stackGap ).map( ( [ k ] ) => `${ g }.${ k }` ) );
	assert.deepEqual( opted.sort(), [ 'account.signInRows', 'wc.express-rule', 'wc.field-in-step', 'wc.line-item', 'wc.payment-method', 'wc.payment-option', 'wc.shipping-fields', 'wc.shipping-option', 'wc.step', 'wc.step-spaced', 'wc.totals-item' ] );
} );

test( 'MUST FAIL: a copy in a column stack reads the stack\'s gap, and a margin-bottom setting takes it as the space below the copy', async () => {
	const found = await readStack( 'display:flex;flex-direction:column;gap:16px' );
	// Every copy reads it, the last one too (the instances must agree).
	assert.deepEqual( found.card.map( ( c ) => c.styles[ 'stack:gap' ] ), [ '16px', '16px' ] );
	assert.equal( ( await readStack( 'display:grid;row-gap:12px' ) ).card[ 0 ].styles[ 'stack:gap' ], '12px' );
	const out = run( [ row( 'itemGap', 'margin-bottom', 'card', { attr_type: 'string', is_responsive: 0, tier_shape: null } ) ], { card: all( { 'stack:gap': '16px' } ) } );
	assert.equal( writeOf( out, 'itemGap' ).value, '16px' );
} );

test( 'MUST FAIL: copies of a part that differ in shape (checkout steps holding different fields) and fields two to a row read the gap, and a box margin takes it below', async () => {
	const steps = await readStack( 'display:flex;flex-direction:column;gap:40px', 0, '', true, [ '<h2>a</h2><input>', '<h2>b</h2><button>x</button><p>y</p>' ] );
	assert.deepEqual( steps.card.map( ( c ) => c.styles[ 'stack:gap' ] ), [ '40px', '40px' ] );
	assert.equal( ( await readStack( 'display:grid;grid-template-columns:1fr 1fr;gap:8px', 4 ) ).card[ 0 ].styles[ 'stack:gap' ], '8px' );
	const out = run( [ row( 'stepMargin', 'margin', 'card' ) ], { card: all( { 'stack:gap': '40px' } ) } );
	assert.deepEqual( writeOf( out, 'stepMargin' ).value, { desktop: { top: '0px', right: '0px', bottom: '40px', left: '0px' } } );
} );

test( 'negative control: a row of copies, a lone copy and a copy with its own margin take no stack gap', async () => {
	assert.equal( ( await readStack( 'display:flex;gap:16px' ) ).card[ 0 ].styles[ 'stack:gap' ], '' );
	assert.equal( ( await readStack( 'display:flex;flex-direction:column;gap:16px', 1 ) ).card[ 0 ].styles[ 'stack:gap' ], '' );
	const own = run( [ row( 'itemGap', 'margin-bottom', 'card', { attr_type: 'string', is_responsive: 0, tier_shape: null } ) ], { card: all( { 'stack:gap': '16px', 'margin-bottom': '8px' } ) } );
	assert.equal( writeOf( own, 'itemGap' ).value, '8px' );
	const box = run( [ row( 'stepMargin', 'margin', 'card' ) ], { card: all( { 'stack:gap': '40px', 'margin-bottom': '12px' } ) } );
	assert.deepEqual( writeOf( box, 'stepMargin' ).value, { desktop: { top: '0px', right: '0px', bottom: '12px', left: '0px' } } );
	const padding = run( [ row( 'stepPadding', 'padding', 'card' ) ], { card: all( { 'stack:gap': '40px' } ) } );
	assert.deepEqual( writeOf( padding, 'stepPadding' ).value, { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } } );
} );

// A drawing's stated size: an icon drawn `<svg width="18" height="18">` with no CSS size states 18px (the header bag's glyph), while
// a stylesheet size still wins and an image's own width and height attributes (the file's pixel size) state nothing.
async function readGlyph( html ) {
	await page.setContent( `<!doctype html><body style="margin:0">${ html }</body>` );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { glyph: { from: 'page', match: { tag: [ 'svg', 'img' ] } } } }, names: [ 'glyph' ], props: READ_PROPS, pages: {} } );
	return [ found.glyph[ 0 ].styles[ 'decl:width' ], found.glyph[ 0 ].styles[ 'decl:height' ] ];
}

test( 'MUST FAIL: an svg\'s width and height attributes are the size the draft states for it', async () => {
	assert.deepEqual( await readGlyph( '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>' ), [ '18px', '18px' ] );
	assert.deepEqual( await readGlyph( '<svg width="20px" height="16.5" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>' ), [ '20px', '16.5px' ] );
} );

test( 'negative control: a stylesheet size wins over the attribute, and a percentage, a missing attribute or an image states nothing', async () => {
	assert.deepEqual( await readGlyph( '<style>svg{width:24px;height:24px}</style><svg width="18" height="18"></svg>' ), [ '24px', '24px' ] );
	assert.deepEqual( await readGlyph( '<svg width="100%" viewBox="0 0 24 24"></svg>' ), [ '', '' ] );
	assert.deepEqual( await readGlyph( '<img width="1200" height="800" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">' ), [ '', '' ] );
} );

// A setting that paints two sizes at once (an icon's `height,width`, the header bag's glyph drawn `<svg width="18" height="18">`)
// writes the size the draft states for both, and nothing where the two differ; a setting that paints looks of different kinds stays
// unread. Planted rows and readings.
const glyph = ( w, h ) => all( { width: w, height: h, 'decl:width': w, 'decl:height': h } );

test( 'MUST FAIL: a height,width setting writes the one size the draft states for both', () => {
	const out = run( [ row( 'iconSize', 'height,width', 'iconGlyph' ) ], { iconGlyph: glyph( '18px', '18px' ) } );
	const w = writeOf( out, 'iconSize' );
	assert.deepEqual( w?.value, { desktop: '18px' }, 'a text length setting holds the length with its unit' );
	assert.equal( w.property, 'height,width', 'the write names every property the setting paints' );
	const phone = run( [ row( 'iconSize', 'height,width', 'iconGlyph', { inspector_control_type: 'RangeControl' } ) ], { iconGlyph: at( { 1440: glyph( '24px', '24px' )[ 1440 ][ 0 ].styles, 768: glyph( '24px', '24px' )[ 1440 ][ 0 ].styles, 375: glyph( '18px', '18px' )[ 1440 ][ 0 ].styles } ) } );
	assert.deepEqual( writeOf( phone, 'iconSize' )?.value, { desktop: 24, mobile: 18 }, 'a slider holds a bare number of pixels' );
	const field = run( [ row( 'aWidth', 'width', 'box', { inspector_control_type: 'NumberControl' } ) ], { box: all( { width: '120px', 'decl:width': '120px' } ) } );
	assert.deepEqual( writeOf( field, 'aWidth' )?.value, { desktop: 120 }, 'so does a number field' );
	const whole = run( [ row( 'aMaxWidth', 'max-width', 'box', { inspector_control_type: 'RangeControl' } ) ], { box: all( { 'max-width': '100vw', width: '1440px', 'decl:max-width': '100vw', 'decl:width': '100vw' } ) } );
	assert.deepEqual( writeOf( whole, 'aMaxWidth' )?.value, { desktop: '100%' }, 'a percentage stays text' );
} );

test( 'negative control: a height,width setting whose two sizes differ at any width writes nothing, and mixed kinds stay unread', () => {
	const wide = run( [ row( 'iconSize', 'height,width', 'iconGlyph' ) ], { iconGlyph: glyph( '24px', '18px' ) } );
	assert.equal( writeOf( wide, 'iconSize' ), undefined );
	assert.equal( wide.settings.iconSize.code, 'splitLook' );
	const one = glyph( '18px', '18px' )[ 1440 ][ 0 ].styles;
	const phoneOnly = run( [ row( 'iconSize', 'height,width', 'iconGlyph' ) ], { iconGlyph: at( { 1440: one, 768: one, 375: { ...one, height: '20px', 'decl:height': '20px' } } ) } );
	assert.equal( writeOf( phoneOnly, 'iconSize' ), undefined, 'a difference at one width is a difference' );
	const mixed = run( [ row( 'aBorder', 'border-color,border-style,border-width', 'box' ) ], { box: all( { 'border-top-color': 'rgb(0, 0, 0)', 'border-top-style': 'solid', 'border-top-width': '1px' } ) } );
	assert.equal( mixed.settings.aBorder.code, 'unsupported' );
	const kindless = run( [ row( 'aMotion', 'transition,transition-duration', 'box' ) ], { box: all( {} ) } );
	assert.equal( kindless.settings.aMotion.reason, 'transition,transition-duration is not a look the route reads' );
} );

// A card whose draft width is only a grid column the live part is not gets no width written: Fill's tree is built fresh, so nothing an earlier
// pass left needs taking off, and Mama's basket no longer spills its totals past the 428px card at 1440 and 375.
test( 'MUST FAIL: a width the draft proves the card must not hold is not written, and the setting says why', () => {
	const out = run( columnRows, GRID_READS(), { liveSelectors: LIVE } );
	assert.equal( out.settings.sgsSummaryWidth.code, 'notColumn' );
	assert.equal( out.writes.some( ( w ) => 'sgsSummaryWidth' === w.attr ), false );
	// Negative control: a card stating its own width gets it written.
	const own = { 1440: { width: '400px', 'decl:width': '400px', 'track:width': '477px' }, 768: { width: '400px', 'decl:width': '400px' }, 375: { width: '343px', 'decl:width': '343px' } };
	const stated = run( columnRows, { ...GRID_READS(), summary: keyed( 'body:0>main:0>aside:1', at( own ) ) }, { liveSelectors: LIVE } );
	assert.notEqual( stated.settings.sgsSummaryWidth.code, 'notColumn' );
} );

const PILL = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.buybox.parts[ 'picker-pill' ];
const pillRun = ( styles, parts = { 'picker-pill': PILL } ) => buildLook( { block: 'sgs/buybox', rows: [ row( 'pickerPillPadding', 'padding', 'picker-pill' ) ], names: [ 'pickerPillPadding' ], locators: { anchors: {}, parts }, reads: { 'picker-pill': { 1440: [ { ...el( styles ), tag: 'button' } ] } }, bodyLineHeight: null } );
const vertical = ( out ) => writeOf( out, 'pickerPillPadding' )?.value?.desktop?.top;

test( 'MUST FAIL: a two-line option pill the draft gives no padding keeps the browser\'s, since the block\'s own would make it taller than the draft\'s', () => {
	const out = pillRun( { ...pad( '1px', '6px' ), 'decl:min-height': '50px', 'content:stacked': 'true', 'font-size': '13px' } );
	assert.equal( vertical( out ), '1px' );
} );

test( 'negative control: a one-line option pill with a stated height is still padded to that height', () => {
	const out = pillRun( { ...pad( '1px', '6px' ), 'decl:height': '50px', 'font-size': '14px', 'line-height': '20px' } );
	assert.equal( vertical( out ), '15px' );
} );

// A button its row stretches: the spare height is split into its padding, the top to the whole px.
test( 'MUST FAIL: a button drawn taller than its line with no stated height takes the spare height as padding; a link does not', () => {
	const copy = ( tag, styles = {} ) => ( { 1440: [ { tag, styles: { height: '19.5px', 'font-size': '13px', 'line-height': 'normal', 'padding-top': '0px', 'padding-bottom': '1px', 'border-bottom-width': '1px', ...styles } } ] } );
	const padding = ( instances, stretched ) => {
		// The site's body line height is not the button's own.
		const s = heightPadded( instances, 1.5, stretched )[ 1440 ][ 0 ].styles;
		return [ s[ 'padding-top' ], s[ 'padding-bottom' ] ];
	};
	assert.deepEqual( padding( copy( 'button' ), true ), [ '1px', '1.5px' ] );
	assert.deepEqual( padding( copy( 'button' ), false ), [ '0px', '1px' ] );
	assert.deepEqual( padding( copy( 'a' ), true ), [ '0px', '1px' ] );
	assert.deepEqual( padding( copy( 'button', { height: '18px' } ), true ), [ '0px', '1px' ] );
} );

test( 'MUST FAIL: a column the draft states as a share of its row is that share on a setting that holds a typed length, per device too, and px on a slider', () => {
	const share = 'calc((100% - 40px) * 0.4255)';
	const reads = { ...GRID_READS(), sidebar: keyed( 'body:0>main:0>aside:1', at( { ...SIDE, 1440: { ...SIDE[ 1440 ], 'track:share': share } } ) ) };
	const of = ( over ) => writeOf( run( [ row( 'sgsSidebarWidth', 'width', 'sidebar', over ) ], reads, { liveSelectors: LIVE } ), 'sgsSidebarWidth' ).value;
	assert.deepEqual( of( { attr_type: 'object', tier_shape: 'tier_object' } ), { desktop: share } );
	assert.deepEqual( of( { attr_type: 'object', tier_shape: 'tier_object', inspector_control_type: 'RangeControl' } ), { desktop: 477 } );
	assert.deepEqual( writeOf( run( columnRows, GRID_READS(), { liveSelectors: LIVE } ), 'sgsSidebarWidth' ).value, { desktop: '477px' }, 'a fixed column stays its px' );
} );

// The column through the resolver (lib/part-look-resolve.mjs), with the setting's own record rows from the framework database: the
// record shows a typed length per device, so the share is held as written; a record that shows none leaves the px read.
const sidebarRecord = () => openDb().prepare( "SELECT kind, props, setting_values FROM setting_placements WHERE block_slug = 'woocommerce/cart' AND setting = 'sgsSidebarWidth'" ).all().map( ( r ) => ( { ...r, props: JSON.parse( r.props ) } ) );
const shareThroughResolver = ( entry ) => {
	const share = 'calc((100% - 40px) * 0.4)';
	const reads = { ...GRID_READS(), sidebar: keyed( 'body:0>main:0>aside:1', at( { ...SIDE, 1440: { ...SIDE[ 1440 ], 'track:share': share } } ) ) };
	const cal = { elements: { '': {} }, settings: { sgsSidebarWidth: { slot: '', slots: [ '' ], property: 'width', state: null, forms: [], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], ...entry } } };
	const resolver = partResolver( { block: 'woocommerce/cart', cal, db: openDb(), snapshot: { palette: [], spacing: [], fontSizes: [] } } );
	return run( [ row( 'sgsSidebarWidth', 'width', 'sidebar' ) ], reads, { block: 'woocommerce/cart', liveSelectors: LIVE, resolver } );
};

test( 'MUST FAIL: a column the draft states as a share is written as that share through the resolver, since the setting was painted with typed lengths', () => {
	assert.equal( lengthLeavesOf( sidebarRecord(), 'width' ), true, 'the record shows a typed length per device' );
	const out = shareThroughResolver( { leaves: 'length' } );
	assert.equal( writeOf( out, 'sgsSidebarWidth' )?.value?.desktop, 'calc((100% - 40px) * 0.4)', JSON.stringify( out.settings ) );
} );

test( 'MUST FAIL: a share the resolver refuses is written as the px read, never left unwritten', () => {
	const out = shareThroughResolver( {} );
	assert.equal( parseFloat( writeOf( out, 'sgsSidebarWidth' )?.value?.desktop ), 477, JSON.stringify( out.settings ) );
} );

test( 'a setting painted with bare numbers, keywords or no record row is not one that takes a typed length', () => {
	const painted = ( values, kind = 'value' ) => [ { kind, props: [ 'width' ], setting_values: JSON.stringify( values ) } ];
	assert.equal( lengthLeavesOf( painted( [ { desktop: 37 } ] ), 'width' ), false );
	assert.equal( lengthLeavesOf( painted( [ { desktop: 'center' } ] ), 'width' ), false );
	assert.equal( lengthLeavesOf( painted( [ { desktop: '37px' } ], 'switched-on' ), 'width' ), false );
	assert.equal( lengthLeavesOf( [], 'width' ), false );
} );
