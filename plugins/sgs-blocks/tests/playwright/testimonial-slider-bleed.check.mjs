// Chromium check: a testimonial slider's negative side margins (the bleed Fill writes for a track that runs past its section
// content) widen its box, in block flow, a column flex container and a grid track, while a slider that is an item of a row
// flex container is never 0px wide and a slider with no margins fills its container everywhere. A slider with the Max width
// setting (an inline max-width, centred by auto side margins) keeps that cap in every container, and a row slider beside a
// fixed-width sibling shrinks to the room left, as it did before the bleed.
// The rule is read from the committed src/blocks/testimonial-slider/style.css; `--before <file>` reads another stylesheet
// (used to show the rule before the change fails).
//
// A static fixture, no WordPress site and no credentials.
// Run: node tests/playwright/testimonial-slider-bleed.check.mjs [--before <css file>]
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, 'package.json' ) );
const pw = require( 'playwright' );

const flag = process.argv.indexOf( '--before' );
const cssFile = flag > 0 ? process.argv[ flag + 1 ] : path.join( pluginRoot, 'src/blocks/testimonial-slider/style.css' );
const css = readFileSync( cssFile, 'utf8' );

const contexts = {
	block: 'display:block',
	column: 'display:flex;flex-direction:column',
	grid: 'display:grid;grid-template-columns:1fr',
	row: 'display:flex;flex-direction:row',
};
const html = `<!doctype html><style>${ css }
body{margin:0;width:1440px}.host{width:1240px;margin-left:100px}.bleed{margin-left:-20px;margin-right:-20px}</style>
${ Object.entries( contexts ).flatMap( ( [ name, style ] ) => [
	`<div class="host" style="${ style }"><div id="${ name }-bleed" class="sgs-testimonial-slider bleed"></div></div>`,
	`<div class="host" style="${ style }"><div id="${ name }-plain" class="sgs-testimonial-slider"></div></div>`,
] ).join( '\n' ) }
${ Object.entries( contexts ).map( ( [ name, style ] ) => `<div class="host" style="${ style }"><div id="${ name }-max" class="sgs-testimonial-slider" style="max-width:800px;margin-left:auto;margin-right:auto"></div></div>` ).join( '\n' ) }
<div class="host" style="display:flex;flex-direction:row"><div style="flex:none;width:300px;height:10px"></div><div id="row-sibling" class="sgs-testimonial-slider"></div></div>`;

const browser = await pw.chromium.launch();
const page = await browser.newPage( { viewport: { width: 1440, height: 800 } } );
await page.setContent( html );
const width = ( id ) => page.$eval( `#${ id }`, ( el ) => Math.round( el.getBoundingClientRect().width ) );
const left = ( id ) => page.$eval( `#${ id }`, ( el ) => Math.round( el.getBoundingClientRect().left ) );
const got = {};
for ( const name of Object.keys( contexts ) ) {
	got[ `${ name }-bleed` ] = await width( `${ name }-bleed` );
	got[ `${ name }-plain` ] = await width( `${ name }-plain` );
	got[ `${ name }-max` ] = await width( `${ name }-max` );
	got[ `${ name }-max-left` ] = await left( `${ name }-max` );
}
got[ 'row-sibling' ] = await width( 'row-sibling' );
await browser.close();

// A row flex item is never 0px wide, and its negative margins widen it as they do in block flow. Max width 800px centred in
// the 1240px host starts at 100 + (1240 - 800) / 2 = 320; the row sibling leaves 1240 - 300 = 940.
const want = {
	'block-bleed': 1280, 'block-plain': 1240,
	'column-bleed': 1280, 'column-plain': 1240,
	'grid-bleed': 1280, 'grid-plain': 1240,
	'row-bleed': 1280, 'row-plain': 1240,
	'block-max': 800, 'block-max-left': 320,
	'column-max': 800, 'column-max-left': 320,
	'grid-max': 800, 'grid-max-left': 320,
	'row-max': 800, 'row-max-left': 320,
	'row-sibling': 940,
};
let failed = 0;
for ( const k of Object.keys( want ) ) {
	const ok = got[ k ] === want[ k ];
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ k }: ${ got[ k ] } (want ${ want[ k ] })` );
}
process.exit( failed ? 1 : 0 );
