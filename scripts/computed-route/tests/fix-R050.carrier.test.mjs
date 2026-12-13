// Card R050, the walker's ownership half. A page's walker measures an element's text properties on the paint carrying most of the element's visible
// text, passing over every element another pair measures (parity/lib/paint.mjs::textCarrier). A Mama's Help FAQ item's own text is its header (a pink
// 12px eyebrow, then the question in the page's cocoa), so an item whose own header is no pair reads the eyebrow's look as the item root's, and Solve
// writes it onto the item root (items 3 to 12 pink, the draft's cocoa). The first build of R050 dropped every item's header pair (each pointed at
// item 2's header, which only item 2 contains): with no header owned, every item, item 2 too, read the eyebrow. The pairs skeletonPairs now makes (each
// copy's own header) are held against a page built from the saved Help inventory, so the test fails on a pair set that leaves any copy's header
// unowned. Reads a page built in the test; no site, no draft server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { skeletonPairs } from '../lib/origin-pairs.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { resolveFinder, collectPair } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R050', f ), 'utf8' ) );
const skeleton = read( 'help-accordion.skeleton.json' );
const inventory = read( 'help.inventory.min.json' );
const nodes = skeletonNodes( skeleton );
const refs = nodes.map( ( n ) => `cr-ref-x-${ n.index }` );
const items = nodes.filter( ( n ) => 'sgs/accordion-item' === n.name );

// The draft page: each accordion item (template 26) holds its header (27) around an eyebrow (29, pink) and the question (31, the page's cocoa);
// built from the inventory's own nesting, so a key names the element it names in the saved run.
const NEST = { 26: [ 27 ], 27: [ 28, 30 ], 28: [ 29 ], 30: [ 31 ] };
function pageHtml() {
	const byParent = new Map();
	inventory.elements.forEach( ( e ) => byParent.set( e.parentKey, [ ...( byParent.get( e.parentKey ) || [] ), e.key ] ) );
	const tpl = ( k ) => Number( /^Root\/(\d+)#/.exec( k )[ 1 ] );
	const text = { 29: 'EYEBROW', 31: 'How do I order?' };
	const html = ( k ) => {
		const t = tpl( k );
		const kids = ( byParent.get( k ) || [] ).filter( ( c ) => ( NEST[ t ] || [] ).includes( tpl( c ) ) );
		return `<div data-dc-tpl="${ t }" class="t${ t }">${ text[ t ] || '' }${ kids.map( html ).join( '' ) }</div>`;
	};
	return `<style>body{color:rgb(58,42,34);font:16px/1.4 sans-serif}.t29{color:rgb(142,52,68);font-size:12px;font-weight:700;text-transform:uppercase}</style>
<div class="sc-host" data-sc-name="Root">${ items.map( ( n ) => html( n.node.draftRef.tpl ) ).join( '' ) }</div>`;
}

// What an item root's text properties are read from, given the pairs the walker holds (the roots and the part pairs), as the walker reads them.
async function carriers( pairs ) {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.setContent( pageHtml() );
		const others = pairs.map( ( p ) => p.draft );
		const out = [];
		for ( const it of items ) {
			const r = await page.evaluate( collectPair, [ it.node.draftRef, [ 'color' ], resolveFinder.toString(), null, null, null, PAINT_SRC, null, { others, textOthers: others } ] );
			out.push( { item: it.node.draftRef.tpl, from: r.missing ? 'missing' : r.textFrom, colour: r.styles?.color ?? null } );
		}
		return out;
	} finally {
		await browser.close();
	}
}

const rootPairs = items.map( ( n ) => ( { ref: refs[ n.index ], draft: n.node.draftRef } ) );

test( 'MUST FAIL: with every copy\'s own header paired, no item root reads the eyebrow\'s pink', async () => {
	const { pairs } = skeletonPairs( nodes, refs, { inventory } );
	const got = await carriers( pairs );
	assert.equal( got.length, 12 );
	assert.deepEqual( got.filter( ( g ) => 'rgb(142, 52, 68)' === g.colour ), [], 'an item root whose own header is unowned reads its eyebrow' );
} );

test( 'negative control: the roots alone (no header owned) read the eyebrow on every item: the fault this test holds', async () => {
	const got = await carriers( rootPairs );
	assert.equal( got.filter( ( g ) => 'rgb(142, 52, 68)' === g.colour ).length, 12 );
} );

test( 'negative control: the pairs the first build left (every header dropped) leave all 12 items on the eyebrow', async () => {
	const dropped = skeletonPairs( nodes, refs, { inventory } ).pairs.filter( ( p ) => ! p.slot );
	assert.ok( rootPairs.every( ( r ) => dropped.some( ( p ) => p.ref === r.ref ) ) );
	assert.equal( ( await carriers( dropped ) ).filter( ( g ) => 'rgb(142, 52, 68)' === g.colour ).length, 12 );
} );
