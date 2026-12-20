// The thickness of a typed close cross (lib/apply-read.mjs::factsOf `ink.line`), read in a real browser from the drawn character: the
// drawer's closeIconStrokeWidth is solved from it (lib/apply-chrome-closeicon.mjs::crossFit).
// Run: node --test tests/apply-read-cross-line.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { factsOf } from '../lib/apply-read.mjs';

const browser = await ( await loadChromium() ).chromium.launch();
test.after( () => browser.close() );

// Each text's ink, and beside it the thickness its painted area gives (two arms of length L and thickness t cover 2Lt less their t by t crossing).
async function read( texts ) {
	const page = await browser.newPage();
	await page.setContent( texts.map( ( [ words, style ], i ) => `<button id="b${ i }" style="font:28px Arial, sans-serif;${ style ?? '' }">${ words }</button>` ).join( '' ) );
	const facts = await page.evaluate( factsOf, { items: texts.map( ( _, i ) => ( { key: `b${ i }`, finder: `#b${ i }`, ink: true } ) ), props: [ 'color' ], resolveSrc: '( f ) => document.querySelector( f )' } );
	const area = await page.evaluate( ( list ) => list.map( ( [ words, style ] ) => {
		const c = document.createElement( 'canvas' ).getContext( '2d' );
		c.canvas.width = c.canvas.height = 900;
		c.font = `${ /bold/.test( style ?? '' ) ? 'bold ' : '' }448px Arial, sans-serif`;
		c.fillText( words, 100, 600 );
		const px = c.getImageData( 0, 0, 900, 900 ).data;
		let n = 0;
		for ( let i = 3; i < px.length; i += 4 ) {
			n += px[ i ] > 127 ? 1 : 0;
		}
		return n / 256;
	} ), texts );
	await page.close();
	return texts.map( ( _, i ) => ( { ink: ( facts.facts ?? facts )[ `b${ i }` ].ink, area: area[ i ] } ) );
}

test( 'a typed cross reads the thickness its painted area gives, and a bold one reads thicker', async () => {
	const [ thin, bold ] = await read( [ [ '\u00d7' ], [ '\u00d7', 'font-weight:bold' ] ] );
	for ( const { ink, area } of [ thin, bold ] ) {
		const long = Math.hypot( ink.w, ink.h ) - ink.line;
		const t = long - Math.sqrt( long * long - area );
		assert.ok( Math.abs( ink.line - t ) / t < 0.12, `read ${ ink.line.toFixed( 2 ) }px, the area gives ${ t.toFixed( 2 ) }px` );
	}
	assert.ok( bold.ink.line > thin.ink.line * 1.2, `${ bold.ink.line } against ${ thin.ink.line }` );
} );

test( 'negative control: a character that is no cross gives its ink and no line', async () => {
	for ( const { ink } of await read( [ [ '+' ], [ 'I' ] ] ) ) {
		assert.ok( ink.w > 0 );
		assert.equal( ink.line, undefined );
	}
} );
