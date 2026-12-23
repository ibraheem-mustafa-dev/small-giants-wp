// The unsaved drawing's pure parts (lib/drawing.mjs) and the trial's handling of a setting a drawing shows to change nothing
// (lib/trial.mjs::applyVerdicts). Mutation list: tests/drawing.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'zlib';
import { drawingHeaders, carryDrawing, postOf, drawable, treeWrites, drawnLines, noiseOf, linesDiffer, stylePatch, failingTogether } from '../lib/drawing.mjs';
import { restyleInPage, restyleUndoInPage } from '../lib/trial-page.mjs';
import { applyVerdicts, agreedVerdict } from '../lib/trial.mjs';
import { refOf } from '../lib/tree.mjs';

test( 'a drawing\'s headers carry the writes, in order, however long', () => {
	const writes = Array.from( { length: 900 }, ( _, i ) => ( { post: 1, ref: `cr-ref-x-${ i }`, attr: 'gap', value: Math.random().toString( 36 ) } ) );
	const headers = drawingHeaders( writes );
	const names = Object.keys( headers );
	assert.ok( names.length > 1, 'split over several headers' );
	assert.deepEqual( names, names.map( ( _, i ) => `x-sgs-drawing-${ i + 1 }` ) );
	assert.ok( Object.values( headers ).every( ( v ) => v.length <= 6000 ) );
	assert.deepEqual( JSON.parse( gunzipSync( Buffer.from( names.map( ( n ) => headers[ n ] ).join( '' ), 'base64' ) ) ).writes, writes );
} );

test( 'a surface\'s post: an id, a template part or a template by slug', () => {
	assert.equal( postOf( { postId: '90' } ), 90 );
	assert.deepEqual( postOf( { templatePart: 'header' } ), { type: 'wp_template_part', slug: 'header' } );
	assert.deepEqual( postOf( { template: 'single-product' } ), { type: 'wp_template', slug: 'single-product' } );
} );

test( 'only a block its own render.php prints is drawn', () => {
	const has = ( slug ) => slug.endsWith( 'text' );
	assert.equal( drawable( 'sgs/text', has ), true );
	assert.equal( drawable( 'sgs/saved-only', has ), false );
	assert.equal( drawable( 'core/text', has ), false );
} );

test( 'the writes between two trees: changed, added and removed attributes of every ref, at any depth', () => {
	const tree = ( attrs, inner ) => [ { name: 'sgs/container', attributes: { className: 'cr-ref-a', ...attrs }, innerBlocks: [ { name: 'sgs/text', attributes: { className: 'cr-ref-b', ...inner } } ] } ];
	const writes = treeWrites( tree( { gap: '4px', same: 1 }, { margin: { desktop: '1px' } } ), tree( { same: 1, padding: '2px' }, { margin: { desktop: '2px' } } ), 9, refOf );
	assert.deepEqual( writes, [
		{ post: 9, ref: 'cr-ref-a', attr: 'gap', value: null },
		{ post: 9, ref: 'cr-ref-a', attr: 'padding', value: '2px' },
		{ post: 9, ref: 'cr-ref-b', attr: 'margin', value: { desktop: '2px' } },
	] );
} );

const page = ( uid, extra = '', nonce = '0123456789' ) => `<style>.sgs-cst-${ uid }{color:red}</style><div class="sgs-cst-${ uid }" data-x='{"nonce":"${ nonce }"}'>a</div>${ extra }`;

test( 'two requests of one page compare equal: nonces, uid hashes and the CSS file\'s name are not differences', () => {
	const a = drawnLines( page( 'aaaa1111', '<link href="/sgs-css/page-1.css">', '0123456789' ) );
	const b = drawnLines( page( 'bbbb2222', '<link href="/sgs-css/page-2.css">', 'abcdefabcd' ) );
	assert.deepEqual( linesDiffer( a, b ), [] );
} );

test( 'MUST FAIL TO MISS: a changed rule and a changed class are differences, and a new uid of one kind renames no other', () => {
	const base = drawnLines( page( 'aaaa1111' ) );
	assert.ok( linesDiffer( base, drawnLines( page( 'aaaa1111' ).replace( 'red', 'blue' ) ) ).length > 0 );
	const added = drawnLines( `<style>.sgs-hover-cccc3333:hover{color:blue}</style>${ page( 'aaaa1111' ) }` );
	const differ = linesDiffer( base, added );
	assert.ok( differ.some( ( l ) => l.includes( 'sgs-hover-U1' ) ) );
	assert.ok( differ.every( ( l ) => ! l.includes( 'sgs-cst' ) ), 'the other kind keeps its number' );
} );

test( 'a line that differs between two requests of one page is noise; another difference is not', () => {
	const at = ( time, colour ) => drawnLines( `<p>rendered ${ time }</p><p>${ colour }</p>` );
	const noise = noiseOf( at( 1111, 'red' ), at( 2222, 'red' ) );
	assert.deepEqual( linesDiffer( at( 1111, 'red' ), at( 3333, 'red' ), noise ), [] );
	assert.ok( linesDiffer( at( 1111, 'red' ), at( 3333, 'blue' ), noise ).length > 0 );
} );

test( 'settings that each pass alone and fail together are found by halving', async () => {
	const set = [ 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h' ];
	for ( const pair of [ [ 'b', 'g' ], [ 'a', 'b' ], [ 'g', 'h' ], [ 'd', 'e' ] ] ) {
		let asked = 0;
		const found = await failingTogether( set, async ( l ) => ( asked++, pair.every( ( x ) => l.includes( x ) ) ) );
		assert.deepEqual( [ ...found ].sort(), pair );
		assert.ok( asked <= 14, `${ asked } draws` );
	}
} );

test( 'a setting a drawing shows to change nothing is not saved', () => {
	const tree = [ { name: 'sgs/post-grid', attributes: { className: 'cr-ref-a', gap: '8px' } } ];
	const start = [ { name: 'sgs/post-grid', attributes: { className: 'cr-ref-a' } } ];
	const writes = [ { group: 'g', ref: 'cr-ref-a', block: 'sgs/post-grid', attr: 'gap' } ];
	const blocked = new Map();
	const out = applyVerdicts( { tree, start, writes, gaps: {}, blocked, results: [ { ref: 'cr-ref-a', attr: 'gap', verdict: 'no-change' } ] } );
	assert.equal( tree[ 0 ].attributes.gap, undefined );
	assert.deepEqual( out.writes, [] );
	assert.equal( blocked.get( 'g' ).gap, 'no-effect' );
} );

const drawnAs = ( uid, css, extra = '' ) => `<style id="s">.sgs-cst-${ uid }{${ css }}</style><div class="sgs-cst-${ uid }">a</div>${ extra }`;

test( 'a drawing that differs only in CSS is a swap of its style texts, under the uids the open page carries', () => {
	assert.deepEqual( stylePatch( drawnAs( 'aaaa1111', 'margin:0' ), drawnAs( 'bbbb2222', 'margin:4px' ) ), [ { from: '.sgs-cst-aaaa1111{margin:0}', to: '.sgs-cst-aaaa1111{margin:4px}' } ] );
	assert.deepEqual( stylePatch( drawnAs( 'aaaa1111', 'margin:0' ), drawnAs( 'aaaa1111', 'margin:0' ) ), [] );
} );

test( 'MUST FAIL TO SWAP: a change of markup, a new class or a uid the open page has not is loaded as a page', () => {
	const base = drawnAs( 'aaaa1111', 'margin:0' );
	assert.equal( stylePatch( base, drawnAs( 'aaaa1111', 'margin:0', '<p>new words</p>' ) ), null );
	assert.equal( stylePatch( base, base.replace( 'class="sgs-cst-aaaa1111"', 'class="sgs-cst-aaaa1111 has-shadow"' ) ), null );
	assert.equal( stylePatch( base, base.replace( '{margin:0}', '{margin:0}.sgs-hover-cccc3333:hover{color:red}' ) ), null );
} );

test( 'the swap puts every style text back, and swaps nothing when the page holds no such text', () => {
	const styles = [ { textContent: 'a{x:1}' }, { textContent: 'b{y:1}' } ];
	globalThis.window = {};
	globalThis.document = { querySelectorAll: () => styles };
	try {
		assert.equal( restyleInPage( [ { from: 'b{y:1}', to: 'b{y:2}' }, { from: 'c{}', to: 'c{z:1}' } ] ), false );
		assert.deepEqual( styles.map( ( s ) => s.textContent ), [ 'a{x:1}', 'b{y:1}' ] );
		assert.equal( restyleInPage( [ { from: 'b{y:1}', to: 'b{y:2}' } ] ), true );
		assert.deepEqual( styles.map( ( s ) => s.textContent ), [ 'a{x:1}', 'b{y:2}' ] );
		restyleUndoInPage();
		assert.deepEqual( styles.map( ( s ) => s.textContent ), [ 'a{x:1}', 'b{y:1}' ] );
	} finally {
		delete globalThis.window;
		delete globalThis.document;
	}
} );

test( 'a drawing\'s headers go with the documents of the site it is drawn on and with nothing else', async () => {
	let matches, handle;
	await carryDrawing( { route: ( m, h ) => ( [ matches, handle ] = [ m, h ] ) }, 'http://localhost:1/?cb={cb}', { 'x-sgs-drawing-1': 'abc' } );
	assert.equal( matches( new URL( 'http://localhost:1/shop/' ) ), true );
	assert.equal( matches( new URL( 'https://fonts.googleapis.com/css2' ) ), false );
	const sent = ( type ) => {
		let given;
		handle( { request: () => ( { resourceType: () => type, headers: () => ( { accept: '*/*' } ) } ), fallback: ( o ) => ( given = o ) } );
		return given.headers;
	};
	assert.deepEqual( sent( 'document' ), { accept: '*/*', 'x-sgs-drawing-1': 'abc' } );
	assert.equal( sent( 'font' ), undefined );
} );

test( 'MUST FAIL: a reject counts only when a second load shows the same pair further out, or the sum worse twice', () => {
	const look = ( delta, ...worse ) => ( { verdict: worse.length || delta > 3 ? 'reject' : 'no-box-change', delta, sumTol: 3, worse: worse.map( ( pair ) => ( { width: 375, pair, by: 2 } ) ) } );
	assert.equal( agreedVerdict( look( 0, 'a' ), look( 0, 'b' ) ).verdict, 'no-box-change' );
	assert.equal( agreedVerdict( look( -9, 'a' ), look( -9, 'b' ) ).verdict, 'keep' );
	assert.equal( agreedVerdict( look( 0, 'a' ), look( 0, 'a', 'b' ) ).verdict, 'reject' );
	assert.equal( agreedVerdict( look( 8 ), look( 8 ) ).verdict, 'reject' );
	assert.equal( agreedVerdict( look( 0, 'a' ), look( 8 ) ).verdict, 'no-box-change' );
} );

test( 'MUST FAIL: an item id the editor makes anew at each save is not a difference, and still ties an item to its rule', () => {
	const page = ( id, rule = id ) => `<style>[data-logo-key="${ rule }"]{width:1px}</style><div data-logo-key="${ id }"></div>`;
	const [ a, b, c ] = [ '7b78bd4d-e3ad-4820-88b5-960a80837eb5', 'abcdefab-cdef-abcd-efab-cdefabcdefab', '11111111-2222-3333-4444-555555555555' ];
	assert.deepEqual( drawnLines( page( a ) ), drawnLines( page( b ) ) );
	assert.notDeepEqual( drawnLines( page( a ) ), drawnLines( page( b, c ) ) );
} );
