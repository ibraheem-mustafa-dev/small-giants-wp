// Context on both sides, and the flex item that does not shrink. Calibration records the context each default paint was
// read in (`_parentDisplay`, `_position`) and the comparison canons each side
// in its own (lib/fill-prop.mjs::tiersDiffering, ::inOwnContext); Fill reads flex-shrink on the root's flex item, a
// wrapper holding only it included (lib/fill-read.mjs::flexItemsInPage), and holds a draft item that does not shrink with
// the block's fixed child sizing (lib/fill-dimensions.mjs::fixedSizing). Built on a frozen slice of the framework DB (tests/fixtures/frozen-db) with planted reads.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, refOf } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { frozenDb } from './fixtures/frozen-db/frozen-db.mjs';
import { tiersDiffering, inOwnContext, calibratedContext } from '../lib/fill-prop.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { flexItemsInPage, applyFlexItems, jobsFor, PROPS } from '../lib/fill-read.mjs';
import { PX_TOL } from '../lib/css-equivalence/tolerance.mjs';
import { dimensionWrites, NATURAL_SIZE } from '../lib/fill-dimensions.mjs';

const db = openDb( frozenDb() );
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const BASE = { display: 'block', direction: 'ltr', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'background-color': 'rgba(0, 0, 0, 0)', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const snap = ( styles, extra = {} ) => ( { styles: { ...BASE, ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null, layoutDisplay: styles.display ?? 'block', ...extra } );
const readsOf = ( spec ) => ( { widths: Object.fromEntries( FIVE.map( ( w ) => [ w, { ...spec } ] ) ), declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' } );
const fill = ( skeleton, reads, cal ) => {
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	return { tree, ...fillTree( { tree, nodes: skeletonNodes( skeleton ), reads, db, snapshot, rawSnapshot: { settings: { custom: {} } }, calFor: ( b ) => cal[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } ) };
};

// A container in a flex row, its draft min-height `auto` (a flex item's own); calibration read its root's 0px where it sat
// in a block (the computed form of `auto` off a flex item), with the context recorded or not.
function minHeightRun( draftValue, context ) {
	const paint = { ...BASE, 'min-height': '0px', ...( context ? { _parentDisplay: context, _position: 'static' } : {} ) };
	const cal = { 'sgs/container': { block: 'sgs/container', elements: { '': tiers( paint ) }, settings: { minHeight: setting( 'min-height' ) }, discovered: {} } };
	const skeleton = [ { name: 'sgs/container', draftRef: '.p', attributes: {}, innerBlocks: [ { name: 'sgs/container', draftRef: '.c', attributes: {} } ] } ];
	return fill( skeleton, readsOf( { '0:': snap( { display: 'flex', 'min-height': '0px' } ), '1:': snap( { 'min-height': draftValue } ) } ), cal );
}
const minHeightRows = ( r ) => [ ...r.writes.filter( ( w ) => 1 === w.index && 'minHeight' === w.attr ), ...r.unmapped.filter( ( u ) => 'min-height' === u.property && /-1$/.test( u.node ) ) ];

test( 'MUST FAIL: a flex item\'s auto minimum equals a 0px calibrated off a flex item, so nothing is written and no row is left', () => {
	const r = minHeightRun( 'auto', 'block' );
	assert.deepEqual( minHeightRows( r ), [], JSON.stringify( minHeightRows( r ) ) );
	// Negative control: a paint read before the context was recorded keeps the old comparison, so the row stays.
	assert.ok( minHeightRows( minHeightRun( 'auto', null ) ).length > 0, 'without the recorded context the two sides differ' );
	// Positive: a draft 0px on a flex item is a real value against the auto the default holds there, so it is written.
	assert.equal( minHeightRun( '0px', 'block' ).writes.filter( ( w ) => 1 === w.index && 'minHeight' === w.attr ).length, 1, 'a flex item\'s 0px minimum is not its default' );
} );

test( 'MUST FAIL: each side is canoned in its own context: the initial value\'s computed form there reads as the initial value', () => {
	const flex = { parentDisplay: 'flex' };
	const block = { parentDisplay: 'block' };
	assert.equal( inOwnContext( 'min-height', '0px', block ), 'auto' );
	assert.equal( inOwnContext( 'min-height', '0px', flex ), '0px', 'a flex item\'s 0px is a declared 0px' );
	assert.equal( inOwnContext( 'min-height', '0px', null ), '0px', 'no context of its own: as it is' );
	assert.equal( inOwnContext( 'min-height', '12px', block ), '12px' );
	assert.equal( inOwnContext( 'min-height', '0px', { parentDisplay: 'flex', position: 'absolute' } ), 'auto', 'an out-of-flow box is no flex item' );
	const all = { 375: 'auto', 768: 'auto', 1440: 'auto' };
	assert.deepEqual( tiersDiffering( 'min-height', all, () => '0px', () => '0px', () => flex, () => block ), {} );
	assert.deepEqual( tiersDiffering( 'min-height', all, () => '0px', () => '0px', () => flex ), { 1440: 'auto' }, 'the baseline judged in the draft\'s context differs (the desktop tier carries down)' );
	const cal = { elements: { '': { 1440: { 'min-height': '0px', _parentDisplay: 'grid', _position: 'relative', direction: 'rtl' } } } };
	assert.deepEqual( calibratedContext( cal, '', 1920 ), { parentDisplay: 'grid', position: 'relative', direction: 'rtl' } );
	assert.equal( calibratedContext( { elements: { '': { 375: { 'min-height': '0px' } } } }, '', 375 ), null );
} );

// One browser for the file; each read gets its own page, closed after it.
let shared = null;
after( async () => shared && ( await shared ).close() );
const launch = async ( html ) => {
	shared ??= import( 'playwright' ).then( ( { chromium } ) => chromium.launch() );
	const page = await ( await shared ).newPage();
	await page.setContent( html );
	return { browser: page, page };
};

const ROW = `<div class="row" style="display:flex;width:200px">%ITEM%<p style="width:400px;margin:0">long words</p></div>`;
const jobs = [ { id: '0:', finder: '.logo', owner: 0, root: true }, { id: '0:.in', finder: '.logo i', owner: 0, root: false } ];
async function itemsFor( item ) {
	const { browser, page } = await launch( ROW.replace( '%ITEM%', item ) );
	try {
		return await page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] );
	} finally {
		await browser.close();
	}
}

test( 'MUST FAIL: flex-shrink is read on the flex item the root is, through a wrapper that holds only it and paints nothing', async () => {
	assert.ok( PROPS.includes( 'flex-shrink' ), 'Fill reads flex-shrink' );
	const wrapped = await itemsFor( '<a style="flex:0 0 auto"><span class="logo" style="display:block;width:150px"><i>L</i></span></a>' );
	assert.deepEqual( wrapped[ '0:' ], { shrink: '0', w: 150, h: wrapped[ '0:' ].h, depth: 1 } );
	assert.equal( '0:.in' in wrapped, false, 'an inner slot is no flex item of its own block' );
	// A wrapper that is itself a flex container holding the element (the element a flex item of it) is still the row's item.
	const flexWrap = await itemsFor( '<a style="display:flex;flex:0 0 auto"><span class="logo" style="width:150px"><i>L</i></span></a>' );
	assert.equal( flexWrap[ '0:' ].depth, 1 );
	assert.equal( flexWrap[ '0:' ].shrink, '0' );
	const itself = await itemsFor( '<span class="logo" style="display:block;width:150px;flex-shrink:0"><i>L</i></span>' );
	assert.equal( itself[ '0:' ].depth, 0 );
	assert.equal( itself[ '0:' ].shrink, '0' );
	// A wrapper that paints (padding) or holds a sibling is the block's surroundings, not its flex item.
	assert.equal( ( await itemsFor( '<a style="flex:0 0 auto;padding:4px"><span class="logo"><i>L</i></span></a>' ) )[ '0:' ], null );
	assert.equal( ( await itemsFor( '<a style="flex:0 0 auto"><span class="logo"><i>L</i></span><b>x</b></a>' ) )[ '0:' ], null );
	// Into the snapshot: the root holds the item's value and box; anything else keeps its element's own read.
	const widths = { '0:': { styles: { 'flex-shrink': '1' } }, '0:.in': { styles: { 'flex-shrink': '0' } }, '1:': { styles: { 'flex-shrink': '0' } } };
	applyFlexItems( widths, [ ...jobs, { id: '1:', root: true } ], { '0:': { shrink: '0', w: 150, h: 20, depth: 1 }, '0:.in': { shrink: '1', w: 1, h: 1, depth: 0 }, '1:': null } );
	assert.equal( widths[ '0:' ].styles[ 'flex-shrink' ], '0' );
	assert.deepEqual( widths[ '0:' ].flexItem, { w: 150, h: 20, depth: 1 } );
	assert.equal( widths[ '0:.in' ].styles[ 'flex-shrink' ], '0', 'an inner slot keeps its own read' );
	assert.equal( widths[ '0:.in' ].flexItem, undefined );
	assert.equal( widths[ '1:' ].styles[ 'flex-shrink' ], '0', 'a root that is no flex item keeps its own read' );
} );

// R080: a nowrap item whose own minimum is `auto` cannot shrink below its content, so the draft's item that reads flex-shrink 1 is
// still one that does not shrink (the Eye Care header's phone button is 126px wide at every width, the clone's clipped its label).
test( 'MUST FAIL: a nowrap flex item its content holds at its width is read as one that does not shrink', async () => {
	const phone = ( style ) => `<a class="logo" style="${ style }">0121 729 8233</a>`;
	const held = await itemsFor( phone( 'white-space:nowrap' ) );
	assert.equal( held[ '0:' ].shrink, '0', JSON.stringify( held ) );
	assert.equal( held[ '0:' ].held, true );
	// The read leaves the item as it found it.
	const { page } = await launch( ROW.replace( '%ITEM%', phone( 'white-space:nowrap;flex:1 1 auto' ) ) );
	const inline = () => page.evaluate( () => [ 'flex', 'transition', 'white-space' ].map( ( p ) => document.querySelector( '.logo' ).style.getPropertyValue( p ) ) );
	const before = await inline();
	await page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] );
	assert.deepEqual( before, [ '1 1 auto', '', 'nowrap' ] );
	assert.deepEqual( await inline(), before, 'the probe styles are put back' );
	await page.close();
	// Negative controls: text that may wrap shrinks; a nowrap item with its minimum released may shrink; a column does not hold it by width;
	// an item with no text and a replaced element are not this rule's; a flex-shrink 0 item keeps its own read (no held flag).
	// Each control is drawn so that only the one guard it names stands between it and a held read (a roomy row, nothing shrinks).
	const roomy = async ( item, row = 'display:flex;width:600px' ) => ( await launch( `<div style="${ row }">${ item }</div>` ).then( async ( { page } ) => {
		const r = await page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] );
		await page.close();
		return r;
	} ) )[ '0:' ];
	const wraps = await itemsFor( phone( '' ) );
	assert.equal( wraps[ '0:' ].shrink, '1', 'wrapping text shrinks' );
	assert.equal( wraps[ '0:' ].held, undefined );
	assert.equal( ( await roomy( '<a class="logo">Call</a>' ) ).held, undefined, 'one word that may wrap is not a nowrap item' );
	assert.equal( ( await roomy( phone( 'white-space:nowrap;min-width:0' ) ) ).held, undefined, 'a released minimum may shrink' );
	assert.equal( ( await roomy( phone( 'white-space:nowrap' ), 'display:flex;flex-direction:column;align-items:flex-start;width:600px' ) ).held, undefined, 'a column is not held by width' );
	assert.equal( ( await roomy( '<a class="logo" style="white-space:nowrap"><span style="display:inline-block;width:40px;height:10px"></span></a>' ) ).held, undefined, 'an item with no text is not held' );
	assert.equal( ( await roomy( '<svg class="logo" width="40" height="40" style="white-space:nowrap"><title>Logo</title></svg>' ) ).held, undefined, 'a replaced element is not held by its title' );
	assert.equal( ( await roomy( '<video class="logo" width="40" height="40" style="white-space:nowrap">fallback text</video>' ) ).held, undefined, 'a replaced element is not held by its fallback text' );
	assert.equal( ( await roomy( phone( 'white-space:nowrap;flex:1 1 auto' ) ) ).shrink, '1', 'a nowrap item grown past its content can shrink' );
	assert.equal( ( await roomy( phone( 'white-space:nowrap;width:300px' ) ) ).shrink, '1', 'a nowrap item with a wider declared width can shrink to its content' );
	assert.equal( ( await roomy( phone( 'white-space:nowrap' ) ) ).held, true, 'the same nowrap item in a roomy row is held' );
	const own = await itemsFor( phone( 'white-space:nowrap;flex-shrink:0' ) );
	assert.equal( own[ '0:' ].shrink, '0' );
	assert.equal( own[ '0:' ].held, undefined, 'a flex-shrink 0 item is read as it is declared' );
	// Into the snapshot: the item's held flag travels with its box.
	const widths = { '0:': { styles: { 'flex-shrink': '1' } } };
	applyFlexItems( widths, jobs, { '0:': { shrink: '0', w: 126, h: 40, depth: 0, held: true } } );
	assert.equal( widths[ '0:' ].styles[ 'flex-shrink' ], '0' );
	assert.deepEqual( widths[ '0:' ].flexItem, { w: 126, h: 40, depth: 0, held: true } );
} );

// The min-content probe leaves the draft as it found it: a longhand set inline survives it, and restoring the item's own transition
// does not start one from the probe's value (which read a wrong flex-shrink 0 on an item that can shrink).
test( 'MUST FAIL: the flex-shrink probe restores the item\'s whole inline style and starts no transition', async () => {
	const row = ( style ) => `<div style="display:flex;width:600px"><a class="logo" style="${ style }">0121 729 8233</a></div>`;
	const read = async ( style, after ) => {
		const { page } = await launch( row( style ) );
		try {
			const items = await page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] );
			return { items, after: await page.evaluate( after ), attr: await page.evaluate( () => document.querySelector( '.logo' ).getAttribute( 'style' ) ) };
		} finally {
			await page.close();
		}
	};
	const longhands = await read( 'white-space:nowrap;flex-grow:1;transition-duration:1s', () => { const s = document.querySelector( '.logo' ).style; return [ s.flexGrow, s.transitionDuration, s.flex ]; } );
	assert.deepEqual( longhands.after, [ '1', '1s', '' ], 'a longhand set inline is still set' );
	const none = await read( 'white-space:nowrap', () => null );
	assert.equal( none.attr, 'white-space:nowrap', 'an item with no probe left keeps its own style attribute' );
	const plain = await launch( '<style>.logo{white-space:nowrap}</style><div style="display:flex;width:600px"><a class="logo">0121 729 8233</a></div>' );
	assert.equal( ( await plain.page.evaluate( flexItemsInPage, [ jobs, resolveFinder.toString(), PX_TOL ] ) )[ '0:' ].held, true, 'the probe ran' );
	assert.equal( await plain.page.evaluate( () => document.querySelector( '.logo' ).hasAttribute( 'style' ) ), false, 'an item with no style attribute has none after the read' );
	await plain.page.close();
	// A non-held nowrap item (declared 300px, can shrink to its content) with a live transition reads the same shrink as without one.
	const still = await read( 'white-space:nowrap;width:300px', () => null );
	const moving = await read( 'white-space:nowrap;width:300px;transition:all 1s', () => null );
	assert.equal( still.items[ '0:' ].shrink, '1' );
	assert.equal( moving.items[ '0:' ].shrink, '1', 'a transition on the item does not turn the probe into a flex-shrink 0 read' );
	assert.equal( moving.items[ '0:' ].held, undefined );
	// A held item with a transition is still held, and its transition is back.
	const heldMoving = await read( 'white-space:nowrap;transition:all 1s', () => document.querySelector( '.logo' ).style.transition );
	assert.equal( heldMoving.items[ '0:' ].held, true );
	assert.match( heldMoving.after, /1s/ );
} );

test( 'MUST FAIL: a nowrap item that clips its overflow (used minimum 0) is not read as held', async () => {
	const own = async ( style ) => ( await itemsFor( `<a class="logo" style="${ style }">0121 729 8233</a>` ) )[ '0:' ];
	assert.equal( ( await own( 'white-space:nowrap;overflow:hidden' ) ).held, undefined );
	assert.equal( ( await own( 'white-space:nowrap;overflow-x:clip' ) ).held, undefined );
	assert.equal( ( await own( 'white-space:nowrap' ) ).held, true, 'control: the same item with visible overflow is held' );
} );

// A logo in a flex row whose draft flex item does not shrink at `zeroAt`; calibration says the block's root shrinks. width:
// what the draft declares for the element's width ('px': its rendered size; a string: that value; null: nothing).
const SIZE = { 375: 238.22, 768: 247.05, 1440: 279.5 };
function logoRun( { block = 'sgs/responsive-logo', zeroAt = THREE, rootShrink = '1', plant = false, width = 'px' } = {} ) {
	const cal = { [ block ]: { block, elements: { '': tiers( { ...BASE, 'flex-shrink': rootShrink } ) }, settings: {}, discovered: {} } };
	const skeleton = [ { name: 'sgs/container', draftRef: '.p', attributes: {}, innerBlocks: [ { name: block, draftRef: '.c', attributes: {} } ] } ];
	const reads = readsOf( { '0:': snap( { display: 'flex' } ) } );
	for ( const w of FIVE ) {
		reads.widths[ w ] = { ...reads.widths[ w ], '1:': snap( { 'flex-shrink': zeroAt.includes( w ) ? '0' : '1' }, { flexItem: { w: SIZE[ w ] ?? 260, h: 54, depth: 1 } } ) };
	}
	const r = fill( skeleton, reads, cal );
	// The declared width is set after the generic pass, so only this pass judges it.
	reads.declared = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': null === width ? {} : { width: 'px' === width ? `${ SIZE[ w ] }px` : width } } ] ) );
	const flat = [ r.tree[ 0 ], r.tree[ 0 ].innerBlocks[ 0 ] ];
	const dims = dimensionWrites( { nodes: skeletonNodes( skeleton ), flat, refOf, reads, db, unmapped: plant ? [ { node: refOf( flat[ 1 ] ), block, slot: '', property: 'flex-shrink', value: '0', reason: 'no-setting: planted', state: null } ] : r.unmapped.filter( ( u ) => 'flex-shrink' === u.property ), calFor: ( b ) => cal[ b ] ?? null } );
	return { r, dims, attrs: flat[ 1 ].attributes };
}

test( 'MUST FAIL: a draft flex item that does not shrink, over a block root that would, is held by the fixed child sizing at its declared px width', () => {
	const { r, dims, attrs } = logoRun();
	const row = r.unmapped.find( ( u ) => 'flex-shrink' === u.property );
	assert.match( row?.reason ?? '', /^no-setting\b/, 'the generic pass leaves the row for this pass' );
	assert.deepEqual( attrs.sgsChildSizing, { desktop: 'fixed', tablet: 'fixed', mobile: 'fixed' } );
	assert.deepEqual( attrs.sgsChildWidth, { desktop: '279.5px', tablet: '247.05px', mobile: '238.22px' } );
	assert.deepEqual( dims.unmapped, [] );
	// Only the narrow width keeps it whole: the wider tiers stay the block's own sizing.
	const narrow = logoRun( { zeroAt: [ 375 ] } );
	assert.deepEqual( narrow.attrs.sgsChildSizing, { mobile: 'fixed' } );
	assert.deepEqual( narrow.attrs.sgsChildWidth, { mobile: '238.22px' } );
	// Fixed at the wide widths, shrinking at 375: the phone tier sizes to its content so the fixed width is not carried down.
	assert.deepEqual( logoRun( { zeroAt: [ 768, 1440 ] } ).attrs.sgsChildSizing, { desktop: 'fixed', tablet: 'fixed', mobile: 'fit' } );
	// Negative controls: a root that never shrinks needs nothing; a block without child sizing keeps the row with its reason.
	assert.equal( logoRun( { rootShrink: '0' } ).attrs.sgsChildSizing, undefined );
	assert.equal( logoRun( { rootShrink: '0', plant: true } ).attrs.sgsChildSizing, undefined, 'a row over a root that never shrinks writes nothing' );
	// A natural size (a fluid height with its intrinsic ratio, or no width declared) is never pinned to the read widths' px:
	// the fixed sizing holds it at `auto`.
	for ( const width of [ null, 'clamp(200px, 20vw, 280px)', 'auto' ] ) {
		const natural = logoRun( { width } );
		assert.deepEqual( natural.attrs.sgsChildSizing, { desktop: 'fixed', tablet: 'fixed', mobile: 'fixed' }, `width ${ width }` );
		assert.deepEqual( natural.attrs.sgsChildWidth, { desktop: NATURAL_SIZE, tablet: NATURAL_SIZE, mobile: NATURAL_SIZE } );
		assert.equal( NATURAL_SIZE, 'auto' );
		assert.deepEqual( natural.dims.unmapped, [] );
	}
	const none = logoRun( { block: 'sgs/site-header-row' } );
	assert.equal( none.attrs.sgsChildSizing, undefined );
	assert.match( none.dims.unmapped[ 0 ]?.reason ?? '', /no fixed child sizing/ );
} );

test( 'MUST FAIL: only the root target of a node is read as a flex item', () => {
	const jobs = jobsFor( [ { index: 0, children: [], targets: [ { id: '0:', slot: '', finder: '.a' }, { id: '0:.b', slot: '.b', finder: '.b', scoped: true } ] } ] );
	assert.deepEqual( jobs.map( ( j ) => j.root ), [ true, false ] );
} );
