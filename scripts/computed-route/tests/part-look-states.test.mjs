// R244 (EC-241, MM-163, MM-174, EC-299, EC-300). A located part's hover settings are read from the draft's code by the main state reader
// (lib/fill-state-read.mjs::readStates, through lib/part-look-hover.mjs::readHover) and written by lib/fill-part-look.mjs::buildLook, for
// every hover property a setting of the part holds that the writer can shape: colours and a shadow with its colour companion; the read also carries the
// lift a built-in button's hover-lift setting takes (lib/fill-builtin-button.mjs::hoverLiftWrite).
// A planted draft page in one browser: a menu link that darkens, a card that lifts and casts a shadow on hover, and a card whose title
// changes when its card is hovered. No site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-states.test.mjs
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';
import { hoverLiftWrite } from '../lib/fill-builtin-button.mjs';
import { readHover } from '../lib/part-look-hover.mjs';

const VOCAB = statesVocabulary( openDb() ).rows;
const PAGE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif}
nav button{background:none;border:0;color:#6b655e;transition:color .2s}
nav button:hover{color:#141414}
.card{border:1px solid #ccc;box-shadow:none;padding:20px;margin:20px;transition:transform .2s,box-shadow .2s,border-color .2s}
.card:hover{border-color:#141414;transform:translateY(-4px);box-shadow:0 14px 32px rgba(20,20,20,.09)}
.deal{padding:20px;margin:20px}
.deal h3{color:#333;margin:0}
.deal:hover h3{color:#b00020}
.tag{color:#333}.tag::after{content:'x';color:#333}.tag:hover::after{color:#b00020}
</style></head><body><nav><button>One</button><button>Two</button></nav><div class="card">Card</div><div class="deal"><h3>Title</h3></div><p class="tag">T</p></body></html>`;
const FOUND = () => ( {
	menuLink: [ { key: 'nav:0>button:0', styles: {} }, { key: 'nav:0>button:1', styles: {} } ],
	card: [ { key: 'div:1', styles: { 'box-shadow': 'none', 'border-top-color': 'rgb(204, 204, 204)', 'border-top-width': '1px', 'border-top-style': 'solid' } } ],
	dealTitle: [ { key: 'div:2>h3:0', styles: { color: 'rgb(51, 51, 51)' } } ],
} );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 900 } } ) ).newPage();
	await page.setContent( PAGE );
} );
after( async () => {
	await browser?.close();
} );

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'string', css_property: property, css_element: part, css_state: 'hover', css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null, ...extra } );
const ROWS = [
	row( 'menuTextColourHover', 'color', 'menuLink' ),
	row( 'cardShadowHover', 'box-shadow', 'card' ),
	row( 'cardShadowColourHover', 'box-shadow-color', 'card' ),
	row( 'dealTitleColourHover', 'color', 'dealTitle' ),
];
const LOC = { anchors: {}, parts: Object.fromEntries( [ 'menuLink', 'card', 'dealTitle' ].map( ( p ) => [ p, { from: 'page', match: {} } ] ) ) };
const SNAP = { palette: [], fontFamilies: [], spacing: [], fontSizes: [] };
const withBase = ( found ) => Object.fromEntries( Object.entries( found ).map( ( [ part, list ] ) => [ part, Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list.map( ( i ) => ( { ...i, tag: 'div', text: 'x', styles: { ...BASE, ...i.styles } } ) ) ] ) ) ] ) );
const writes = ( found ) => buildLook( { block: 'sgs/product-card', rows: ROWS, names: ROWS.map( ( r ) => r.attr_name ), locators: LOC, reads: withBase( found ), snapshot: SNAP } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

test( 'the main state reader gives each located instance its hovered look, a part hovered through its card included', async () => {
	const found = FOUND();
	await readHover( { page, found, parts: [ 'menuLink', 'card', 'dealTitle' ], rows: VOCAB } );
	assert.equal( found.menuLink[ 0 ].hover.color, 'rgb(20, 20, 20)', 'the menu link darkens' );
	assert.equal( found.card[ 0 ].hover[ 'box-shadow' ].startsWith( 'rgba(20, 20, 20, 0.09) 0px 14px 32px' ), true, 'the card casts its shadow' );
	assert.equal( found.card[ 0 ].hover.transform, 'matrix(1, 0, 0, 1, 0, -4)', 'the card lifts 4px' );
	assert.equal( found.card[ 0 ].styles.transform, 'none', 'the resting transform is kept for a lift comparison' );
	assert.equal( found.dealTitle[ 0 ].hover.color, 'rgb(176, 0, 32)', 'the title takes the colour its card\'s hover gives it' );
} );

test( 'MUST FAIL: a hover colour and a shadow with its colour companion are written from the read, and the read carries the lift', async () => {
	const found = FOUND();
	await readHover( { page, found, parts: [ 'menuLink', 'card', 'dealTitle' ], rows: VOCAB } );
	const out = writes( found );
	assert.equal( writeOf( out, 'menuTextColourHover' )?.value, '#141414' );
	assert.match( String( writeOf( out, 'cardShadowHover' )?.value ), /^0 14px 32px 0$/, 'the shadow text without its colour' );
	assert.equal( writeOf( out, 'cardShadowColourHover' )?.value, '#14141417', 'the colour goes to the companion setting' );
	assert.equal( out.settings.cardShadowColourHover.status, 'written', 'and the companion row is no longer reported as unread' );
	assert.equal( hoverLiftWrite( { attr: 'cardHoverLiftDistance', part: 'card', instance: found.card[ 0 ] } ).write?.value, '4px', 'the lift is the whole px the part moves up' );
	assert.equal( writeOf( out, 'dealTitleColourHover' )?.value, '#B00020' );
} );

test( 'control: a part whose hover paints nothing new reads as hovered and writes no hover setting', async () => {
	const found = { menuLink: [ { key: 'nav:0>button:0', styles: { color: 'rgb(107, 101, 94)' } } ] };
	await page.setContent( PAGE.replace( 'nav button:hover{color:#141414}', '' ) );
	try {
		await readHover( { page, found, parts: [ 'menuLink' ], rows: VOCAB } );
		assert.equal( found.menuLink[ 0 ].hover.color, 'rgb(107, 101, 94)' );
		assert.equal( writeOf( writes( found ), 'menuTextColourHover' ), undefined );
	} finally {
		await page.setContent( PAGE );
	}
} );

test( 'control: a hover rule on a pseudo-element is that layer\'s look, never the instance\'s own', async () => {
	const found = { tag: [ { key: 'p:3', styles: {} } ] };
	await readHover( { page, found, parts: [ 'tag' ], rows: VOCAB } );
	assert.equal( found.tag[ 0 ].hover.color, 'rgb(51, 51, 51)' );
} );

test( 'control: an element the page does not hold keeps no hover, so the preset matcher treats it as unread', async () => {
	const found = { menuLink: [ { key: 'nav:0>button:9', styles: {} } ] };
	await readHover( { page, found, parts: [ 'menuLink' ], rows: VOCAB } );
	assert.equal( found.menuLink[ 0 ].hover, undefined );
} );
