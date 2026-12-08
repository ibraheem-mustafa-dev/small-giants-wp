/**
 * The theme's look for product cards in the shop layout and the product rail (woocommerce.css) is a default: a card's own
 * setting wins, and a card with no setting keeps the theme's look over the block's, in Chromium, whichever order the
 * theme's, the block's and the card's own styles are printed in.
 *
 * The card's own rules for its ground, corners, body padding, title and price are what the block's render.php prints
 * (scripts/qa/lib/render-css-harness.php); the photo's ratio is written here in the form render.php prints it, as the
 * harness has no photo.
 *
 * Run from the repo root: node --test theme/sgs-theme/tests/shop-card-look.test.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route) and php on the PATH.
 * SGS_WC_CSS=<file> tests another copy of woocommerce.css.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const THEME = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const REPO = path.resolve( THEME, '..', '..' );
const PLUGIN = path.join( REPO, 'plugins', 'sgs-blocks' );
const { chromium } = createRequire( path.join( REPO, 'scripts', 'computed-route', 'package.json' ) )( 'playwright' );

const THEME_CSS = fs.readFileSync( process.env.SGS_WC_CSS || path.join( THEME, 'assets', 'css', 'woocommerce.css' ), 'utf8' );
const BLOCK_CSS = fs.readFileSync( path.join( PLUGIN, 'src', 'blocks', 'product-card', 'style.css' ), 'utf8' );

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
} );

/** The CSS the block prints for one card holding `attrs`, and the card's own class. */
function cardCss( attrs ) {
	const types = JSON.parse( fs.readFileSync( path.join( PLUGIN, 'src', 'blocks', 'product-card', 'block.json' ), 'utf8' ) ).attributes;
	const defaults = Object.fromEntries( Object.entries( types ).filter( ( [ , t ] ) => 'default' in t ).map( ( [ k, t ] ) => [ k, t.default ] ) );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'shop-card-look-' ) );
	fs.writeFileSync( path.join( dir, 'attrs.json' ), JSON.stringify( { ...defaults, ...attrs } ) );
	fs.writeFileSync( path.join( dir, 'content.html' ), '' );
	const out = execFileSync( 'php', [ path.join( PLUGIN, 'scripts', 'qa', 'lib', 'render-css-harness.php' ), '--slug', 'sgs/product-card', '--attrs-file', path.join( dir, 'attrs.json' ), '--content-file', path.join( dir, 'content.html' ) ], { encoding: 'utf8' } );
	fs.rmSync( dir, { recursive: true } );
	const { css } = JSON.parse( out.slice( out.indexOf( '{' ) ) );
	return { css, uid: /\.(sgs-pc-\d+)/.exec( css )[ 1 ] };
}

const corners = ( v ) => ( { topLeft: v, topRight: v, bottomRight: v, bottomLeft: v } );
const SET = { backgroundColour: '#123456', borderRadius: { desktop: corners( '3px' ) }, cardPadding: { top: '7px', right: '7px', bottom: '7px', left: '7px' }, titleFontSize: { desktop: 23 }, titleLineHeight: 2, priceFontSize: { desktop: 31 } };

/** What one card computes in `where`, the styles printed in `order` (T theme, B block, C the card's own). */
async function look( { where, width, set, order } ) {
	const own = cardCss( set ? SET : {} );
	const photo = set ? `.${ own.uid } .product-card__media,.${ own.uid } .sgs-product-card__media-wrap{aspect-ratio:3 / 2;height:auto;}` : '';
	const css = { T: THEME_CSS, B: BLOCK_CSS, C: own.css + photo };
	const page = await browser.newPage( { viewport: { width, height: 900 } } );
	const card = `<div class="sgs-container product-card product-card--live ${ set ? 'product-card--image-sized product-card--image-ratio ' : '' }${ own.uid } wp-block-sgs-product-card"><div class="product-card__media"></div><div class="product-card-body"><h3 class="sgs-product-card__title"><a class="product-card__title-link" href="#">A</a></h3><div class="price-row"><span class="price">1</span></div></div></div>`;
	await page.setContent( `<!doctype html><body class="post-type-archive-product" style="--wp--preset--color--surface-alt:rgb(1, 2, 3);--wp--preset--font-size--large:19px;--wp--custom--border-radius--medium:8px"><div class="${ where }"><div class="wp-block-woocommerce-product-collection"><div class="wc-block-product-template"><div>${ card }</div></div></div></div></body>` );
	for ( const k of order ) {
		await page.addStyleTag( { content: css[ k ] } );
	}
	const got = await page.evaluate( () => {
		const c = document.querySelector( '.product-card' );
		const s = ( q ) => getComputedStyle( q ? c.querySelector( q ) : c );
		return { ground: s().backgroundColor, layer: getComputedStyle( c, '::after' ).backgroundColor, corners: s().borderRadius, direction: s().flexDirection, padding: s( '.product-card-body' ).padding, title: s( '.product-card__title-link' ).fontSize, line: s( '.product-card__title-link' ).lineHeight, price: s( '.price' ).fontSize, ratio: s( '.product-card__media' ).aspectRatio };
	} );
	await page.close();
	return got;
}

const ORDERS = [ 'TBC', 'BTC', 'CBT' ];

test( 'MUST FAIL: a card\'s own corners, ground, padding, title, price and photo ratio win over the theme\'s look, in every order', async () => {
	const want = { corners: '3px', layer: 'rgb(18, 52, 86)', padding: '7px', title: '23px', line: '46px', price: '31px', ratio: '3 / 2' };
	const lost = [];
	for ( const order of ORDERS ) {
		for ( const [ where, width ] of [ [ 'sgs-shop-layout', 1440 ], [ 'sgs-shop-layout', 375 ], [ 'sgs-product-rail', 1440 ] ] ) {
			const got = await look( { where, width, set: true, order } );
			assert.equal( got.direction, 375 === width ? 'row' : 'column', 'the narrow row look is the one tested at 375' );
			const bad = Object.keys( want ).filter( ( k ) => got[ k ] !== want[ k ] );
			if ( bad.length ) {
				lost.push( `${ where } ${ width } ${ order }: ${ bad.map( ( k ) => `${ k } ${ got[ k ] }` ).join( ', ' ) }` );
			}
		}
	}
	assert.deepEqual( lost, [], 'the places and orders where a setting of the card loses' );
} );

test( 'a card with no setting keeps the theme\'s look over the block\'s, in every order', async () => {
	for ( const order of ORDERS ) {
		const wide = await look( { where: 'sgs-shop-layout', width: 1440, set: false, order } );
		assert.deepEqual( [ wide.ground, wide.corners, wide.padding, wide.title, wide.price ], [ 'rgb(1, 2, 3)', '8px', '20px', '20px', '28px' ], order );
		const row = await look( { where: 'sgs-shop-layout', width: 375, set: false, order } );
		assert.deepEqual( [ row.direction, row.ground, row.corners, row.padding, row.title, row.line, row.price, row.ratio ], [ 'row', 'rgb(1, 2, 3)', '8px', '14px 16px', '17px', '22.1px', '19px', '1 / 1' ], order );
		const rail = await look( { where: 'sgs-product-rail', width: 1440, set: false, order } );
		assert.deepEqual( [ rail.ground, rail.corners, rail.padding, rail.title, rail.line, rail.price, rail.ratio ], [ 'rgb(255, 255, 255)', '16px', '12px', '15px', '19.5px', '17px', '1 / 1' ], order );
	}
} );
