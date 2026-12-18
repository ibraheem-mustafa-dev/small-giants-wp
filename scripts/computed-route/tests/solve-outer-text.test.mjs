// A pair whose draft element is an outer wrapper (a field wrapper holding a legend and the reply-by pills) reads its text look from the
// paint carrying most of its first text: the legend's. The live pair's text row lands on an inner part (a pill's label). Fill wrote that
// part's look from the draft's own pill (the origin map names it), and Solve took the legend's 16px / 1.5 over the pill's 15px / 1.4
// (IN-231). The walker names the carrier and the stamped elements above it (`textKeys`); Solve leaves a text row out where the element
// the origin map names for the part is not among them.
// Run: node --test tests/solve-outer-text.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { writeRound } from '../solve.mjs';
import { outerTextWidths } from '../lib/solve-carrier.mjs';
import { openDb } from '../lib/db.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const read = async ( html, finder ) => {
	const page = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	const snap = await page.evaluate( collectPair, [ finder, [ 'font-size' ], RESOLVE, null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: true } ] );
	await page.close();
	return snap;
};

// The draft's field: a wrapper (36) holding the legend (37) and the pills (39); each pill holds its label text.
const FIELD = `<div class="sc-host" data-sc-name="Root"><div data-dc-tpl="36" style="font-size:16px"><span data-dc-tpl="37" style="font-size:16px">Reply by</span><div data-dc-tpl="38"><span data-dc-tpl="39" style="font-size:15px">Email</span></div></div></div>`;
const NO_LEGEND = `<div class="sc-host" data-sc-name="Root"><div data-dc-tpl="36" style="font-size:16px"><div data-dc-tpl="38"><span data-dc-tpl="39" style="font-size:15px">Email</span></div></div></div>`;

test( 'MUST FAIL: the snapshot names the text carrier and the stamped elements above it, up to the pair\'s own', async () => {
	const withLegend = await read( FIELD, { tpl: 'Root/36#0' } );
	assert.deepEqual( withLegend.textKeys, [ 'Root/37#0', 'Root/36#0' ], 'the legend carries the text: the pill is not among the keys' );
	const without = await read( NO_LEGEND, { tpl: 'Root/36#0' } );
	assert.deepEqual( without.textKeys, [ 'Root/39#0', 'Root/38#0', 'Root/36#0' ], 'the pill carries it: the pill is among the keys' );
} );

test( 'controls: a page with no draft hosts carries no text keys', async () => {
	const clone = await read( '<div id="f"><span>Reply by</span></div>', '#f' );
	assert.equal( Object.hasOwn( clone, 'textKeys' ), false );
} );

const LABEL = '.sgs-form-field__group > .sgs-container > .sgs-form-tile:nth-of-type(1) > .sgs-form-tile__label';
const TILE = '.sgs-form-field__group > .sgs-container > .sgs-form-tile:nth-of-type(1)';
const KEYS = { 'cr-ref-f-20': { '': 'Root/36#0', [ TILE ]: 'Root/39#0' } };
const run = ( width, textKeys ) => ( { state: 'editing', width, pairs: { field: { draft: { styles: { 'font-size': '16px' }, ...( textKeys ? { textKeys } : {} ) }, diffs: [ { kind: 'style', key: 'font-size', draft: '16px', live: '13px', ref: 'cr-ref-f-20', path: LABEL, width } ] } } } );
const g = ( extra = {} ) => ( { ref: 'cr-ref-f-20', path: LABEL, prop: 'font-size', pair: 'field', pseudo: null, walkerStates: null, ...extra } );
const LEGEND = [ 'Root/37#0', 'Root/36#0' ];
const PILL = [ 'Root/39#0', 'Root/38#0', 'Root/36#0' ];

test( 'MUST FAIL: a width whose text carrier is outside the element the origin map names for the part is left out', () => {
	assert.deepEqual( outerTextWidths( { runs: [ run( 375, LEGEND ), run( 1440, PILL ) ] }, g(), KEYS ), [ 375 ], 'the legend at 375; the pill at 1440 is the part\'s own' );
} );

test( 'controls: a root path, a pseudo layer, a paint property, an unnamed part, no key and another state are read as before', () => {
	const rep = { runs: [ run( 375, LEGEND ) ] };
	assert.deepEqual( outerTextWidths( rep, g( { path: '' } ), KEYS ), [] );
	assert.deepEqual( outerTextWidths( rep, g( { pseudo: '::before' } ), KEYS ), [] );
	assert.deepEqual( outerTextWidths( rep, g( { prop: 'background-color' } ), KEYS ), [] );
	assert.deepEqual( outerTextWidths( rep, g( { path: '.sgs-form-field__hint' } ), KEYS ), [], 'the origin map names no element for this part' );
	assert.deepEqual( outerTextWidths( { runs: [ run( 375, null ) ] }, g(), KEYS ), [], 'a snapshot without keys' );
	assert.deepEqual( outerTextWidths( rep, g( { walkerStates: [ 'sending' ] } ), KEYS ), [], 'a state the group does not map reads no run' );
	assert.deepEqual( outerTextWidths( rep, g(), {} ), [], 'no origin map' );
} );

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const cal = () => ( { elements: { '': {}, [ LABEL ]: {} }, settings: { tileLabelFontSize: { slot: LABEL, property: 'font-size' } } } );
const tree = () => [ { name: 'sgs/form-field-tiles', attributes: { className: 'cr-ref-f-20', tileLabelFontSize: { desktop: 15 } } } ];
const opts = { db, snapshot, log: [], stateMap: { editing: null }, calFor: cal, round: 1 };

test( 'MUST FAIL: Solve leaves the pill label\'s 15px alone when the legend\'s 16px was read; with no keys the same row is written', () => {
	const kept = tree();
	const r = writeRound( { runs: [ run( 375, LEGEND ), run( 768, LEGEND ), run( 1440, LEGEND ) ] }, kept, { ...opts, draftKeys: KEYS } );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( kept[ 0 ].attributes.tileLabelFontSize, { desktop: 15 }, 'Fill\'s pill value stands' );
	assert.deepEqual( Object.values( r.gaps ).map( ( x ) => x.gap ), [ 'other-element' ] );
	const free = tree();
	const w = writeRound( { runs: [ run( 375, LEGEND ), run( 768, LEGEND ), run( 1440, LEGEND ) ] }, free, opts );
	assert.deepEqual( w.writes.map( ( x ) => x.attr ), [ 'tileLabelFontSize' ], 'negative control: with no keys Solve writes the legend\'s size' );
} );
