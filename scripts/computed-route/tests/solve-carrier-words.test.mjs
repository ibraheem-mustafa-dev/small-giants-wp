// Solve reads each side's text look on that side's own main text element. On a product card the draft's first text is a stand-in
// ("Photography to come", a large display face) and the live part's is a saving badge: two different texts, so the difference
// is no answer for either. Run: node --test tests/solve-carrier-words.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair, DEFAULT_PROPS } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { otherWordWidths } from '../lib/solve-carrier.mjs';
import { writeRound } from '../solve.mjs';
import { openDb } from '../lib/db.mjs';

const { chromium } = await import( 'playwright' );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

test( 'MUST FAIL: the walker records the words its text look was read on', async () => {
	const page = await browser.newPage();
	await page.setContent( '<div id="t"><div style="font-size:24px">Photography<br>to come</div></div>' );
	const snap = await page.evaluate( collectPair, [ '#t', DEFAULT_PROPS, resolveFinder.toString(), null, null, null, PAINT_SRC, null ] );
	assert.equal( snap.carrierText, 'Photography to come' );
	await page.close();
} );

const run = ( width, draft, live ) => ( { state: 'default', width, pairs: { card: { draft: { carrierText: draft }, live: { carrierText: live } } } } );
const g = ( extra = {} ) => ( { pair: 'card', prop: 'font-size', path: '.badge', pseudo: null, walkerStates: null, ...extra } );

test( 'MUST FAIL: a stand-in against a badge is no text row', () => {
	const report = { runs: [ run( 375, 'Photography to come front, side and worn', 'Save £40' ), run( 1440, 'Save £40', 'SAVE £40' ) ] };
	assert.deepEqual( otherWordWidths( report, g() ), [ 375 ] );
	assert.deepEqual( otherWordWidths( report, g( { prop: 'color', path: '' } ) ), [ 375 ] );
} );

test( 'controls: like words, a wording change, prices, an empty side, a box property and a pseudo layer are read as before', () => {
	const same = ( d, l ) => assert.deepEqual( otherWordWidths( { runs: [ run( 375, d, l ) ] }, g() ), [] );
	same( 'Add to bag', 'Add to basket' );
	same( 'Our story', 'Our story Read more about the bakery' );
	same( '£249', '£199.00' );
	same( '', 'Save £40' );
	same( undefined, 'Save £40' );
	const other = { runs: [ run( 375, 'Photography to come', 'Save £40' ) ] };
	assert.deepEqual( otherWordWidths( other, g( { prop: 'padding-top' } ) ), [] );
	assert.deepEqual( otherWordWidths( other, g( { pseudo: '::before' } ) ), [] );
	assert.deepEqual( otherWordWidths( other, g( { walkerStates: [ 'open' ] } ) ), [] );
} );

test( 'MUST FAIL: Solve leaves a text row read on two different texts as a gap, never a write', () => {
	const row = { kind: 'style', key: 'font-size', draft: '24px', live: '12px', ref: 'cr-ref-h-4', path: '.sgs-nav-bar-menu__burger-label', width: 375 };
	const report = { runs: [ { state: 'default', width: 375, pairs: { card: { draft: { styles: { 'font-size': '24px' }, carrierText: 'Photography to come' }, live: { carrierText: 'Save £40' }, diffs: [ row ] } } } ] };
	const tree = [ { name: 'sgs/nav-bar-menu', attributes: { className: 'cr-ref-h-4' } } ];
	const r = writeRound( report, tree, { db: openDb(), snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [], stateMap: { default: null }, calFor: () => ( { elements: {}, settings: {} } ), round: 1 } );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( Object.values( r.gaps ).map( ( x ) => x.gap ), [ 'other-element' ] );
} );
