// Pick a set: the pack tiles' number, price, each-line and badge, the box round the pick groups, the selected option pills and the
// option pill look get draft finders in data/part-locators.json (group buybox), and the pill finder stops matching the tiles.
// The pages are scripts-stripped snapshots of the drafts (tests/fixtures/part-locators-pick-tiles/): Mama's Product draft (a Pick a set
// with three pack tiles, then Base and Chips pills), and three that draw no pack tile (Mama's Shop with filter chips, Indus's
// enquiry form with option cards and chips, Eye Care's Frame Card), whose pill finder reads must not change.
// Run: node tools/run-tests.mjs tests/part-locators-pick-tiles.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const PAGES = [ 'mamas-product', 'mamas-shop', 'indus-enquiry', 'eye-frame' ];
const found = {};
let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	const g = LOC.groups.buybox;
	for ( const name of PAGES ) {
		const page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
		await page.setContent( fs.readFileSync( new URL( `./fixtures/part-locators-pick-tiles/${ name }.html`, import.meta.url ), 'utf8' ) );
		found[ name ] = await page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts }, names: Object.keys( g.parts ), props: READ_PROPS, pages: {} } );
	}
} );
after( async () => {
	await browser?.close();
} );
const clean = ( t ) => t.replace( /\s+/g, ' ' ).trim();
const texts = ( page, part ) => ( found[ page ][ part ] || [] ).map( ( i ) => clean( i.text ) );

test( 'the pack tiles\' number, price, each-line and badge are found, one per tile, as their own parts', () => {
	assert.deepEqual( texts( 'mamas-product', 'pick-tile-number' ), [ '8', '20', '40' ] );
	assert.deepEqual( texts( 'mamas-product', 'pick-tile-price' ), [ '£9.50', '£21.50', '£38.00' ] );
	assert.deepEqual( texts( 'mamas-product', 'pick-tile-each' ), [ '£1.19 each', '£1.08 each', '£0.95 each' ] );
	assert.deepEqual( texts( 'mamas-product', 'pick-badge' ), [ 'Most popular', 'Best value' ] );
} );

test( 'the tile parts read the draft\'s own type: the number 26px serif, the price 13px 700, the each-line 12px, the badge 11px 700', () => {
	const read = ( part ) => found[ 'mamas-product' ][ part ][ 0 ].styles;
	assert.equal( read( 'pick-tile-number' )[ 'font-size' ], '26px' );
	assert.match( read( 'pick-tile-number' )[ 'font-family' ], /Young Serif/ );
	assert.equal( read( 'pick-tile-price' )[ 'font-size' ], '13px' );
	assert.equal( read( 'pick-tile-price' )[ 'font-weight' ], '700' );
	assert.equal( read( 'pick-tile-each' )[ 'font-size' ], '12px' );
	assert.equal( read( 'pick-badge' )[ 'font-size' ], '11px' );
	assert.equal( read( 'pick-badge' )[ 'font-weight' ], '700' );
} );

test( 'the pill finder no longer matches a pack tile: it still reads the Base, Chips and Flavours options', () => {
	const pills = texts( 'mamas-product', 'picker-pill' );
	assert.deepEqual( pills.filter( ( t ) => /£\d.*each/.test( t ) ), [], `picker-pill matches pack tiles: ${ JSON.stringify( pills ) }` );
	assert.ok( pills.includes( 'Milk choc' ) && pills.includes( 'No chips' ), JSON.stringify( pills ) );
} );

test( 'the Pick a set box is the one pink panel round the groups, and its selected option pills are found', () => {
	assert.equal( found[ 'mamas-product' ][ 'picker-box' ]?.length, 1, 'picker-box: the smallest boxed ancestor of the pick groups' );
	assert.equal( found[ 'mamas-product' ][ 'picker-box' ][ 0 ].styles[ 'background-color' ], 'rgb(249, 213, 211)' );
	assert.equal( found[ 'mamas-product' ][ 'picker-box' ][ 0 ].styles[ 'border-top-width' ], '2px' );
	const picked = texts( 'mamas-product', 'pick-option-chosen' );
	assert.ok( picked.length >= 1 && picked.every( ( t ) => ! /£\d.*each/.test( t ) ), `pick-option (the aria-on option pills, never a tile): ${ JSON.stringify( picked ) }` );
	assert.ok( picked.includes( '✓Strawberry' ), `the group that takes several: ${ JSON.stringify( picked ) }` );
} );

test( 'the option pill look part (the database part that had no locator) is the pills inside the box, never a tile and never a pill outside it', () => {
	const look = texts( 'mamas-product', 'pick-pill-look' );
	assert.ok( look.includes( 'Classic oat' ) && look.includes( 'Milk choc' ), JSON.stringify( look ) );
	assert.deepEqual( look.filter( ( t ) => /£\d.*each/.test( t ) ), [], 'no pack tile' );
	assert.deepEqual( look.filter( ( t ) => /One-off box|Subscribe/.test( t ) ), [], 'no purchase-option button outside the box' );
	const sizes = found[ 'mamas-product' ][ 'pick-pill-look' ].map( ( i ) => `${ i.styles[ 'font-size' ] }/${ i.styles[ 'font-weight' ] }` );
	assert.deepEqual( [ ...new Set( sizes ) ], [ '15px/700' ], 'the pills read as one type value (15px bold), not a second 13.33px one from a tile' );
} );

test( 'controls: pages that draw no pack tile find none of the new tile parts, and their pill finder reads are unchanged', () => {
	for ( const page of [ 'mamas-shop', 'indus-enquiry', 'eye-frame' ] ) {
		for ( const part of [ 'pick-tile-number', 'pick-tile-price', 'pick-tile-each', 'pick-badge', 'picker-box', 'pick-option', 'pick-pill-look' ] ) {
			assert.deepEqual( texts( page, part ), [], `${ page }: ${ part }` );
		}
	}
	assert.equal( texts( 'mamas-shop', 'picker-pill' ).length, 7, 'Mama\'s Shop filter chips are still read as pills' );
	assert.equal( texts( 'indus-enquiry', 'picker-pill' ).length, 9, 'Indus\'s enquiry options are still read as pills' );
	assert.equal( texts( 'eye-frame', 'picker-pill' ).length, 0 );
} );

test( 'what stands above the Pick a set box is found as one element holding the title; a page with no pick box finds none', () => {
	const above = texts( 'mamas-product', 'extras-before' );
	assert.equal( above.length, 1, JSON.stringify( above ) );
	assert.ok( above[ 0 ].length > 0 && ! /Classic oat/.test( above[ 0 ] ), above[ 0 ] );
	for ( const page of [ 'mamas-shop', 'indus-enquiry', 'eye-frame' ] ) {
		assert.deepEqual( texts( page, 'extras-before' ), [], page );
	}
} );

test( 'a tile picker with no pack tiles: its picture and colour tiles are the box\'s tiles, read for their movement only; a dot pill is not', async () => {
	const tile = ( name, inner ) => `<button style="padding:0;display:flex;flex-direction:column;transform:none">${ inner }<span style="display:block">${ name }</span></button>`;
	const picture = '<span style="display:block;width:88px;height:66px;background-image:linear-gradient(red,blue)"></span>';
	const colour = '<span style="display:block;width:88px;height:66px;background:#c00"></span>';
	const dot = '<button><span style="display:inline-block;width:10px;height:10px;background:#c00"></span><span>Dotted one</span></button>';
	const page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
	await page.setContent( `<main><section><div><div>${ tile( 'Amber', picture ) }${ tile( 'Black', picture ) }${ tile( 'Coral', colour ) }</div></div><div><div>${ dot }${ dot }${ dot }</div></div></section></main>` );
	const g = LOC.groups.buybox;
	const at = await page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts }, names: Object.keys( g.parts ), props: READ_PROPS, pages: {} } );
	assert.deepEqual( ( at[ 'pick-tile' ] || [] ).map( ( i ) => clean( i.text ) ), [ 'Amber', 'Black', 'Coral' ] );
	assert.deepEqual( Object.keys( at[ 'pick-tile' ][ 0 ].styles ), [ 'transform' ] );
	assert.deepEqual( texts( 'mamas-product', 'pick-tile' ).length, 3, 'the pack tiles stay the tiles where a draft draws them' );
	assert.ok( Object.keys( found[ 'mamas-product' ][ 'pick-tile' ][ 0 ].styles ).includes( 'padding-top' ), 'and are read whole' );
} );
