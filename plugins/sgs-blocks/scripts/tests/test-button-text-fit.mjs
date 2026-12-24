/**
 * sgs/button "Shrink to fit, smallest size" in a real layout engine: the block's stylesheet and the fit module on markup
 * shaped like the render, with an instance rule that asks for wrapping (the fit's one line must beat it).
 *
 * The room is set from the measured words so that, as on the case this was built for, 222px of words meet 197px of room at a
 * 320px screen. Checked at 320 to 375px and 1440px: all words visible on one line between 14px and 16px; a label that cannot
 * fit at 14px is cut; a short label is untouched; a button in a closed drawer fits when it opens; words grow back; right to
 * left, and a heavier hover weight, still fit. Negative control: without the module the words are cut at 320px.
 *
 * Also the basket drawer's Remove link in the end-of-quantity-line placement: it sits at the foot of its row.
 *
 * Run: node scripts/tests/test-button-text-fit.mjs
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = join( dirname( fileURLToPath( import.meta.url ) ), '..', '..' );
const { chromium } = createRequire( join( PLUGIN, 'package.json' ) )( 'playwright' );
const read = ( path ) => readFileSync( join( PLUGIN, path ), 'utf8' );

const STYLE = read( 'src/blocks/button/style.css' );
const MODULE = read( 'src/shared/text-fit/index.js' );
const WORDS = 'Become A Trade Customer';
const LONG = 'Become A Trade Customer And Open Your Wholesale Account Today';

let failed = 0;
const check = ( ok, what ) => {
	if ( ! ok ) {
		failed++;
	}
	console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ what }` );
};

const button = ( id, words, extra = '' ) =>
	`<a id="${ id }" class="sgs-button sgs-uid" data-sgs-text-fit="14px" href="#" ${ extra }><span class="sgs-button__label">${ words }</span></a>`;

const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${ STYLE }
body { margin: 0; font-family: Arial, sans-serif; }
.col { display: flex; flex-direction: column; align-items: stretch; box-sizing: border-box; width: 100%; }
.sgs-uid.sgs-button { text-wrap: wrap; font-size: 16px; font-weight: 600; padding: 14px 24px; box-sizing: border-box; }
.sgs-uid.sgs-button:hover { font-weight: 800; }
#drawer { display: none; }
</style>
<div class="col">${ button( 'main', WORDS ) }${ button( 'long', LONG ) }${ button( 'short', 'Shop' ) }</div>
<div class="col" dir="rtl">${ button( 'rtl', WORDS ) }</div>
<div class="col" id="drawer">${ button( 'closed', WORDS ) }</div>
<span id="probe" style="font: 600 16px Arial; white-space: nowrap; position: absolute; visibility: hidden">${ WORDS }</span>`;

const browser = await chromium.launch();
try {
	const page = await browser.newPage( { viewport: { width: 320, height: 800 } } );
	await page.setContent( html );
	// The words at their chosen size set the room: 197 of 222 at 320px, growing one for one with the screen.
	const words = await page.evaluate( () => document.getElementById( 'probe' ).getBoundingClientRect().width );
	const spare = 320 - ( words * 197 ) / 222 - 48;
	await page.addStyleTag( { content: `.col { padding: 0 ${ spare / 2 }px; }` } );

	const read1 = ( id ) =>
		page.evaluate( ( target ) => {
			const label = document.querySelector( `#${ target } .sgs-button__label` );
			const range = document.createRange();
			range.selectNodeContents( label );
			return {
				size: parseFloat( getComputedStyle( label ).fontSize ),
				box: label.getBoundingClientRect().width,
				text: range.getBoundingClientRect().width,
				cut: getComputedStyle( label ).textOverflow,
				fitted: label.hasAttribute( 'data-sgs-fitted' ),
				inline: document.getElementById( target ).getAttribute( 'style' ),
				height: label.getBoundingClientRect().height,
				overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			};
		}, id );
	const settle = () => page.evaluate( () => new Promise( ( done ) => requestAnimationFrame( () => requestAnimationFrame( () => setTimeout( done, 20 ) ) ) ) );

	const before = await read1( 'main' );
	check( before.text > before.box + 1 && before.size === 16, `negative control: without the module the words are cut at 320px (${ before.text.toFixed( 1 ) } in ${ before.box.toFixed( 1 ) })` );

	await page.addScriptTag( {
		type: 'module',
		content: `${ MODULE }\ndocument.querySelectorAll( '[data-sgs-text-fit]' ).forEach( ( el ) => watchTextFit( el ) ); window.fitReady = true;`,
	} );
	await page.waitForFunction( () => window.fitReady );

	for ( const width of [ 320, 328, 336, 345, 360, 375, 1440 ] ) {
		await page.setViewportSize( { width, height: 800 } );
		await settle();
		const main = await read1( 'main' );
		check(
			main.text <= main.box + 0.5 && main.size >= 14 && main.size <= 16 && main.height < 24 && main.overflow <= 0,
			`${ width }px: all words on one line at ${ main.size }px (${ main.text.toFixed( 1 ) } in ${ main.box.toFixed( 1 ) })`
		);
		const long = await read1( 'long' );
		const short = await read1( 'short' );
		if ( width < 400 ) {
			check( long.size === 14 && long.text > long.box + 1 && long.cut === 'ellipsis' && long.height < 24, `${ width }px: a label too long at 14px is cut (${ long.size }px, ${ long.text.toFixed( 0 ) } in ${ long.box.toFixed( 0 ) }, ${ long.cut }, ${ long.height.toFixed( 1 ) }px high)` );
		}
		check( short.size === 16 && ! short.fitted, `${ width }px: a short label is untouched` );
		const rtl = await read1( 'rtl' );
		check( rtl.text <= rtl.box + 0.5 && rtl.size >= 14, `${ width }px: right to left fits at ${ rtl.size }px` );
	}

	const wide = await read1( 'main' );
	check( wide.size === 16 && ! wide.fitted && wide.inline === null, 'the words are back at their chosen size when there is room' );

	await page.setViewportSize( { width: 320, height: 800 } );
	await settle();
	await page.evaluate( () => ( document.getElementById( 'drawer' ).style.display = 'flex' ) );
	await settle();
	const opened = await read1( 'closed' );
	check( opened.text <= opened.box + 0.5 && opened.size < 16 && opened.size >= 14, `a button in a drawer closed at load fits when it opens (${ opened.size }px)` );

	await page.setViewportSize( { width: 345, height: 800 } );
	await settle();
	const rest = await read1( 'main' );
	await page.hover( '#main' );
	await settle();
	const hovered = await read1( 'main' );
	check( hovered.size < rest.size && ( hovered.text <= hovered.box + 0.5 || hovered.size === 14 ), `a heavier hover weight refits (${ rest.size }px to ${ hovered.size }px, ${ hovered.text.toFixed( 1 ) } in ${ hovered.box.toFixed( 1 ) })` );

	// A button narrower than its words inside a row does not push past the row.
	await page.setContent( `<style>${ STYLE } body{margin:0;font:600 16px Arial} .row{display:flex;width:150px} .sgs-uid.sgs-button{padding:14px 24px}</style><div class="row">${ button( 'tight', WORDS ) }</div>` );
	const row = await page.evaluate( () => document.getElementById( 'tight' ).getBoundingClientRect().width );
	check( row <= 150.5, `in a flex row the button keeps to the row (${ row.toFixed( 1 ) }px of 150px)` );

	const cart = read( 'src/blocks/cart/style.css' );
	await page.setContent( `<style>${ cart } body{margin:0;font:14px Arial} .sgs-cart__item-row{width:320px} .qty{height:40px;width:90px}</style>
<div class="sgs-cart__panel"><div class="sgs-cart__item-row" style="display:flex;align-items:center"><span class="qty">1</span><button type="button" class="sgs-cart__item-remove sgs-cart__item-remove--text">Remove</button></div></div>` );
	const foot = await page.evaluate( () => {
		const box = ( selector ) => document.querySelector( selector ).getBoundingClientRect();
		return { row: box( '.sgs-cart__item-row' ).bottom, link: box( '.sgs-cart__item-remove' ).bottom };
	} );
	check( Math.abs( foot.row - foot.link ) < 0.5, `the Remove link at the end of the quantity line sits at its foot (${ foot.link } of ${ foot.row })` );
} finally {
	await browser.close();
}
if ( failed ) {
	console.log( `${ failed } check(s) failed` );
	process.exit( 1 );
}
