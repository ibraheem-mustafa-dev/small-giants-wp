/**
 * Browser gate: `src/blocks/site-header-row/style.css` on its own, in real Chromium at a 320px row.
 * Proves that the menu button, basket and account controls keep their own width as items of a header row
 * (flex and grid), while the logo (to its floor) and text still shrink, and that a wrapper container shrinks
 * as before. A negative control drops the controls rule and must fail.
 *
 * Run: node scripts/tests/test-header-row-controls.mjs
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const PLUGIN = path.resolve( HERE, '..', '..' );
const pw = createRequire( path.join( PLUGIN, 'package.json' ) )( 'playwright' );
const CSS = fs.readFileSync( path.join( PLUGIN, 'src', 'blocks', 'site-header-row', 'style.css' ), 'utf8' );

const box = ( w ) => `<span style="display:block;width:${ w }px;height:44px"></span>`;
const CONTROLS = {
	menu: `<nav id="menu" class="sgs-nav-bar-menu"><div>${ box( 48 ) }</div></nav>`,
	basket: `<div id="basket" class="sgs-cart"><div>${ box( 90 ) }</div></div>`,
	account: `<div id="account" class="sgs-account"><a href="#">${ box( 60 ) }</a></div>`,
	'account icon': `<div id="account-icon" class="sgs-icon"><a class="sgs-icon__link" href="#">${ box( 44 ) }</a></div>`,
	'store mini basket': `<div id="mini" class="wp-block-woocommerce-mini-cart">${ box( 52 ) }</div>`,
};
const OWN = { menu: 48, basket: 90, account: 60, 'account icon': 44, 'store mini basket': 52 };
const IDS = { menu: 'menu', basket: 'basket', account: 'account', 'account icon': 'account-icon', 'store mini basket': 'mini' };

const items =
	Object.values( CONTROLS ).join( '' ) +
	`<div id="logo" class="wp-block-sgs-responsive-logo" style="--logo-width:200px">${ box( 200 ).replace( 'width:200px', 'width:200px;max-width:100%' ) }</div>` +
	'<p id="text" style="margin:0">Opening hours and a long line of text that wraps</p>' +
	`<div id="wrapper" class="sgs-container"><div style="display:flex;flex-wrap:wrap">${ box( 80 ) }${ box( 80 ) }</div></div>` +
	`<div id="decoration" class="sgs-icon">${ box( 80 ) }</div>`;

const row = ( layout ) =>
	`<div style="width:320px"><div class="sgs-site-header-row"><div class="sgs-container__inner" style="${ layout }">${ items }</div></div></div>`;

const LAYOUTS = {
	'flex row': 'display:flex;flex-wrap:nowrap',
	'grid row': 'display:grid;grid-template-columns:repeat(9,minmax(0,1fr))',
};

async function widths( browser, css, layout ) {
	const p = await browser.newPage( { viewport: { width: 320, height: 600 } } );
	await p.setContent( `<style>body{margin:0;font:16px sans-serif}${ css }</style>${ row( layout ) }` );
	const r = await p.evaluate( () =>
		Object.fromEntries( [ ...document.querySelectorAll( '[id]' ) ].map( ( e ) => [ e.id, e.getBoundingClientRect().width ] ) )
	);
	await p.close();
	return r;
}

function failures( layout, got ) {
	const out = Object.entries( OWN )
		.filter( ( [ name, w ] ) => Math.abs( got[ IDS[ name ] ] - w ) > 0.5 )
		.map( ( [ name, w ] ) => `${ layout }: ${ name } is ${ got[ IDS[ name ] ] }px, its own width is ${ w }px` );
	for ( const [ id, natural ] of [ [ 'logo', 200 ], [ 'text', 200 ], [ 'wrapper', 160 ], [ 'decoration', 80 ] ] ) {
		if ( got[ id ] >= natural ) {
			out.push( `${ layout }: ${ id } did not shrink (${ got[ id ] }px)` );
		}
	}
	return out;
}

const browser = await pw.chromium.launch();
const bad = [];
for ( const [ name, layout ] of Object.entries( LAYOUTS ) ) {
	bad.push( ...failures( name, await widths( browser, CSS, layout ) ) );
}
const planted = CSS.replace( /min-width:\s*min-content;/g, '' );
if ( ! failures( 'planted', await widths( browser, planted, LAYOUTS[ 'flex row' ] ) ).length ) {
	bad.push( 'negative control: without the controls rule the row still passes' );
}
await browser.close();

if ( bad.length ) {
	console.error( `test-header-row-controls: FAIL\n  ${ bad.join( '\n  ' ) }` );
	process.exit( 1 );
}
console.log( 'test-header-row-controls: PASS' );
