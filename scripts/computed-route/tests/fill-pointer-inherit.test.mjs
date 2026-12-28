// The draft's pointer shape is read on boxes and parts, and an inherited style is written on a box where every element inside
// it shows the box's value (lib/fill-read-collect.mjs `sameInside`, lib/fill-residual-css.mjs's leak guard). Real cases: a
// fact tile whose words show an arrow and no text bar, a review row the draft drags (an open hand).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 } .tile, .linked { cursor: default; padding: 20px } .row { cursor: grab; display: flex } .track { cursor: grab } .consent { cursor: pointer }
</style></head><body>
<div class="tile"><p>One</p><p><span>Two</span></p></div>
<div class="linked"><p>One</p><a href="#x">Read more</a></div>
<div class="row"><div class="card"><p>Card</p></div></div>
<div class="deck"><div class="track"><div class="card slide"><p>Slide</p></div></div><a href="#n">Next</a></div>
<label class="consent"><input type="checkbox"><span>I agree</span></label>
</body></html>`;

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-pointer-inherit-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	const tree = [ '.tile', '.linked' ].map( ( draftRef ) => ( { name: 'sgs/container', draftRef, attributes: {} } ) ).concat( { name: 'sgs/container', draftRef: '.row', attributes: {}, innerBlocks: [ { name: 'sgs/container', draftRef: '.card', attributes: {} } ] }, { name: 'sgs/container', draftRef: '.deck', draftSlots: { '.track': '.track', '.arrow': 'a' }, attributes: {}, innerBlocks: [ { name: 'sgs/container', draftRef: '.slide', attributes: {} } ] }, { name: 'sgs/container', draftRef: '.consent', attributes: {} } );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( tree ), headless: true, sweep: false } );
} );
after( () => served?.close() );

const at = ( id ) => read.widths[ 1440 ][ id ];

test( 'a shape a read box shows on everything inside is read once, on that box', () => {
	assert.equal( at( '2:' ).styles.cursor, 'grab' );
	assert.equal( at( '3:' ).styles.cursor, undefined );
} );

test( 'MUST FAIL: an inner block states its own shape where the outer block has a part showing another one', () => {
	const slide = Object.keys( read.widths[ 1440 ] ).find( ( id ) => id > '4:' && id.endsWith( ':' ) );
	assert.equal( at( slide ).styles.cursor, 'grab' );
} );

test( 'MUST FAIL: the pointer shape is read, and a box says which inherited styles every element inside shows', () => {
	assert.equal( at( '0:' ).styles.cursor, 'default' );
	assert.equal( at( '2:' ).styles.cursor, 'grab' );
	assert.ok( at( '0:' ).sameInside.includes( 'cursor' ) );
	assert.ok( at( '2:' ).sameInside.includes( 'cursor' ) );
	assert.ok( ! at( '1:' ).sameInside.includes( 'cursor' ), 'a link inside keeps its hand' );
} );

test( 'MUST FAIL: a tick box keeping the browser arrow does not take the hand off the words beside it', () => {
	const consent = Object.values( read.widths[ 1440 ] ).find( ( x ) => 'pointer' === x.styles?.cursor && x.sameInside );
	assert.ok( consent.sameInside.includes( 'cursor' ) );
} );

const ext = [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: 'sgs/card', attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/card', title: 'Card', category: 'sgs', type: 'dynamic' } ], block_attributes: ext } ) );
const W = [ 375, 768, 1440 ];
const cal = { settings: {}, elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', cursor: 'auto' } ] ) ) } };

// A card with one card inside it: `kid` is the inner block's read pointer (undefined: not read), `inside` the box's list.
function run( { prop = 'cursor', value = 'default', kid, inside, paint = cal } ) {
	const flat = [ { name: 'sgs/card', attributes: {}, ref: 'n0' }, { name: 'sgs/card', attributes: {}, ref: 'n1' } ];
	const nodes = [
		{ index: 0, name: 'sgs/card', parent: null, node: flat[ 0 ], children: [ 1 ], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' } ] },
		{ index: 1, name: 'sgs/card', parent: 0, node: flat[ 1 ], children: [], targets: [ { id: '1:', index: 1, slot: '', finder: 'k' } ] },
	];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, {
		'0:': { rect: { x: 0, y: 0, w: 300, h: 80 }, styles: { [ prop ]: value, display: 'block' }, layoutDisplay: 'block', ...( inside ? { sameInside: inside } : {} ) },
		'1:': { rect: { x: 0, y: 0, w: 300, h: 40 }, styles: undefined === kid ? {} : { [ prop ]: kid } },
	} ] ) );
	const reason = `no-setting: sgs/card has no setting for ${ prop }; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ prop } on this element | 5 judges: nothing written`;
	const r = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: [ { node: 'n0', block: 'sgs/card', slot: '', state: null, property: prop, value, reason } ], calFor: () => paint, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'help', date: '2026-12-28' } );
	return { css: String( flat[ 0 ].attributes.sgsCustomCss ?? '' ), refused: r.refused.map( ( x ) => x.reason ) };
}

test( 'MUST FAIL: an inner block whose own read lacks the value does not stop a style every inner element shows', () => {
	assert.equal( run( { inside: [ 'cursor' ] } ).css, '& { cursor: default; }' );
	assert.equal( run( { prop: 'line-height', value: '24px', inside: [ 'line-height' ] } ).css, '& { line-height: 24px; }' );
} );

test( 'negative control: an inner element showing another pointer keeps the shape off the box, whatever the inner blocks read', () => {
	const r = run( { kid: 'default', inside: [] } );
	assert.equal( r.css, '' );
	assert.match( r.refused[ 0 ], /inherited and would pass to the blocks inside/ );
} );

test( 'MUST FAIL: the arrow nothing asked for is not written where no paint was measured, and is where the block paints a hand', () => {
	const painted = ( cursor ) => ( { settings: {}, elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', ...( cursor ? { cursor } : {} ) } ] ) ) } } );
	assert.equal( run( { value: 'auto', inside: [ 'cursor' ], paint: painted() } ).css, '' );
	assert.equal( run( { value: 'auto', inside: [ 'cursor' ], paint: painted( 'pointer' ) } ).css, '& { cursor: auto; }' );
} );
