// Chromium check: a testimonial slider's negative side margins (the bleed Fill writes for a track that runs past its section
// content) widen its box, in block flow, a column flex container and a grid track, while a slider that is an item of a row
// flex container keeps the container's width (never 0px) and a slider with no margins fills its container everywhere.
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
] ).join( '\n' ) }`;

const browser = await pw.chromium.launch();
const page = await browser.newPage( { viewport: { width: 1440, height: 800 } } );
await page.setContent( html );
const width = ( id ) => page.$eval( `#${ id }`, ( el ) => Math.round( el.getBoundingClientRect().width ) );
const got = {};
for ( const name of Object.keys( contexts ) ) {
	got[ `${ name }-bleed` ] = await width( `${ name }-bleed` );
	got[ `${ name }-plain` ] = await width( `${ name }-plain` );
}
await browser.close();

// A row flex item keeps the container's width: its negative margins shorten the space it needs, but the box is never 0px.
const want = {
	'block-bleed': 1280, 'block-plain': 1240,
	'column-bleed': 1280, 'column-plain': 1240,
	'grid-bleed': 1280, 'grid-plain': 1240,
	'row-bleed': 1240, 'row-plain': 1240,
};
let failed = 0;
for ( const k of Object.keys( want ) ) {
	const ok = got[ k ] === want[ k ];
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ k }: ${ got[ k ] } (want ${ want[ k ] })` );
}
process.exit( failed ? 1 : 0 );
