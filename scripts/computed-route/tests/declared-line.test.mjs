// A line width that is a fraction of a px (a 1.5px border) is read as the draft states it, not as Chrome snaps it
// (lib/fill-declared.mjs::declaredLine): in the Fill read, the part-look read and the toast read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { declaredLine, declaredLines, LINE_SOURCES } from '../lib/fill-declared.mjs';
import { findPartsInPage } from '../lib/fill-part-look.mjs';
import { readToastInPage, TOAST_PROPS } from '../lib/draft-toast.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test( 'declaredLine: a fraction of a px replaces the computed width it snaps to, and nothing else does', () => {
	assert.equal( declaredLine( 'border-top-width', '1px', '1.5px' ), '1.5px' ); // the reported case
	assert.equal( declaredLine( 'border-left-width', '1px', '0.5px' ), '0.5px' ); // a second: below 1px snaps up
	assert.equal( declaredLine( 'border-bottom-width', '2px', 'calc(2.25px)' ), '2.25px' ); // invented
	assert.equal( declaredLine( 'outline-width', '1px', '1.75px' ), '1.75px' );
	assert.equal( declaredLine( 'border-top-width', '0px', '1.5px' ), '0px' ); // the opposite: no border is drawn (style none)
	assert.equal( declaredLine( 'border-top-width', '2px', '2px' ), '2px' );
	assert.equal( declaredLine( 'border-top-width', '3px', '1.5px' ), '3px' ); // another rule won: the computed width stands
	assert.equal( declaredLine( 'padding-top', '1px', '1.5px' ), '1px' ); // not a line width: the computed value is exact there
	assert.equal( declaredLine( 'border-top-width', '1px', 'var(--line)' ), '1px' );
	assert.deepEqual( declaredLines( { 'border-top-width': '1px', color: 'red' }, { 'border-top-width': '1.5px' } ), { 'border-top-width': '1.5px', color: 'red' } );
} );

const HTML = `<style>
.card{border:1.5px solid #333}
.thin{border-bottom:0.5px solid #333}
.odd{border-width:2.25px;border-style:solid}
.off{border-width:1.5px;border-style:none}
.two{border:2px solid #333}
@media (max-width:100px){.two{border:2.5px solid #333}}
</style>
<div class="card">card</div><div class="thin">thin</div><div class="odd">odd</div><div class="off">off</div><div class="two">two</div>
<div class="var" style="border:1.5px dashed var(--x, #999)">var</div>`;

test( 'the part-look in-page read takes the declared width', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( HTML );
		const parts = Object.fromEntries( [ 'card', 'thin', 'odd', 'off', 'two', 'var' ].map( ( n ) => [ n, { from: 'page', match: { tag: [ 'div' ] }, pick: { index: [ 'card', 'thin', 'odd', 'off', 'two', 'var' ].indexOf( n ) } } ] ) );
		const props = [ 'border-top-width', 'border-bottom-width' ];
		const got = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: Object.keys( parts ), props, lines: LINE_SOURCES, pages: {} } );
		const read = Object.fromEntries( Object.entries( got ).map( ( [ n, list ] ) => [ n, [ list[ 0 ]?.styles[ 'border-top-width' ], list[ 0 ]?.styles[ 'border-bottom-width' ] ] ] ) );
		assert.deepEqual( read, { card: [ '1.5px', '1.5px' ], thin: [ '0px', '0.5px' ], odd: [ '2.25px', '2.25px' ], off: [ '0px', '0px' ], two: [ '2px', '2px' ], var: [ '1.5px', '1.5px' ] } );
	} finally {
		await browser.close();
	}
} );

test( 'the toast read takes the declared width', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( '<div id="dc-root"></div><style>#t{position:fixed;border:1.5px solid #333}</style>' );
		await page.evaluate( () => {
			class Logic {
				constructor() {
					this.state = {};
				}
				addToBag() {
					document.body.insertAdjacentHTML( 'beforeend', '<div id="t" role="status">Added</div>' );
				}
			}
			document.getElementById( 'dc-root' ).__reactContainer$x = { stateNode: { logic: new Logic() } };
		} );
		const out = await page.evaluate( readToastInPage, { patterns: [ '^add' ], props: TOAST_PROPS, lines: LINE_SOURCES } );
		assert.equal( out.read.box[ 'border-top-width' ], '1.5px' );
		assert.equal( out.read.box[ 'border-bottom-width' ], '1.5px' );
	} finally {
		await browser.close();
	}
} );

test( 'the Fill read takes the declared width: at rest, in a state look and in the width sweep', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'declared-line-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><html><head><meta charset="utf-8"><style>
.card{display:block;border:1.5px solid #333;color:#000}
.card:hover{border-bottom:2.5px solid #900}
.two{border:2px solid #333}
</style></head><body><a class="card" href="#">card</a><div class="two">two</div></body></html>` );
	const served = await serveDraft( dir );
	try {
		const nodes = skeletonNodes( [ '.card', '.two' ].map( ( draftRef ) => ( { name: 'sgs/container', draftRef, attributes: {} } ) ) );
		const read = await readDraft( { url: served.url, nodes, headless: true, sweep: true, states: [ { state: 'hover', family: 'pointer', kind: 'pseudo-class', reach: 'force-pseudo', token: ':hover' } ] } );
		for ( const w of [ 375, 768, 1440 ] ) {
			assert.equal( read.widths[ w ][ '0:' ].styles[ 'border-top-width' ], '1.5px', `card at ${ w }` );
			assert.equal( read.widths[ w ][ '1:' ].styles[ 'border-top-width' ], '2px' );
		}
		assert.deepEqual( [ ...new Set( read.sweep[ '0:' ][ 'border-top-width' ].map( ( x ) => x.value ) ) ], [ '1.5px' ] );
		const hover = read.states[ 1440 ].looks[ '0:' ]?.find( ( l ) => l.states.includes( 'hover' ) );
		assert.equal( hover?.rendered[ 'border-bottom-width' ], '2.5px' );
	} finally {
		await served.close();
	}
} );
