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

// ---- sgs/icon: every icon is sized by the ink it draws, whatever the drawing (ALL-001: Eye Care's footer WhatsApp 18 against 15, Mama's 20 against 13.5) ----

const SHAPE = '.sgs-icon__shape > .sgs-icon__svg';
const ICON_CAL = {
	block: 'sgs/icon',
	elements: { '': paint( {} ), [ SHAPE ]: paint( { width: '24px', height: '24px' } ) },
	settings: { iconSize: { slot: SHAPE, slots: [ SHAPE ], property: 'width', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
};

function runIcon( attributes, glyphInk, box = 18 ) {
	const skeleton = [ { name: 'sgs/icon', draftRef: '.i', draftSlots: { [ SHAPE ]: 'glyph' }, attributes, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gi' );
	const px = `${ box }px`;
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, {
		'0:': snap( {} ),
		[ `0:${ SHAPE }` ]: snap( { width: px, height: px }, { glyphInk } ),
	} ] ) );
	const declared = Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, { [ `0:${ SHAPE }` ]: { width: px, height: px } } ] ) );
	const reads = { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => ICON_CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const size = tree[ 0 ].attributes.iconSize;
	return { size: String( size?.desktop ?? size ), out };
}

// Mama's footer draws its WhatsApp glyph as an outline bubble stroked 2 units wide in a 20px box: it paints 13.4px of ink.
const OUTLINE = '<svg width="20" height="20" viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round"><path d="M4 20l1.3-4A8 8 0 1 1 8.5 19Z"></path><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2Z" style="fill:currentColor;stroke:none"></path></svg>';

test( 'MUST FAIL BEFORE: a brand icon (sgs/icon, WhatsApp) is sized by the draft\'s ink: an 18px img of a mark spanning 20 of 24 units draws 15px, not 18px', () => {
	const { size, out } = runIcon( { iconSource: 'brand', brandName: 'whatsapp' }, { text: null, markup: ASSET } );
	assert.equal( size, '15px', `notes: ${ JSON.stringify( out.notes?.filter( ( n ) => /ink/.test( n ) ) ) }` );
} );

test( 'MUST FAIL BEFORE: an outline glyph in a 20px box (13.4px of ink) takes the size whose filled brand glyph draws 13.4px', () => {
	assert.equal( runIcon( { iconSource: 'brand', brandName: 'whatsapp' }, { text: null, markup: OUTLINE }, 20 ).size, '13.5px' );
} );

test( 'a Lucide icon is sized by the share its own drawing fills: a typed plus of 13px ink is a 19.5px plus icon, the default star is its own share', () => {
	assert.equal( runIcon( { iconSource: 'lucide', iconName: 'plus' }, { text: { w: 13, h: 13 }, markup: null }, 22 ).size, '19.5px' );
	const star = inkShare( lucideSvg( 'star' ) );
	assert.ok( star > 0.5 && star < 1 );
	assert.equal( runIcon( {}, { text: { w: 13, h: 13 }, markup: null }, 22 ).size, `${ Math.round( ( 13 / star ) * 2 ) / 2 }px`, 'no source set: the block draws its default Lucide star' );
} );

test( 'a saved custom svg is sized by its own share; an emoji, a dashicon and a source with no glyph keep the box', () => {
	const custom = '<svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z"/></svg>';
	const share = inkShare( custom );
	assert.ok( share > 0.7 && share < 1, 'the saved square has a share of its own (its strokes plus one stroke width over the viewBox)' );
	assert.equal( runIcon( { iconSource: 'custom', iconSvg: custom }, { text: { w: 12, h: 12 }, markup: null }, 22 ).size, `${ Math.round( ( 12 / share ) * 2 ) / 2 }px` );
	for ( const source of [ 'emoji', 'dashicon', 'wp-icon' ] ) {
		assert.equal( runIcon( { iconSource: source }, { text: { w: 12, h: 12 }, markup: null }, 22 ).size, '22px', source );
	}
	assert.equal( runIcon( { iconSource: 'custom', iconSvg: '' }, { text: { w: 12, h: 12 }, markup: null }, 22 ).size, '22px', 'a custom source with no svg saved' );
} );

test( 'negative control: a draft icon with no ink read keeps the box size', () => {
	assert.equal( runIcon( { iconSource: 'brand', brandName: 'whatsapp' }, null ).size, '18px' );
} );

test( 'the sgs/icon entries of data/glyph-parts.json are true of the block\'s render and settings', () => {
	const parts = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts[ 'sgs/icon' ];
	const root = new URL( '../../../plugins/sgs-blocks/src/blocks/icon/', import.meta.url );
	const render = fs.readFileSync( new URL( 'render.php', root ), 'utf8' );
	const attrs = JSON.parse( fs.readFileSync( new URL( 'block.json', root ), 'utf8' ) ).attributes;
	for ( const [ part, entry ] of Object.entries( parts ) ) {
		assert.ok( render.includes( entry.renders ), `${ part }: the render prints "${ entry.renders }"` );
		const i = entry.icon;
		for ( const key of [ 'source', 'brand', 'lucide', 'custom' ] ) {
			assert.ok( attrs[ i[ key ] ], `${ part }: the block has the setting ${ i[ key ] } (${ key })` );
		}
		assert.equal( attrs[ i.source ].default, i.sourceDefault );
		assert.equal( attrs[ i.lucide ].default, i.lucideDefault );
		assert.ok( lucideSvg( i.lucideDefault ), 'the default icon is one the plugin ships' );
	}
} );

test( 'MUST FAIL BEFORE: the drawing inside a part (a trailing svg step) is sized like the part; sgs/button\'s icon is its Lucide icon, or the saved svg where one is saved', () => {
	const svgOf = ( block, slot, attributes ) => liveGlyphSvg( { block, slot, attributes } );
	assert.ok( Math.abs( inkShare( svgOf( 'sgs/icon', '.sgs-icon__shape > .sgs-icon__glyph > svg', { iconSource: 'brand', brandName: 'whatsapp' } ) ) - 1 ) < 0.01 );
	assert.equal( svgOf( 'sgs/button', '.sgs-button__icon > svg', { icon: 'plus' } ), lucideSvg( 'plus' ) );
	assert.equal( svgOf( 'sgs/button', '.sgs-button__icon > svg', { icon: 'plus', iconSvg: '<svg viewBox="0 0 24 24"><path d="M3 3h18"/></svg>' } ), '<svg viewBox="0 0 24 24"><path d="M3 3h18"/></svg>' );
	assert.equal( svgOf( 'sgs/button', '.sgs-button__icon > svg', {} ), null, 'a button with no icon draws none' );
	assert.equal( svgOf( 'sgs/button', '.sgs-button__label', { icon: 'plus' } ), null, 'another part of the button' );
	assert.equal( svgOf( 'sgs/icon', 'svg', { iconSource: 'brand', brandName: 'whatsapp' } ), null, 'a bare svg step names no part' );
} );

// A page read copies the draft svg with the paint its CSS gave each drawing element, and a computed stroke width carries its unit.
test( 'MUST FAIL: an outline glyph whose read stroke width is "2px" counts its stroke, the same as a bare 2', () => {
	const mark = ( w ) => `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="${ w }" stroke-linejoin="round" d="M4 20l1.3-4A8 8 0 1 1 8.5 19Z"></path></svg>`;
	assert.ok( Math.abs( draftInkShare( mark( '2px' ) ) - draftInkShare( mark( '2' ) ) ) < 1e-9, 'a unit on the stroke width changes nothing' );
	assert.ok( draftInkShare( mark( '2px' ) ) > 0.7, 'the share is a number' );
	const sized = sizeByInk( { block: 'sgs/icon', slot: '.sgs-icon__shape > .sgs-icon__glyph', attributes: { iconSource: 'brand', brandName: 'whatsapp' }, prop: 'width', draft: { 1440: '20px' }, snaps: { 1440: { glyphInk: { text: null, markup: mark( '2px' ) } } } } );
	assert.equal( sized.draft[ 1440 ], `${ Math.round( draftInkShare( mark( '2' ) ) * 20 * 2 ) / 2 }px`, 'the glyph is drawn at the ink the stroked outline draws, not at the box' );
} );

test( 'the sgs/social-icons entry of data/glyph-parts.json names the glyph its row size paints, drawn by its sgs/icon children', () => {
	const all = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;
	assert.deepEqual( all[ 'sgs/social-icons' ][ 'sgs-icon__svg' ], all[ 'sgs/icon' ][ 'sgs-icon__svg' ], 'the row\'s glyph is the icon block\'s glyph' );
	assert.deepEqual( all[ 'sgs/social-icons' ][ 'sgs-icon__glyph' ], all[ 'sgs/icon' ][ 'sgs-icon__glyph' ], 'the row\'s size is calibrated on the glyph box, which holds the same drawing' );
	// The row's calibrated size slot (childIconSize) ends at the glyph box: the live drawing there is the copy's brand.
	const rowSlot = '.sgs-icon:nth-of-type(1) > .sgs-icon__link > .sgs-icon__shape > .sgs-icon__glyph';
	assert.ok( liveGlyphSvg( { block: 'sgs/social-icons', slot: rowSlot, attributes: { iconSource: 'brand', brandName: 'instagram' } } ).includes( 'viewBox' ), 'a row read at the glyph box finds the copy\'s brand drawing' );
	assert.equal( liveGlyphSvg( { block: 'sgs/social-icons', slot: rowSlot, attributes: {} } ), lucideSvg( 'star' ), 'a copy with no brand is the block\'s default Lucide star' );
	const attrs = JSON.parse( fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/social-icons/block.json', import.meta.url ), 'utf8' ) ).attributes;
	assert.ok( attrs.childIconSize, 'the row has the size setting that paints that glyph' );
	const render = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/social-icons/render.php', import.meta.url ), 'utf8' );
	assert.ok( render.includes( 'sgs/icon' ), 'the row renders sgs/icon children' );
} );

test( 'the sgs/button entry of data/glyph-parts.json is true of the button\'s render and settings', () => {
	const entry = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts[ 'sgs/button' ][ 'sgs-button__icon' ];
	const root = new URL( '../../../plugins/sgs-blocks/src/blocks/button/', import.meta.url );
	const render = fs.readFileSync( new URL( 'render.php', root ), 'utf8' );
	const attrs = JSON.parse( fs.readFileSync( new URL( 'block.json', root ), 'utf8' ) ).attributes;
	assert.ok( render.includes( entry.renders ) && render.includes( 'sgs-button__icon' ) );
	assert.equal( attrs[ entry.icon.lucide ].default, entry.icon.lucideDefault );
	assert.ok( attrs[ entry.icon.custom ] );
} );

test( 'each brand is sized by its own registry mark: Facebook\'s mark fills 70% of its box, so 12px of ink is a 17px size; WhatsApp\'s fills all of it', () => {
	const ink = { text: { w: 12, h: 12 }, markup: null };
	assert.equal( runIcon( { iconSource: 'brand', brandName: 'facebook' }, ink, 20 ).size, '17px' );
	assert.equal( runIcon( { iconSource: 'brand', brandName: 'whatsapp' }, ink, 20 ).size, '12px' );
	assert.equal( runIcon( { iconSource: 'brand', brandName: 'no-such-brand' }, ink, 20 ).size, runIcon( { iconSource: 'lucide' }, ink, 20 ).size, 'a brand the registry lacks draws the block\'s own Lucide icon' );
} );
