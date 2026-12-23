// Builder 16 (IN-073 and the hover reads of non-interactive elements): the walk hovers the elements the page's own CSS gives a
// hover look. Two causes, both found in the rendered page:
//   1. A pair's forced hover (devtools.mjs::pointerTarget) landed on the pair's centre, between a row of date circles, so the
//      circle's own `:hover` rule never applied to the read and the draft's hover colour read as its resting colour; Solve then
//      overwrote Fill's correct white with the resting blue. The target is now the element the read is of when it sits inside a
//      hover subject (lib/hover-subjects.mjs) that is not the pair itself.
//   2. The parts pass (lib/parts.mjs) listed links and buttons only, so a card, tile, badge or circle with a hover look was
//      never hovered on its own. It lists each hover subject on the draft side and its twin (by name, place and size) on the live
//      side, and compares them like any part.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { playwrightIndex } from '../lib/playwright-path.mjs';
import { resolveFinder, hoverStyles, HOVER_PROPS } from '../lib/collect.mjs';
import { PAINT_SRC } from '../lib/paint.mjs';
import { openDevtools, forcedHover } from '../lib/devtools.mjs';
import { subjectsOfSelector } from '../lib/hover-subjects.mjs';
import { compareParts, readParts, declaredTargets, pairParts, partsPass } from '../lib/parts.mjs';
import { hoverPass } from '../lib/state-passes.mjs';
import { SNAPSHOT_VERSION } from '../lib/draft-cache.mjs';
import fs from 'node:fs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const RESOLVE = resolveFinder.toString();
const TOL = { px: 0.5, box: 2 };
let browser;
before( async () => {
	const { chromium } = await import( pathToFileURL( playwrightIndex( { here: path.join( HERE, '..' ) } ) ).href );
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const open = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 900, height: 500 } } );
	await page.setContent( `<!doctype html><html><body style="margin:0">${ html }</body></html>` );
	return page;
};

// ---- the selector reader (pure) ----

test( 'subjectsOfSelector: the compound a rule hovers, whatever follows it', () => {
	assert.deepEqual( subjectsOfSelector( '.card:hover .icon' ), [ '.card' ] );
	assert.deepEqual( subjectsOfSelector( '.a > .b:hover::before' ), [ '.a > .b' ] );
	assert.deepEqual( subjectsOfSelector( '.a:hover, .b:hover > .c' ), [ '.a', '.b' ] );
	assert.deepEqual( subjectsOfSelector( 'a:hover:not(.x) span' ), [ 'a:not(.x)' ] );
	assert.deepEqual( subjectsOfSelector( '.row :is(.a, .b):hover' ), [ '.row :is(.a, .b)' ] );
} );

test( 'subjectsOfSelector controls: a :hover inside a function, a bare :hover and a nested rule hover nothing', () => {
	assert.deepEqual( subjectsOfSelector( '.a:not(:hover)' ), [] );
	assert.deepEqual( subjectsOfSelector( ':hover .x' ), [] );
	assert.deepEqual( subjectsOfSelector( 'ul > :hover' ), [] );
	assert.deepEqual( subjectsOfSelector( '&:hover' ), [] );
	assert.deepEqual( subjectsOfSelector( '.hovered, .a:hovering' ), [] );
} );

// ---- the parts list ----

const TILES = `<style>
.tile{display:inline-block;width:80px;height:60px;background:rgb(200,200,200);margin:10px}
.tile:hover{background:rgb(10,126,168);color:#fff}
.plain{display:inline-block;width:80px;height:60px;background:rgb(200,200,200);margin:10px}
.card{display:inline-block;width:120px;height:80px;margin:10px;background:#eee}
.card .icon{display:block;width:30px;height:30px;background:rgb(1,2,3)}
.card:hover .icon{background:rgb(9,9,9)}
@media (hover: none){.touch:hover{background:red}}
.touch{display:inline-block;width:50px;height:50px;margin:10px;background:#ddd}
</style>
<div id="pair"><div class="tile">1947</div><div class="plain">1962</div><div class="card"><span class="icon"></span></div><div class="touch"></div><a href="#x" class="tile">Go</a></div>`;

test( 'MUST FAIL (parts pass listed links and buttons only): a non-interactive element with a hover rule is a declared part, a plain one is not', async () => {
	const page = await open( TILES );
	const parts = await readParts( page, '#pair', [], RESOLVE, 50 );
	await page.close();
	assert.deepEqual( parts.map( ( p ) => [ p.name, p.kind, !! p.declared ] ), [ [ 'go', 'link', false ], [ '1947', 'hover', true ], [ '(unnamed element)', 'hover', true ] ] );
	const tile = parts.find( ( p ) => '1947' === p.name );
	assert.equal( tile.rest[ 'background-color' ], 'rgb(200, 200, 200)' );
	assert.equal( tile.hover[ 'background-color' ], 'rgb(10, 126, 168)', 'hovered on its own with a real pointer' );
	assert.equal( tile.effects.press, undefined, 'a declared part has no press read' );
} );

test( 'MUST FAIL: a `.card:hover .icon` rule lists the card (the hovered element), not the icon it paints', async () => {
	const page = await open( TILES );
	const parts = await readParts( page, '#pair', [], RESOLVE, 50 );
	await page.close();
	const card = parts.find( ( p ) => '(unnamed element)' === p.name );
	assert.deepEqual( [ card.box.w, card.box.h ], [ 120, 80 ] );
} );

test( 'control: a rule inside @media (hover: none) names no subject on a pointer device', async () => {
	const page = await open( TILES );
	const parts = await readParts( page, '#pair', [], RESOLVE, 50 );
	await page.close();
	assert.equal( parts.some( ( p ) => 50 === p.box.w && 50 === p.box.h ), false );
} );

test( 'a repeated look is read at its first two, and a pair lists at most twelve declared parts', async () => {
	const page = await open( `<style>.t{display:inline-block;width:20px;height:20px;margin:1px}.t:hover{background:red}.u{display:inline-block;width:20px;height:20px;margin:1px}.u:hover{background:blue}</style><div id="pair">${ '<span class="t"></span>'.repeat( 6 ) }${ [ ...Array( 14 ).keys() ].map( ( i ) => `<span class="u v${ i }"></span>` ).join( '' ) }</div>` );
	const parts = await readParts( page, '#pair', [], RESOLVE, 20 );
	await page.close();
	assert.equal( parts.filter( ( p ) => p.declared ).length, 12, 'two of the .t, then the .u elements (each class list its own look) up to the cap of twelve' );
	assert.equal( parts.filter( ( p ) => p.declared && p.box.w === 20 ).length, 12 );
} );

test( 'a part inside an element another pair measures is that pair\'s, never listed here', async () => {
	const page = await open( TILES.replace( '<div id="pair">', '<div id="pair"><div id="inner" style="display:inline-block"><div class="tile">inner</div></div>' ) );
	const parts = await readParts( page, '#pair', [ '#inner' ], RESOLVE, 20 );
	await page.close();
	assert.equal( parts.some( ( p ) => 'inner' === p.name ), false );
} );

// ---- the live twin and the comparison ----

const DRAFT_CIRCLES = `<style>.c{display:inline-flex;width:56px;height:56px;border-radius:50%;background:#fff;color:rgb(10,126,168);align-items:center;justify-content:center;margin:20px}
.c:hover{background:rgb(10,126,168);color:rgb(255,255,255)}</style><div id="row" style="display:flex">${ [ 1947, 1962, 1988, 2024 ].map( ( y ) => `<div class="c">${ y }</div>` ).join( '' ) }</div>`;
// The clone gives the look to the entry around the circle, never to the circle.
const liveCircles = ( hoverColour ) => `<style>.e{display:flex;margin:10px;padding:10px}.d{display:inline-flex;width:56px;height:56px;border-radius:50%;background:#fff;color:rgb(10,126,168);align-items:center;justify-content:center;margin:10px}
.e:hover .d{background:rgb(10,126,168);color:${ hoverColour }}</style><div id="row" style="display:flex">${ [ 1947, 1962, 1988, 2024 ].map( ( y ) => `<div class="e"><div class="d">${ y }</div></div>` ).join( '' ) }</div>`;

const sides = async ( liveHtml ) => {
	const dp = await open( DRAFT_CIRCLES );
	const d = await readParts( dp, '#row', [], RESOLVE, 50 );
	await dp.close();
	const lp = await open( liveHtml );
	const l = await readParts( lp, '#row', [], RESOLVE, 50, declaredTargets( d ) );
	await lp.close();
	return { d, l };
};

test( 'MUST FAIL: the live twin of a draft circle is found by name and place though the clone\'s hover rule sits on the entry around it', async () => {
	const { d, l } = await sides( liveCircles( 'rgb(255,255,255)' ) );
	assert.deepEqual( d.map( ( p ) => [ p.name, p.declared ] ), [ [ '1947', true ], [ '1962', true ] ], 'the draft lists its first two circles of one look' );
	assert.deepEqual( l.map( ( p ) => [ p.name, p.declared, p.twin ] ), [ [ '1947', true, 0 ], [ '1962', true, 1 ] ] );
	assert.deepEqual( l.map( ( p ) => p.box ), [ { w: 56, h: 56 }, { w: 56, h: 56 } ], 'the circle itself, not the entry around it' );
	assert.deepEqual( compareParts( d, l, TOL ), [] );
} );

test( 'MUST FAIL (IN-073): a circle whose hover text stays blue on the clone is one `hover:color` row, the draft reading white', async () => {
	const { d, l } = await sides( liveCircles( 'rgb(10,126,168)' ) );
	assert.deepEqual( compareParts( d, l, TOL ).map( ( r ) => [ r.key, r.draft, r.live ] ), [ [ '1947 hover:color', 'rgb(255, 255, 255)', 'rgb(10, 126, 168)' ], [ '1962 hover:color', 'rgb(255, 255, 255)', 'rgb(10, 126, 168)' ] ] );
} );

test( 'a draft declared part with no live element of its place and size is no presence row; a live link missing on the draft still is', () => {
	const mk = ( name, extra ) => ( { i: 0, name, dup: 0, root: false, kind: 'button', pos: { x: 0.5, y: 0.5 }, box: { w: 40, h: 40 }, rest: { color: 'a', 'transform-origin': '0 0' }, hover: { color: 'a', 'transform-origin': '0 0' }, layers: { rest: [], hover: [] }, effects: { hover: [], press: [] }, ...extra } );
	assert.deepEqual( compareParts( [ mk( '1947', { declared: true, kind: 'hover' } ) ], [], TOL ), [] );
	assert.deepEqual( compareParts( [], [ mk( 'shop', { kind: 'link' } ) ], TOL ).map( ( r ) => r.key ), [ 'shop presence' ] );
} );

test( 'a declared part pairs only with its twin: a link of the same name on the other side is never its mate', () => {
	const a = { i: 3, name: 'go', dup: 0, kind: 'hover', declared: true, pos: { x: 0.5, y: 0.5 }, box: { w: 40, h: 40 } };
	const link = { i: 0, name: 'go', dup: 0, kind: 'link', pos: { x: 0.5, y: 0.5 }, box: { w: 40, h: 40 } };
	assert.equal( pairParts( [ a ], [ link ] ).pairs.length, 0 );
	assert.equal( pairParts( [ a ], [ { ...link, twin: 3 } ] ).pairs.length, 1, 'the twin the live side found for it' );
	assert.equal( pairParts( [ a ], [ { ...link, twin: 4 } ] ).pairs.length, 0 );
} );

// ---- the pair's forced hover ----

const READ = ( page ) => () => page.evaluate( hoverStyles, [ '#row', HOVER_PROPS, RESOLVE, PAINT_SRC, { others: [], textOthers: [], paintPart: true } ] );
const aim = { paintSrc: PAINT_SRC, others: [], textOthers: [] };
const forcedColour = async ( html, withAim ) => {
	const page = await open( html );
	const cdp = await openDevtools( page );
	const got = await forcedHover( cdp, page, '#row', RESOLVE, READ( page ), withAim ? aim : null );
	await page.close();
	return got.color;
};

test( 'MUST FAIL (IN-073): a pair\'s forced hover reaches the circle that carries the read, so the circle\'s own hover colour is read', async () => {
	assert.equal( await forcedColour( DRAFT_CIRCLES, false ), 'rgb(10, 126, 168)', 'the centre of the row is between two circles: the old reading' );
	assert.equal( await forcedColour( DRAFT_CIRCLES, true ), 'rgb(255, 255, 255)' );
	assert.equal( await forcedColour( liveCircles( 'rgb(255,255,255)' ), true ), 'rgb(255, 255, 255)', 'the clone\'s entry rule applies through the circle\'s ancestor' );
} );

test( 'control: with no hover subject between the pair and what it reads, the forced hover still lands on the pair\'s centre', async () => {
	const html = '<style>.c{display:inline-flex;width:56px;height:56px;margin:20px;color:rgb(10,126,168)}#row:hover .c{color:rgb(255,0,0)}</style><div id="row" style="display:flex"><div class="c">1</div><div class="c">2</div></div>';
	assert.equal( await forcedColour( html, true ), 'rgb(255, 0, 0)', 'the pair itself is the subject: it is hovered as before' );
	const calm = '<style>.c{display:inline-flex;width:56px;height:56px;margin:20px;color:rgb(10,126,168)}</style><div id="row" style="display:flex"><div class="c">1</div><div class="c">2</div></div>';
	assert.equal( await forcedColour( calm, true ), 'rgb(10, 126, 168)' );
} );

// ---- the walk's own passes ----

test( 'MUST FAIL (IN-073): the hover pass of a ref-traced walk reads the circle\'s own hover colour on the draft and on the clone alike', async () => {
	const read = async ( html ) => {
		const page = await open( html );
		const cdp = await openDevtools( page );
		const snap = { row: {} };
		await hoverPass( page, [ { name: 'row', draft: '#row', live: '#row' } ], 'draft', snap, { state: {}, h: {}, RESOLVE, full: false, phone: false, cdp, propsFor: undefined } );
		await page.close();
		return snap.row.hover.color;
	};
	assert.equal( await read( DRAFT_CIRCLES ), 'rgb(255, 255, 255)' );
	assert.equal( await read( liveCircles( 'rgb(255,255,255)' ) ), 'rgb(255, 255, 255)' );
} );

test( 'MUST FAIL: the parts pass lists the draft\'s declared parts on the draft side and their twins on the live side, from the draft\'s snapshot', async () => {
	const pairs = [ { name: 'row', draft: '#row', live: '#row' } ];
	const dp = await open( DRAFT_CIRCLES );
	const dsnap = { row: {} };
	await partsPass( dp, pairs, 'draft', dsnap, RESOLVE, false, null );
	await dp.close();
	const lp = await open( liveCircles( 'rgb(255,255,255)' ) );
	const lsnap = { row: {} };
	await partsPass( lp, pairs, 'live', lsnap, RESOLVE, false, dsnap );
	const none = { row: {} };
	await partsPass( lp, pairs, 'live', none, RESOLVE, false, null );
	await lp.close();
	assert.deepEqual( lsnap.row.parts.map( ( p ) => p.twin ), [ 0, 1 ] );
	assert.deepEqual( none.row.parts, [], 'a live walk with no draft snapshot lists no declared part' );
	assert.deepEqual( compareParts( dsnap.row.parts, lsnap.row.parts, TOL ), [] );
} );

test( 'a phone reads no parts (no pointer to hover with)', async () => {
	const page = await open( DRAFT_CIRCLES );
	const snap = { row: {} };
	await partsPass( page, [ { name: 'row', draft: '#row', live: '#row' } ], 'draft', snap, RESOLVE, true, null );
	await page.close();
	assert.equal( snap.row.parts, undefined );
} );

test( 'the twin is the element of the draft part\'s name when two elements share its place and size', async () => {
	const draft = await open( '<style>.c{display:inline-flex;width:56px;height:56px;margin:20px;background:#fff}.c:hover{background:#000}</style><div id="row"><div class="c">1947</div></div>' );
	const d = await readParts( draft, '#row', [], RESOLVE, 20 );
	await draft.close();
	const live = await open( '<div id="row" style="position:relative;height:96px"><div style="position:absolute;left:20px;top:20px;width:56px;height:56px">other</div><div style="position:absolute;left:20px;top:20px;width:56px;height:56px">1947</div></div>' );
	const l = await readParts( live, '#row', [], RESOLVE, 20, declaredTargets( d ) );
	await live.close();
	assert.deepEqual( l.map( ( p ) => p.name ), [ '1947' ] );
} );

test( 'a declared pair named differently on the two sides is no label row (found by place and size)', () => {
	const mk = ( name, extra ) => ( { i: 0, name, dup: 0, root: false, kind: 'hover', declared: true, pos: { x: 0.5, y: 0.5 }, box: { w: 40, h: 40 }, rest: { color: 'a', 'transform-origin': '0 0' }, hover: { color: 'a', 'transform-origin': '0 0' }, layers: { rest: [], hover: [] }, effects: { hover: [], press: [] }, ...extra } );
	assert.deepEqual( compareParts( [ mk( 'delivery', {} ) ], [ mk( 'free delivery', { twin: 0 } ) ], TOL ), [] );
} );

test( 'the walk hands the live side the draft\'s snapshot of the state, and a cached draft walk older than declared parts is never read', () => {
	const walk = fs.readFileSync( path.join( HERE, '../draft-live-walk.mjs' ), 'utf8' );
	assert.match( walk, /const drafted = draftBoard \? await draftBoard\.get\( state\.name \) : null;/ );
	assert.match( walk, /partsPass\( page, pairs, side, snap, RESOLVE, !! phone\.isMobile, 'live' === side \? drafted\?\.snap : null \)/ );
	assert.ok( SNAPSHOT_VERSION >= 5 );
} );
