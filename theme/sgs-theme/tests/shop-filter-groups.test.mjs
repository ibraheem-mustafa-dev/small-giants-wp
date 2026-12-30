/**
 * The shop filter drawer's groups, in Chromium: the theme's real woocommerce.css, sgs-shop-filters-accordion.js
 * and sgs-shop-filters-groups.js on a small copy of WooCommerce's filter markup.
 *
 * - A switch block placed after a group's controls stays outside every group, so a closed group never hides it.
 * - A group whose filter WooCommerce hides is not shown, and follows the filter as it is hidden and shown.
 * - The segmented row takes the chip background the chips block chose; a block that chose none leaves it transparent.
 * - Under a site's tick box look (choice-controls.css), WooCommerce's faint square over an unticked box is gone.
 *
 * Run from the repo root: node --test theme/sgs-theme/tests/shop-filter-groups.test.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const THEME = path.resolve( HERE, '..' );
const require = createRequire( path.resolve( THEME, '..', '..', 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );
const source = ( file ) => readFileSync( path.join( THEME, 'assets', file ), 'utf8' );

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
} );

const heading = ( label, extra = '' ) => `<h3 class="sgs-shop-filters__group-heading ${ extra }">${ label }</h3>`;
const attribute = ( chipsAttrs ) => `<div class="wp-block-woocommerce-product-filter-attribute">
	<div class="wp-block-woocommerce-product-filter-chips" ${ chipsAttrs }><div class="wc-block-product-filter-chips__items">
		<button class="wc-block-product-filter-chips__item" id="attribute/gender-men" value="men" aria-checked="false">Men</button>
	</div></div></div>`;
const GROUND = 'data-custom-chip-background="#ffffff" style="--wc-product-filter-chips-background:#ffffff"';

/** The filter drawer with the given inner HTML, before the script and (with `run`) after it has built the groups. */
async function drawer( inner, run = true ) {
	const page = await browser.newPage();
	await page.setContent( `<!doctype html><style>${ source( 'css/woocommerce.css' ) }</style>
		<dialog id="sgs-shop-filters" class="sgs-shop-filters" open><div class="wc-block-product-filters__overlay-content">${ inner }</div></dialog>` );
	if ( run ) {
		await page.addScriptTag( { content: source( 'js/sgs-shop-filters-accordion.js' ) } );
		await page.evaluate( () => window.sgsShopFiltersAccordion.build( document.getElementById( 'sgs-shop-filters' ), {} ) );
		await page.addScriptTag( { content: source( 'js/sgs-shop-filters-groups.js' ) } );
	}
	return page;
}

const ground = ( page, selector ) => page.$eval( selector, ( el ) => getComputedStyle( el ).backgroundColor );

test( 'a switch after a closed group stays outside every group', async () => {
	const page = await drawer( `${ heading( 'Brand' ) }<div>brands</div>${ heading( 'Nose pads' ) }<div>pads</div><div class="sgs-filter-switch"><button role="switch">Polarised only</button></div>` );
	assert.equal( await page.$eval( '.sgs-filter-switch', ( el ) => !! el.closest( 'details' ) ), false );
	assert.equal( await page.isVisible( '.sgs-filter-switch' ), true );
	assert.equal( await page.$$eval( 'details', ( all ) => all.length ), 2 );
	await page.close();
} );

test( 'a heading followed by a switch alone makes no empty group', async () => {
	const page = await drawer( `${ heading( 'Lenses' ) }<div class="sgs-filter-switch"><button role="switch">Polarised only</button></div>` );
	assert.equal( await page.$$eval( 'details', ( all ) => all.length ), 0 );
	await page.close();
} );

test( 'the segmented row stands on the chosen chip background, before and after the script', async () => {
	const inner = `${ heading( 'Gender', 'sgs-filter-segmented' ) }${ attribute( GROUND ) }`;
	const before = await drawer( inner, false );
	assert.equal( await ground( before, '.wc-block-product-filter-chips__items' ), 'rgb(255, 255, 255)' );
	const after = await drawer( inner );
	assert.equal( await ground( after, '.sgs-shop-filters__segmented' ), 'rgb(255, 255, 255)' );
	await before.close();
	await after.close();
} );

test( 'a chips block that chose no background leaves the row transparent', async () => {
	const inner = `${ heading( 'Gender', 'sgs-filter-segmented' ) }${ attribute( 'style="--wc-product-filter-chips-background:#faf8f5"' ) }`;
	const before = await drawer( inner, false );
	assert.equal( await ground( before, '.wc-block-product-filter-chips__items' ), 'rgba(0, 0, 0, 0)' );
	const after = await drawer( inner );
	assert.equal( await ground( after, '.sgs-shop-filters__segmented' ), 'rgba(0, 0, 0, 0)' );
	await before.close();
	await after.close();
} );

// WooCommerce's own rule for the square, as its block stylesheet prints it.
const WOO_TINT = '.wc-block-product-filter-checkbox-list__input-wrapper::before{content:"";position:absolute;width:1em;height:1em;background:currentcolor;opacity:0.1}';

test( "the tick box look draws the box alone; a site without it keeps WooCommerce's square", async () => {
	const box = '<span class="wc-block-product-filter-checkbox-list__input-wrapper"><input type="checkbox"></span>';
	const square = ( page ) => page.$eval( 'span', ( el ) => getComputedStyle( el, '::before' ).display );
	for ( const [ look, expected ] of [ [ source( 'css/choice-controls.css' ), 'none' ], [ '', 'block' ] ] ) {
		const page = await browser.newPage();
		await page.setContent( `<!doctype html><style>${ look }</style><style>${ WOO_TINT }</style>${ box }` );
		assert.equal( await square( page ), expected );
		await page.close();
	}
} );

const filter = ( name, extra = '' ) => `<div class="wp-block-woocommerce-product-filter-attribute ${ extra }">${ name }</div>`;
const WOO_HIDDEN = 'wc-block-product-filter--hidden';
const shown = ( page ) => page.$$eval( '.sgs-shop-filters__group-heading', ( all ) => all.filter( ( h ) => h.getClientRects().length ).map( ( h ) => h.textContent ) );

test( 'a filter WooCommerce hides has no group on screen, its heading included', async () => {
	const page = await drawer( `${ heading( 'Brand' ) }${ filter( 'brands', WOO_HIDDEN ) }${ heading( 'Style', 'sgs-filter-open' ) }${ filter( 'styles' ) }` );
	assert.deepEqual( await shown( page ), [ 'Style' ] );
	await page.close();
} );

test( 'a group follows its filter as WooCommerce hides and shows it in place', async () => {
	const page = await drawer( `${ heading( 'Brand' ) }${ filter( 'brands', WOO_HIDDEN ) }${ heading( 'Style' ) }${ filter( 'styles' ) }` );
	await page.evaluate( () => window.sgsShopFiltersAccordion.watch( document.getElementById( 'sgs-shop-filters' ) ) );
	await page.evaluate( ( hidden ) => {
		const [ brand, style ] = document.querySelectorAll( '.wp-block-woocommerce-product-filter-attribute' );
		brand.classList.remove( hidden );
		style.classList.add( hidden );
	}, WOO_HIDDEN );
	await page.waitForFunction( () => ! document.querySelector( 'details' ).hidden );
	assert.deepEqual( await shown( page ), [ 'Brand' ] );
	await page.close();
} );
