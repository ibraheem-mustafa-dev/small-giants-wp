// Fix card R194 (Bean's ruling D-12, option 2): build the site-wide tick box token (Spec 32 FR-32-31, theme/sgs-theme/assets/css/choice-controls.css)
// after closing its four open faults, then Eye Care opts in. One test per fault, each rendered in headless Chromium from the real theme stylesheets
// (choice-controls.css and woocommerce.css) with the body class a site that opted in gets (`sgs-choice-controls`), plus Eye Care's token value.
//   1  A palette accent can fall under the 3:1 a ticked box needs on white (Indus's gold is 1.68:1): a site sets the `accent` token, and Eye Care's
//      explicit #141414 is what paints. The default stays the palette's accent, so Mama's (live, opted in with size only) renders as before.
//   2  The rule that makes the checkbox label an inline row pulls Eye Care's "Log in" button up beside "Remember me": under `labelLayout: row` (the body
//      class `sgs-choice-controls--label-row`) the button sits below; without the token the label stays the inline row (Mama's unchanged).
//   3  A ticked shop-filter box shows the native tick and WooCommerce's drawn tick together: WooCommerce's
//      `input[type=checkbox].…__input:checked + .…__mark { display: block }` (specificity 0,4,1, copied from the Eye Care clone's served CSS) beats the hiding rule.
//   4  The 22px minimum height fights a saved sgsShopListBoxSize under 22 (the shop filter's `--sgs-filter-box-size`): a 16px box must be 16px high.
//   5  Eye Care's snapshot carries settings.custom.choiceControls from the draft's own native tick boxes (accent-color #141414; 16px and 18px boxes).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const read = ( rel ) => fs.readFileSync( path.join( REPO, rel ), 'utf8' );
const CHOICE_CSS = read( 'theme/sgs-theme/assets/css/choice-controls.css' );
const WOO_CSS = read( 'theme/sgs-theme/assets/css/woocommerce.css' );
// WooCommerce's own rule that shows its drawn tick, as the Eye Care clone serves it.
const WC_MARK_RULE = 'input[type=checkbox].wc-block-product-filter-checkbox-list__input:checked+.wc-block-product-filter-checkbox-list__mark{display:block;pointer-events:none}';

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

async function render( bodyHtml, { vars = '', bodyClass = 'sgs-choice-controls' } = {} ) {
	const page = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await page.setContent( `<!doctype html><html><head><style>:root{${ vars }}</style><style>${ WC_MARK_RULE }</style><style>${ CHOICE_CSS }</style><style>${ WOO_CSS }</style></head><body class="${ bodyClass }" style="margin:0;background:#fff">${ bodyHtml }</body></html>` );
	return page;
}

const channels = ( css ) => {
	const m = css.match( /(?:rgba?|color)\(\s*(?:srgb\s+)?([\d.\s,/%-]+)\)/ );
	if ( ! m ) return null;
	const n = m[ 1 ].split( /[\s,/]+/ ).filter( Boolean ).map( Number );
	return css.startsWith( 'color(' ) ? n.slice( 0, 3 ).map( ( v ) => v * 255 ) : n.slice( 0, 3 );
};
const lum = ( rgb ) => {
	const [ r, g, b ] = rgb.map( ( v ) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ( ( s + 0.055 ) / 1.055 ) ** 2.4; } );
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOnWhite = ( rgb ) => 1.05 / ( lum( rgb ) + 0.05 );

const eyeCareToken = () => JSON.parse( read( 'sites/eye-care-ward-end/theme-snapshot.json' ) ).settings.custom.choiceControls;
const accentUsed = async ( vars ) => {
	const page = await render( '<input id="b" type="checkbox" checked>', { vars } );
	const used = await page.evaluate( () => getComputedStyle( document.getElementById( 'b' ) ).accentColor );
	await page.close();
	return used;
};

test( 'MUST FAIL (fault 1): Eye Care\'s explicit accent token paints its ticked box, and the token reads on white at 3:1 or better', async () => {
	const token = eyeCareToken();
	// A palette accent as light as Indus's gold sits behind the token: the token, not the palette, must paint.
	const used = await accentUsed( `--wp--preset--color--accent:#D8CA50;--wp--custom--choice-controls--size:${ token?.size };--wp--custom--choice-controls--accent:${ token?.accent };` );
	const rgb = channels( used );
	assert.ok( rgb, `cannot read the box's accent-color ${ used } (Eye Care's token is ${ JSON.stringify( token ) })` );
	assert.deepEqual( rgb.map( Math.round ), [ 20, 20, 20 ], `the ticked box is ${ used }, not Eye Care's #141414` );
	const ratio = contrastOnWhite( rgb );
	assert.ok( ratio >= 3, `the ticked box is ${ used } on white: ${ ratio.toFixed( 2 ) }:1, WCAG 1.4.11 asks 3:1` );
} );

test( 'negative control (fault 1): with no accent token the box takes the palette accent, as on main (Mama\'s, live, opts in with size only)', async () => {
	const used = await accentUsed( '--wp--preset--color--accent:#D8CA50;--wp--custom--choice-controls--size:22px;' );
	assert.deepEqual( channels( used ).map( Math.round ), [ 216, 202, 80 ], `the default accent is ${ used }, not the palette's #D8CA50` );
} );

const LOGIN = '<form class="woocommerce-form woocommerce-form-login"><p class="form-row"><label class="woocommerce-form__label woocommerce-form__label-for-checkbox woocommerce-form-login__rememberme"><input class="woocommerce-form__input woocommerce-form__input-checkbox" type="checkbox" name="rememberme" value="forever"> <span>Remember me</span></label><button type="submit" class="woocommerce-button button woocommerce-form-login__submit">Log in</button></p></form>';
const loginRow = async ( bodyClass ) => {
	const page = await render( LOGIN, { bodyClass } );
	const r = await page.evaluate( () => {
		const l = document.querySelector( '.woocommerce-form__label-for-checkbox' ).getBoundingClientRect();
		const b = document.querySelector( '.woocommerce-form-login__submit' ).getBoundingClientRect();
		return { labelBottom: l.bottom, buttonTop: b.top, labelDisplay: getComputedStyle( document.querySelector( '.woocommerce-form__label-for-checkbox' ) ).display };
	} );
	await page.close();
	return r;
};

test( 'MUST FAIL (fault 2): with labelLayout row the checkbox label does not pull the Log in button up beside Remember me', async () => {
	const r = await loginRow( 'sgs-choice-controls sgs-choice-controls--label-row' );
	assert.ok( r.buttonTop >= r.labelBottom - 1, `Log in starts at y ${ r.buttonTop } but Remember me ends at y ${ r.labelBottom } (label display ${ r.labelDisplay }): they share a row` );
} );

test( 'negative control (fault 2): without labelLayout the label stays the inline row, as on main (Mama\'s unchanged)', async () => {
	const r = await loginRow( 'sgs-choice-controls' );
	assert.equal( r.labelDisplay, 'inline-flex' );
	assert.ok( r.buttonTop < r.labelBottom - 1, `Log in starts at y ${ r.buttonTop } below Remember me (ends ${ r.labelBottom }): the default row changed` );
} );

test( 'MUST FAIL (fault 3): a ticked shop-filter box shows no WooCommerce drawn tick beside the native one', async () => {
	const page = await render( '<div class="sgs-shop-filters"><div class="wc-block-product-filter-checkbox-list"><label><input class="wc-block-product-filter-checkbox-list__input" type="checkbox" checked><span class="wc-block-product-filter-checkbox-list__mark"></span> Frames</label></div></div>' );
	const shown = await page.evaluate( () => getComputedStyle( document.querySelector( '.wc-block-product-filter-checkbox-list__mark' ) ).display );
	await page.close();
	assert.equal( shown, 'none', `WooCommerce's drawn tick is display ${ shown } on a ticked filter box, so two ticks show` );
} );

test( 'MUST FAIL (fault 4): a shop filter box set under 22px (sgsShopListBoxSize) is that size high, not held at the 22px minimum', async () => {
	const page = await render( '<div class="sgs-shop-filters" style="--sgs-filter-box-size:16px"><div class="wc-block-product-filter-checkbox-list"><label><input class="wc-block-product-filter-checkbox-list__input" type="checkbox"> Frames</label></div></div>' );
	const box = await page.evaluate( () => { const r = document.querySelector( 'input' ).getBoundingClientRect(); return { w: r.width, h: r.height }; } );
	await page.close();
	assert.deepEqual( box, { w: 16, h: 16 }, `the filter box is ${ box.w }x${ box.h } with sgsShopListBoxSize 16px` );
} );

test( 'negative control: with no box size set the filter box takes the site size (22px)', async () => {
	const page = await render( '<div class="sgs-shop-filters"><div class="wc-block-product-filter-checkbox-list"><label><input class="wc-block-product-filter-checkbox-list__input" type="checkbox"> Frames</label></div></div>' );
	const h = await page.evaluate( () => document.querySelector( 'input' ).getBoundingClientRect().height );
	await page.close();
	assert.equal( h, 22 );
} );

test( 'MUST FAIL (fault 5): Eye Care\'s snapshot opts in with the draft\'s own tick box: accent #141414, a 16px or 18px box and the label on its own row', () => {
	const snap = JSON.parse( read( 'sites/eye-care-ward-end/theme-snapshot.json' ) );
	const token = snap.settings.custom.choiceControls;
	assert.ok( token && 'object' === typeof token, `settings.custom.choiceControls is ${ JSON.stringify( token ) }` );
	assert.equal( String( token.accent || '' ).toLowerCase(), '#141414', `accent is ${ token.accent } (the draft's tick boxes carry accent-color #141414)` );
	assert.ok( [ '16px', '18px' ].includes( token.size ), `size is ${ token.size } (the draft's boxes are 16px in the sign-in and filters, 18px at checkout)` );
	assert.equal( token.labelLayout, 'row', `labelLayout is ${ token.labelLayout } (the draft's Log in button sits below Remember me)` );
} );
