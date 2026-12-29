// The back link of the lost-password card: the draft's control has padding above and below, and the live line holds an inline link, so
// that padding is added to the line's margin, and the link takes it as its own. Run: SGS_NO_SITE=1 node --test tests/part-look-back-link.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, cssLooksOf, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';
import { liveNames } from '../lib/part-look-verify.mjs';

const json = ( name ) => JSON.parse( fs.readFileSync( new URL( `../data/${ name }`, import.meta.url ), 'utf8' ) );
const LINE = json( 'part-locators.json' ).groups.account.viewParts.headerBackLine;
const LIVE = json( 'part-live-selectors.json' ).blocks[ 'sgs/account' ];
const ROWS = [ { attr_name: 'headerBackLineMargin', attr_type: 'object', css_property: 'margin', css_element: 'headerBackLine', css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null } ];
const PAGE = ( css ) => `<!doctype html><style>body{margin:0}div{display:flex;flex-direction:column;gap:16px}${ css }</style><body><div><a data-dc-tpl="back" href="#">Back to sign in</a><form><input></form></div></body>`;

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );
async function back( css, line = LINE ) {
	await page.setContent( PAGE( css ) );
	const reads = await page.evaluate( findPartsInPage, { spec: { anchors: {}, pins: { viewBack: { tpl: 'back', host: null } }, parts: { headerBackLine: line } }, names: [ 'headerBackLine' ], props: READ_PROPS, pages: {}, pxTol: PX_TOL } );
	return reads.headerBackLine || [];
}
const margin = ( found ) => Object.fromEntries( buildLook( { block: 'sgs/account', rows: ROWS, names: [ 'headerBackLineMargin' ], locators: { anchors: {}, parts: { headerBackLine: LINE } }, reads: { headerBackLine: { 375: found, 768: found, 1440: found } } } ).writes.map( ( w ) => [ w.attr, w.value ] ) ).headerBackLineMargin?.desktop;

test( 'the padding above and below the draft control is added to the line\'s margin', async () => {
	const found = await back( 'a{padding:6px 0}' );
	assert.deepEqual( margin( found ), { top: '6px', right: '0px', bottom: '22px', left: '0px' } );
} );
test( 'a margin and a padding of its own add up, and a control with neither keeps the gap alone', async () => {
	assert.deepEqual( margin( await back( 'a{margin:4px 0 2px;padding:10px 8px}' ) ), { top: '14px', right: '0px', bottom: '28px', left: '0px' } );
	assert.deepEqual( margin( await back( '' ) ), { top: '0px', right: '0px', bottom: '16px', left: '0px' } );
} );
test( 'the padding stays out of a margin where the part does not ask for it', async () => {
	const { padInMargin, ...plain } = LINE;
	assert.equal( ( await back( 'a{padding:6px 0}', plain ) )[ 0 ].styles[ 'margin-top' ], '0px' );
} );
test( 'the link itself takes the padding, through the block\'s own CSS', async () => {
	const found = await back( 'a{padding:6px 0}' );
	const looks = cssLooksOf( { block: 'sgs/account', live: LIVE, build: { noSetting: [ { block: 'sgs/account', part: 'headerBack', property: 'padding', draft: { 1440: { top: 6, right: 0, bottom: 6, left: 0 } } } ] }, reads: { headerBack: { 1440: found } } } );
	assert.equal( looks.find( ( l ) => 'headerBack' === l.part && 'padding' === l.property ).selector, '.sgs-account__header-back' );
} );
test( 'the link drawn as the whole of its line is marked as taking no room of its own, and a link apart from the line is not', async () => {
	const found = await back( 'a{padding:6px 0}' );
	const of = ( line ) => cssLooksOf( { block: 'sgs/account', live: LIVE, locators: { headerBackLine: LINE }, build: { noSetting: [ { block: 'sgs/account', part: 'headerBack', property: 'padding', draft: {} } ] }, reads: { headerBack: { 1440: found }, headerBackLine: { 1440: line } } } ).find( ( l ) => 'headerBack' === l.part && 'padding' === l.property );
	assert.equal( of( found ).inLine, true );
	assert.equal( of( found.map( ( i ) => ( { ...i, key: `${ i.key }>other` } ) ) ).inLine, undefined );
} );

test( 'a view\'s own part is looked up on the live page where the block names its place there, and no other view part is', () => {
	const group = json( 'part-locators.json' ).groups.account;
	const names = liveNames( { parts: group.parts, viewParts: group.viewParts, named: LIVE } );
	assert.deepEqual( names.filter( ( p ) => ! group.parts[ p ] ), [ 'headerBack' ] );
} );
