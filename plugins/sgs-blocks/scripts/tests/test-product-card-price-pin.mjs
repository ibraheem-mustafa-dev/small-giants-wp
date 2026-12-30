/**
 * A product card with no action button pins its price row to the card foot, in Chromium, on the block's real style.css.
 *
 * Run from the repo root: node --test plugins/sgs-blocks/scripts/tests/test-product-card-price-pin.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..', '..' );
const require = createRequire( path.join( REPO, 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );
const CSS = readFileSync( path.join( HERE, '..', '..', 'src', 'blocks', 'product-card', 'style.css' ), 'utf8' );

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
} );

const card = ( { tag = '', action = '', row = 'price-row sgs-product-card__price-row' } ) =>
	`<div class="product-card"><div class="product-card-body"><h3>Frame</h3>${ tag }<div class="${ row }">&pound;99</div><p class="price-note">per pair</p>${ action }</div></div>`;
const TAG = '<p style="height:40px;margin:0">Polarised</p>';

/** The top of each card's price row, the cards side by side in a stretching grid. */
async function tops( cards ) {
	const page = await browser.newPage( { viewport: { width: 900, height: 700 } } );
	await page.setContent( `<!doctype html><style>${ CSS }</style><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${ cards.join( '' ) }</div>` );
	const out = await page.$$eval( '.product-card-body > div[class*="price-row"]', ( all ) => all.map( ( el ) => Math.round( el.getBoundingClientRect().top ) ) );
	await page.close();
	return out;
}

for ( const row of [ 'price-row sgs-product-card__price-row', 'sgs-product-card__price-row' ] ) {
	test( `cards with no button keep their price rows level (${ row })`, async () => {
		const [ plain, tagged, other ] = await tops( [ card( { row } ), card( { row, tag: TAG } ), card( { row } ) ] );
		assert.equal( plain, tagged );
		assert.equal( other, tagged );
	} );
}

for ( const [ name, action ] of [
	[ 'an add to basket button', '<a class="sgs-button product-card__add-to-cart" href="#">Add</a>' ],
	[ 'a view button', '<a class="sgs-button product-card__view" href="#">View</a>' ],
	[ 'the typed button row', '<div class="sgs-product-card__cta-row"><a class="sgs-button" href="#">Buy</a></div>' ],
] ) {
	test( `with ${ name } the price row stays in the flow`, async () => {
		const [ plain, tagged ] = await tops( [ card( { action } ), card( { action, tag: TAG } ) ] );
		assert.ok( tagged - plain >= 30, `${ plain } and ${ tagged }` );
	} );
}
