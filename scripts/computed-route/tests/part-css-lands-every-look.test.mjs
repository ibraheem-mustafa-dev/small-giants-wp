// Every look the draft states on a part of a block's own lands in a setting or in Custom CSS: where the surface holds two blocks of the kind,
// where the words are a filled-in value, where the look is a tick box's own token, a control's height or the space between two parts.
// Run: SGS_NO_SITE=1 node --test tests/part-css-lands-every-look.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test, { after, before } from 'node:test';
import { partCssWrites } from '../lib/fill-part-css.mjs';
import { drawsLook } from '../lib/fill-part-look-modes.mjs';
import { cssLooksOf, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { partLayouts } from '../lib/fill-part-layout.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { openPage } from '../lib/part-look-run.mjs';

const W = [ 1440, 768, 375 ];
const at = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const dbOf = () => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, default_value TEXT); CREATE TABLE setting_placements (block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT)' );
	const attr = db.prepare( 'INSERT INTO block_attributes VALUES (?, ?, ?, ?)' );
	const place = db.prepare( 'INSERT INTO setting_placements VALUES (?, ?, ?, ?, ?)' );
	attr.run( 'sgs/cart', 'sgsCustomCss', null, null );
	attr.run( 'sgs/cart', 'triggerStyle', null, '"icon"' );
	for ( const [ name, part, cls, props ] of [ [ 'giftBoxBg', 'giftBox', 'sgs-cart__panel-gift', '["background-color"]' ], [ 'payHeight', 'pay', 'sgs-cart__pay', '["height"]' ], [ 'giftBoxMargin', 'giftBox', 'sgs-cart__panel-gift', '["margin"]' ] ] ) {
		attr.run( 'sgs/cart', name, part, null );
		place.run( 'sgs/cart', name, cls, props, '' );
	}
	return db;
};
const look = ( part, property, value, over = {} ) => ( { surface: 'header', block: 'sgs/cart', part, selector: `.sgs-cart__${ part }`, property, draft: at( value ), state: 'rest', ...over } );
const run = ( looks, { blocks = [ {} ], snapshot = null, draws } = {} ) => {
	const flat = blocks.map( ( attributes ) => ( { name: 'sgs/cart', attributes: { ...attributes } } ) );
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: null, targets: [] } ) );
	const unmapped = looks.map( ( l ) => ( { block: l.block, slot: l.part, property: l.property, reason: `part-look ${ l.surface }: a look the draft element carries and no setting of its part holds` } ) );
	const r = partCssWrites( { looks, nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, reads: { widths: {} }, db: dbOf(), snapshot, unmapped, sheet: () => [], ...( draws ? { draws } : {} ) } );
	return { ...r, css: flat.map( ( n ) => n.attributes.sgsCustomCss ?? '' ) };
};

test( 'MUST FAIL: two blocks of the kind on a surface both take the look, and its row is answered', () => {
	const r = run( [ look( 'note', 'color', '#123456' ) ], { blocks: [ { triggerStyle: 'pill' }, {} ] } );
	assert.equal( r.css.filter( ( c ) => /sgs-cart__note \{ color: #123456/i.test( c ) ).length, 2 );
	assert.equal( r.unmapped.length, 0 );
} );

test( 'a look of a part only one block draws goes to that block (the owner the locators name)', () => {
	const draws = drawsLook( { db: dbOf() } );
	const r = run( [ look( 'pill', 'color', '#123456', { part: 'pill' } ) ], { blocks: [ { triggerStyle: 'pill' }, {} ], draws } );
	assert.match( r.css[ 0 ], /color: #123456/ );
	assert.equal( r.css[ 1 ], '', 'negative control: the icon button takes nothing of the pill' );
} );

const tick = ( v ) => look( 'giftBox', '--sgs-checkbox-size', v, { selector: null, token: 'size' } );

test( 'MUST FAIL: a tick box the draft sizes apart from the site token takes its own token', () => {
	const r = run( [ tick( '22px' ) ], { snapshot: { choice: { size: '24px' } } } );
	assert.match( r.css[ 0 ], /sgs-cart__panel-gift \{ --sgs-checkbox-size: 22px; \}/ );
} );

test( 'negative control: a tick box at the site token, or on a site without the shared look, writes nothing', () => {
	assert.equal( run( [ tick( '24px' ) ], { snapshot: { choice: { size: '24px' } } } ).css[ 0 ], '' );
	assert.equal( run( [ tick( '22px' ) ], { snapshot: { choice: null } } ).css[ 0 ], '' );
} );

const control = ( height ) => ( { x: { 1440: [ { tag: 'button', key: 'k', styles: { 'decl:height': height }, box: { w: 1, h: 1, x: 0, y: 0 } } ] } } );
const heightLooks = ( reads, part = 'x' ) => cssLooksOf( { block: 'sgs/cart', build: { noSetting: [] }, live: { [ part ]: `.sgs-cart__${ part }` }, reads } ).filter( ( l ) => 'min-height' === l.property );

test( 'MUST FAIL: a button the draft draws a height for is at least that tall, in Custom CSS where no setting holds its height', () => {
	const looks = heightLooks( control( '56px' ) );
	assert.equal( looks.length, 1 );
	assert.match( run( looks.map( ( l ) => ( { ...l, surface: 'header' } ) ) ).css[ 0 ], /sgs-cart__x \{ min-height: 56px; \}/ );
} );

test( 'negative control: a height setting holds it, and an element that is no control states none', () => {
	const held = heightLooks( { pay: control( '56px' ).x }, 'pay' ).map( ( l ) => ( { ...l, surface: 'header' } ) );
	assert.equal( run( held ).css[ 0 ], '' );
	assert.equal( heightLooks( { x: { 1440: [ { tag: 'div', key: 'k', styles: { 'decl:height': '56px' }, box: {} } ] } } ).length, 0 );
} );

const el = ( key, y, h, styles = {} ) => ( { key, tag: 'div', styles, box: { x: 0, y, w: 100, h } } );
const layout = { id: 'variant', root: '.d', stack: [ 'name', 'detail' ], as: 'margin-top', base: { gapOf: 'info' }, own: 4, neighbours: true, tol: 0.5 };
const rules = ( detail, gap = 'normal' ) => partLayouts( { layouts: [ layout ], reads: { info: at( [ el( 'div:0', 0, 100, { 'row-gap': gap } ) ] ), name: at( [ el( 'div:0>div:0', 0, 20 ) ] ), detail: at( [ detail ] ) } } ).rules;

test( 'MUST FAIL: the space between two neighbouring parts is written where it differs from the block\'s own, less the holder\'s gap', () => {
	assert.equal( rules( el( 'div:0>div:1', 22, 17 ) )[ 0 ].css[ 1440 ][ 'margin-top' ], '2px' );
	assert.equal( rules( el( 'div:0>div:1', 32, 17 ), '6px' )[ 0 ].css[ 1440 ][ 'margin-top' ], '6px', 'the gap the holder keeps is its setting\'s' );
} );

test( 'MUST FAIL: a tick box\'s own margin, which the shared look takes off, is written on the box', () => {
	const r = run( [ look( 'giftBox', 'margin', '3px 3px 3px 4px', { selector: null, token: 'margin', inner: 'input[type="checkbox"]' } ) ], { snapshot: { choice: { size: '24px' } } } );
	assert.match( r.css[ 0 ], /sgs-cart__panel-gift input\[type="checkbox"\] \{ margin: 3px 3px 3px 4px; \}/ );
} );

test( 'MUST FAIL: the gap the holder states stands over the space between boxes read to the pixel', () => {
	const held = { ...layout, as: 'gap', base: 0, own: 12, holder: 'info' };
	const got = partLayouts( { layouts: [ held ], reads: { info: at( [ el( 'div:0', 0, 100, { 'row-gap': '14px' } ) ] ), name: at( [ el( 'div:0>div:0', 0, 20 ) ] ), detail: at( [ el( 'div:0>div:1', 35, 17 ) ] ) } } ).rules;
	assert.equal( got[ 0 ].css[ 1440 ].gap, '14px' );
} );

test( 'negative control: a part standing between the two, or the block\'s own space, writes nothing', () => {
	assert.equal( rules( el( 'div:0>div:2', 40, 17 ) ).length, 0 );
	assert.equal( rules( el( 'div:0>div:1', 24, 17 ) ).length, 0 );
} );

test( 'every part the basket panel\'s layouts name has a draft locator', () => {
	const read = ( f ) => JSON.parse( fs.readFileSync( new URL( `../data/${ f }`, import.meta.url ), 'utf8' ) );
	const known = new Set( Object.keys( read( 'part-locators.json' ).groups.drawer.parts ) );
	const named = read( 'part-layouts.json' ).blocks[ 'sgs/cart' ].flatMap( ( l ) => [ ...( l.stack || [] ), ...( l.base?.gapOf ? [ l.base.gapOf ] : [] ) ] );
	assert.deepEqual( named.filter( ( p ) => ! known.has( p ) ), [] );
} );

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

test( 'MUST FAIL: a locator that matches by words reads the element that holds a filled-in value, never the runtime\'s span', async () => {
	await page.setContent( '<!doctype html><body><div style="display:flex"><span style="min-width:22px;display:block"><span class="sc-interp">1</span></span></div><label><input type="checkbox" style="width:22px;height:22px" />Gift</label></body>' );
	const spec = { anchors: {}, parts: { n: { from: 'page', match: { ownText: true, text: 'count' } }, up: { from: 'page', match: { ownText: true, text: 'count' }, rel: 'parent' }, row: { from: 'page', match: { tag: [ 'label' ] } } } };
	const read = await page.evaluate( findPartsInPage, { spec, names: [ 'n', 'up', 'row' ], props: READ_PROPS, pages: {} } );
	assert.equal( read.n.length, 1 );
	assert.equal( read.n[ 0 ].styles[ 'decl:min-width' ], '22px' );
	assert.equal( read.up[ 0 ].styles.display, 'flex', 'the holder of the number\'s element, not of the span' );
	assert.equal( read.row[ 0 ].styles[ 'tick:size' ], '22px' );
} );

test( 'MUST FAIL: a page whose web font never arrived is not read in the stand-in font', async () => {
	const font = 'https://fonts.gstatic.com/s/none.woff2';
	const draft = `<!doctype html><style>@font-face { font-family: Hand; src: url(${ font }); }</style><div id="dc-root"><span style="font: 24px Hand, cursive">words</span></div>`;
	const routed = { newContext: async ( o ) => {
		const ctx = await browser.newContext( o );
		await ctx.route( '**/*', ( r ) => ( 'http://draft.test/' === r.request().url() ? r.fulfill( { contentType: 'text/html', body: draft } ) : r.abort() ) );
		return ctx;
	} };
	await assert.rejects( openPage( routed, { url: 'http://draft.test/', width: 1440, tries: 2, loadMs: 3000 } ), /web fonts did not load after 2 tries.*Hand/ );
} );
