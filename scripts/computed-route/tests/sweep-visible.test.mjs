// lib/sweep-visible.mjs: what a state newly shows (and what a surface shows at rest) compared draft against clone, on fixture pages.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { asRunRow } from '../lib/ledger-row.mjs';
import { propertyCells } from '../lib/sweep-matrix.mjs';
import { readPage } from '../lib/ledger-page.mjs';
import { declaredStates, stateAct } from '../lib/ledger-states.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { compareVisible, visibleState, visibleCells, visibleRows, rankLedgerRows, noticedMarkdown, RULE_SAME_COLOUR, RULE_ANOTHER_LAYER, RULE_FOCUS_RING, RULE_TRANSLATE, RULE_COVERED, RULE_FOLLOWS_WORDS } from '../lib/sweep-visible.mjs';

const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sweep-visible-' ) );
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
// A page with a header, words and stripes behind the panel, and a button that opens a panel. `parts` sets what the panel holds.
function page( name, { logo = true, button = true, divider = 'rgb(236, 220, 200)', cross = 15, dim = 0.4, dialogDim = 0, extra = '', header = '' } = {} ) {
	const words = Array.from( { length: 30 }, ( _, i ) => `<p style="margin:4px;color:#222">words behind the panel line ${ i } words behind the panel</p>` ).join( '' );
	const html = `<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;background:#fff;font:14px Arial">
<header style="height:40px;background:#eee"><button id="b" aria-label="Basket" onclick="document.getElementById('s').style.display='block'">Basket</button>${ header }</header>${ words }
<div id="s" style="display:none"><div style="position:fixed;inset:0;background:rgba(40,20,10,${ dim })"></div>${ dialogDim ? `<div style="position:fixed;inset:0;background:rgba(40,20,10,${ dialogDim })"></div>` : '' }
<aside style="position:fixed;top:0;right:0;width:300px;height:600px;background:#fdf3dc">
<div style="height:50px;border-bottom:1px solid ${ divider }"><h2 style="margin:0;font-size:20px">Your basket</h2></div>
<button aria-label="Close" style="position:absolute;top:8px;right:8px;width:32px;height:32px;border:0;padding:0;background:none"><svg width="${ cross }" height="${ cross }" viewBox="0 0 10 10"><path d="M0 0L10 10M10 0L0 10" stroke="#000"/></svg></button>
${ logo ? `<img alt="logo" src="${ PNG }" style="position:absolute;top:100px;left:100px;width:100px;height:100px">` : '' }
<p style="position:absolute;top:220px;left:40px;margin:0">Your basket is empty</p>
${ button ? '<button style="position:absolute;top:260px;left:60px;width:180px;height:48px;border:0;border-radius:24px;background:#ee8088">Add a Taster Trio</button>' : '' }${ extra }
</aside></div>`;
	const file = path.join( dir, `${ name }.html` );
	fs.writeFileSync( file, html );
	return pathToFileURL( file ).href;
}

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
	fs.rmSync( dir, { recursive: true, force: true } );
} );
const open = async ( p ) => {
	await p.click( '#b' );
	return {};
};
const read = ( url ) => readPage( browser, url, 768, [], { act: open, visible: {}, settleMs: 100, actSettleMs: 100, height: 600 } );
const panel = async ( live, draft = {} ) => {
	const [ d, l ] = await Promise.all( [ read( page( 'draft', draft ) ), read( page( `live-${ JSON.stringify( live ).length }-${ Math.random().toString( 36 ).slice( 2 ) }`, live ) ) ] );
	return visibleState( { 768: { draft: d, live: l } }, [ 768 ] )[ 768 ];
};
const has = ( v, what, type, label ) => v.rows.some( ( r ) => r.what === what && r.type === type && r.label.includes( label ) );

test( 'MUST FAIL: a panel whose picture and button are missing, with a darker divider and a bigger cross, is four rows and a lighter dimming a fifth', async () => {
	const v = await panel( { logo: false, button: false, divider: 'rgb(60, 40, 30)', cross: 20, dim: 0.2 } );
	assert.ok( has( v, 'missing', 'picture', 'logo' ), JSON.stringify( v.rows ) );
	assert.ok( has( v, 'missing', 'words', 'Add a Taster Trio' ) );
	assert.ok( has( v, 'missing', 'fill', 'Add a Taster Trio' ), 'the button\'s own ground' );
	assert.ok( v.rows.some( ( r ) => 'line' === r.type && 'colour' === r.prop ), 'the divider' );
	assert.ok( v.rows.some( ( r ) => 'picture' === r.type && 'size' === r.prop ), 'the cross' );
	assert.ok( v.rows.some( ( r ) => 'dimming' === r.type && /40%/.test( r.draft ) && /20%/.test( r.live ) ), JSON.stringify( v.rows.filter( ( r ) => 'dimming' === r.type ) ) );
} );

test( 'negative control: the same panel on both sides has no row, and what was shown before the click is not counted', async () => {
	const v = await panel( {} );
	assert.deepEqual( v.rows, [] );
	assert.ok( v.things.draft >= 5 && v.things.draft < 15, `only the panel\'s own things: ${ v.things.draft }` );
} );

test( 'MUST FAIL: a doubled dimming (two covers where the draft draws one) is a row; an extra element on the clone is one', async () => {
	const v = await panel( { dialogDim: 0.4, extra: '<p style="position:absolute;top:400px;left:40px">Only on the clone</p>' } );
	assert.ok( v.rows.some( ( r ) => 'dimming' === r.type && /64%/.test( r.live ) ), JSON.stringify( v.rows ) );
	assert.ok( has( v, 'extra', 'words', 'Only on the clone' ) );
} );

test( 'at rest every shown thing is compared: a picture the clone\'s header lacks is a row', async () => {
	const rest = ( url ) => readPage( browser, url, 768, [], { visible: { root: 'header' }, settleMs: 100, height: 600 } );
	const [ d, l ] = await Promise.all( [ rest( page( 'rd', { header: `<img alt="mark" src="${ PNG }" style="width:30px;height:30px">` } ) ), rest( page( 'rl' ) ) ] );
	const v = visibleState( { 768: { draft: d, live: l } }, [ 768 ] )[ 768 ];
	assert.ok( has( v, 'missing', 'picture', 'mark' ) );
	assert.ok( ! v.rows.some( ( r ) => r.label.includes( 'words behind' ) ), 'the same words outside the root are no difference' );
	assert.equal( v.loose.draft + v.outside.draft, v.things.draft, 'no ledger pair on a page read with no targets' );
	assert.ok( v.outside.draft > 0 && v.loose.draft > 0 );
} );

const thing = ( extra ) => ( { ledger: [], tag: 'div', cls: '', label: '', fade: 1, box: { x: 0, y: 0, w: 100, h: 20 }, ...extra } );
const fill = ( bg, box ) => thing( { box, paint: { bg, image: '', shadow: '', borders: [ null, null, null, null ], radius: 0 } } );
const view = { w: 800, h: 600 };

test( 'a ground over the same colour is technical; over another colour a visitor sees it', () => {
	const cream = [ 250, 240, 220, 1 ];
	const outer = fill( cream, { x: 0, y: 0, w: 300, h: 300 } );
	const inner = fill( cream, { x: 10, y: 10, w: 100, h: 50 } );
	const r = compareVisible( { things: [ outer, inner ], viewport: view }, { things: [ outer ], viewport: view } ).rows;
	assert.equal( r[ 0 ].technical, RULE_SAME_COLOUR );
	const red = fill( [ 200, 0, 0, 1 ], { x: 10, y: 10, w: 100, h: 50 } );
	assert.equal( compareVisible( { things: [ outer, red ], viewport: view }, { things: [ outer ], viewport: view } ).rows[ 0 ].technical, undefined );
} );

test( 'the focus ring a state leaves on a control is technical; an outline that is no focus ring is noticed', () => {
	const ringed = ( ring ) => thing( { control: true, paint: { bg: null, image: '', shadow: '', borders: [ null, null, null, null ], radius: 0, outline: { w: 3, c: [ 0, 0, 0, 1 ], style: 'solid', ring } } } );
	const rows = ( ring ) => compareVisible( { things: [], viewport: view }, { things: [ ringed( ring ) ], viewport: view } ).rows.filter( ( r ) => 'outline' === r.type );
	assert.equal( rows( true )[ 0 ].technical, RULE_FOCUS_RING );
	assert.equal( rows( false )[ 0 ].technical, undefined );
} );

test( 'the ledger pair number pairs two things the place alone would not', () => {
	const words = ( text, x, ledger ) => thing( { ledger, box: { x, y: 0, w: 40, h: 10 }, words: { text, box: { x, y: 0, w: 40, h: 10 }, style: { color: [ 0, 0, 0, 1 ] } } } );
	const r = compareVisible( { things: [ words( 'Bag', 0, [ '3' ] ) ], viewport: view }, { things: [ words( 'Basket', 20, [ '3' ] ) ], viewport: view } ).rows;
	assert.deepEqual( r.map( ( x ) => [ x.what, x.prop ] ), [ [ 'differs', 'position' ], [ 'differs', 'words' ] ] );
	// A nearer element of another pair does not take the draft's element from its own.
	const two = compareVisible( { things: [ words( 'Bag', 0, [ '3' ] ) ], viewport: view }, { things: [ words( 'Other', 1, [ '9' ] ), words( 'Basket', 20, [ '3' ] ) ], viewport: view } ).rows;
	assert.deepEqual( two.filter( ( x ) => 'extra' === x.what ).map( ( x ) => x.label ), [ 'Other' ] );
} );

const reads = ( names ) => names.map( ( state ) => ( { state, widths: [ 768 ], perWidth: { 768: { draftShown: 17, missed: [] } } } ) );

test( 'MUST FAIL: a state whose shown elements were not compared is a missing cell with the count; one that showed nothing new is missing too; a compared one is read', () => {
	const cells = visibleCells( 's', { reads: reads( [ 'rest', 'cart-open', 'expand-1', 'open' ] ), visible: { rest: { 768: { rows: [], things: { draft: 4, live: 4 }, loose: { draft: 0, live: 0 }, compared: 4 } }, 'cart-open': { 768: { error: 'live: boom', uncompared: 9 } }, 'expand-1': { 768: { rows: [], things: { draft: 0, live: 0 }, loose: {}, compared: 0 } } } }, [ 768 ] );
	assert.deepEqual( cells.map( ( c ) => c.status ), [ 'read', 'missing', 'missing', 'missing' ] );
	assert.match( cells[ 1 ].reason, /^9 shown elements were not compared/ );
	assert.match( cells[ 3 ].reason, /without --visible.*17 paired targets/ );
	const na = visibleCells( 's', { reads: [ { state: 'cart-filled', widths: [ 768 ], perWidth: { 768: { missed: [ 'draft add' ] } } } ] }, [ 768 ] );
	assert.equal( na[ 0 ].status, 'not-applicable' );
} );

test( 'a paint that only follows the words\' colour is technical where the colour has its own row; one with its own colour is noticed', () => {
	const row = ( key, draft, live, extra = {} ) => ( { ref: 'r1', block: 'sgs/button', slot: '', key, widths: [ 768 ], draft, live, state: 'open hover', ...extra } );
	const ledger = { reads: [ { state: 'open' } ], rows: [
		row( 'color', 'rgb(1, 1, 1)', 'rgb(2, 2, 2)' ),
		row( '-webkit-text-stroke-color', 'rgb(1, 1, 1)', 'rgb(2, 2, 2)' ),
		row( 'border-color', 'top rgb(1, 1, 1), bottom rgb(1, 1, 1)', 'top rgb(2, 2, 2), bottom rgb(2, 2, 2)' ),
		row( 'outline-color', 'rgb(9, 9, 9)', 'rgb(2, 2, 2)' ),
		row( 'text-decoration-color', 'rgb(1, 1, 1)', 'rgb(2, 2, 2)', { ref: 'r2' } ),
	] };
	const out = rankLedgerRows( ledger, [], 'header' );
	assert.deepEqual( out.technical.map( ( r ) => [ r.key, r.technical ] ), [ [ '-webkit-text-stroke-color', RULE_FOLLOWS_WORDS ], [ 'border-color', RULE_FOLLOWS_WORDS ] ] );
	assert.deepEqual( out.hover.map( ( r ) => r.key ), [ 'color', 'outline-color', 'text-decoration-color' ] );
} );

test( 'ledger rows are ranked: a ruled one accepted, the focus ring, translate against transform and another layer technical, a hover look noticed', () => {
	const row = ( key, extra = {} ) => ( { ref: 'r1', block: 'sgs/button', slot: '', key, widths: [ 768 ], draft: 'a', live: 'b', box: { x: 0, y: 0, w: 10, h: 10 }, ...extra } );
	const ledger = { reads: [ { state: 'open' } ], visible: { open: { 768: { rows: [] } } }, rows: [
		row( 'transform', { state: 'open active', draft: 'matrix(1, 0, 0, 1, 2, 2)', live: 'matrix(1, 0, 0, 1, 3, 3)' } ),
		row( 'outline-color', { state: 'open focus' } ),
		row( 'transform', { ref: 'r2', draft: 'matrix(1, 0, 0, 1, 0, -2)', live: 'none' } ),
		row( 'translate', { ref: 'r2', draft: 'none', live: '0px -2px' } ),
		row( 'background-color' ),
		row( 'color', { state: 'open hover' } ),
		row( 'color', { ref: 'r3' } ),
	] };
	const d146 = { id: 'D-146', scope: 'header drawer', node: 'sgs/button', state: 'active', property: 'transform', surfaces: [ 'drawer-menu' ], expected: { rule: 'draft-flaw' }, reason: 'press' };
	const out = rankLedgerRows( ledger, [ d146 ], 'drawer-menu' );
	assert.deepEqual( out.accepted.map( ( r ) => r.key ), [ 'transform' ] );
	assert.match( out.accepted[ 0 ].ruling, /D-146 \(draft-flaw\)/ );
	assert.deepEqual( out.technical.map( ( r ) => r.technical ), [ RULE_FOCUS_RING, RULE_TRANSLATE, RULE_TRANSLATE, RULE_ANOTHER_LAYER ] );
	assert.deepEqual( out.hover.map( ( r ) => r.key ), [ 'color' ] );
	assert.deepEqual( out.rest.map( ( r ) => r.ref ), [ 'r3' ] );
	// Negative controls: another surface's ruling accepts nothing, and a painted difference in that place keeps the paint row.
	assert.equal( rankLedgerRows( ledger, [ d146 ], 'header' ).accepted.length, 0 );
	ledger.visible.open[ 768 ].rows = [ { type: 'fill', box: { x: 5, y: 5, w: 10, h: 10 } } ];
	assert.ok( rankLedgerRows( ledger, [], 'drawer-menu' ).rest.some( ( r ) => 'background-color' === r.key ) );
} );

test( 'MUST FAIL: rows as ledger.json holds them (lib/ledger-row.mjs::asRunRow) are ruled by their property, and counted on their property cell', () => {
	const row = asRunRow( { id: 'x', ref: 'r1', block: 'sgs/button', slot: '', key: 'transform', state: 'open active', widths: [ 768 ], draft: 'matrix(1, 0, 0, 1, 2, 2)', live: 'matrix(1, 0, 0, 1, 3, 3)', stage: 'block-render', proof: {} }, { surface: 's', fill: 'f' } );
	const d146 = { id: 'D-146', node: 'sgs/button', state: 'active', property: 'transform', surfaces: [ 's' ], expected: { rule: 'draft-flaw' }, reason: 'press' };
	const out = rankLedgerRows( { reads: [ { state: 'open' } ], rows: [ row ] }, [ d146 ], 's' );
	assert.equal( out.accepted.length, 1 );
	assert.equal( out.accepted[ 0 ].live, 'matrix(1, 0, 0, 1, 3, 3)' );
	const cells = propertyCells( 's', { rows: [ row ], propsList: [ 'transform' ], run: { coverage: { byProperty: { transform: 1 }, covered: 0, pairs: 1, elements: 1 } } } );
	assert.equal( cells.find( ( c ) => 'transform' === c.key ).diffs, 1 );
} );

test( 'the person\'s sections: noticed first with missing ahead of position, one line per difference with its widths, technical under its rule', () => {
	const v = ( w ) => ( { rows: [ { type: 'words', what: 'differs', label: 'a', prop: 'position', draft: `${ w },0`, live: '0,0' }, { type: 'picture', what: 'missing', label: 'logo', draft: '10x10', live: 'nothing' } ] } );
	const rows = visibleRows( 's', { visible: { open: { 375: v( 375 ), 768: v( 768 ) } } } );
	assert.deepEqual( rows.map( ( r ) => [ r.what, r.widths ] ), [ [ 'missing', [ 375, 768 ] ], [ 'differs', [ 375, 768 ] ] ] );
	const md = noticedMarkdown( { noticed: rows, technical: [ { ...rows[ 0 ], technical: RULE_SAME_COLOUR } ] } );
	assert.ok( md.indexOf( 'What a visitor would notice' ) < md.indexOf( 'Technical differences' ) );
	assert.match( md, /- missing picture "logo" .*\[375\/768\]/ );
	assert.ok( md.includes( `### ${ RULE_SAME_COLOUR } (1)` ) );
} );

test( 'MUST FAIL: a state\'s click presses the control a visitor sees, not a hidden one drawn first', async () => {
	const file = path.join( dir, 'two.html' );
	fs.writeFileSync( file, '<button class="t" style="display:none" onclick="window.hit=\'hidden\'">Bag</button><button class="t" onclick="window.hit=\'shown\'">Bag</button>' );
	const [ st ] = declaredStates( [ { name: 'cart-open', steps: [ { click: '.t', expect: true, wait: 10 } ] } ] );
	const p = await browser.newPage();
	await p.goto( pathToFileURL( file ).href );
	await stateAct( { cfg: null, st, side: 'live' } )( p );
	assert.equal( await p.evaluate( () => window.hit ), 'shown' );
	await p.close();
} );

test( 'MUST FAIL: the pointer stays on the control pressed, so a line the opened panel darkens under it is seen; and a press read under an open basket is technical', async () => {
	const file = path.join( dir, 'hover.html' );
	fs.writeFileSync( file, '<style>#p{display:none;position:fixed;top:0;left:0;width:300px;height:60px;border-bottom:1px solid #eee}#p:hover{border-color:#000}</style><button aria-label="Basket" style="position:absolute;top:10px;left:10px" onclick="document.getElementById(\'p\').style.display=\'block\'">Bag</button><div id="p">Panel</div>' );
	const [ st ] = declaredStates( [ { name: 'cart-open', steps: [ { clickName: '^basket', wait: 10 } ] } ] );
	const r = await readPage( browser, pathToFileURL( file ).href, 768, [], { visible: {}, act: stateAct( { cfg: null, st, side: 'draft' } ), settleMs: 50, actSettleMs: 50 } );
	assert.deepEqual( r.__visible.things.find( ( t ) => t.paint?.borders[ 2 ] ).paint.borders[ 2 ].c, [ 0, 0, 0, 1 ] );
	const out = rankLedgerRows( { reads: [ { state: 'rest' } ], rows: [ { ref: 'a', key: 'color', state: 'cart-open active', widths: [ 768 ], draft: 'a', live: 'b' } ] }, [], 'header' );
	assert.equal( out.technical[ 0 ].technical, RULE_COVERED );
} );

const two = async ( a, b, opts = {} ) => {
	const reads = [];
	for ( const [ i, body ] of [ a, b ].entries() ) {
		const file = path.join( dir, `two-${ i }-${ Math.random().toString( 36 ).slice( 2 ) }.html` );
		fs.writeFileSync( file, `<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;font:14px Arial">${ body }` );
		reads.push( await readPage( browser, pathToFileURL( file ).href, 768, [], { visible: {}, settleMs: 50, ...opts } ) );
	}
	return visibleState( { 768: { draft: reads[ 0 ], live: reads[ 1 ] } }, [ 768 ] )[ 768 ];
};
const icon = ( d ) => `<svg width="24" height="24" viewBox="0 0 24 24" style="position:absolute;top:10px;left:10px"><path d="${ d }" stroke="#000" stroke-width="3" fill="none"/></svg>`;

test( 'MUST FAIL: the class, not the panel: anything visible and different is a row wherever it sits: outside the root, in a pseudo element, in a shadow tree, another shape of one size', async () => {
	const outside = await two( '<header style="height:20px">h</header><main><p>body words</p></main>', '<header style="height:20px">h</header><main></main>', { visible: { root: 'header' } } );
	const row = outside.rows.find( ( r ) => 'body words' === r.label );
	assert.equal( row?.outside, true );
	assert.match( noticedMarkdown( { noticed: [ { ...row, widths: [ 768 ], surface: 's', state: 'rest' } ] } ), /Elsewhere on the page, outside the surface read \(1\)/ );
	const pseudo = await two( '<style>p::before{content:"New "}p::after{content:"→"}</style><p>offer</p>', '<p>offer</p>' );
	assert.ok( pseudo.rows.some( ( r ) => 'missing' === r.what && 'words' === r.type && 'New' === r.label ), JSON.stringify( pseudo.rows ) );
	assert.ok( pseudo.rows.some( ( r ) => 'missing' === r.what && 'picture' === r.type ) );
	const shadow = await two( '<div id="h"></div><script>document.getElementById("h").attachShadow({mode:"open"}).innerHTML="<p>in the shadow</p>"</script>', '<div></div>' );
	assert.ok( has( shadow, 'missing', 'words', 'in the shadow' ) );
	const rooted = await two( '<header><div id="h"></div></header><script>document.getElementById("h").attachShadow({mode:"open"}).innerHTML="<p>tile name</p>"</script>', '<header></header>', { visible: { root: 'header' } } );
	assert.equal( rooted.rows.find( ( r ) => 'tile name' === r.label )?.outside, undefined, 'a shadow tree\'s words belong to the surface that holds its host' );
	const shape = await two( icon( 'M4 4L20 20M20 4L4 20' ), icon( 'M4 12H20M12 4V20' ) );
	assert.ok( shape.rows.some( ( r ) => 'drawing' === r.prop ), JSON.stringify( shape.rows ) );
	const img = ( style ) => `<img alt="m" src="${ PNG }" style="width:40px;height:40px;${ style }">`;
	assert.deepEqual( ( await two( img( '' ), img( 'opacity:0.4;filter:grayscale(1)' ) ) ).rows.map( ( r ) => r.prop ).sort(), [ 'effect', 'opacity' ] );
	// Negative control: the same icon draws the same.
	assert.deepEqual( ( await two( icon( 'M4 4L20 20M20 4L4 20' ), icon( 'M4 4L20 20M20 4L4 20' ) ) ).rows, [] );
} );

test( 'MUST FAIL: a shown control no ledger pair holds has no hover, focus or pressed compare, and that is a missing cell; so is a dimming that could not be measured', () => {
	const v = ( extra ) => ( { rest: { 768: { rows: [], things: { draft: 2, live: 2 }, loose: {}, compared: 2, ...extra } } } );
	const of = ( extra ) => visibleCells( 's', { reads: reads( [ 'rest' ] ), visible: v( extra ) }, [ 768 ] ).filter( ( c ) => 'missing' === c.status ).map( ( c ) => c.key );
	assert.deepEqual( of( { unhovered: 3 } ), [ 'rest pointer looks' ] );
	assert.deepEqual( of( { undimmed: 'flat' } ), [ 'rest dimming' ] );
	assert.deepEqual( of( { unhovered: 0 } ), [] );
} );

test( 'a page pushed down by a missing block pairs what follows with itself, not as missing and extra', () => {
	const at = ( y, text ) => thing( { box: { x: 0, y, w: 100, h: 20 }, words: { text, box: { x: 0, y, w: 100, h: 20 }, style: { color: [ 0, 0, 0, 1 ] } } } );
	const ground = ( y ) => fill( [ 200, 0, 0, 1 ], { x: 0, y, w: 200, h: 100 } );
	const r = compareVisible( { things: [ at( 600, 'below' ), ground( 620 ) ], viewport: view }, { things: [ at( 300, 'below' ), ground( 320 ) ], viewport: view } ).rows;
	assert.deepEqual( r.map( ( x ) => x.what ), [ 'differs', 'differs' ], JSON.stringify( r ) );
} );

test( 'words split across spans are read once, on their holder', async () => {
	const file = path.join( dir, 'split.html' );
	fs.writeFileSync( file, '<body><p>(<span>0</span>)</p></body>' );
	const r = await readPage( browser, pathToFileURL( file ).href, 768, [], { visible: {}, settleMs: 50 } );
	assert.deepEqual( r.__visible.things.filter( ( t ) => t.words ).map( ( t ) => t.words.text ), [ '(0)' ] );
} );
