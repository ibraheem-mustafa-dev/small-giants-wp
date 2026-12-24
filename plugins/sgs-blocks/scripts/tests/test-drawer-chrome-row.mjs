/**
 * Browser gate: `src/blocks/nav-drawer/style.css` on its own, in real Chromium, on the drawer's top row.
 * Proves that at 320px the icon slot keeps its own width clear of the close button while the logo shrinks inside
 * its box, that a logo with no width set is at most 32px high (a sized file in its own shape), that a set width is not capped, and
 * that a text slot shrinks as before. A negative control drops the new declarations and must fail.
 *
 * Run: node scripts/tests/test-drawer-chrome-row.mjs
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const PLUGIN = path.resolve( HERE, '..', '..' );
const pw = createRequire( path.join( PLUGIN, 'package.json' ) )( 'playwright' );
const CSS = fs.readFileSync( path.join( PLUGIN, 'src', 'blocks', 'nav-drawer', 'style.css' ), 'utf8' );

// A 4:1 logo, with the file's own size on the root and without it.
const LOGOS = {
	'viewBox only': '<svg viewBox="0 0 400 100"><rect width="400" height="100"/></svg>',
	'sized file': '<svg width="400" height="100" viewBox="0 0 400 100"><rect width="400" height="100"/></svg>',
};
const link = '<a href="#" style="display:block;width:44px;height:44px;flex:none"></a>';
// The width rules nav-drawer-chrome-css.php prints for a set logo width.
const SET_WIDTH = '.x .sgs-nav-drawer__chrome .sgs-nav-drawer__chrome-logo :is(img, svg){width:200px;height:auto;max-height:none}';

async function measure( browser, css, width, logo, slot ) {
	const p = await browser.newPage( { viewport: { width, height: 600 } } );
	await p.setContent(
		`<style>body{margin:0;font:16px sans-serif}${ css }</style><div class="x"><div class="sgs-nav-drawer__chrome">` +
			`<a id="logo" class="sgs-nav-drawer__chrome-logo" href="#" style="padding:0 8px">${ logo }</a>` +
			`${ slot }<button id="close" class="sgs-nav-drawer__close" style="width:44px;height:44px;flex:none"></button></div></div>`
	);
	const r = await p.evaluate( () => {
		const box = ( s ) => document.querySelector( s )?.getBoundingClientRect().toJSON();
		return { logo: box( '#logo' ), art: box( '#logo > svg' ), slot: box( '#slot' ), close: box( '#close' ) };
	} );
	await p.close();
	return r;
}

const ICONS = `<div id="slot" class="sgs-nav-drawer__chrome-slot sgs-nav-drawer__chrome-slot--icons sgs-nav-drawer__chrome-slot--at-end" style="display:flex;gap:4px">${ link.repeat( 3 ) }</div>`;
const TEXT = '<p id="slot" class="sgs-nav-drawer__chrome-slot sgs-nav-drawer__chrome-slot--text sgs-nav-drawer__chrome-slot--at-end">Opening hours and a long line of words that wraps on a phone</p>';
const near = ( a, b ) => Math.abs( a - b ) <= 0.5;

async function failures( browser, css ) {
	const out = [];
	for ( const [ name, logo ] of Object.entries( LOGOS ) ) {
		const narrow = await measure( browser, css, 320, logo, ICONS );
		if ( ! near( narrow.slot.width, 140 ) ) {
			out.push( `${ name }: the icon slot is ${ narrow.slot.width }px at 320, its own width is 140px` );
		}
		if ( narrow.slot.right > narrow.close.left + 0.5 ) {
			out.push( `${ name }: the icons end at ${ narrow.slot.right }, past the close button at ${ narrow.close.left }` );
		}
		const { art, logo: box } = narrow;
		if ( art.right > box.right + 0.5 || art.width < 20 || art.height > 32.5 || ( 'sized file' === name && ! near( art.height, art.width / 4 ) ) ) {
			out.push( `${ name }: at 320 the art is ${ art.width }x${ art.height } in a ${ box.width }px box` );
		}
		const wide = await measure( browser, css, 800, logo, ICONS );
		if ( ! near( wide.art.width, 128 ) || ! near( wide.art.height, 32 ) ) {
			out.push( `${ name }: with room the art is ${ wide.art.width }x${ wide.art.height }, not 128x32` );
		}
		const set = await measure( browser, css + SET_WIDTH, 800, logo, ICONS );
		if ( ! near( set.art.width, 200 ) || ! near( set.art.height, 50 ) ) {
			out.push( `${ name }: a set width gives ${ set.art.width }x${ set.art.height }, not 200x50` );
		}
	}
	const words = await measure( browser, css, 320, LOGOS[ 'viewBox only' ], TEXT );
	if ( words.slot.right > words.close.left + 0.5 ) {
		out.push( `a text slot did not shrink: it ends at ${ words.slot.right }` );
	}
	return out;
}

const browser = await pw.chromium.launch();
const bad = await failures( browser, CSS );
const planted = CSS.replace( /min-width:\s*min-content;/g, '' );
if ( ! ( await failures( browser, planted ) ).length ) {
	bad.push( 'negative control: without the icon slot rule the row still passes' );
}
await browser.close();

if ( bad.length ) {
	console.error( `test-drawer-chrome-row: FAIL\n  ${ bad.join( '\n  ' ) }` );
	process.exit( 1 );
}
console.log( 'test-drawer-chrome-row: PASS' );
