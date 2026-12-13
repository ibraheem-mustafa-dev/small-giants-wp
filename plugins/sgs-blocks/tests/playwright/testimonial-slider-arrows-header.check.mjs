// Chromium check: with the header placement the slider's two arrows sit in one row above the track, flush with the slider's
// end edge, side by side, and the track keeps the slider's full width; with the arrows beside the track (the default) they
// flank it and the track is narrower by both arrows. The rule is read from the committed
// src/blocks/testimonial-slider/style.css; the markup has the shape render.php prints (tests/php/
// TestimonialSliderArrowPlacementTest.php proves the printed text).
//
// A static fixture, no WordPress site and no credentials.
// Run: node tests/playwright/testimonial-slider-arrows-header.check.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, 'package.json' ) );
const pw = require( 'playwright' );

// The block's own style.css imports the carousel package's arrows row (src/shared/carousel/arrows-row.css); a static page has no
// CSS build, so the import line is replaced by the file's text.
const importLine = '@import "../../shared/carousel/arrows-row.css";';
const own = readFileSync( path.join( pluginRoot, 'src/blocks/testimonial-slider/style.css' ), 'utf8' );
if ( ! own.includes( importLine ) ) {
	throw new Error( 'testimonial-slider/style.css no longer imports the carousel package arrows row' );
}
const css = own.replace( importLine, readFileSync( path.join( pluginRoot, 'src/shared/carousel/arrows-row.css' ), 'utf8' ) );
const arrow = ( dir ) => `<button class="sgs-testimonial-slider__arrow sgs-testimonial-slider__arrow--${ dir }" type="button"></button>`;
const track = '<div class="sgs-testimonial-slider__track"><div class="sgs-testimonial-slider__list"><div class="sgs-testimonial-slider__slide"><div style="height:80px"></div></div></div></div>';
const html = `<!doctype html><style>${ css }
body{margin:0}.host{width:1200px;margin:100px 0 0 40px}.gap .sgs-testimonial-slider>.sgs-carousel-arrows{margin-bottom:38px}</style>
<div class="host"><div id="beside" class="sgs-testimonial-slider"><div class="sgs-testimonial-slider__stage">${ arrow( 'prev' ) }${ track }${ arrow( 'next' ) }</div></div></div>
<div class="host"><div id="header" class="sgs-testimonial-slider"><div class="sgs-carousel-arrows sgs-testimonial-slider__arrows">${ arrow( 'prev' ) }${ arrow( 'next' ) }</div><div class="sgs-testimonial-slider__stage">${ track }</div></div></div>
<div class="host gap"><div id="gap" class="sgs-testimonial-slider"><div class="sgs-carousel-arrows sgs-testimonial-slider__arrows">${ arrow( 'prev' ) }${ arrow( 'next' ) }</div><div class="sgs-testimonial-slider__stage">${ track }</div></div></div>`;

const browser = await pw.chromium.launch();
const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
await page.setContent( html );
const rects = ( id ) =>
	page.$eval( `#${ id }`, ( root ) => {
		const r = ( el ) => {
			const b = el.getBoundingClientRect();
			return { x: Math.round( b.x ), y: Math.round( b.y ), w: Math.round( b.width ), h: Math.round( b.height ) };
		};
		return { root: r( root ), track: r( root.querySelector( '.sgs-testimonial-slider__track' ) ), prev: r( root.querySelector( '.sgs-testimonial-slider__arrow--prev' ) ), next: r( root.querySelector( '.sgs-testimonial-slider__arrow--next' ) ) };
	} );
const got = { beside: await rects( 'beside' ), header: await rects( 'header' ), gap: await rects( 'gap' ) };
await browser.close();

const checks = [];
const check = ( name, ok, detail ) => checks.push( [ name, ok, detail ] );
const b = got.beside;
check( 'beside: the track is narrower than the slider by both arrows', b.track.w < b.root.w - b.prev.w - b.next.w + 1, JSON.stringify( b ) );
const h = got.header;
check( 'header: the track spans the full slider width', h.track.w === h.root.w, JSON.stringify( h ) );
check( 'header: the next arrow is flush with the slider end edge', h.next.x + h.next.w === h.root.x + h.root.w, JSON.stringify( h ) );
check( 'header: the arrows sit side by side, previous first', h.prev.x + h.prev.w <= h.next.x && h.prev.y === h.next.y, JSON.stringify( h ) );
check( 'header: the arrows row is above the track', h.prev.y + h.prev.h <= h.track.y, JSON.stringify( h ) );
check( 'header: the default gap is 16px', h.track.y - ( h.prev.y + h.prev.h ) === 16, JSON.stringify( h ) );
const g = got.gap;
check( 'header with a gap set: the row is that far above the track', g.track.y - ( g.prev.y + g.prev.h ) === 38, JSON.stringify( g ) );
check( 'header: the slider keeps its height (the row takes none)', h.root.h === b.root.h, `${ h.root.h } vs ${ b.root.h }` );

let failed = 0;
for ( const [ name, ok, detail ] of checks ) {
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ name }${ ok ? '' : ` ${ detail }` }` );
}
process.exit( failed ? 1 : 0 );
