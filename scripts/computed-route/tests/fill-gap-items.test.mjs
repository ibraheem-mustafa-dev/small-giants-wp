// A gap separates the items of the box that holds it, never the blocks inside one item (lib/fill-gap-items.mjs). A split hero's grid
// lays out a text column and a picture, while the hero's child blocks are the lines of the column: judging the grid's 72/44/36px gap
// from the 20px between those lines gave it to the children, so no gap was written on tablet and phone (Indus inner-page heroes); a
// form's 18px grid gap was measured between the inputs, across the labels above them (46.92px, the Indus careers and catalogue forms).
// A page is really read (lib/fill-read-collect.mjs::collectMany records the item each child stands in, `layoutItemOf`) and the real
// resolver writes the tree, from a synthetic calibration. Mutation list: tests/fill-gap-items.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { carriedSpaces, drawnReach, gapItems } from '../lib/fill-gap-items.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body, h1, p { margin: 0 } h1, p { font: 16px/20px sans-serif }
.split { display: grid; grid-template-columns: 1fr 1fr; gap: 72px }
@media (max-width: 1023.98px) { .split { grid-template-columns: minmax(0,1fr); gap: 44px } }
@media (max-width: 767.98px) { .split { gap: 36px } }
.col { display: flex; flex-direction: column; gap: 20px } .pic { height: 100px }
.fields { display: grid; gap: 18px } .fields label { display: block } .fields span { display: block; height: 29px } .fields input { display: block; height: 40px; width: 200px; box-sizing: border-box; margin: 0 }
.bar { display: grid; gap: 0 } .pad { padding-bottom: 15px }
.plain { display: grid; gap: 24px }
</style></head><body>
<div class="split" id="hero"><div class="col"><h1>Heading</h1><p id="lead">Lead</p></div><div class="pic" id="pic">Picture</div></div>
<div class="fields"><label><span>Name</span><input id="f1"></label><label><span>Email</span><input id="f2"></label><label><span>Phone</span><input id="f3"></label></div>
<div class="bar"><div><div class="pad"><p id="b1">One</p></div></div><div><p id="b2">Two</p></div><div><p id="b3">Three</p></div></div>
<div class="plain"><p id="p1">One</p><p id="p2">Two</p></div>
</body></html>`;

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const COLUMN = '.sgs-hero__content';
const setting = ( property, slot = '' ) => ( { slot, slots: [ slot ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const paint = ( display ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display, 'row-gap': 'normal', 'column-gap': 'normal', 'margin-top': '0px', 'margin-bottom': '0px' } ] ) );
const parentCal = ( block, extra ) => ( { block, elements: { '': paint( 'grid' ), ...( extra ? { [ COLUMN ]: paint( 'flex' ) } : {} ) }, settings: { gap: setting( 'gap' ), ...( extra ? { contentGap: setting( 'row-gap', COLUMN ) } : {} ) }, discovered: {} } );
const childCal = ( block ) => ( { block, elements: { '': paint( 'block' ) }, settings: { margin: setting( 'margin' ) }, discovered: {} } );

let served;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-gap-items-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
} );
after( () => served?.close() );

// The parent's and the children's attributes Fill writes for `parent` holding the elements `kids`. column: the parent's own text column part.
async function fill( parent, kids, { block = 'sgs/container', column = null } = {} ) {
	const skeleton = [ { name: block, draftRef: parent, attributes: {}, ...( column ? { draftSlots: { [ COLUMN ]: column } } : {} ), innerBlocks: kids.map( ( k ) => ( { name: 'sgs/text', draftRef: k, attributes: {}, innerBlocks: [] } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gi' );
	const out = fillTree( { tree, nodes, reads: { ...read, sweep: {} }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( b === block ? parentCal( block, !! column ) : childCal( b ) ), ledger: [], ledgerStates: [], origin: read.origin } );
	return { read, out, parent: tree[ 0 ].attributes, kids: tree[ 0 ].innerBlocks.map( ( k ) => k.attributes ) };
}
// The bottom margin a child carries on any device, null where none is written.
const bottom = ( a ) => Object.values( a.margin ?? {} ).map( ( m ) => m?.bottom ).find( ( v ) => v && '0px' !== v ) ?? null;

test( 'MUST FAIL: two lines in one column do not own the columns\' gap: 72, 44 and 36px are all written (Indus banners)', async () => {
	const r = await fill( '.split', [ 'h1', '#lead' ] );
	assert.deepEqual( r.parent.gap, { desktop: '72px', tablet: '44px', mobile: '36px' } );
	assert.equal( bottom( r.kids[ 0 ] ), '20px', 'the space between the lines is the first line\'s own' );
	assert.equal( bottom( r.kids[ 1 ] ), null );
} );

test( 'MUST FAIL: with the picture a child too, the stacked phone and tablet layout counts the 44 and 36px once, in the gap', async () => {
	const r = await fill( '.split', [ 'h1', '#lead', '#pic' ] );
	assert.deepEqual( r.parent.gap, { desktop: '72px', tablet: '44px', mobile: '36px' } );
	assert.equal( bottom( r.kids[ 1 ] ), null, `the last line carries no space to the picture: ${ JSON.stringify( r.kids[ 1 ].margin ) }` );
} );

test( 'MUST FAIL: a column whose own gap setting paints the space between its lines writes it once, there', async () => {
	const r = await fill( '.split', [ 'h1', '#lead' ], { block: 'sgs/hero', column: '.col' } );
	assert.deepEqual( r.parent.gap, { desktop: '72px', tablet: '44px', mobile: '36px' } );
	assert.equal( Object.values( r.parent.contentGap ?? {} )[ 0 ], '20px' );
	assert.equal( bottom( r.kids[ 0 ] ), null, `the line carries nothing on top: ${ JSON.stringify( r.kids[ 0 ].margin ) }` );
} );

test( 'MUST FAIL: a field\'s gap is measured between the fields, not between the inputs across the next label (Indus forms)', async () => {
	const r = await fill( '.fields', [ '#f1', '#f2', '#f3' ] );
	assert.equal( Object.values( r.parent.gap ?? {} )[ 0 ], '18px', JSON.stringify( r.parent.gap ) );
	assert.deepEqual( r.kids.map( bottom ), [ null, null, null ] );
} );

test( 'control: the padding of a wrapper that holds one child alone is a space between items, which the child carries', async () => {
	const r = await fill( '.bar', [ '#b1', '#b2', '#b3' ] );
	assert.deepEqual( r.kids.map( bottom ), [ '15px', null, null ] );
} );

test( 'control: children that are the items themselves are judged as before: the parent takes the 24px', async () => {
	const r = await fill( '.plain', [ '#p1', '#p2' ] );
	assert.equal( Object.values( r.parent.gap )[ 0 ], '24px' );
	assert.deepEqual( r.kids.map( bottom ), [ null, null ] );
	assert.deepEqual( Object.values( r.read.widths[ 1440 ][ '0:' ].layoutItemOf ).map( ( s ) => s.self ), [ true, true ] );
} );

test( 'control: a read that names no items (an older one) decides from the children\'s own boxes', () => {
	const rects = [ { x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 30, w: 10, h: 10 } ];
	const own = [ { top: 0, bottom: 0 }, { top: 0, bottom: 0 } ];
	const items = gapItems( [ 1, 2 ], rects, {} );
	assert.deepEqual( [ items.shared, items.boxes ], [ false, rects ] );
	assert.deepEqual( carriedSpaces( { ...items, rects, own }, false ), [ { at: 0, bottom: 20 } ] );
} );

test( 'MUST FAIL: a child reaches as far as the parts its block draws, and its own margin on that side is inside the box', () => {
	const rects = [ { x: 0, y: 0, w: 1440, h: 100 }, { x: 0, y: 367, w: 1440, h: 500 } ];
	const own = [ { top: 0, bottom: 48 }, { top: 30, bottom: 8 } ];
	const out = drawnReach( rects, own, [ [], [ { x: 0, y: 196, w: 1440, h: 800 } ] ] );
	assert.deepEqual( out.rects[ 1 ], { x: 0, y: 196, w: 1440, h: 800 } );
	assert.deepEqual( out.own, [ { top: 0, bottom: 48 }, { top: 0, bottom: 0 } ] );
} );

test( 'a part that overlaps a neighbour\'s box belongs to more than this child and leaves its box as it was', () => {
	const rects = [ { x: 0, y: 0, w: 1440, h: 100 }, { x: 0, y: 148, w: 1440, h: 500 } ];
	const own = [ null, { top: 30, bottom: 8 } ];
	const out = drawnReach( rects, own, [ [], [ { x: 0, y: 60, w: 1440, h: 700 } ] ] );
	assert.deepEqual( out, { rects, own } );
} );
