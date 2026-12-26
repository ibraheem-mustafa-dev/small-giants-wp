// A short inline piece alone on its line is read with the height of its whole line (lib/fill-inline-line.mjs, FR-48-8), so the
// space around it is measured from the line. Real case: a 13px heading label written as a span inside a block with a 29.45px
// line was built 5px high, because only its own glyph box was read.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { foldInlineLine } from '../lib/fill-inline-line.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0; font: 17px/29.45px sans-serif }
span { font-size: 13px }
h2, p { margin: 0 }
.flex { display: flex }
.own { line-height: 40px; font: 13px/40px sans-serif }
.boxed { background: #fd0 }
.hidden { display: none }
</style></head><body>
<div><span class="eyebrow" style="margin: 0 0 4px">Our heritage</span></div>
<h2>Heading</h2>
<p style="font: 14px/1.7 sans-serif"><span class="number" style="font-size:15px">01</span></p>
<div>A title<br><span class="under">after a break</span></div>
<div><span class="nexthidden">beside a hidden one</span><em class="hidden">x</em></div>
<div><span class="shared">one of two</span> <span>the other</span></div>
<div><span class="texted">followed</span> by text</div>
<div><span class="boxed">on a fill</span></div>
<div class="flex"><span class="flexed">a flex item</span></div>
<div class="own"><span class="same">same line height as the parent</span></div>
</body></html>`;

const NAMES = [ 'eyebrow', 'number', 'under', 'nexthidden', 'shared', 'texted', 'boxed', 'flexed', 'same' ];
const TREE = NAMES.map( ( n ) => ( { name: 'sgs/label', draftRef: `.${ n }`, attributes: {} } ) );

let served;
let reads;
let folded;
let before1440;
const nodes = skeletonNodes( TREE );
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-inline-line-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	reads = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
	before1440 = JSON.parse( JSON.stringify( reads.widths[ 1440 ] ) );
	folded = foldInlineLine( { reads, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', date: '2000-01-01' } );
} );
after( () => served?.close() );

const at = ( name ) => reads.widths[ 1440 ][ `${ NAMES.indexOf( name ) }:` ];
const was = ( name ) => before1440[ `${ NAMES.indexOf( name ) }:` ];

test( 'MUST FAIL: a label alone on its line is read with its line\'s height, so the next element follows with no carried space', () => {
	const s = at( 'eyebrow' );
	assert.equal( s.styles[ 'margin-bottom' ], '0px' );
	assert.equal( s.layoutRect.y, 0 );
	// The parent's one line: its 29.45px line height, pushed a little further by the smaller text's baseline.
	assert.ok( s.layoutRect.h >= 29.45 && s.layoutRect.h < 31, `line ${ s.layoutRect.h }` );
	assert.equal( s.styles[ 'line-height' ], `${ s.layoutRect.h }px` );
	assert.ok( was( 'eyebrow' ).layoutRect.h < 20, 'the glyph box as read' );
} );

test( 'a number alone in a paragraph, words after a line break and words beside a hidden element stand alone too', () => {
	const near = ( name, lh ) => assert.ok( Math.abs( parseFloat( at( name ).styles[ 'line-height' ] ) - lh ) < 1.5, `${ name } ${ at( name ).styles[ 'line-height' ] }` );
	near( 'number', 25.5 );
	near( 'under', 29.45 );
	near( 'nexthidden', 29.45 );
} );

test( 'negative control: a piece sharing its line, painting a box, laid out as a flex item or standing at its parent\'s own line height is left as read', () => {
	for ( const name of [ 'shared', 'texted', 'boxed', 'flexed', 'same' ] ) {
		assert.deepEqual( at( name ).layoutRect, was( name ).layoutRect, name );
		assert.equal( at( name ).styles[ 'line-height' ], was( name ).styles[ 'line-height' ], name );
	}
} );

test( 'the values that differ from the draft\'s own element are named in the divergence ledger once', () => {
	assert.ok( folded.ledger.some( ( e ) => '.eyebrow' === e.node && 'line-height' === e.property && at( 'eyebrow' ).styles[ 'line-height' ] === e.expected.value && e.widths.includes( 1920 ) ) );
	assert.equal( folded.ledger.filter( ( e ) => '.shared' === e.node ).length, 0 );
	const again = foldInlineLine( { reads, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', entries: folded.ledger } );
	assert.equal( again.ledger.length, 0 );
} );
