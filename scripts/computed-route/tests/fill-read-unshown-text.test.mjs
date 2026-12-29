// A text size nothing drawn in an element shows. Fill's reader records which of `font-size` and `line-height` no word and no line of
// inline content inside the element has (lib/fill-read-collect.mjs::collectMany `unshownText`), and the residual Custom CSS pass
// (lib/fill-residual-css.mjs) writes no rule from such a value. Real case: a question row that is a plain <button>, whose browser
// default 13.333px was written on the clone's row and shrank the category line above the question, sized in em, from 12px to 10px.
// Served local draft, no site. Mutation list: tests/fill-read-unshown-text.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { world, row, runResidual, css } from './fixtures/fix-pipeline-world.mjs';

const OWN = 'font-size:12px;line-height:18px';
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>main > *{font-size:15px;line-height:21px}.pseudo::after{content:"+"}</style></head><body><main>
<button class="row" style="display:flex;font-size:revert;line-height:revert"><span style="display:flex;flex-direction:column"><span style="${ OWN }">Orders</span><span style="font-size:19px">When?</span></span></button>
<div class="words">Words <b style="${ OWN }">more</b></div>
<div class="inner" style="display:flex"><span style="${ OWN }">A</span><span>B</span></div>
<div class="strut"><span style="${ OWN }">A</span></div>
<div class="blocks"><p style="${ OWN }">A</p></div>
<div class="picture" style="display:flex"><img alt="" src="data:,"></div>
<div class="field" style="display:flex"><input style="font-size:15px;line-height:21px"></div>
<div class="empty" style="display:flex"><span></span></div>
<div class="pseudo" style="display:flex"><span style="${ OWN }">A</span></div>
<div class="line" style="display:flex"><span style="font-size:12px">A</span></div>
<div class="titled"><h2 style="font:italic 22px Georgia;text-transform:uppercase">Who is it for?</h2><p>For me</p></div>
<div class="shared"><p>For me</p></div>
<div class="glyph"><svg width="8" height="8"></svg><span>A</span></div>
</main></body></html>`;
const SELS = [ 'row', 'words', 'inner', 'strut', 'blocks', 'picture', 'field', 'empty', 'pseudo', 'line', 'titled', 'shared', 'glyph' ].map( ( c ) => `.${ c }` );
let served;
let unshown;
let borrowed;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-unshown-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	const nodes = skeletonNodes( [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: SELS.map( ( s ) => ( { name: 'sgs/text', draftRef: s, attributes: {} } ) ) } ] );
	const read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
	unshown = Object.fromEntries( nodes.filter( ( n ) => SELS.includes( n.node.draftRef ) ).map( ( n ) => [ n.node.draftRef, read.widths[ 1440 ][ `${ n.index }:` ].unshownText ?? [] ] ) );
	borrowed = Object.fromEntries( nodes.filter( ( n ) => SELS.includes( n.node.draftRef ) ).map( ( n ) => [ n.node.draftRef, read.widths[ 1440 ][ `${ n.index }:` ].notOwnText ?? [] ] ) );
} );
after( () => served?.close() );

const BOTH = [ 'font-size', 'line-height' ];
test( 'MUST FAIL: a row whose every word states its own size shows neither of its own, nor does a box of blocks or of a picture', () => {
	assert.deepEqual( [ unshown[ '.row' ], unshown[ '.blocks' ], unshown[ '.picture' ] ], [ BOTH, BOTH, BOTH ] );
} );

test( 'MUST FAIL: a line height the words inherit is shown though their size is their own', () => {
	assert.deepEqual( unshown[ '.line' ], [ 'font-size' ] );
} );

test( 'controls: its own words, a part inheriting it, a line of inline content, a control, an empty element and a pseudo-element show it', () => {
	assert.deepEqual( [ '.words', '.inner', '.strut', '.field', '.empty', '.pseudo' ].filter( ( s ) => unshown[ s ].length ), [] );
} );

// Any part and property the residual pass writes will do: the close button of a nav drawer, whose fixture record is checked in.
const SLOT = '.sgs-nav-drawer__chrome > .sgs-nav-drawer__close';
const run = ( { widths = null, props = [ 'line-height' ], state = null } = {} ) => {
	const w = world( { block: 'sgs/nav-drawer', slots: [ SLOT ] } );
	for ( const [ at, read ] of Object.entries( w.reads.widths ) ) {
		if ( ! widths || widths.includes( Number( at ) ) ) {
			read[ `0:${ SLOT }` ] = { ...read[ `0:${ SLOT }` ], unshownText: props };
		}
	}
	const out = runResidual( w, [ row( w, SLOT, 'line-height', '15px', state ) ], { client: 'indus-foods' } );
	return { css: css( w ) ?? '', out };
};

test( 'MUST FAIL: a size nothing shows is never written as Custom CSS, and its row is settled with the reason', () => {
	const { css: text, out } = run();
	assert.doesNotMatch( text, /line-height/ );
	assert.ok( out.answered.some( ( r ) => /no word or line drawn/.test( r.settledDetail ) ) );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'controls: a size shown at one width, or an element whose other size is the unshown one, is written', () => {
	assert.match( run( { widths: [ 1440 ] } ).css, /line-height/ );
	assert.match( run( { props: [ 'font-size' ] } ).css, /line-height/ );
} );

test( 'MUST FAIL: colour, weight and spacing are not an element\'s own where it holds no words of its own', () => {
	const all = [ 'color', 'font-weight', 'letter-spacing' ];
	assert.deepEqual( borrowed[ '.inner' ], [ ...all, 'font-size' ], 'a box of spans, the first of them in a size of its own' );
	assert.deepEqual( borrowed[ '.titled' ], [ ...all, 'font-family', 'font-size', 'font-style', 'text-transform' ], 'a box whose title has its own look' );
	assert.deepEqual( borrowed[ '.shared' ], all, 'a box whose words take its size' );
	assert.deepEqual( borrowed[ '.glyph' ], [ 'font-weight', 'letter-spacing' ], 'a drawing that is a direct child takes its colour' );
	assert.deepEqual( [ borrowed[ '.words' ], borrowed[ '.pseudo' ] ], [ [], [] ], 'own words; content the element itself generates' );
} );
