// The glyph contrast check (lib/glyph-contrast.mjs, GAP-CHECKLIST.md section 46): a live icon glyph under 3:1 against the
// colour behind it, at rest or with the pointer on its link, is an open fault. Read in a real headless browser from planted
// pages: a white glyph on a white link (the footer Instagram mark that kept coming back) MUST be reported.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectDraftGlyphs, collectGlyphs, glyphContrastRows, bestContrast } from '../lib/glyph-contrast.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
let browser;
before( async () => {
	const { chromium } = await import( pathToFileURL( path.join( HERE, '../../../plugins/sgs-blocks/node_modules/playwright/index.mjs' ) ).href );
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const GLYPH = ( fill ) => `<svg width="18" height="18" viewBox="0 0 24 24"><path d="M2 2h20v20H2z" fill="${ fill }"/></svg>`;
const page = async ( body, css = '' ) => {
	const p = await browser.newPage( { viewport: { width: 600, height: 400 } } );
	await p.setContent( `<!doctype html><html><head><style>a{display:inline-flex;width:40px;height:40px;align-items:center;justify-content:center;transition:background-color .3s}${ css }</style></head><body style="margin:0;padding:50px;background:#FAF8F5">${ body }</body></html>` );
	return p;
};
const rows = async ( body, css ) => {
	const p = await page( body, css );
	const read = await collectGlyphs( p );
	await p.close();
	return glyphContrastRows( read );
};

test( 'MUST FAIL: a white glyph on a white link is an open fault at rest', async () => {
	const r = await rows( `<a href="#" aria-label="Instagram" style="background:#fff">${ GLYPH( '#fff' ) }</a>` );
	assert.deepEqual( r.map( ( x ) => x.state ), [ 'rest', 'hover' ], 'white at rest and with the pointer on it' );
	assert.equal( r[ 0 ].kind, 'contrast' );
	assert.match( r[ 0 ].key, /^rest glyph .*aria-label="Instagram"/ );
	assert.equal( r[ 0 ].live, '1:1 (rgb(255, 255, 255) on rgb(255, 255, 255))' );
} );

test( 'MUST FAIL: a glyph that turns the colour of its ground on hover is an open fault on hover only', async () => {
	const r = await rows( `<a href="#" aria-label="Google" class="g" style="background:#fff">${ GLYPH( 'currentColor' ) }</a>`, '.g{color:#141414}.g:hover{color:#fff}' );
	assert.deepEqual( r.map( ( x ) => x.state ), [ 'hover' ] );
} );

test( 'a dark glyph, a multi-colour mark with one strong colour, and a glyph over a gradient are not faults', async () => {
	const multi = '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M2 2h9v9H2z" fill="#FBBC05"/><path d="M13 13h9v9h-9z" fill="#4285F4"/></svg>';
	const r = await rows( `<a href="#" style="background:#fff">${ GLYPH( '#141414' ) }</a><a href="#" style="background:#fff">${ multi }</a><a href="#" style="background-image:linear-gradient(#fff,#fff)">${ GLYPH( '#fff' ) }</a>` );
	assert.deepEqual( r, [] );
} );

test( 'a ground with alpha is laid over the page; a large picture-sized svg is no icon glyph', async () => {
	// #555 on a link of 10% white over black: about 2.4:1 against the blend (7.5:1 were the link read as opaque white).
	const r = await rows( `<div style="background:#000"><a href="#" style="background:rgba(255,255,255,0.1)">${ GLYPH( '#555' ) }</a></div><div style="background:#fff"><svg width="200" height="200" viewBox="0 0 24 24"><path d="M2 2h20v20H2z" fill="#fff"/></svg></div>` );
	assert.equal( r.filter( ( x ) => 'rest' === x.state ).length, 1, 'the glyph on the faint link is judged against the blend, the 200px picture is not judged' );
} );

test( 'bestContrast takes the colour that stands out most, and judges nothing without a ground', () => {
	assert.equal( bestContrast( { colours: [ 'rgb(251, 188, 5)', 'rgb(66, 133, 244)' ], ground: 'rgb(255, 255, 255)' } ).colour, 'rgb(66, 133, 244)' );
	assert.equal( bestContrast( { colours: [ 'rgb(255, 255, 255)' ], ground: null } ), null );
} );

// The draft's own colours: a page drawn as `draft` against one drawn as `live`.
const against = async ( draft, live, css ) => {
	const [ d, l ] = [ await page( draft, css ), await page( live, css ) ];
	const out = glyphContrastRows( await collectGlyphs( l ), await collectDraftGlyphs( d ) );
	await Promise.all( [ d.close(), l.close() ] );
	return out;
};
const picture = ( fill ) => `<img width="18" height="18" src="data:image/svg+xml,${ encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><path d="M0 0h18v18H0z" fill="${ fill }"/></svg>` ) }">`;
const loaded = async ( html ) => {
	const p = await page( html );
	await p.waitForFunction( () => [ ...document.images ].every( ( i ) => i.complete ) );
	const d = await collectDraftGlyphs( p );
	await p.close();
	return d;
};

test( 'a brand colour the draft draws too is no fault, whether the draft draws it as a drawing, a picture or a character', async () => {
	const green = `<a href="#" style="background:#fff">${ GLYPH( '#25D366' ) }</a>`;
	assert.equal( ( await rows( green ) ).length, 2, 'with no draft to say so it is reported' );
	assert.deepEqual( await against( green, green ), [] );
	const p = await page( green );
	const live = await collectGlyphs( p );
	await p.close();
	assert.deepEqual( glyphContrastRows( live, await loaded( `<a href="#" style="background:#fff">${ picture( '#25D366' ) }</a>` ) ), [] );
	assert.deepEqual( glyphContrastRows( live, await loaded( '<span style="background:#fff;color:#25D366">★★★</span>' ) ), [] );
} );

test( 'MUST FAIL: other colours, the same colour on another ground, and a glyph lost in its ground are faults whatever the draft shows', async () => {
	const on = ( fill, ground ) => `<a href="#" style="background:${ ground }">${ GLYPH( fill ) }</a>`;
	assert.equal( ( await against( on( '#25D366', '#fff' ), on( '#FFE08A', '#fff' ) ) ).length, 2 );
	assert.equal( ( await against( on( '#25D366', '#141414' ), on( '#25D366', '#fff' ) ) ).length, 2 );
	assert.equal( ( await against( on( '#fff', '#fff' ), on( '#fff', '#fff' ) ) ).length, 2 );
} );

test( 'a fill a button draws as its own ::after is the ground of its icon, and one that is not drawn or not filling it is not', async () => {
	const css = ( fill ) => `.f{position:relative;isolation:isolate;color:#fff}.f::after{content:"";position:absolute;z-index:-1;background:#141414;${ fill }}`;
	const button = `<a href="#" class="f">${ GLYPH( 'currentColor' ) }</a>`;
	assert.deepEqual( await rows( button, css( 'inset:0' ) ), [] );
	assert.equal( ( await rows( button, css( 'inset:0;transform:scaleX(0)' ) ) ).length, 2, 'grown from nothing: nothing drawn yet' );
	assert.equal( ( await rows( button, css( 'inset:0;opacity:0' ) ) ).length, 2 );
	assert.equal( ( await rows( button, css( 'inset:0;opacity:0;background:linear-gradient(#141414,#141414)' ) ) ).length, 2, 'a faded-out gradient hides nothing' );
	assert.equal( ( await rows( button, css( 'left:0;bottom:0;width:100%;height:2px' ) ) ).length, 2, 'an underline is no ground' );
} );
