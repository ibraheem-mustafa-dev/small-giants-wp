// Fix card R165 (LIVE, read only): the Eye Care product page's size options. The draft's Aviator Classic buy box shows each size with its measurements under the
// letter (S 55 box 14 130, M 58 box 14 135, L 61 box 14 140); the clone's sgs/option-picker shows the letters only, because the block reads a second line only from
// shop-wide term meta and the draft's caption differs per product and per size. The test reads the three size options on the draft (opened by clicking Ray-Ban,
// then Aviator Classic) and on the clone (localhost:8189/frames/ray-ban-aviator-classic/) and asserts each clone option carries the draft's measurement numbers.
// It passes once the block can read each option's caption from the product's own meta and the catalogue step has written it. Writes nothing to any site.
import test from 'node:test';
import assert from 'node:assert/strict';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const DRAFT = 'http://127.0.0.1:5393/Eye%20Care%20Birmingham.dc.html';
const CLONE = 'http://localhost:8189/frames/ray-ban-aviator-classic/';
const digits = ( s ) => ( String( s ).match( /\d+/g ) || [] ).join( ' ' );

test( "LIVE: each size option shows the product's own measurements under the letter, as the draft does", async () => {
	const browser = await chromium.launch( { headless: true } );
	try {
		const draftPage = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await draftPage.goto( DRAFT, { waitUntil: 'networkidle', timeout: 180000 } );
		await draftPage.waitForTimeout( 1500 );
		await draftPage.getByText( 'Aviator Classic' ).first().click();
		await draftPage.waitForTimeout( 1500 );
		const draft = await draftPage.evaluate( () => [ ...document.querySelectorAll( 'button' ) ].filter( ( e ) => e.offsetParent && /^[SML]\n/.test( e.innerText ) ).map( ( e ) => e.innerText.split( '\n' ) ) );
		assert.deepEqual( draft.map( ( d ) => d[ 0 ] ), [ 'S', 'M', 'L' ], 'the draft no longer shows the S, M and L options on Aviator Classic' );
		const clonePage = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await clonePage.goto( CLONE, { waitUntil: 'networkidle', timeout: 180000 } );
		await clonePage.waitForTimeout( 1500 );
		const clone = await clonePage.evaluate( () => [ ...document.querySelectorAll( 'label.sgs-option-picker__option' ) ].filter( ( e ) => e.offsetParent && /^[SML]\b/.test( e.innerText.trim() ) ).map( ( e ) => e.innerText.trim().split( '\n' ).map( ( s ) => s.trim() ).filter( Boolean ) ) );
		assert.equal( clone.length, 3, `the clone shows ${ clone.length } size options, expected 3` );
		assert.deepEqual( clone.map( ( c ) => digits( c.slice( 1 ).join( ' ' ) ) ), draft.map( ( d ) => digits( d.slice( 1 ).join( ' ' ) ) ), `the clone's size options read ${ JSON.stringify( clone ) }, the draft's ${ JSON.stringify( draft ) }` );
	} finally {
		await browser.close();
	}
} );
