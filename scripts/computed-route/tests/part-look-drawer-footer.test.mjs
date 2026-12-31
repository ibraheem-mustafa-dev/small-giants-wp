// The strip of buttons under a filter drawer's groups: found in the draft, and its ground, padding and button height written on the live footer.
// Run: node tools/run-tests.mjs tests/part-look-drawer-footer.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { rulesText } from '../lib/fill-part-css.mjs';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { beyondLooks } from '../lib/part-look-beyond.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const data = ( file ) => JSON.parse( fs.readFileSync( new URL( `../data/${ file }`, import.meta.url ), 'utf8' ) );
const G = data( 'part-locators.json' ).groups.shopfilter;
const ENTRIES = data( 'part-live-selectors.json' ).beyondSettings[ 'woocommerce/product-filters' ];
const NAMES = [ 'filter-footer', 'filter-footer-button' ];

const GROUP = ( name ) => `<div><button aria-expanded="false" style="width:100%">${ name }</button></div>`;
const FOOTER = '<div style="border-top:1px solid #eee;background:#fff;padding:14px 24px;display:flex;gap:10px"><button style="min-height:50px">Clear</button><button style="min-height:50px;flex:1">Show 12</button></div>';
const drawer = ( foot ) => `<div style="position:fixed;inset:0;overflow:auto;background:#fafafa"><div style="padding:14px 24px;display:flex;justify-content:space-between"><h2>Filters</h2><button>Close</button></div>${ GROUP( 'Brand' ) }${ GROUP( 'Colour' ) }${ foot }</div>`;

test( 'MUST FAIL: a drawer\'s footer and its buttons are found, and a drawer without one has neither', async () => {
	const browser = await ( await loadChromium() ).chromium.launch( { headless: true } );
	try {
		const page = await ( await browser.newContext( { viewport: { width: 375, height: 800 } } ) ).newPage();
		const read = async ( html ) => {
			await page.setContent( `<style>body{margin:0}</style>${ html }` );
			return page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: NAMES, props: READ_PROPS, pages: {} } );
		};
		const found = await read( drawer( FOOTER ) );
		assert.equal( found[ 'filter-footer' ].length, 1 );
		assert.equal( found[ 'filter-footer' ][ 0 ].styles[ 'padding-top' ], '14px' );
		assert.deepEqual( found[ 'filter-footer-button' ].map( ( i ) => i.text ), [ 'Clear', 'Show 12' ] );
		const none = await read( drawer( '' ) );
		assert.deepEqual( NAMES.map( ( n ) => ( none[ n ] ?? [] ).length ), [ 0, 0 ], 'the header\'s button and the group heads are no footer' );
	} finally {
		await browser.close();
	}
} );

test( 'MUST FAIL: the footer takes the draft\'s ground and padding, keeping the safe area under it, and its buttons the draft\'s height alone', () => {
	const every = ( list ) => ( { 1440: list, 768: list, 375: list } );
	const inst = ( looks, styles = {} ) => ( { text: '', styles, box: { x: 0, y: 0, w: 375, h: 79 }, looks } );
	const read = ( part, instances ) => Object.keys( instances[ 375 ][ 0 ].looks ).map( ( property ) => ( { property, draft: Object.fromEntries( Object.entries( instances ).map( ( [ w, l ] ) => [ w, l[ 0 ].looks[ property ] ] ) ) } ) );
	const reads = {
		'filter-footer': every( [ inst( { 'background-color': '#ffffff', padding: { top: 14, right: 24, bottom: 14, left: 24 }, 'border-top-width': '1px' } ) ] ),
		'filter-footer-button': every( [ { ...inst( { 'background-color': '#111111' }, { 'decl:min-height': '50px' } ), box: { x: 0, y: 0, w: 90, h: 50 } } ] ),
	};
	const written = ( part ) => beyondLooks( { part, entry: ENTRIES[ part ], reads, read } ).map( ( l ) => [ l.property, l.draft[ 375 ] ] );
	assert.deepEqual( written( 'filter-footer' ), [ [ 'background-color', '#ffffff' ], [ 'padding', { top: 14, right: 24, bottom: 14, left: 24 } ], [ 'padding-bottom', 'calc(14px + env(safe-area-inset-bottom, 0px))' ] ] );
	assert.deepEqual( written( 'filter-footer-button' ), [ [ 'min-height', 50 ] ] );
} );

test( 'MUST FAIL: a selector that names the block\'s scope itself is written as it stands', () => {
	const at = ( v ) => ( { 1440: v, 768: v, 375: v } );
	assert.equal( rulesText( [ { sel: ':root:has(&) .f button', props: [ { property: 'min-height', values: at( '50px' ) } ] } ] ), ':root:has(&) .f button { min-height: 50px; }' );
} );
