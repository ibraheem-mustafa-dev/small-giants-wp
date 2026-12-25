// Walker W1 (GAP-CHECKLIST.md section 29): an icon block paints its circle, ground and shadow on an inner 34px shape inside
// a 44px link, where the draft paints them on the link itself. The walker read the pair's root, so the 2026-10 header walk
// reported border-radius, ground and shadow rows on every social icon although both pages paint the same circle.
// collectPair and hoverStyles read paint properties from the element that paints them (paint.mjs::paintElement), and a
// forced hover runs from the deepest element under the pointer (devtools.mjs::pointerTarget), in headless Chromium.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROPS, HOVER_PROPS, resolveFinder, collectPair, hoverStyles } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { paintedExtras } from '../../parity/lib/chrome.mjs';
import { comparePair } from '../../parity/lib/compare.mjs';
import { openDevtools, forcedHover } from '../../parity/lib/devtools.mjs';
import { stampRefs } from '../../parity/lib/ref-trace.mjs';

const { chromium } = await import( 'playwright' );
const RESOLVE = resolveFinder.toString();
const TOL = { px: 0.5, box: 2 };
const PAINT = /^(background-color|background-image|border-radius|box-shadow|border-.*)$/;
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const SVG = '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M0 0h16v16H0z" fill="#fff"/></svg>';
const DRAFT = `<a id="icon" href="#" aria-label="LinkedIn" style="width:34px;height:34px;border-radius:50%;background:rgb(10,102,194);display:flex;align-items:center;justify-content:center;">${ SVG }</a>
	<style>#icon{box-shadow:rgba(0,0,0,.18) 0 2px 6px}#icon:hover{box-shadow:rgba(0,0,0,.45) 0 10px 20px -6px}</style>`;
const LIVE = `<style>.icon{display:inline-block}.link{display:flex;width:44px;height:44px;align-items:center;justify-content:center;border-radius:50%;position:relative}
	.shape{display:flex;width:34px;height:34px;border-radius:50%;background:rgb(10,102,194);align-items:center;justify-content:center;box-shadow:rgba(0,0,0,.18) 0 2px 6px}
	.label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}.link:hover .shape{box-shadow:rgba(0,0,0,.45) 0 10px 20px -6px}</style>
	<div id="icon" class="icon"><a class="link" href="#"><span class="shape">${ SVG }</span><span class="label">LinkedIn</span></a></div>`;
const snapOf = async ( html, { paintPart = true, cdp = false } = {} ) => {
	const page = await browser.newPage();
	await page.setContent( `<!doctype html><html><body>${ html }</body></html>` );
	const opts = { others: [], paintPart };
	const snap = await page.evaluate( collectPair, [ '#icon', DEFAULT_PROPS, RESOLVE, null, null, null, PAINT_SRC, null, opts ] );
	snap.extras = await page.evaluate( paintedExtras, [ '#icon', RESOLVE, PAINT_SRC ] );
	if ( cdp ) {
		const session = await openDevtools( page );
		snap.hover = await forcedHover( session, page, '#icon', RESOLVE, () => page.evaluate( hoverStyles, [ '#icon', HOVER_PROPS, RESOLVE, PAINT_SRC, opts ] ) );
	}
	await page.close();
	return snap;
};
const paintRows = ( d, l ) => comparePair( { text: false, box: [] }, d, l, TOL ).filter( ( r ) => PAINT.test( r.key ) );

test( 'MUST FAIL (header walk 2026-10: 14 groups on the social icons): an inner shape painting the same circle as the draft link makes no paint row', async () => {
	const d = await snapOf( DRAFT );
	const l = await snapOf( LIVE );
	assert.deepEqual( paintRows( d, l ), [] );
	assert.equal( l.styles[ 'border-radius' ], '50%' );
	assert.equal( d.extras.ground, l.extras.ground, 'the painted ground is the shape\'s too' );
	// The reading the walker made before: the root's own paint.
	assert.ok( paintRows( await snapOf( DRAFT, { paintPart: false } ), await snapOf( LIVE, { paintPart: false } ) ).length >= 3 );
} );

test( 'MUST FAIL: the hover shadow on the inner shape (a `.link:hover .shape` rule) is read under a forced hover of the pair', async () => {
	const d = await snapOf( DRAFT, { cdp: true } );
	const l = await snapOf( LIVE, { cdp: true } );
	assert.equal( l.hover[ 'box-shadow' ], 'rgba(0, 0, 0, 0.45) 0px 10px 20px -6px' );
	assert.deepEqual( comparePair( { text: false, box: [] }, d, l, TOL ).filter( ( r ) => 'hover' === r.kind && PAINT.test( r.key ) ), [] );
} );

test( 'negative control: a background planted on the outer link while the shape is unchanged is a background row', async () => {
	const l = await snapOf( LIVE.replace( '.link{display:flex;', '.link{display:flex;background:rgb(200,0,0);' ) );
	const rows = paintRows( await snapOf( DRAFT ), l );
	assert.ok( rows.some( ( r ) => 'background-color' === r.key && 'rgb(200, 0, 0)' === r.live ), JSON.stringify( rows ) );
} );

test( 'a ground colour under the same gradient paints nothing: the painted ground reads as the gradient on both sides', async () => {
	const grad = 'radial-gradient(circle at 30% 107%, rgb(253, 244, 151) 0%, rgb(214, 36, 159) 60%)';
	const d = await snapOf( DRAFT.replace( 'background:rgb(10,102,194)', `background:${ grad }` ) );
	const l = await snapOf( LIVE.replace( 'background:rgb(10,102,194)', `background:${ grad };background-color:rgb(228,64,95)` ) );
	assert.equal( d.extras.ground, 'gradient' );
	assert.equal( l.extras.ground, 'gradient' );
} );

test( 'the paint walk never enters an element another pair measures: a same-box enclosing pair keeps its ground', async () => {
	const page = await browser.newPage();
	await page.setContent( '<!doctype html><html><body><div id="card" style="background:rgb(0,128,0);display:inline-block"><a id="link" href="#" style="display:block;width:80px;height:30px">Go</a></div></body></html>' );
	const read = ( others ) => page.evaluate( collectPair, [ '#link', DEFAULT_PROPS, RESOLVE, null, null, null, PAINT_SRC, null, { others, paintPart: true } ] );
	const own = await read( [ '#card' ] );
	const climbed = await read( [] );
	await page.close();
	assert.equal( own.styles[ 'background-color' ], 'rgba(0, 0, 0, 0)' );
	assert.equal( climbed.styles[ 'background-color' ], 'rgb(0, 128, 0)', 'with no pair there, the same-box ancestor that paints is the ground' );
} );

// Phase 0 review (rater 1, finding 1): the painting element's own size is read, so a 20px dot inside a 44px link
// against a 44px disc is a row, while the same 34px shape painted inside a 44px wrapper or by a 34px link is none.
const DOT = '<a id="icon" href="#" style="display:flex;width:44px;height:44px;align-items:center;justify-content:center"><span style="display:block;width:20px;height:20px;border-radius:50%;background:rgb(204,0,0)"></span></a>';
const DISC = '<a id="icon" href="#" style="display:block;width:44px;height:44px;border-radius:50%;background:rgb(204,0,0)"></a>';
const sizeRows = ( d, l ) => comparePair( {}, d, l, TOL ).filter( ( r ) => 'box' === r.kind );

test( 'MUST FAIL (review 1): a 20px dot inside a 44px link against a 44px disc of the same colour is a painted-size row', async () => {
	const r = sizeRows( await snapOf( DOT ), await snapOf( DISC ) );
	assert.deepEqual( r.map( ( x ) => `${ x.key } ${ x.draft } ${ x.live }` ), [ 'paint-w 20 44', 'paint-h 20 44' ] );
	stampRefs( r, { ref: 'r1', block: 'b', path: '', paintPath: 'a > span' } );
	assert.equal( r[ 0 ].path, 'a > span', 'a painted-size row names the painting element' );
} );

test( 'positive control: the same 34px shape painted by the link or by an inner shape inside a 44px wrapper is no painted-size row', async () => {
	const r = sizeRows( await snapOf( DRAFT ), await snapOf( LIVE ) );
	assert.deepEqual( r.filter( ( x ) => /^paint-/.test( x.key ) ), [] );
	const own = sizeRows( await snapOf( DISC.replace( /44px/g, '40px' ) ), await snapOf( DISC ) );
	assert.deepEqual( own.map( ( x ) => x.key ), [ 'w', 'h' ], 'a pair painting itself on both sides has its box rows only' );
} );

test( 'a pair\'s transform-origin is read as the px point its pose turns about (review 5)', async () => {
	assert.equal( ( await snapOf( DISC ) ).origin, '22px 22px' );
	assert.equal( ( await snapOf( DISC.replace( 'display:block;', 'display:block;transform-origin:0 0;' ) ) ).origin, '0px 0px' );
} );

test( 'MUST FAIL: an element with words of its own is never painted by its only child (an arrow\'s circle, a count pill); a wordless one still is', async () => {
	const page = await browser.newPage();
	const DOT = 'display:inline-block;width:28px;height:28px;border-radius:50%;background:rgb(60,30,20)';
	await page.setContent( `<!doctype html><body><a id="cta" href="#">Start building<span style="${ DOT }"></span></a><p><button id="bag">Basket <b style="${ DOT }">2</b></button></p><button id="wrapped" style="border:0;background:none;padding:0"><span><i style="${ DOT }"></i>Menu</span></button><button id="icon" style="border:0;background:none;padding:0"><span style="${ DOT }"></span></button></body>` );
	const painters = await page.evaluate( ( src ) => {
		const { paintElement } = new Function( `${ src }; return { paintElement };` )();
		return [ 'cta', 'bag', 'wrapped', 'icon' ].map( ( id ) => {
			const el = document.getElementById( id );
			const by = paintElement( el );
			return by === el ? 'itself' : by.localName;
		} );
	}, PAINT_SRC );
	await page.close();
	// `wrapped` paints nothing itself and its words are its wrapper's: the walk stops at the wrapper, never at the dot beside them.
	assert.deepEqual( painters, [ 'itself', 'itself', 'itself', 'span' ] );
} );
