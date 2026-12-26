// A hover the pointer can never reach is not written, and a small child's hover is not its card's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reachRead, reachableIndex, unreachedHovers } from '../lib/apply-reach.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const RESOLVE = 'function ( f ) { const m = /\\/(\\d+)#(\\d+)$/.exec( f.tpl ); return document.querySelectorAll( `[data-t="${ m[ 1 ] }"]` )[ Number( m[ 2 ] ) ] ?? null; }';
const tile = ( extra = '' ) => `<button data-t="2" style="position:relative;width:200px;height:250px;padding:0">${ extra }</button>`;
const layer = ( id, more = '' ) => `<span data-t="${ id }" style="position:absolute;inset:0;${ more }"></span>`;
const PAGE = `<style>body{margin:0}.h{visibility:hidden}[data-t="9"]:hover .h{visibility:visible}</style>
<div data-t="1" style="display:grid;grid-template-columns:200px 200px;gap:8px">
${ tile( layer( 3 ) + layer( 4 ) ) }${ tile() }
</div>
<div data-t="5" style="width:400px"><div data-t="6" style="width:300px;height:200px"><i data-t="7" style="display:block;width:30px;height:30px"></i></div></div>
<div data-t="8"><div data-t="9" style="width:200px;height:200px"><b class="h" data-t="10" style="display:block;width:200px;height:200px">x</b></div></div>
<div data-t="11" style="position:relative;width:200px;height:200px">${ layer( 12 ) }${ layer( 13, 'pointer-events:none' ) }</div>`;

const at = ( n ) => `Root/${ n }#0`;

test( 'what the pointer can reach, and what fills its card', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( PAGE );
		const read = await reachRead( page, {
			hosts: { a: [ at( 2 ), at( 3 ), at( 4 ) ], b: [ at( 6 ), at( 7 ) ], c: [ at( 10 ) ], d: [ at( 12 ) ] },
			finderOf: ( key ) => ( { tpl: at( { a: 1, b: 5, c: 8, d: 11 }[ key ] ) } ),
			resolveSrc: RESOLVE,
		} );
		assert.equal( read.a[ at( 2 ) ].hit, true );
		assert.deepEqual( read.a[ at( 3 ) ], { hit: false, fills: true }, 'the picture under the shade' );
		assert.deepEqual( read.a[ at( 4 ) ], { hit: true, fills: true }, 'the shade over it' );
		assert.deepEqual( read.b[ at( 7 ) ], { hit: true, fills: false }, 'a small child of a card' );
		assert.equal( read.c[ at( 10 ) ].hit, true, 'shown only while its card is hovered' );
		assert.equal( read.d[ at( 12 ) ].hit, true, 'under a cover the pointer passes through' );
	} finally {
		await browser.close();
	}
} );

test( 'an unreached element loses its hover records, and only those', () => {
	const hover = { id: 'h', trigger: { type: 'hover' } };
	const load = { id: 'm', trigger: { type: 'mount' } };
	const index = new Map( [ [ 'Root/3', [ hover, load ] ], [ 'Root/4', [ hover ] ] ] );
	const out = reachableIndex( index, { 1440: { facts: { a: { reach: { [ at( 3 ) ]: { hit: false }, [ at( 4 ) ]: { hit: true } } } } } } );
	assert.deepEqual( out.get( 'Root/3' ), [ load ] );
	assert.deepEqual( out.get( 'Root/4' ), [ hover ] );
	assert.deepEqual( index.get( 'Root/3' ), [ hover, load ] );
} );

test( 'an own-element hover under a cover is a hover the pointer never reaches', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( `<div class="sc-host" data-sc-name="Root">
<div style="position:relative;width:200px;height:200px"><span data-dc-tpl="161" style="position:absolute;inset:0"></span><span data-dc-tpl="163" style="position:absolute;inset:0"></span><span data-dc-tpl="162" style="position:absolute;inset:0"></span></div>
<a data-dc-tpl="170" style="display:block;width:100px;height:40px">plain link</a>
<div class="sc-host" data-sc-name="Card" style="position:relative;width:200px;height:200px"><i data-dc-tpl="161" style="display:block;width:200px;height:200px"></i></div></div>` );
		const hover = ( id, dc, tpl, more = {} ) => ( { id, element: { dc, template_tpl_id: tpl }, trigger: { type: 'hover', detail: 'style-hover rule on the same element', ...more } } );
		const records = [
			hover( 'covered', 'Home', '161' ),
			hover( 'cover', 'Home', '162' ),
			hover( 'plain', 'Home', '170' ),
			hover( 'several, one free', 'Home', [ '161', '170' ] ),
			hover( 'several, one not drawn', 'Home', [ '161', '999' ] ),
			hover( 'several, all covered', 'Home', [ '161', '163' ] ),
			hover( 'childs own', 'Card', '161' ),
			hover( 'driven by the card', 'Home', '161', { detail: 'parent-driven: the card' } ),
			hover( 'not drawn', 'Home', '999' ),
			{ ...hover( 'entrance', 'Home', '161' ), trigger: { type: 'in-view', detail: '' } },
		];
		assert.deepEqual( [ ...await unreachedHovers( page, records, 'Home' ) ], [ 'covered', 'several, all covered' ] );
	} finally {
		await browser.close();
	}
} );

