/**
 * The shop filter drawer's groups, in Chromium: the theme's real woocommerce.css, sgs-shop-filters-accordion.js
 * and sgs-shop-filters-groups.js on a small copy of WooCommerce's filter markup.
 *
 * - A switch block placed after a group's controls stays outside every group, so a closed group never hides it.
 * - A filter WooCommerce hides has no group: its heading is not shown before or after the script, the first group shown
 *   opens and draws no divider above itself, and the group is made and taken apart as the filter is shown and hidden.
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
	await page.setContent( `<!doctype html><style>:root{--wp--preset--color--primary:#333;--wp--preset--color--surface:#fff;--wp--preset--color--border:#ccc}${ source( 'css/woocommerce.css' ) }</style>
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

const groups = ( page ) => page.$$eval( 'details', ( all ) => all.map( ( d ) => ( {
	name: d.querySelector( 'h3' ).textContent, open: d.open, divider: getComputedStyle( d ).borderTopWidth,
} ) ) );

test( 'a filter WooCommerce hides has no group, and its heading is not shown before or after the script', async () => {
	const inner = `${ heading( 'Brand' ) }${ filter( 'brands', WOO_HIDDEN ) }${ heading( 'Style', 'sgs-filter-open' ) }${ filter( 'styles' ) }`;
	for ( const run of [ false, true ] ) {
		const page = await drawer( inner, run );
		assert.deepEqual( await shown( page ), [ 'Style' ] );
		assert.equal( await page.$$eval( 'details', ( all ) => all.length ), run ? 1 : 0 );
		await page.close();
	}
} );

test( 'a hidden first filter with no heading marked: the first group shown opens, with no divider above it', async () => {
	const inner = `${ heading( 'Brand' ) }${ filter( 'brands', WOO_HIDDEN ) }${ heading( 'Style' ) }${ filter( 'styles' ) }${ heading( 'Colour' ) }${ filter( 'colours' ) }`;
	const page = await drawer( inner );
	assert.deepEqual( await groups( page ), [ { name: 'Style', open: true, divider: '0px' }, { name: 'Colour', open: false, divider: '1px' } ] );
	await page.close();
	const early = await drawer( inner, false );
	assert.equal( await early.$eval( 'h3:nth-of-type(2)', ( el ) => getComputedStyle( el ).borderTopWidth ), '0px' );
	await early.close();
} );

test( 'a marked group whose filter is hidden gives its place to the first group shown', async () => {
	const page = await drawer( `${ heading( 'Brand' ) }${ filter( 'brands' ) }${ heading( 'Style', 'sgs-filter-open' ) }${ filter( 'styles', WOO_HIDDEN ) }` );
	assert.deepEqual( await groups( page ), [ { name: 'Brand', open: true, divider: '0px' } ] );
	await page.close();
} );

test( 'nothing hidden: the first group opens alone, as the marked one does when there is one', async () => {
	for ( const [ mark, opened ] of [ [ '', 'Brand' ], [ 'sgs-filter-open', 'Style' ] ] ) {
		const page = await drawer( `${ heading( 'Brand' ) }${ filter( 'brands' ) }${ heading( 'Style', mark ) }${ filter( 'styles' ) }` );
		assert.deepEqual( ( await groups( page ) ).filter( ( g ) => g.open ).map( ( g ) => g.name ), [ opened ] );
		await page.close();
	}
} );

test( 'a heading with one hidden and one shown filter keeps its group', async () => {
	const inner = `${ heading( 'Fit' ) }${ filter( 'sizes', WOO_HIDDEN ) }${ filter( 'widths' ) }`;
	for ( const run of [ false, true ] ) {
		const page = await drawer( inner, run );
		assert.deepEqual( await shown( page ), [ 'Fit' ] );
		await page.close();
	}
} );

test( 'a group is made and taken apart as WooCommerce shows and hides its filter in place', async () => {
	const page = await drawer( `${ heading( 'Brand', 'sgs-filter-count' ) }${ filter( 'brands', WOO_HIDDEN ) }${ heading( 'Style', 'sgs-filter-count' ) }${ filter( 'styles' ) }` );
	await page.evaluate( () => {
		const drawerEl = document.getElementById( 'sgs-shop-filters' );
		window.rebuilt = 0;
		drawerEl.addEventListener( 'sgs-shop-filters:rebuilt', () => window.rebuilt++ );
		window.sgsShopFiltersAccordion.watch( drawerEl );
	} );
	const swap = ( hide ) => page.evaluate( ( [ hidden, hideStyle ] ) => {
		const [ brand, style ] = document.querySelectorAll( '.wp-block-woocommerce-product-filter-attribute' );
		brand.classList.toggle( hidden, ! hideStyle );
		style.classList.toggle( hidden, hideStyle );
	}, [ WOO_HIDDEN, hide ] );
	await swap( true );
	await page.waitForFunction( () => window.rebuilt === 1 );
	assert.deepEqual( await shown( page ), [ 'Brand' ] );
	await swap( false );
	await page.waitForFunction( () => window.rebuilt === 2 );
	assert.deepEqual( await shown( page ), [ 'Style' ] );
	assert.deepEqual( await page.$$eval( '.wc-block-product-filters__overlay-content > *', ( all ) => all.map( ( el ) => el.tagName ) ), [ 'H3', 'DIV', 'DETAILS' ] );
	assert.equal( await page.$$eval( '[data-sgs-generated]', ( all ) => all.filter( ( el ) => ! el.closest( 'details' ) ).length ), 0 );
	// A heading left loose beside its hidden filter does not make the watcher run again.
	await page.evaluate( () => new Promise( ( done ) => {
		document.querySelector( 'details' ).classList.add( 'touched' );
		requestAnimationFrame( () => requestAnimationFrame( () => requestAnimationFrame( done ) ) );
	} ) );
	assert.equal( await page.evaluate( () => window.rebuilt ), 2 );
	await page.close();
} );
