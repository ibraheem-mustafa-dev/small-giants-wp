/**
 * The plain shop-filter drawer's close button sits where the draft puts it. The draft's close box is 24px from the drawer's right edge and
 * 20px from its top (Eye Care, 768 and 375; the sheet rules apply below the drawer breakpoint, 768px by default, so the widths here are 500 and 375). The drawer is a modal <dialog>; in the plain look its header's padding is a setting
 * (`--sgs-filter-header-pad-x`, `--sgs-filter-header-pad-y`, and the frame's `--sgs-filter-sheet-border-width`, printed by includes/woocommerce/shop-settings/css.php from
 * sgsShopHeaderPaddingInline, sgsShopHeaderPaddingBlock and sgsShopDrawerFrameWidth) with the theme's 20px and 16px as the unset default, and the dialog's 1px frame (which pushes the header in) is a setting too, 0 for none. The page is the theme's real woocommerce.css and shop-filters-drawer.css around a real modal dialog.
 *
 * Run from the repo root: node --test theme/sgs-theme/tests/shop-filters-plain-header.test.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route) and php on the PATH.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const require = createRequire( path.join( REPO, 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );

const CSS_DIR = path.join( HERE, '..', 'assets', 'css' );
const THEME_CSS = [ 'woocommerce.css', 'shop-filters-drawer.css' ].map( ( f ) => fs.readFileSync( path.join( CSS_DIR, f ), 'utf8' ) ).join( '\n' );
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

const cssFor = ( attrs ) => execFileSync( 'php', [ RUNNER, '--print', 'woocommerce/product-filters', JSON.stringify( attrs ) ], { encoding: 'utf8' } );

/** The close box's distance from the open modal's right and top edges, with the plain look on or off and the saved settings applied. */
async function closeOffsets( width, { plain = true, attrs = {} } = {} ) {
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	const css = cssFor( attrs );
	await page.setContent( `<!doctype html><html><head><style>${ THEME_CSS }</style><style>${ css }</style><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head>
<body class="is-enhanced ${ plain ? 'sgs-shop-filters-plain' : '' }"><div class="${ css ? `${ MARKER } ${ SCOPE }` : '' }"></div>
<dialog id="sgs-shop-filters" class="sgs-shop-filters"><div class="sgs-shop-filters__header"><h2 class="sgs-shop-filters__heading">Filters</h2>
<button type="button" class="sgs-shop-filters__close" aria-label="Close filters"><svg width="20" height="20" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/></svg></button></div></dialog></body></html>` );
	const got = await page.evaluate( async () => {
		const dlg = document.querySelector( 'dialog' );
		dlg.showModal();
		await new Promise( ( r ) => requestAnimationFrame( () => requestAnimationFrame( r ) ) );
		const d = dlg.getBoundingClientRect();
		const b = document.querySelector( '.sgs-shop-filters__close' ).getBoundingClientRect();
		return { fromRight: Math.round( ( d.right - b.right ) * 10 ) / 10, fromTop: Math.round( ( b.top - d.top ) * 10 ) / 10, border: getComputedStyle( dlg ).borderTopWidth, w: Math.round( b.width ) };
	} );
	await page.close();
	return got;
}

for ( const width of [ 500, 375 ] ) {
	test( `MUST FAIL: with the header padding set to the draft's 24px and 20px the close box sits 24px from the right and 20px from the top at ${ width }`, async () => {
		const set = await closeOffsets( width, { attrs: { sgsShopHeaderPaddingInline: { desktop: '24px' }, sgsShopHeaderPaddingBlock: { desktop: '20px' }, sgsShopDrawerFrameWidth: { desktop: '0px' } } } );
		assert.deepEqual( { fromRight: set.fromRight, fromTop: set.fromTop }, { fromRight: 24, fromTop: 20 } );
		assert.equal( set.border, '0px', 'a frame of 0 draws none' );
	} );

	test( `control: nothing set keeps the theme's 20px and 16px padding, and the dialog keeps its 1px frame, at ${ width }`, async () => {
		const unset = await closeOffsets( width );
		assert.deepEqual( { fromRight: unset.fromRight, fromTop: unset.fromTop, border: unset.border }, { fromRight: 21, fromTop: 17, border: '1px' }, 'the frame still pushes the header 1px in until the setting is 0' );
		const other = await closeOffsets( width, { plain: false } );
		assert.equal( other.border, '1px', 'a site without the plain look keeps the dialog frame it had' );
	} );
}
