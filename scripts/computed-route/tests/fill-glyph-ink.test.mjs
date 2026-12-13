// A glyph is sized by the ink it draws, not by its box (lib/fill-glyph-ink.mjs, lib/fill-resolve-element.mjs::fillElement; cards R039, R058).
// Real case: Eye Care's Contact page WhatsApp button holds an img 21x21 of an svg whose viewBox is 24 and whose drawing spans 2 to 22, so it
// draws 17.5px of ink; Fill wrote iconSize 21px from the box, and the block's own WhatsApp glyph fills its whole viewBox, so the clone drew
// about 21px (3.5px too large). The size that draws 17.5px of ink is 17.5px.
// Run: node tools/run-tests.mjs tests/fill-glyph-ink.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree, skeletonProblems } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { draftInkShare, liveGlyphSvg, sizeByInk } from '../lib/fill-glyph-ink.mjs';
import { inkShare, lucideSvg } from '../lib/apply-chrome-closeicon.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ICON = 'sgs-whatsapp-cta__icon';
// The draft's asset: a 24-unit viewBox whose mark spans 2 to 22 (a filled circle with a curved tail, so the extent needs the curves read).
const ASSET = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/></svg>';
const BARE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M0 0h24v24H0z"/></svg>';

const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'inline-flex', ...styles } ] ) );
const CAL = {
	block: 'sgs/whatsapp-cta',
	elements: { '': paint( {} ), [ ICON ]: paint( { width: '24px', height: '24px' } ) },
	settings: { iconSize: { slot: ICON, slots: [ ICON ], property: 'width', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
};
const snap = ( styles, extra = {} ) => ( { styles: { display: 'inline-flex', ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 21, h: 21 }, inFlow: true, words: '', href: null, ...extra } );

function run( glyphInk ) {
	const skeleton = [ { name: 'sgs/whatsapp-cta', draftRef: '.wa', draftSlots: { [ ICON ]: 'icon' }, attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gi' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, {
		'0:': snap( {} ),
		[ `0:${ ICON }` ]: snap( { width: '21px', height: '21px' }, { glyphInk } ),
	} ] ) );
	const declared = Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, { [ `0:${ ICON }` ]: { width: '21px', height: '21px' } } ] ) );
	const reads = { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}

test( 'MUST FAIL BEFORE: the WhatsApp glyph\'s iconSize is the ink the draft\'s 21px img draws (20 of 24 units = 17.5px), not the 21px box', () => {
	const { attrs, out } = run( { text: null, markup: ASSET } );
	const written = attrs.iconSize?.desktop ?? attrs.iconSize;
	assert.ok( /^17(\.[0-9]+)?px$/.test( String( written ) ) || '17.5px' === written, `iconSize ${ JSON.stringify( attrs.iconSize ) } (notes: ${ JSON.stringify( out.notes?.filter( ( n ) => /ink/.test( n ) ) ) })` );
	assert.equal( String( written ), '17.5px' );
} );

test( 'negative control: an asset whose drawing fills its viewBox keeps the box size', () => {
	const { attrs } = run( { text: null, markup: BARE } );
	assert.equal( String( attrs.iconSize?.desktop ?? attrs.iconSize ), '21px' );
} );

test( 'negative control: a draft read with no ink (a raster image, a fetch that failed) keeps the box size', () => {
	assert.equal( String( run( null ).attrs.iconSize?.desktop ?? run( null ).attrs.iconSize ), '21px' );
} );

test( 'sizeByInk: the width and the height of one size come out the same, and a part the data does not name is left alone', () => {
	const call = ( block, slot, prop ) => sizeByInk( { block, slot, attributes: {}, prop, draft: { 1440: '21px' }, snaps: { 1440: { glyphInk: { text: null, markup: ASSET } } } } ).draft[ 1440 ];
	assert.equal( call( 'sgs/whatsapp-cta', ICON, 'width' ), call( 'sgs/whatsapp-cta', ICON, 'height' ) );
	assert.equal( call( 'sgs/whatsapp-cta', 'sgs-whatsapp-cta__label', 'width' ), '21px', 'another part of the block' );
	assert.equal( call( 'sgs/text', ICON, 'width' ), '21px', 'another block' );
	assert.equal( call( 'sgs/whatsapp-cta', ICON, 'margin-left' ), '21px', 'another property' );
} );

test( 'the accordion toggle glyph is sized by the Lucide icon its openIcon names: a typed plus draws 16 of 24 units, so 13px of ink is a 19.5px size', () => {
	const sized = ( attributes, text, glyph = true ) => sizeByInk( { block: 'sgs/accordion', slot: '.c:nth-of-type(2) > .h > .sgs-accordion-item__icons', attributes, glyph, prop: 'width', draft: { 1440: '22px' }, snaps: { 1440: { glyphInk: { text, markup: null } } } } ).draft[ 1440 ];
	assert.equal( sized( { openIcon: 'plus' }, { w: 13, h: 13 } ), '19.5px' );
	assert.equal( sized( { openIcon: 'x' }, { w: 12, h: 12 } ), '20.5px', 'the x draws 14 of 24 units in its box: 12 / (14 / 24)' );
	assert.equal( sized( { openIcon: 'plus' }, { w: 10, h: 13 } ), '19.5px', 'the larger side of the ink is the glyph (one value for width and height)' );
	assert.equal( sized( { openIcon: 'plus' }, { w: 13, h: 13 }, false ), '22px', 'a ring the skeleton did not read as a glyph is a box: sized as the draft draws it' );
	assert.notEqual( sized( {}, { w: 13, h: 13 } ), '19.5px', 'with no openIcon the block draws its default chevron, whose share is its own' );
} );

test( 'the shares: the registry WhatsApp glyph fills its viewBox, the draft asset spans 20 of 24, a Lucide plus 16 of 24', () => {
	assert.ok( Math.abs( inkShare( liveGlyphSvg( { block: 'sgs/whatsapp-cta', slot: ICON } ) ) - 1 ) < 0.01 );
	assert.ok( Math.abs( draftInkShare( ASSET ) - 20 / 24 ) < 0.01 );
	assert.ok( Math.abs( inkShare( lucideSvg( 'plus' ) ) - 16 / 24 ) < 1e-9 );
	assert.equal( draftInkShare( '<svg viewBox="0 0 24 24"><g transform="scale(2)"><path d="M0 0h5"/></g></svg>' ), null, 'a drawing through a transform is not read' );
} );

test( 'every entry of data/glyph-parts.json is true of the block\'s render and settings', () => {
	const parts = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;
	const root = new URL( '../../../plugins/sgs-blocks/src/blocks/', import.meta.url );
	const render = ( block ) => fs.readFileSync( new URL( `${ block.replace( 'sgs/', '' ) }/render.php`, root ), 'utf8' );
	assert.ok( render( 'sgs/whatsapp-cta' ).includes( parts[ 'sgs/whatsapp-cta' ][ ICON ].renders ), 'the WhatsApp CTA draws the registry glyph in its icon part' );
	const acc = JSON.parse( fs.readFileSync( new URL( 'accordion/block.json', root ), 'utf8' ) ).attributes;
	assert.equal( acc.openIcon.default, parts[ 'sgs/accordion' ][ 'sgs-accordion-item__icons' ].lucide.default );
	assert.ok( lucideSvg( parts[ 'sgs/accordion' ][ 'sgs-accordion-item__icons' ].lucide.default ), 'the default icon is a Lucide icon the plugin ships' );
} );

// The page read: an img of an svg file, an inline svg and a typed character each carry their drawn extent (collectMany `glyphInk`), a box
// that holds more than a glyph carries none.
test( 'the draft read carries the svg asset\'s source, an inline svg\'s markup and a typed glyph\'s canvas ink; words and a raster image carry none', async () => {
	const { default: os } = await import( 'node:os' );
	const { default: path } = await import( 'node:path' );
	const { serveDraft } = await import( '../lib/draft.mjs' );
	const { readDraft } = await import( '../lib/fill-read.mjs' );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-glyph-ink-' ) );
	fs.writeFileSync( path.join( dir, 'mark.svg' ), ASSET );
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:26px sans-serif} .box{display:block;width:60px;height:30px}</style></head><body>
<img class="asset" src="mark.svg" width="21" height="21" alt="">
<svg class="inline" width="30" height="30" viewBox="0 0 24 24"><path d="M2 12h20" stroke="#000" stroke-width="2"/></svg>
<span class="typed">+</span>
<span class="words box">Plus words</span>
<img class="raster" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10" alt="">
</body></html>` );
	const served = await serveDraft( dir );
	try {
		const tree = [ '.asset', '.inline', '.typed', '.words', '.raster' ].map( ( draftRef ) => ( { name: 'sgs/responsive-logo', draftRef, attributes: {} } ) );
		const read = await readDraft( { url: served.url, nodes: skeletonNodes( tree ), headless: true, sweep: false } );
		const at = ( i ) => read.widths[ 1440 ][ `${ i }:` ].glyphInk;
		assert.ok( /<svg\b/.test( at( 0 )?.markup ?? '' ), 'the img of an svg file carries the file\'s source' );
		assert.ok( Math.abs( draftInkShare( at( 0 ).markup ) - 20 / 24 ) < 0.01 );
		assert.ok( /<svg\b/.test( at( 1 )?.markup ?? '' ), 'the inline svg carries its markup' );
		const typed = at( 2 )?.text;
		assert.ok( typed && typed.w > 6 && typed.w < 26, `a plus at 26px has an ink box of about 15px, got ${ JSON.stringify( typed ) }` );
		assert.equal( at( 3 ), null, 'a box of words carries no glyph ink' );
		assert.equal( at( 4 ), null, 'a raster image carries no glyph ink' );
	} finally {
		await served.close();
	}
} );

test( 'MUST FAIL: an svg asset that never answers is cut after a few seconds: the collect still returns, with no ink read for that glyph', { timeout: 60000 }, async () => {
	const { default: net } = await import( 'node:net' );
	const { loadChromium } = await import( '../lib/fill-read.mjs' );
	const { collectMany } = await import( '../lib/fill-read-collect.mjs' );
	const { chromium } = await loadChromium();
	// A server that accepts the request and never writes a byte back: an external asset that hangs.
	const sockets = new Set();
	const hang = net.createServer( ( sock ) => { sockets.add( sock ); sock.on( 'error', () => {} ); sock.on( 'close', () => sockets.delete( sock ) ); } );
	await new Promise( ( done ) => hang.listen( 0, '127.0.0.1', done ) );
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.setContent( `<body><img class="slow" src="http://127.0.0.1:${ hang.address().port }/slow.svg" width="21" height="21" alt=""></body>`, { waitUntil: 'commit' } );
		await page.waitForSelector( '.slow', { state: 'attached' } );
		const collect = String( () => ( { styles: {} } ) );
		const resolve = String( ( f ) => document.querySelector( f ) );
		const started = Date.now();
		const read = await Promise.race( [
			page.evaluate( collectMany, [ [ { id: 'a', finder: '.slow', mark: null } ], collect, resolve, null, [], null, 'data-x' ] ),
			new Promise( ( done ) => setTimeout( () => done( 'HUNG' ), 20000 ) ),
		] );
		assert.notEqual( read, 'HUNG', 'the collect waited on an asset that never answers' );
		assert.equal( read.a.glyphInk, null, 'a glyph whose asset never answered has no ink read' );
		assert.ok( Date.now() - started < 15000, `the cut-off came after a few seconds (${ Date.now() - started }ms)` );
	} finally {
		await browser.close();
		sockets.forEach( ( sock ) => sock.destroy() );
		await new Promise( ( done ) => hang.close( done ) );
	}
} );

test( 'the skeleton carries the glyph mark to Fill: draftSlotGlyphs sets target.glyph, and a mark on a path the node does not read is a problem', () => {
	const node = ( extra ) => [ { name: 'sgs/accordion', draftRef: '.a', draftSlots: { '.c > .icons': 'g' }, attributes: {}, innerBlocks: [], ...extra } ];
	const targets = ( tree ) => skeletonNodes( tree )[ 0 ].targets;
	assert.equal( targets( node( { draftSlotGlyphs: { '.c > .icons': true } } ) ).find( ( t ) => '.c > .icons' === t.slot ).glyph, true );
	assert.equal( targets( node( {} ) ).find( ( t ) => '.c > .icons' === t.slot ).glyph, undefined, 'no mark, no flag' );
	assert.match( skeletonProblems( node( { draftSlotGlyphs: { '.elsewhere': true } } ) ).join( ' ' ), /draftSlotGlyphs ".elsewhere" must name a draftSlots path/ );
	assert.deepEqual( skeletonProblems( node( { draftSlotGlyphs: { '.c > .icons': true } } ) ), [] );
} );
