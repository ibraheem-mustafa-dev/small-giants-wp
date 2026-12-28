// A gap that differs by axis is judged one axis at a time (lib/fill-prop.mjs::gapPaintsNothing). A grid's row gap paints
// nothing where the grid has one row, a flex container's cross-axis gap (a row's row gap, a column's column gap) paints nothing
// while the items sit on one line, so the one `gap` setting is written from the axis that paints at each width. Real cases:
// the Indus FAQ group (row gap 16, column gap 36/44/72: 16 / 16 / 72 written, not a conflict), the Eye Care trust bar (a
// nowrap flex row, row gap 6 and column gap 32: 32 written, no conflict) and a flex column whose children own the spacing
// (Mama's order-confirmation card: a column gap of 8px paints nothing, so no gap is written). Readings from the three clones are in
// tests/fixtures/fill-gap-axis/real-readings.json (copied from the clones' parity draft caches).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { gapPaintsNothing } from '../lib/fill-prop.mjs';
import { PROPS, TIE_PROPS } from '../lib/fill-read.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { LAYOUT_PROPS } from '../../parity/lib/paint.mjs';
import { LAYOUT_CARRIED } from '../../parity/lib/ref-trace.mjs';
import { DEFAULT_PROPS, resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';

const REAL = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-gap-axis/real-readings.json', import.meta.url ), 'utf8' ) );
const at = ( list, width ) => list.find( ( r ) => r.width === width );
const judge = ( prop, r, extra = {} ) => gapPaintsNothing( prop, r.styles, { ...r, ...extra } );

// ---- What is read

test( 'the grid\'s row tracks are read beside its columns, and only to judge a gap', () => {
	assert.ok( PROPS.includes( 'grid-template-rows' ), 'Fill reads grid-template-rows' );
	assert.ok( LAYOUT_PROPS.includes( 'grid-template-rows' ), 'the parity layout properties carry it' );
	assert.ok( LAYOUT_CARRIED.includes( 'grid-template-rows' ), 'the layout trace carries it' );
	assert.ok( TIE_PROPS.includes( 'grid-template-rows' ), 'it is read, never resolved into a setting' );
	assert.ok( ! DEFAULT_PROPS.includes( 'grid-template-rows' ), 'it is not a compared property, so no parity row appears for it' );
} );

// ---- The judgement, from real readings of each clone

test( 'Eye Care trust bar (a nowrap flex row, row gap 6 and column gap 32): the row gap paints nothing, the column gap paints', () => {
	const r = at( REAL.eyeTrustBar, 1440 );
	assert.match( judge( 'row-gap', r ), /single-line flex row/ );
	assert.equal( judge( 'column-gap', r ), null );
} );

test( 'Indus FAQ group (grid): the row gap paints only where the read shows several rows', () => {
	const one = { ...at( REAL.indusFaqGroup, 1440 ), styles: { ...at( REAL.indusFaqGroup, 1440 ).styles, 'grid-template-rows': '232px' } };
	const two = { ...at( REAL.indusFaqGroup, 375 ), styles: { ...at( REAL.indusFaqGroup, 375 ).styles, 'grid-template-rows': '150px 152px' } };
	assert.match( judge( 'row-gap', one ), /one row track/, 'one row at 1440: the 16px row gap paints nothing' );
	assert.equal( judge( 'column-gap', one ), null, 'two columns at 1440: the 72px column gap paints' );
	assert.equal( judge( 'row-gap', two ), null, 'two rows at 375: the 16px row gap paints' );
	assert.match( judge( 'column-gap', two ), /one column track/, 'one column at 375: the 36px column gap paints nothing' );
} );

test( 'wrapping flex rows of Indus and Mama\'s keep both gaps wherever the read does not count the lines', () => {
	[ ...REAL.indusAboutButtons, ...REAL.mamasFooterRow ].forEach( ( r ) => {
		assert.equal( judge( 'row-gap', r ), null, `${ r.width }: a wrapping row's row gap paints` );
		assert.equal( judge( 'column-gap', r ), null, `${ r.width }: a row's column gap paints` );
	} );
} );

test( 'a wrapping flex row\'s row gap is kept on one line too, since it wraps between the widths read', () => {
	const r = at( REAL.indusAboutButtons, 1440 );
	assert.equal( judge( 'row-gap', r, { layoutLines: 1 } ), null, 'one line here: the 14px row gap still paints once it wraps' );
	assert.match( judge( 'row-gap', r, { layoutChildren: 1 } ), /rendering 1 child/, 'one child: there is never a second line' );
	assert.equal( judge( 'row-gap', r, { layoutLines: 2 } ), null, 'two lines: it paints' );
	assert.equal( judge( 'column-gap', r, { layoutLines: 1 } ), null, 'the column gap separates the items on the line: it paints' );
} );

test( 'a flex column: the column gap is the cross-axis gap, the row gap the main one', () => {
	const col = { layoutDisplay: 'flex', layoutChildren: 4, styles: { 'flex-direction': 'column', 'flex-wrap': 'nowrap' } };
	assert.match( judge( 'column-gap', col ), /single-line flex column/ );
	assert.equal( judge( 'row-gap', col ), null );
	const wrapped = { ...col, styles: { 'flex-direction': 'column', 'flex-wrap': 'wrap' } };
	assert.equal( judge( 'column-gap', wrapped, { layoutLines: 2 } ), null, 'a wrapping column of two columns: the column gap paints' );
	assert.equal( judge( 'column-gap', wrapped, { layoutLines: 1 } ), null, 'one column here: a shorter box wraps it, so the gap is kept' );
	assert.equal( judge( 'column-gap', wrapped ), null, 'no line count read: judged as painting' );
} );

test( 'a reading without the direction or the wrap is judged as painting (nothing is assumed)', () => {
	assert.equal( gapPaintsNothing( 'row-gap', {}, { layoutDisplay: 'flex', layoutChildren: 3 } ), null );
	assert.equal( gapPaintsNothing( 'row-gap', { 'flex-direction': 'row' }, { layoutDisplay: 'flex', layoutChildren: 3 } ), null );
	assert.equal( gapPaintsNothing( 'column-gap', { 'flex-wrap': 'nowrap' }, { layoutDisplay: 'flex', layoutChildren: 3 } ), null );
	// A line count of 1 alone does not make a gap inert: the axis the gap is on is unknown without the direction, and a read
	// without the wrap says nothing of how the items break into lines.
	const one = { layoutDisplay: 'flex', layoutChildren: 3, layoutLines: 1 };
	assert.equal( gapPaintsNothing( 'row-gap', {}, one ), null, 'neither read, one line counted' );
	assert.equal( gapPaintsNothing( 'row-gap', { 'flex-direction': 'row' }, one ), null, 'no wrap read, one line counted' );
	assert.equal( gapPaintsNothing( 'row-gap', { 'flex-wrap': 'wrap' }, one ), null, 'no direction read, one line counted' );
} );

test( 'a grid\'s gaps are still judged by its tracks, whatever its flex properties read', () => {
	const grid = { layoutDisplay: 'grid', layoutChildren: 4, styles: { 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'grid-template-columns': '1fr 1fr', 'grid-template-rows': '10px 10px' } };
	assert.equal( judge( 'row-gap', grid ), null );
	assert.equal( judge( 'column-gap', grid ), null );
} );

// ---- The read: the layout element's flex lines, in headless Chromium on local HTML (no site)

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

async function read( html, width = 800 ) {
	const page = await browser.newPage( { viewport: { width, height: 600 } } );
	await page.setContent( `<!doctype html><body style="margin:0">${ html }</body>` );
	const got = await page.evaluate( collectPair, [ '#c', PROPS, resolveFinder.toString(), null, null, null, PAINT_SRC, null, { others: [], textOthers: [], paintPart: false } ] );
	await page.close();
	return got;
}
const items = ( n, style = '' ) => Array.from( { length: n }, ( _, i ) => `<a style="display:block;width:120px;${ style }">Item ${ i }</a>` ).join( '' );

test( 'the read counts one flex line for a button pair that fits and two when it wraps (Indus about buttons, gaps 14 and 22)', async () => {
	const pair = ( w ) => `<div id="c" style="display:flex;flex-wrap:wrap;gap:14px 22px;width:${ w }px">${ items( 2, 'height:40px' ) }</div>`;
	const wide = await read( pair( 400 ) );
	const narrow = await read( pair( 200 ) );
	assert.equal( wide.layoutLines, 1 );
	assert.equal( narrow.layoutLines, 2 );
	assert.equal( gapPaintsNothing( 'row-gap', wide.styles, wide ), null, 'one line at this width: a narrower one wraps it, so the gap is kept' );
	assert.equal( gapPaintsNothing( 'row-gap', narrow.styles, narrow ), null, 'two lines: it paints' );
	assert.equal( gapPaintsNothing( 'column-gap', narrow.styles, narrow ), null );
} );

test( 'the read counts the lines by their bands, so items aligned to the centre of one line are still one line', async () => {
	const html = `<div id="c" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 32px;width:600px"><a style="display:block;width:100px;height:60px">a</a><a style="display:block;width:100px;height:20px">b</a><a style="display:block;width:100px;height:40px">c</a></div>`;
	const got = await read( html );
	assert.equal( got.layoutLines, 1 );
} );

test( 'the Eye Care trust bar: a nowrap flex row is one line even when its items overflow', async () => {
	const got = await read( `<div id="c" style="display:flex;flex-wrap:nowrap;gap:6px 32px;width:200px">${ items( 4, 'height:20px;flex:none' ) }</div>` );
	assert.equal( got.layoutLines, 1 );
	assert.equal( got.styles[ 'row-gap' ], '6px' );
	assert.match( gapPaintsNothing( 'row-gap', got.styles, got ), /single-line flex row/ );
	assert.equal( gapPaintsNothing( 'column-gap', got.styles, got ), null );
} );

test( 'a flex column card whose children own the spacing: its column gap paints nothing (Mama\'s order confirmation)', async () => {
	const got = await read( `<div id="c" style="display:flex;flex-direction:column;column-gap:8px;width:300px">${ items( 4, 'height:30px;margin-bottom:8px' ) }</div>` );
	assert.equal( got.layoutLines, 1 );
	assert.equal( got.styles[ 'column-gap' ], '8px' );
	assert.match( gapPaintsNothing( 'column-gap', got.styles, got ), /single-line flex column/ );
	assert.equal( gapPaintsNothing( 'row-gap', got.styles, got ), null, 'the main-axis row gap still separates the items' );
} );

test( 'a wrapping flex column of two columns counts two lines', async () => {
	const got = await read( `<div id="c" style="display:flex;flex-direction:column;flex-wrap:wrap;gap:8px 24px;height:100px">${ items( 4, 'height:40px' ) }</div>` );
	assert.equal( got.layoutLines, 2 );
	assert.equal( gapPaintsNothing( 'column-gap', got.styles, got ), null );
} );

test( 'a grid reads its row tracks and no flex line count', async () => {
	const one = await read( `<div id="c" style="display:grid;grid-template-columns:1fr 1fr;gap:16px 72px;width:400px">${ items( 2, 'height:30px;width:auto' ) }</div>` );
	const two = await read( `<div id="c" style="display:grid;grid-template-columns:1fr;gap:16px 36px;width:400px">${ items( 2, 'height:30px;width:auto' ) }</div>` );
	assert.equal( one.layoutLines, undefined );
	assert.match( one.styles[ 'grid-template-rows' ], /^30px$/ );
	assert.match( gapPaintsNothing( 'row-gap', one.styles, one ), /one row track/ );
	assert.equal( gapPaintsNothing( 'column-gap', one.styles, one ), null );
	assert.match( two.styles[ 'grid-template-rows' ], /^30px 30px$/ );
	assert.equal( gapPaintsNothing( 'row-gap', two.styles, two ), null );
	assert.match( gapPaintsNothing( 'column-gap', two.styles, two ), /one column track/ );
} );

// ---- The one gap setting, through the real resolver

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const WIDTHS = [ 375, 768, 1024, 1440, 1920 ];
const calFor = ( display ) => ( {
	block: 'sgs/container',
	elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display, 'row-gap': 'normal', 'column-gap': 'normal' } ] ) ) },
	settings: { gap: { slot: '', slots: [ '' ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
} );

// per: { width: { display, layoutChildren, layoutLines?, styles } }; 1024 reads as 768 and 1920 as 1440.
function run( per, display ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'g', attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => {
		const r = per[ 1024 === w ? 768 : ( 1920 === w ? 1440 : w ) ];
		return [ w, { '0:': { styles: { display: r.layoutDisplay, ...r.styles }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null, layoutDisplay: r.layoutDisplay, layoutChildren: r.layoutChildren, ...( r.layoutLines ? { layoutLines: r.layoutLines } : {} ) } } ];
	} ) );
	const reads = { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => calFor( display ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out };
}
const conflict = ( out ) => out.unmapped.find( ( u ) => /one setting, two gaps/.test( u.reason ?? '' ) );
const withRows = ( list, rows ) => Object.fromEntries( list.map( ( r ) => [ r.width, { ...r, styles: { ...r.styles, 'grid-template-rows': rows[ r.width ] } } ] ) );

test( 'Indus FAQ group: the setting is 16 / 16 / 72 from the two axes, with no conflict row', () => {
	const per = withRows( REAL.indusFaqGroup, { 375: '150px 152px', 768: '150px 152px', 1440: '232px' } );
	const { tree, out } = run( per, 'grid' );
	assert.equal( conflict( out ), undefined, 'no "one setting, two gaps" conflict' );
	const gap = tree[ 0 ].attributes.gap;
	// The tablet value carries down to the phone (a missing mobile value is the tablet's), so 16 / 16 / 72 reads as these two.
	assert.deepEqual( [ gap.mobile ?? gap.tablet, gap.tablet, gap.desktop ], [ '16px', '16px', '72px' ] );
} );

test( 'a grid whose two axes both paint at one width with different values is the setting\'s two-value gap there', () => {
	const per = withRows( REAL.indusFaqGroup, { 375: '150px 152px', 768: '150px 152px', 1440: '100px 100px' } );
	per[ 1440 ].styles[ 'grid-template-columns' ] = '496px 672px';
	const { tree, out } = run( per, 'grid' );
	assert.equal( conflict( out ), undefined, 'the two axes are one gap setting\'s "<row> <column>", no conflict row' );
	assert.deepEqual( tree[ 0 ].attributes.gap, { desktop: '16px 72px', tablet: '16px' } );
} );

test( 'Eye Care trust bar: the nowrap row writes its 32px column gap and raises no conflict for the 6px row gap', () => {
	const per = Object.fromEntries( REAL.eyeTrustBar.map( ( r ) => [ r.width, r ] ) );
	per[ 375 ] = { ...per[ 768 ], width: 375 };
	const { tree, out } = run( per, 'flex' );
	assert.equal( conflict( out ), undefined );
	assert.match( JSON.stringify( tree[ 0 ].attributes.gap ), /32px/ );
	assert.doesNotMatch( JSON.stringify( tree[ 0 ].attributes.gap ), /6px/ );
} );

test( 'Mama\'s wrapping footer row (12 / 24) with no line count keeps both gaps painting, so the setting holds both as its two-value gap', () => {
	const per = Object.fromEntries( REAL.mamasFooterRow.map( ( r ) => [ r.width, r ] ) );
	const { tree, out } = run( per, 'flex' );
	assert.equal( conflict( out ), undefined, 'both gaps paint on a wrapping row whose line count is unread: no conflict row' );
	assert.deepEqual( tree[ 0 ].attributes.gap, { desktop: '12px 24px' } );
} );

test( 'Mama\'s order-confirmation card (a flex column, column gap 8px, children own the spacing): no gap is written', () => {
	const card = { layoutDisplay: 'flex', layoutChildren: 4, layoutLines: 1, styles: { 'flex-direction': 'column', 'flex-wrap': 'nowrap', 'row-gap': '0px', 'column-gap': '8px' } };
	const { tree, out } = run( { 375: card, 768: card, 1440: card }, 'flex' );
	assert.equal( tree[ 0 ].attributes.gap, undefined, 'no gap setting written' );
	assert.equal( conflict( out ), undefined );
} );

test( 'control: a flex column whose row gap is 8px still writes it (the main-axis gap paints)', () => {
	const card = { layoutDisplay: 'flex', layoutChildren: 4, layoutLines: 1, styles: { 'flex-direction': 'column', 'flex-wrap': 'nowrap', 'row-gap': '8px', 'column-gap': '0px' } };
	const { tree } = run( { 375: card, 768: card, 1440: card }, 'flex' );
	assert.match( JSON.stringify( tree[ 0 ].attributes.gap ), /8px/ );
} );
