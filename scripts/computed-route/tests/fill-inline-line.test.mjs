// A short inline piece alone on its line is read with the height of its whole line (lib/fill-inline-line.mjs, FR-48-8), so the
// space around it is measured from the line. Real case: a 13px heading label written as a span inside a block with a 29.45px
// line was built 5px high, because only its own glyph box was read. A `normal` line height is compared as the browser drew it,
// and letters the line draws off its middle keep that place.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { chromium } from 'playwright';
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
<div style="font: 17px/normal sans-serif">Larger words<br><span class="natural" style="font-size:12px">small words after a break</span></div>
<p style="font: 32px/1.5 sans-serif"><span class="low" style="font-size:12px">small on a large line</span></p>
<div style="font: 14px/20px sans-serif"><span class="tall" style="font-size:20px;line-height:40px">taller than its parent</span></div>
<p style="font: 17px/normal sans-serif"><span class="plain" style="font-size:17px">a natural line of one size</span></p>
<p style="font: 16px/1.6 sans-serif"><span class="halved" style="font-size:12px">a line halved to a whole pixel</span></p>
<p style="font: 18px/1.65 sans-serif"><span class="halvedtoo" style="font-size:14px">and a second one</span></p>
</body></html>`;

const NAMES = [ 'eyebrow', 'number', 'under', 'nexthidden', 'shared', 'texted', 'boxed', 'flexed', 'same', 'natural', 'low', 'tall', 'plain', 'halved', 'halvedtoo' ];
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
	folded = foldInlineLine( { reads, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', calFor: null, date: '2000-01-01' } );
} );
after( () => served?.close() );

const at = ( name ) => reads.widths[ 1440 ][ `${ NAMES.indexOf( name ) }:` ];
const was = ( name ) => before1440[ `${ NAMES.indexOf( name ) }:` ];
const px = ( v ) => parseFloat( v ) || 0;
// Where a block built from the values prints the middle of its letters: its box, the padding above, half its line.
const printedMiddle = ( s ) => s.layoutRect.y + px( s.styles[ 'padding-top' ] ) + px( s.styles[ 'line-height' ] ) / 2;
const draftMiddle = ( s ) => s.layoutRect.y + s.layoutRect.h / 2;

test( 'MUST FAIL: a label alone on its line is read with its line\'s height, so the next element follows with no carried space', () => {
	const s = at( 'eyebrow' );
	// The margin box is the line: what the letters are moved by is taken off the margin on the other side.
	assert.equal( px( s.styles[ 'margin-bottom' ] ) + px( s.styles[ 'padding-top' ] ), 0 );
	assert.equal( s.styles[ 'margin-top' ], '0px' );
	assert.equal( s.layoutRect.y, 0 );
	// The parent's one line: its 29.45px line height, pushed a little further by the smaller text's baseline.
	const line = px( s.styles[ 'line-height' ] );
	assert.ok( line >= 29.45 && line < 31, `line ${ line }` );
	assert.equal( s.layoutRect.h, line + px( s.styles[ 'padding-top' ] ) + px( s.styles[ 'padding-bottom' ] ) );
	assert.ok( was( 'eyebrow' ).layoutRect.h < 20, 'the glyph box as read' );
} );

test( 'a number alone in a paragraph, words after a line break and words beside a hidden element stand alone too', () => {
	const near = ( name, lh ) => assert.ok( Math.abs( parseFloat( at( name ).styles[ 'line-height' ] ) - lh ) < 1.5, `${ name } ${ at( name ).styles[ 'line-height' ] }` );
	near( 'number', 25.5 );
	near( 'under', 29.45 );
	near( 'nexthidden', 29.45 );
} );

test( 'MUST FAIL: a natural line height is compared as drawn, so small words after a break keep the larger line they came from', () => {
	const line = px( at( 'natural' ).styles[ 'line-height' ] );
	const small = was( 'natural' ).layoutRect.h;
	assert.ok( line > small + 3, `line ${ line } over letters ${ small }` );
} );

test( 'MUST FAIL: letters the line draws off its middle keep their place, with the margin box still the line', () => {
	const s = at( 'low' );
	assert.ok( px( s.styles[ 'padding-top' ] ) >= 2, `padding ${ s.styles[ 'padding-top' ] }` );
	assert.equal( s.styles[ 'margin-bottom' ], `-${ s.styles[ 'padding-top' ] }` );
	assert.ok( Math.abs( printedMiddle( s ) - draftMiddle( was( 'low' ) ) ) <= 0.5, `${ printedMiddle( s ) } for ${ draftMiddle( was( 'low' ) ) }` );
	assert.equal( s.layoutRect.y + s.layoutRect.h - px( s.styles[ 'padding-top' ] ), s.layoutRect.y + px( s.styles[ 'line-height' ] ) );
} );

test( 'MUST FAIL: a piece whose own line is the taller is measured by its line, not by its letters', () => {
	for ( const name of [ 'tall', 'same' ] ) {
		assert.ok( at( name ).layoutRect.h >= 39.5 && was( name ).layoutRect.h < 25, `${ name } ${ at( name ).layoutRect.h }` );
		assert.equal( at( name ).styles[ 'line-height' ], was( name ).styles[ 'line-height' ], name );
	}
} );

test( 'negative control: a piece sharing its line, painting a box, laid out as a flex item or whose line is its letters\' box is left as read', () => {
	for ( const name of [ 'shared', 'texted', 'boxed', 'flexed', 'plain' ] ) {
		assert.deepEqual( at( name ).layoutRect, was( name ).layoutRect, name );
		assert.equal( at( name ).styles[ 'line-height' ], was( name ).styles[ 'line-height' ], name );
	}
} );

test( 'the values that differ from the draft\'s own element are named in the divergence ledger once', () => {
	assert.ok( folded.ledger.some( ( e ) => '.eyebrow' === e.node && 'line-height' === e.property && at( 'eyebrow' ).styles[ 'line-height' ] === e.expected.value && e.widths.includes( 1920 ) ) );
	assert.equal( folded.ledger.filter( ( e ) => '.shared' === e.node ).length, 0 );
	const again = foldInlineLine( { reads, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', entries: folded.ledger, calFor: null } );
	assert.equal( again.ledger.length, 0 );
} );

test( 'MUST FAIL: a block printed from the values draws the letters where the draft does, a line halved to a whole pixel included', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.goto( served.url );
		for ( const name of [ 'eyebrow', 'halved', 'halvedtoo' ] ) {
			const styles = Object.fromEntries( [ 'line-height', 'padding-top', 'padding-bottom', 'margin-top', 'margin-bottom' ].map( ( p ) => [ p, at( name ).styles[ p ] ] ) );
			const [ drafted, printed ] = await page.locator( `.${ name }` ).evaluate( ( el, set ) => {
				const letters = () => {
					const range = document.createRange();
					range.selectNodeContents( el );
					return range.getBoundingClientRect().top;
				};
				const first = letters();
				el.style.display = 'block';
				Object.entries( set ).forEach( ( [ p, v ] ) => el.style.setProperty( p, v ) );
				return [ first, letters() ];
			}, styles );
			assert.ok( Math.abs( printed - drafted ) <= 0.5, `${ name }: ${ printed } for ${ drafted }` );
			await page.reload();
		}
	} finally {
		await browser.close();
	}
} );

test( 'MUST FAIL: a block that stands on a line as an inline-level box takes neither padding nor the opposite margin', () => {
	const calFor = () => ( { elements: { '': { 375: { display: 'inline-flex' }, 768: { display: 'inline-flex' }, 1440: { display: 'inline-flex' } } } } );
	const read = () => JSON.parse( JSON.stringify( { widths: { ...reads.widths, 1440: before1440 } } ) );
	const low = `${ NAMES.indexOf( 'low' ) }:`;
	const inline = read();
	foldInlineLine( { reads: inline, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', calFor } );
	assert.equal( px( inline.widths[ 1440 ][ low ].styles[ 'padding-top' ] ), 0 );
	assert.equal( inline.widths[ 1440 ][ low ].styles[ 'margin-bottom' ], '0px' );
	const block = read();
	foldInlineLine( { reads: block, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', calFor: () => ( { elements: { '': { 1440: { display: 'block' } } } } ) } );
	assert.ok( px( block.widths[ 1440 ][ low ].styles[ 'padding-top' ] ) >= 2 );
} );

test( 'MUST FAIL: a block that draws a box once padded keeps the letters\' distance as margins, and gets no padding', async () => {
	// The record a label calibrates to: its padding setting changes its own display, so a padded label hugs its words and a
	// centred one goes left. `low` is drawn off the middle of its line; `eyebrow` shows the margin box stays the line.
	const again = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
	const cal = { elements: {}, settings: { padding: { property: 'padding', slot: '', effects: [ '|display', '|width' ] } } };
	foldInlineLine( { reads: again, nodes, flat: TREE, refOf: ( n ) => n.draftRef, scope: 'page', calFor: () => cal, date: '2000-01-01' } );
	const moved = NAMES.filter( ( n ) => ( px( at( n ).styles[ 'padding-top' ] ) || px( at( n ).styles[ 'padding-bottom' ] ) ) );
	assert.ok( moved.length, 'the fixture has a piece its line draws off the middle' );
	for ( const name of moved ) {
		const s = again.widths[ 1440 ][ `${ NAMES.indexOf( name ) }:` ];
		const shift = px( at( name ).styles[ 'padding-top' ] ) || -px( at( name ).styles[ 'padding-bottom' ] );
		assert.equal( px( s.styles[ 'padding-top' ] ) + px( s.styles[ 'padding-bottom' ] ), 0, `${ name } padding` );
		assert.equal( px( s.styles[ 'margin-top' ] ), shift, `${ name } margin-top` );
		assert.equal( px( s.styles[ 'margin-bottom' ] ), -shift, `${ name } margin-bottom` );
		assert.equal( s.layoutRect.y - px( s.styles[ 'margin-top' ] ), at( name ).layoutRect.y - Math.min( shift, 0 ), `${ name } line top` );
		assert.equal( s.layoutRect.h, px( s.styles[ 'line-height' ] ), `${ name } box is the line` );
	}
} );
