// The default burger glyph paints every bar at one thickness, wherever the header sits (nav-bar-menu/style.css, --sgs-nbm-bar-px).
// Painted pixels of the block's real stylesheet on a static page, at sixteen fractional offsets and four screen densities:
//   NODE_PATH=<a playwright install> node --test --test-reporter=tap plugins/sgs-blocks/tests/playwright/nav-bar-menu-burger-weight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire( import.meta.url )( 'playwright' );
const STYLE = readFileSync( new URL( '../../src/blocks/nav-bar-menu/style.css', import.meta.url ), 'utf8' );

// The stack the block prints: bar count, thickness and gap as the trigger CSS writes them (nav-menu-trigger-css.php).
const page = ( top, bars, thick, gap, expanded = false ) => `<!doctype html><style>${ STYLE }
body{margin:0;background:#fff;color:#000}.wrap{position:absolute;left:20px;top:${ top }px}
.i{--sgs-nbm-bar-h:${ thick };--sgs-nbm-icon-h:calc(${ bars } * var(--sgs-nbm-bar-px, 2px) + ${ bars - 1 } * ${ gap });gap:${ gap }}</style>
<div class="wrap"><button class="sgs-nav-bar-menu__burger" data-sgs-nav-burger-morph="x" aria-expanded="${ expanded }" style="all:unset;display:block"><span class="sgs-nav-bar-menu__burger-icon i ${ 2 === bars ? 'sgs-nav-bar-menu__burger-icon--two-bar' : '' }">${ '<span class="sgs-nav-bar-menu__burger-bar"></span>'.repeat( bars ) }</span></button></div>`;

// Thickness in device pixels of each bar, from the screenshot's painted column, at each of sixteen offsets.
async function runs( b, dpr, bars, thick, gap ) {
	const ctx = await b.newContext( { viewport: null } );
	const p = await ctx.newPage();
	const seen = [];
	for ( let f = 0; f < 16; f++ ) {
		await p.setContent( page( 10 + f / 16, bars, thick, gap ) );
		const png = ( await p.screenshot( { clip: { x: 0, y: 0, width: 200, height: 60 } } ) ).toString( 'base64' );
		seen.push( await p.evaluate( async ( s ) => {
			const i = new Image();
			i.src = 'data:image/png;base64,' + s;
			await i.decode();
			const c = new OffscreenCanvas( i.width, i.height ).getContext( '2d' );
			c.drawImage( i, 0, 0 );
			const x = Math.round( 30 * devicePixelRatio );
			const out = [];
			let cur = 0;
			for ( let y = 0; y <= i.height; y++ ) {
				const v = y < i.height ? c.getImageData( x, y, 1, 1 ).data[ 0 ] : 255;
				if ( v < 200 ) cur++; else if ( cur ) { out.push( cur ); cur = 0; }
			}
			return out.join( '/' );
		}, png ) );
	}
	const real = await p.evaluate( () => devicePixelRatio );
	await ctx.close();
	return { seen, real };
}

// The 1.5px setting on whole device pixels: 2 at 1x, 2 at 1.5x (2.25 rounds down), 3 at 2x (exact), 5 at 3x (4.5 rounds up).
const DEVICE_PX = { 1: '2', 1.5: '2', 2: '3', 3: '5' };

for ( const dpr of [ 1, 1.5, 2, 3 ] ) {
	test( `at ${ dpr }x every bar of a 1.5px glyph paints one thickness at every offset`, async () => {
		const b = await chromium.launch( { args: [ `--force-device-scale-factor=${ dpr }` ] } );
		try {
			for ( const bars of [ 2, 3 ] ) {
				const { seen, real } = await runs( b, dpr, bars, '1.5px', '5px' );
				assert.equal( real, dpr, 'the browser draws at the density asked for' );
				assert.equal( new Set( seen ).size, 1, `${ bars } bars: one painted thickness list at all offsets, got ${ [ ...new Set( seen ) ] }` );
				assert.equal( new Set( seen[ 0 ].split( '/' ) ).size, 1, `${ bars } bars: the bars match each other, got ${ seen[ 0 ] }` );
				assert.equal( seen[ 0 ].split( '/' )[ 0 ], DEVICE_PX[ dpr ], `${ bars } bars: the thickness in device pixels` );
			}
		} finally {
			await b.close();
		}
	} );
}

test( 'a 2px bar paints exactly 2 device pixels at 1x, at every offset', async () => {
	const b = await chromium.launch();
	try {
		const { seen } = await runs( b, 1, 3, '2px', '5px' );
		assert.deepEqual( [ ...new Set( seen ) ], [ '2/2/2' ] );
	} finally {
		await b.close();
	}
} );

test( 'a bar thinner than one device pixel still paints one', async () => {
	const b = await chromium.launch();
	try {
		const { seen } = await runs( b, 1, 2, '0.3px', '5px' );
		assert.deepEqual( [ ...new Set( seen ) ], [ '1/1' ] );
	} finally {
		await b.close();
	}
} );

test( 'the open X still crosses at one point with a 1.5px bar', async () => {
	const b = await chromium.launch();
	try {
		const p = await b.newPage();
		for ( const bars of [ 2, 3 ] ) {
			await p.setContent( page( 10, bars, '1.5px', '5px', true ) );
			await p.waitForTimeout( 450 );
			const c = await p.evaluate( () => [ ...document.querySelectorAll( '.sgs-nav-bar-menu__burger-bar' ) ].filter( ( e ) => '0' !== getComputedStyle( e ).opacity ).map( ( e ) => {
				const q = e.getBoundingClientRect();
				return ( q.x + q.width / 2 ).toFixed( 2 ) + ',' + ( q.y + q.height / 2 ).toFixed( 2 );
			} ) );
			assert.equal( new Set( c ).size, 1, `${ bars } bars cross at one point, got ${ c }` );
		}
	} finally {
		await b.close();
	}
} );
