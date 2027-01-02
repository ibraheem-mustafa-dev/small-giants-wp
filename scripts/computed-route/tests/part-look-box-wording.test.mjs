// A box builder on a page other than a product's own (a home page) has the wording of its summary line read there, so the picked names are
// written in the case the draft writes them in: data/part-locators.json surface `buybox-words` (group `boxwords`) finds the line by what it
// is (it holds a number and the words of a picked option of the row it follows) and the names by the picks of that row. The two fixtures
// are a builder section as a draft renders it, with two options picked and with one. Planted pages; no site.
// Run: node tools/run-tests.mjs tests/part-look-box-wording.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { listedOnly, partLookSurfacesFor, readLocators } from '../lib/fill-part-look-modes.mjs';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const read = ( f ) => fs.readFileSync( new URL( f, import.meta.url ), 'utf8' );
const json = ( f ) => JSON.parse( read( f ) );
const GROUP = json( '../data/part-locators.json' ).groups.boxwords;
const SETTINGS = json( '../data/part-locators.json' ).surfaces[ 'buybox-words' ].settings;
const RULES = json( '../data/part-look-modes.json' ).blocks[ 'sgs/buybox' ].rules.filter( ( r ) => SETTINGS.includes( r.setting ) );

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

const found = async ( html ) => {
	await page.setContent( `<!doctype html><body style="margin:0">${ html }</body>` );
	const got = await page.evaluate( findPartsInPage, { spec: GROUP, names: Object.keys( GROUP.parts ), props: READ_PROPS, pages: {} } );
	return got;
};
const textsOf = ( got ) => Object.fromEntries( Object.keys( GROUP.parts ).map( ( part ) => [ part, [ got[ part ] ].flat().filter( Boolean ).map( ( i ) => i.text ) ] ) );
const decided = ( got ) => {
	const reads = Object.fromEntries( Object.entries( got ).map( ( [ part, list ] ) => [ part, { 1440: list, 768: list, 375: list } ] ) );
	const out = evaluateModes( { block: 'sgs/buybox', rules: RULES, rows: RULES.map( ( r ) => ( { attr_name: r.setting } ) ), reads } );
	return Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) );
};

test( 'MUST FAIL: the line that sums up a box and the names it lists are found on a drawn builder section, and the names\' case is read', async () => {
	const got = await found( read( './fixtures/pick-summary-home/builder.html' ) );
	assert.deepEqual( textsOf( got ), { 'pick-summary': [ 'Your 20: 10 strawberry · 10 mango' ], 'pick-chosen-label': [ 'Strawberry', 'Mango' ], 'pick-pack-chosen': [ '20' ] } );
	assert.deepEqual( decided( got ), { pickSummaryNameCase: 'lowercase' } );
} );

test( 'MUST FAIL: the same section with one option picked also gives the one-option wording', async () => {
	const got = await found( read( './fixtures/pick-summary-home/builder-one-flavour.html' ) );
	assert.deepEqual( textsOf( got )[ 'pick-summary' ], [ 'All 20 strawberry' ] );
	assert.deepEqual( textsOf( got )[ 'pick-chosen-label' ], [ 'Strawberry' ] );
	assert.deepEqual( decided( got ), { summaryTextOne: 'All {pack} {picks}', pickSummaryNameCase: 'lowercase' } );
} );

const row = ( words, on = [] ) => `<div style="display:flex;gap:8px">${ words.map( ( w ) => `<button aria-pressed="${ on.includes( w ) }" style="padding:12px 16px">${ w }</button>` ).join( '' ) }</div>`;

test( 'negative control: no line that sums up the picks, nothing is read: a subscribe button that is pressed, an amount line and a line in another column', async () => {
	const html = `<div><div>${ row( [ 'Lime', 'Plum', 'Fig' ], [ 'Lime' ] ) }<button aria-pressed="true">Subscribe &amp; save 10%</button><div>Free delivery over £30</div><div>We love lime</div></div></div><aside><div><p>20 × Oat base, lime chips</p></div></aside>`;
	const got = await found( html );
	assert.deepEqual( textsOf( got )[ 'pick-summary' ], [] );
	assert.deepEqual( textsOf( got )[ 'pick-chosen-label' ], [] );
	assert.deepEqual( decided( got ), {} );
} );

test( 'MUST FAIL: other wording, three of five options picked, a paragraph a level above its row: found, and names the draft writes as their labels stay', async () => {
	const words = [ 'Earl Grey', 'Assam', 'Rooibos', 'Mint', 'Chai' ];
	const builder = ( line ) => `<section><h2>Fill the caddy</h2><div><div>${ row( words, [ 'Earl Grey', 'Mint', 'Chai' ] ) }</div><p style="margin:0">${ line }</p></div></section>`;
	const lower = await found( builder( 'Caddy of 60 bags: earl grey, mint and chai' ) );
	assert.deepEqual( textsOf( lower )[ 'pick-summary' ], [ 'Caddy of 60 bags: earl grey, mint and chai' ] );
	assert.deepEqual( textsOf( lower )[ 'pick-chosen-label' ], [ 'Earl Grey', 'Mint', 'Chai' ] );
	assert.equal( decided( lower ).pickSummaryNameCase, 'lowercase' );
	const kept = await found( builder( 'Caddy of 60 bags: Earl Grey, Mint and Chai' ) );
	assert.deepEqual( textsOf( kept )[ 'pick-summary' ], [ 'Caddy of 60 bags: Earl Grey, Mint and Chai' ] );
	assert.equal( decided( kept ).pickSummaryNameCase, undefined );
} );

const locators = readLocators();
const nodes = [ { index: 0, name: 'sgs/buybox', node: {} } ];
const surfacesOn = ( template, surfaceKey ) => partLookSurfacesFor( { locators, template, nodes, surfaceKey } ).map( ( w ) => w.surface );

test( 'MUST FAIL: a buy box on a page other than its own is read by the wording surface; on the product template it is not', () => {
	assert.deepEqual( surfacesOn( null, 'home' ), [ 'buybox-words' ] );
	assert.deepEqual( surfacesOn( 'front-page', 'template-front-page' ), [ 'buybox-words' ] );
	const product = surfacesOn( 'single-product', 'template-single-product' );
	assert.ok( product.includes( 'product' ) && ! product.includes( 'buybox-words' ), product.join( ' ' ) );
} );

test( 'MUST FAIL: the wording surface hands on its listed settings only: no look and no layout setting', () => {
	const build = { writes: [
		{ attr: 'pickSummaryNameCase', value: 'lowercase', mode: true },
		{ attr: 'showLadder', value: false, mode: true },
		{ attr: 'summaryColour', value: '#111111' },
		{ attr: 'summaryTextOne', value: 'a look, not a rule' },
	], gaps: [ { setting: 'summaryTextOne', what: 'x' }, { setting: 'pickLayout', what: 'y' } ], noSetting: [ { part: 'pick-summary', property: 'color' } ] };
	assert.deepEqual( listedOnly( { block: 'sgs/buybox', build }, SETTINGS ), { block: 'sgs/buybox', build: { writes: [ build.writes[ 0 ] ], gaps: [ build.gaps[ 0 ] ] } } );
} );
