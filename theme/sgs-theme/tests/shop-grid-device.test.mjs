/**
 * The shop grid's per-device settings and the filter drawer's close icon settings, in Chromium on
 * tests/fixtures/shop-grid-device.html (the theme's real woocommerce.css plus the CSS and body classes the theme prints
 * for saved Customizer values, through tests/run-shop-grid-device-standalone.php --print / --classes).
 *
 * - Off by default: with no new setting saved, and with the old single values saved, every grid property computes exactly
 *   what the stylesheet before the per-device settings (the drawer-breakpoint commit's) computed, at 375, 768 and 1440.
 * - Fixed counts and gaps per device (a shop whose draft fixes 2 columns below 768 and 3 from 768, gaps 14, 22 and 28)
 *   and per-device minimums on the automatic grid (a draft whose cards are narrower below 768) compute as set.
 * - A count of 2 or more keeps the cards upright in a narrow grid; without it the same grid shows one-a-row strips.
 * - The close icon's size and thickness compute as set and as before when unset.
 *
 * Run from the repo root through a heavy slot: node scripts/computed-route/tools/heavy-slot.mjs run theme-shop-grid -- "node --test theme/sgs-theme/tests/shop-grid-device.test.mjs"
 * Needs Playwright's Chromium (installed under scripts/computed-route), php and git on the PATH.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const THEME = path.resolve( HERE, '..' );
const REPO = path.resolve( THEME, '..', '..' );
const require = createRequire( path.join( REPO, 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );

const FIXTURE = pathToFileURL( path.join( HERE, 'fixtures', 'shop-grid-device.html' ) ).href;
// woocommerce.css before the per-device settings (the commit that moved the drawer breakpoint to 768).
const BEFORE = '6df6bd782';
const RUNNER = path.join( HERE, 'run-shop-grid-device-standalone.php' );
const WIDTHS = [ 375, 768, 1440 ];

let browser;
let beforeCss;
before( async () => {
	browser = await chromium.launch();
	beforeCss = execFileSync( 'git', [ '-C', REPO, 'show', `${ BEFORE }:theme/sgs-theme/assets/css/woocommerce.css` ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 } );
} );
after( async () => {
	await browser?.close();
} );

const printed = ( mods ) => execFileSync( 'php', [ RUNNER, '--print', JSON.stringify( mods ) ], { encoding: 'utf8' } );
const classesFor = ( mods ) => execFileSync( 'php', [ RUNNER, '--classes', JSON.stringify( mods ) ], { encoding: 'utf8' } ).trim();

/** The fixture at a width with the stylesheet, the printed CSS and the body classes for `mods`; `old` swaps in the old stylesheet and prints only the old single-value variables the way the old theme did. */
async function open( width, mods, { old = false } = {} ) {
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	await page.goto( FIXTURE );
	const extra = classesFor( mods );
	const css = printed( mods );
	await page.evaluate( ( { text, oldText, classes } ) => {
		const link = document.getElementById( 'sgs-woocommerce-css' );
		const style = document.createElement( 'style' );
		style.textContent = ( oldText ?? '' ) + '\n' + text;
		if ( oldText ) {
			link.replaceWith( style );
		} else {
			link.after( style );
		}
		document.body.className += ' ' + classes;
	}, { text: css, oldText: old ? beforeCss : null, classes: extra } );
	return page;
}

/** The grid's computed layout: columns in the first row, both gaps, and the card strip direction. */
const layout = ( page ) => page.evaluate( () => {
	const grid = document.querySelector( '.wc-block-product-template' );
	const cs = getComputedStyle( grid );
	const cards = [ ...grid.children ];
	const top = cards[ 0 ].getBoundingClientRect().top;
	return {
		columns: cards.filter( ( c ) => Math.abs( c.getBoundingClientRect().top - top ) < 1 ).length,
		template: cs.gridTemplateColumns,
		columnGap: cs.columnGap,
		rowGap: cs.rowGap,
		gridWidth: Math.round( grid.getBoundingClientRect().width ),
		cardDirection: getComputedStyle( grid.querySelector( '.product-card' ) ).flexDirection,
	};
} );

/** What the old stylesheet computes with the same single-value settings (the drawer commit's theme printed only those). */
const SINGLE = { sgs_shop_card_min_width: '300', sgs_shop_col_gap: '30', sgs_shop_row_gap: '20' };
const OLD_PRINTS = ':root{--sgs-shop-card-min-setting:300px;--sgs-shop-col-gap-setting:30px;--sgs-shop-row-gap-setting:20px;}';

for ( const [ label, mods, narrow ] of [
	[ 'nothing saved', {}, false ],
	[ 'the old single values saved', SINGLE, false ],
	[ 'the old single values and the narrow-grid setting saved', { ...SINGLE, sgs_shop_narrow_layout: 'grid' }, true ],
	[ 'the old phone gap saved', { sgs_shop_gap_phone: '8' }, false ],
] ) {
	for ( const width of WIDTHS ) {
		test( `off by default (${ label }, ${ width }px): the grid computes what the old stylesheet computed`, async () => {
			const now = await open( width, mods );
			const was = await open( width, {}, { old: true } );
			// The old theme printed the single values and the phone gap itself; reproduce that on the old page.
			await was.evaluate( ( { single, phone, narrowOn } ) => {
				const style = document.createElement( 'style' );
				style.textContent = single + phone;
				document.head.append( style );
				if ( narrowOn ) {
					document.body.classList.add( 'sgs-shop-narrow-grid' );
				}
			}, {
				single: Object.keys( mods ).some( ( k ) => k.startsWith( 'sgs_shop_card' ) || k.startsWith( 'sgs_shop_col' ) ) ? OLD_PRINTS : '',
				phone: mods.sgs_shop_gap_phone ? `:root{--sgs-shop-gap-phone-setting:${ mods.sgs_shop_gap_phone }px}` : '',
				narrowOn: narrow,
			} );
			if ( narrow ) {
				await now.evaluate( () => document.body.classList.add( 'sgs-shop-narrow-grid' ) );
			}
			if ( mods.sgs_shop_gap_phone ) {
				await now.evaluate( ( g ) => {
					const style = document.createElement( 'style' );
					style.textContent = `:root{--sgs-shop-gap-phone-setting:${ g }px}`;
					document.head.append( style );
				}, mods.sgs_shop_gap_phone );
			}
			if ( Object.keys( mods ).some( ( k ) => k.startsWith( 'sgs_shop_card' ) || k.startsWith( 'sgs_shop_col' ) ) ) {
				await now.evaluate( ( css ) => {
					const style = document.createElement( 'style' );
					style.textContent = css;
					document.head.append( style );
				}, OLD_PRINTS );
			}
			assert.deepEqual( await layout( now ), await layout( was ) );
			await now.close();
			await was.close();
		} );
	}
}

test( 'a draft that fixes 2 columns below 768 and 3 from 768, with gaps 14, 22 and 28, computes as drawn', async () => {
	const mods = {
		sgs_shop_columns: '3', sgs_shop_columns_tablet: '3', sgs_shop_columns_mobile: '2',
		sgs_shop_col_gap: '28', sgs_shop_col_gap_tablet: '22', sgs_shop_col_gap_mobile: '14',
		sgs_shop_row_gap: '28', sgs_shop_row_gap_tablet: '22', sgs_shop_row_gap_mobile: '14',
	};
	const want = { 375: [ 2, '14px', '14px' ], 768: [ 3, '22px', '22px' ], 1440: [ 3, '28px', '28px' ] };
	for ( const width of WIDTHS ) {
		const page = await open( width, mods );
		const got = await layout( page );
		assert.deepEqual( [ got.columns, got.columnGap, got.rowGap ], want[ width ], `at ${ width }: ${ JSON.stringify( got ) }` );
		assert.equal( got.template.split( ' ' ).length, want[ width ][ 0 ], `at ${ width } the template has ${ want[ width ][ 0 ] } tracks: ${ got.template }` );
		await page.close();
	}
} );

test( 'a count wins over the narrow-grid setting and over the wide container rule', async () => {
	const page = await open( 1440, { sgs_shop_columns: '3', sgs_shop_narrow_layout: 'grid' } );
	const got = await layout( page );
	assert.equal( got.columns, 3, JSON.stringify( got ) );
	await page.close();
	// At 1440 the fixture's grid is 1400px wide: past the 1280px container rule that gives 4 columns when no count is set.
	const plain = await open( 1440, {} );
	assert.equal( ( await layout( plain ) ).columns, 4, 'no count: the wide container rule still gives 4' );
	await plain.close();
} );

test( 'per-device minimum card widths and gaps on the automatic grid: the column count follows each device\'s minimum', async () => {
	const mods = {
		sgs_shop_card_min_width: '250', sgs_shop_card_min_width_mobile: '150',
		sgs_shop_col_gap: '18', sgs_shop_col_gap_mobile: '10',
	};
	// Grid width is the viewport less 40: 335, 728, 1400. Columns = floor((width + gap) / (min + gap)).
	const want = { 375: Math.floor( ( 335 + 10 ) / ( 150 + 10 ) ), 768: Math.floor( ( 728 + 18 ) / ( 250 + 18 ) ) };
	for ( const width of [ 375, 768 ] ) {
		const page = await open( width, mods );
		const got = await layout( page );
		assert.equal( got.columns, want[ width ], `at ${ width }: ${ JSON.stringify( got ) }` );
		assert.equal( got.columnGap, 375 === width ? '10px' : '18px' );
		await page.close();
	}
	// Without the mobile minimum the 250px desktop minimum holds at 375 (one column), and the gap is the old 16px.
	const old = await open( 375, { sgs_shop_card_min_width: '250', sgs_shop_col_gap: '18' } );
	const oldGot = await layout( old );
	assert.deepEqual( [ oldGot.columns, oldGot.columnGap ], [ 1, '16px' ] );
	await old.close();
} );

test( 'a tablet minimum carries down to mobile, a mobile one stops at 768', async () => {
	const mods = { sgs_shop_card_min_width: '300', sgs_shop_card_min_width_tablet: '200' };
	for ( const [ width, grid ] of [ [ 375, 335 ], [ 768, 728 ], [ 1440, 1400 ] ] ) {
		const page = await open( width, mods );
		const got = await layout( page );
		const min = 1440 === width ? 300 : 200;
		assert.equal( got.columns, 1440 === width ? 4 : Math.floor( ( grid + 24 ) / ( min + 24 ) ), `at ${ width }: ${ JSON.stringify( got ) }` );
		await page.close();
	}
} );

test( 'a mobile count of 2 keeps the cards upright in the narrow grid; the same grid set by a minimum width shows one-a-row strips', async () => {
	const fixed = await open( 375, { sgs_shop_columns_mobile: '2' } );
	const fixedGot = await layout( fixed );
	assert.equal( fixedGot.columns, 2 );
	assert.notEqual( fixedGot.cardDirection, 'row', 'upright cards under a fixed count of 2' );
	await fixed.close();
	const auto = await open( 375, { sgs_shop_card_min_width_mobile: '150' } );
	const autoGot = await layout( auto );
	assert.equal( autoGot.columns, 2 );
	assert.equal( autoGot.cardDirection, 'row', 'the old one-a-row strip under the automatic grid (set sgs_shop_narrow_layout for upright cards)' );
	await auto.close();
} );

test( 'the filter drawer close icon: 20px and a line of 2 until a size and a thickness are set', async () => {
	const icon = ( page ) => page.evaluate( () => {
		const cs = getComputedStyle( document.querySelector( '.sgs-shop-filters__close svg' ) );
		return { width: cs.width, height: cs.height, strokeWidth: cs.strokeWidth };
	} );
	const unset = await open( 375, {} );
	assert.deepEqual( await icon( unset ), { width: '20px', height: '20px', strokeWidth: '2px' } );
	await unset.close();
	const css = execFileSync( 'php', [ path.join( HERE, 'run-shop-filter-close-standalone.php' ), '--print', JSON.stringify( { sgs_shop_filter_close_size: '28', sgs_shop_filter_close_stroke: '3' } ) ], { encoding: 'utf8' } );
	const page = await open( 375, {} );
	await page.evaluate( ( text ) => {
		const style = document.createElement( 'style' );
		style.textContent = text;
		document.head.append( style );
	}, css );
	assert.deepEqual( await icon( page ), { width: '28px', height: '28px', strokeWidth: '3px' } );
	await page.close();
} );
