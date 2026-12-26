/**
 * The shop settings that moved onto the shop template's blocks, painted in Chromium on tests/fixtures/shop-grid-device.html
 * (the theme's real woocommerce.css around the shop's product list and filter drawer header). The CSS under test is what the
 * plugin's builders print for a block's saved attributes (includes/woocommerce/shop-settings/css.php, through
 * tests/run-shop-block-settings-standalone.php --print), with the block's scope classes put on the fixture element the block's
 * root is.
 *
 * - Unset, a block prints nothing, so the page computes what it computed before the settings moved (the sections below
 *   compare the layout with and without an empty block).
 * - Set, the product list's gaps, column counts and minimum card width compute as set at 375, 768 and 1440; the drawer's close
 *   icon and the panel heading take their block's size (the block sits beside the header, so the rule is set on the page root).
 *
 * Run from the repo root: node --test theme/sgs-theme/tests/shop-block-settings.test.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route) and php on the PATH.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const require = createRequire( path.join( REPO, 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );

const FIXTURE = pathToFileURL( path.join( HERE, 'fixtures', 'shop-grid-device.html' ) ).href;
const RUNNER = path.join( HERE, 'run-shop-block-settings-standalone.php' );
const SCOPE = 'sgs-shop-set-test';
const MARKER = 'sgs-shop-set';

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
} );

const cssFor = ( block, attrs ) => execFileSync( 'php', [ RUNNER, '--print', block, JSON.stringify( attrs ) ], { encoding: 'utf8' } );

/** The fixture at a width with a block's printed CSS applied; `scoped` is the selector of the element that is the block's root. */
async function open( width, block, attrs, scoped, bodyClasses = '' ) {
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	await page.goto( FIXTURE );
	const css = cssFor( block, attrs );
	await page.evaluate( ( { text, selector, marker, scope, classes } ) => {
		const root = document.querySelector( selector );
		if ( text !== '' ) {
			root.classList.add( marker, scope );
		}
		const style = document.createElement( 'style' );
		style.textContent = text;
		document.head.append( style );
		document.body.className += ' ' + classes;
	}, { text: css, selector: scoped, marker: MARKER, scope: SCOPE, classes: bodyClasses } );
	return page;
}

const layout = ( page ) => page.evaluate( () => {
	const grid = document.querySelector( '.wc-block-product-template' );
	const cs = getComputedStyle( grid );
	const top = grid.children[ 0 ].getBoundingClientRect().top;
	return {
		columns: [ ...grid.children ].filter( ( c ) => Math.abs( c.getBoundingClientRect().top - top ) < 1 ).length,
		columnGap: cs.columnGap,
		rowGap: cs.rowGap,
		cardDirection: getComputedStyle( grid.querySelector( '.product-card' ) ).flexDirection,
	};
} );

const LIST = '.wc-block-product-template';

test( 'an unset product list block prints nothing and the grid computes as before', async () => {
	assert.equal( cssFor( 'woocommerce/product-template', {} ), '' );
	assert.equal( cssFor( 'woocommerce/product-filters', {} ), '' );
	for ( const width of [ 375, 768, 1440 ] ) {
		const empty = await open( width, 'woocommerce/product-template', {}, LIST );
		const plain = await browser.newPage( { viewport: { width, height: 900 } } );
		await plain.goto( FIXTURE );
		assert.deepEqual( await layout( empty ), await layout( plain ), `at ${ width }` );
		await empty.close();
		await plain.close();
	}
} );

test( 'the product list gaps compute per device from the block', async () => {
	const attrs = { sgsShopGridGap: { desktop: '28px 30px', tablet: '22px', mobile: '14px' } };
	const want = { 375: [ '14px', '14px' ], 768: [ '22px', '22px' ], 1440: [ '30px', '28px' ] };
	for ( const width of [ 375, 768, 1440 ] ) {
		const page = await open( width, 'woocommerce/product-template', attrs, LIST );
		const got = await layout( page );
		assert.deepEqual( [ got.columnGap, got.rowGap ], want[ width ], `at ${ width }: ${ JSON.stringify( got ) }` );
		await page.close();
	}
} );

test( 'a list carrying a saved grid setting takes the grid rule with no shop layout around it', async () => {
	const attrs = { sgsShopGridGap: { desktop: '28px', tablet: '22px', mobile: '14px' } };
	for ( const [ width, gap ] of [ [ 375, '14px' ], [ 768, '22px' ], [ 1440, '28px' ] ] ) {
		const page = await open( width, 'woocommerce/product-template', attrs, LIST );
		await page.evaluate( () => document.querySelectorAll( '.sgs-shop-layout' ).forEach( ( el ) => el.classList.remove( 'sgs-shop-layout' ) ) );
		assert.equal( ( await layout( page ) ).columnGap, gap, `at ${ width }` );
		assert.equal( await page.evaluate( () => getComputedStyle( document.querySelector( '.wc-block-product-template' ) ).display ), 'grid' );
		await page.close();
	}
} );

test( 'a block column count fixes the grid on its device and carries down', async () => {
	const attrs = { sgsShopGridColumns: { desktop: 3, mobile: 2 } };
	const want = { 375: 2, 768: 3, 1440: 3 };
	for ( const width of [ 375, 768, 1440 ] ) {
		const page = await open( width, 'woocommerce/product-template', attrs, LIST );
		const got = await layout( page );
		assert.equal( got.columns, want[ width ], `at ${ width }: ${ JSON.stringify( got ) }` );
		await page.close();
	}
} );

test( 'a block minimum card width sets the automatic grid, a mobile one stops at 768', async () => {
	const attrs = { sgsShopCardMinWidth: { desktop: '250px', mobile: '150px' }, sgsShopGridGap: { desktop: '18px', mobile: '10px' } };
	// Grid width is the viewport less 40: 335, 728. Columns = floor((width + gap) / (min + gap)).
	const want = { 375: Math.floor( ( 335 + 10 ) / ( 150 + 10 ) ), 768: Math.floor( ( 728 + 18 ) / ( 250 + 18 ) ) };
	for ( const width of [ 375, 768 ] ) {
		const page = await open( width, 'woocommerce/product-template', attrs, LIST );
		const got = await layout( page );
		assert.equal( got.columns, want[ width ], `at ${ width }: ${ JSON.stringify( got ) }` );
		await page.close();
	}
} );

test( 'the drawer close icon and the panel heading take the filter block\'s sizes', async () => {
	const read = ( page ) => page.evaluate( () => {
		const icon = getComputedStyle( document.querySelector( '.sgs-shop-filters__close svg' ) );
		return { width: icon.width, strokeWidth: icon.strokeWidth, heading: getComputedStyle( document.querySelector( '.sgs-shop-filters__heading' ) ).fontSize };
	} );
	// The filter block sits beside the header in the template; the fixture has none, so give it one inside the aside.
	const withBlock = async ( attrs ) => {
		const page = await browser.newPage( { viewport: { width: 375, height: 900 } } );
		await page.goto( FIXTURE );
		const css = cssFor( 'woocommerce/product-filters', attrs );
		await page.evaluate( ( { text, marker, scope } ) => {
			const block = document.createElement( 'div' );
			block.className = 'wp-block-woocommerce-product-filters ' + ( text ? marker + ' ' + scope : '' );
			document.querySelector( '.sgs-shop-filters' ).append( block );
			const style = document.createElement( 'style' );
			style.textContent = text;
			document.head.append( style );
		}, { text: css, marker: MARKER, scope: SCOPE } );
		return page;
	};
	const unset = await withBlock( {} );
	const before = await read( unset );
	assert.deepEqual( [ before.width, before.strokeWidth ], [ '20px', '2px' ] );
	await unset.close();
	const set = await withBlock( { sgsShopCloseIconSize: { desktop: '28px' }, sgsShopCloseIconStrokeWidth: '3', sgsShopHeadingSize: { desktop: '30px' } } );
	const got = await read( set );
	assert.deepEqual( [ got.width, got.strokeWidth, got.heading ], [ '28px', '3px', '30px' ] );
	await set.close();
} );

test( 'a block column count wins over the narrow-grid body class and over the wide container rule', async () => {
	const page = await open( 1440, 'woocommerce/product-template', { sgsShopGridColumns: { desktop: 3 } }, LIST, 'sgs-shop-narrow-grid' );
	assert.equal( ( await layout( page ) ).columns, 3 );
	await page.close();
	// At 1440 the fixture's grid is 1400px wide: past the 1280px container rule that gives 4 columns when no count is set.
	const plain = await open( 1440, 'woocommerce/product-template', {}, LIST );
	assert.equal( ( await layout( plain ) ).columns, 4, 'no count: the wide container rule still gives 4' );
	await plain.close();
} );

test( 'a mobile count of 2 keeps the cards upright in the narrow grid; the same grid set by a minimum width shows one-a-row strips', async () => {
	// The theme adds `sgs-shop-cards-upright` to <body> when the product list block carries a count of 2 or more (add_shop_grid_device_body_class).
	const fixed = await open( 375, 'woocommerce/product-template', { sgsShopGridColumns: { mobile: 2 } }, LIST, 'sgs-shop-cards-upright' );
	const fixedGot = await layout( fixed );
	assert.equal( fixedGot.columns, 2 );
	assert.notEqual( fixedGot.cardDirection, 'row', 'upright cards under a fixed count of 2' );
	await fixed.close();
	const auto = await open( 375, 'woocommerce/product-template', { sgsShopCardMinWidth: { mobile: '150px' } }, LIST );
	const autoGot = await layout( auto );
	assert.equal( autoGot.columns, 2 );
	assert.equal( autoGot.cardDirection, 'row', 'the one-a-row strip under the automatic grid' );
	await auto.close();
} );
