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
import { draftInkShare, liveGlyphSvg, sizeByInk, insetByInk, tileIsOwnPart, drawnAttributes } from '../lib/fill-glyph-ink.mjs';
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

// ---- Review fixes: an icon that draws its own tile keeps its box (F1), a box in rem/em/% is read as drawn (F2), an unreadable stroke width reads no ink (F4) ----

import { svgInkExtent, drawsOwnGround, strokeWidthOf } from '../lib/fill-icon.mjs';

// A 40px badge: a green disc across the whole 24-unit viewBox with a white tick on it. Its ink is its tile, so it is not a glyph in a box.
const BADGE = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#25d366"/><path d="M7 12.5l3 3 7-7" fill="none" stroke="#fff" stroke-width="2"/></svg>';
// One outline square stroked across the whole viewBox: its ink (stroke included) is more than 100% of the viewBox, and it has no second shape.
const OVERFULL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const BRAND = { iconSource: 'brand', brandName: 'whatsapp' };
const ink = ( attributes, read, draft, snaps ) => sizeByInk( { block: 'sgs/icon', slot: '.sgs-icon__shape > .sgs-icon__glyph', attributes, prop: 'width', draft, snaps: snaps ?? { 1440: { glyphInk: read } } } );

test( 'MUST FAIL: a 40px badge (a disc across the viewBox with a tick) keeps its 40px box, not the 58px its 108% ink would size it to', () => {
	assert.ok( draftInkShare( BADGE ) > 1, 'the badge reads more than the whole viewBox: the rule alone would size it to '+ Math.round( draftInkShare( BADGE ) * 40 * 2 ) / 2 + 'px' );
	assert.equal( drawsOwnGround( BADGE ), true );
	const sized = ink( BRAND, { text: null, markup: BADGE }, { 1440: '40px' } );
	assert.equal( sized.draft[ 1440 ], '40px' );
	assert.ok( sized.notes.some( ( n ) => /1440/.test( n ) && /ground/.test( n ) ), `a note names why: ${ JSON.stringify( sized.notes ) }` );
	const end = runIcon( BRAND, { text: null, markup: BADGE }, 40 );
	assert.equal( end.size, '40px', 'through Fill' );
} );

test( 'drawsOwnGround: a mark with an outline-only or unfilled first shape, a single filled shape or a ground that does not span the viewBox is no tile', () => {
	assert.equal( drawsOwnGround( ASSET ), false, 'one filled disc is the glyph itself' );
	assert.equal( drawsOwnGround( BARE ), false );
	assert.equal( drawsOwnGround( '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z" fill="none"/><path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z" fill="currentColor"/></svg>' ), false, 'the Material no-op box has fill none' );
	assert.equal( drawsOwnGround( '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#25d366"/><path d="M7 12.5l3 3 7-7" fill="none" stroke="#fff"/></svg>' ), false, 'a disc across two thirds of the viewBox is a glyph with a smaller disc' );
	assert.equal( drawsOwnGround( 'not an svg' ), false );
} );

test( 'MUST FAIL: a draft glyph element that paints a background or a border (glyphInk.boxed) keeps its box whatever its ink share', () => {
	const sized = ink( BRAND, { text: null, markup: ASSET, boxed: true }, { 1440: '40px' } );
	assert.equal( sized.draft[ 1440 ], '40px' );
	assert.ok( sized.notes.some( ( n ) => /background or border/.test( n ) ), JSON.stringify( sized.notes ) );
	assert.equal( ink( BRAND, { text: null, markup: ASSET, boxed: false }, { 1440: '40px' } ).draft[ 1440 ], '33.5px', 'negative control: the same read unboxed is sized by ink (20 of 24 units of 40px)' );
	assert.equal( ink( BRAND, { text: { w: 14, h: 14 }, markup: null, boxed: true }, { 1440: '20px' } ).draft[ 1440 ], '20px', 'a typed glyph in a tile as well' );
} );

test( 'MUST FAIL: a draft svg whose ink is more than its whole viewBox keeps its box', () => {
	assert.ok( draftInkShare( OVERFULL ) > 1 );
	assert.equal( drawsOwnGround( OVERFULL ), false, 'it is one unfilled shape, so only the share rule can hold it' );
	const sized = ink( BRAND, { text: null, markup: OVERFULL }, { 1440: '20px' } );
	assert.equal( sized.draft[ 1440 ], '20px' );
	assert.ok( sized.notes.some( ( n ) => /more than a glyph fills/.test( n ) ), JSON.stringify( sized.notes ) );
} );

// ---- F2: a box declared in rem, em or % is sized from the box the page drew ----

test( 'MUST FAIL: a draft icon declared 1.25rem, 1.5em or 50% is sized by its ink from the box the page rendered at that width', () => {
	for ( const [ declared, drawn ] of [ [ '1.25rem', 20 ], [ '1.5em', 24 ], [ '50%', 30 ] ] ) {
		const sized = ink( BRAND, null, { 1440: declared }, { 1440: { glyphInk: { text: null, markup: ASSET }, rect: { x: 0, y: 0, w: drawn, h: drawn } } } );
		assert.equal( sized.draft[ 1440 ], `${ Math.round( ( drawn * 20 / 24 ) * 2 ) / 2 }px`, `${ declared } drawn at ${ drawn }px` );
		assert.ok( sized.notes.some( ( n ) => new RegExp( `${ drawn }px as drawn` ).test( n ) ), JSON.stringify( sized.notes ) );
	}
	const height = sizeByInk( { block: 'sgs/icon', slot: '.sgs-icon__shape > .sgs-icon__glyph', attributes: BRAND, prop: 'height', draft: { 1440: '1.25rem' }, snaps: { 1440: { glyphInk: { text: null, markup: ASSET }, rect: { x: 0, y: 0, w: 99, h: 20 } } } } );
	assert.equal( height.draft[ 1440 ], '16.5px', 'a height reads the rendered height' );
	assert.equal( ink( BRAND, null, { 1440: '1.25rem' }, { 1440: { glyphInk: { text: null, markup: ASSET } } } ).draft[ 1440 ], '1.25rem', 'no rendered box: the declared length stands' );
} );

test( 'MUST FAIL: a rem box the ink already fills keeps the length the draft declared', () => {
	const sized = ink( BRAND, null, { 1440: '1.25rem' }, { 1440: { glyphInk: { text: null, markup: BARE }, rect: { x: 0, y: 0, w: 20, h: 20 } } } );
	assert.equal( sized.draft[ 1440 ], '1.25rem' );
	assert.deepEqual( sized.notes, [] );
} );

// ---- F4: only a unitless or px stroke width is read ----

test( 'MUST FAIL: strokeWidthOf takes a bare number or px and nothing else', () => {
	for ( const ok of [ '2', '2px', ' 2px ', '1.5', '.5px', '0' ] ) {
		assert.ok( Number.isFinite( strokeWidthOf( ok ) ), ok );
	}
	assert.equal( strokeWidthOf( '2px' ), 2 );
	assert.equal( strokeWidthOf( ' 1.5 ' ), 1.5 );
	for ( const bad of [ 'calc(2px)', '', '  ', '1em', '10%', '2rem', 'inherit', '2px 3px' ] ) {
		assert.ok( Number.isNaN( strokeWidthOf( bad ) ), `"${ bad }" is no width`  );
	}
} );

test( 'MUST FAIL: an svg whose stroke width is calc(), empty, em or % has no ink read, and sizeByInk keeps the box and says so', () => {
	const mark = ( w ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="${ w }" d="M4 20l1.3-4A8 8 0 1 1 8.5 19Z"></path></svg>`;
	for ( const ok of [ '2', '2px', ' 2px ' ] ) {
		assert.ok( svgInkExtent( mark( ok ) ), `"${ ok }" reads` );
	}
	for ( const bad of [ 'calc(2px)', '', '1em', '10%' ] ) {
		assert.equal( svgInkExtent( mark( bad ) ), null, `"${ bad }" reads no ink` );
		const sized = ink( BRAND, { text: null, markup: mark( bad ) }, { 1440: '20px' } );
		assert.equal( sized.draft[ 1440 ], '20px', `"${ bad }": the box stands` );
		assert.ok( sized.notes.some( ( n ) => /could not be read/.test( n ) ), `"${ bad }": a note says so (${ JSON.stringify( sized.notes ) })` );
	}
	const inherited = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor" stroke-width="calc(1px + 1px)"><path fill="none" d="M4 20l1.3-4A8 8 0 1 1 8.5 19Z"></path></svg>';
	assert.equal( svgInkExtent( inherited ), null, 'a width inherited from the svg element is read the same way' );
	const unstroked = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" stroke-width="calc(1px)" d="M4 20l1.3-4A8 8 0 1 1 8.5 19Z"></path></svg>';
	assert.ok( svgInkExtent( unstroked ), 'a width on a shape that is not stroked is never read' );
} );

// ---- A CSS tile (a link with a background that holds the glyph) is not shrunk when the glyph's ink sizes the glyph smaller ----
// The block's tile is "icon size + 2 x spacing" while its size is unset, so a tile the draft draws at its own size must be written as the
// shape's size, or sizing the glyph by ink would shrink the tile with it (lib/fill-shared-box.mjs::placeSharedBox).

function runTile( { tile, glyphBox = 20, markup = ASSET, separate = false, ground = 'rgb(37, 211, 102)', held = {} } ) {
	const TILE = '.sgs-icon__shape';
	const GLYPH = '.sgs-icon__shape > .sgs-icon__glyph';
	const BOXED = { display: 'inline-flex', width: '44px', height: '44px', 'min-height': '0px', color: 'rgb(20, 20, 20)', 'font-size': '16px' };
	const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
	const setting = ( slot, property, properties ) => ( { slot, slots: [ slot ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], properties } );
	const cal = {
		block: 'sgs/icon',
		elements: { '': tiers( separate ? { ...BOXED, width: '60px', height: '60px' } : BOXED ), [ TILE ]: tiers( BOXED ), [ GLYPH ]: tiers( { display: 'flex', width: '24px', height: '24px' } ) },
		settings: { shapeSize: setting( TILE, 'height', [ 'height', 'width' ] ), iconSize: setting( GLYPH, 'font-size', [ 'font-size', 'width' ] ) },
		discovered: {},
	};
	const skeleton = [ { name: 'sgs/container', draftRef: '.p', attributes: { layout: 'stack' }, innerBlocks: [ { name: 'sgs/icon', draftRef: '.i', draftSlots: { ...( separate ? { [ TILE ]: 'shape' } : {} ), [ GLYPH ]: 'glyph' }, attributes: { ...BRAND, sgsChildSizing: { desktop: 'fill' }, ...held } } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'tile' );
	const glyph = nodes[ 1 ].targets.find( ( t ) => GLYPH === t.slot );
	const shape = nodes[ 1 ].targets.find( ( t ) => TILE === t.slot );
	const root = ( w ) => ( { rect: { x: 0, y: 0, w: tile, h: tile }, styles: { display: 'flex', width: `${ tile }px`, height: `${ tile }px`, 'min-height': `${ tile }px`, 'background-color': ground, color: 'rgb(20, 20, 20)', 'font-size': '16px' }, layoutDisplay: 'flex', layoutChildren: 1 } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': { rect: { x: 0, y: 0, w, h: 400 }, styles: { display: 'flex', 'flex-direction': 'column', color: 'rgb(20, 20, 20)', 'font-size': '16px' }, layoutDisplay: 'flex', layoutChildren: 1 },
		'1:': root( w ),
		...( shape ? { [ shape.id ]: root( w ) } : {} ),
		[ glyph.id ]: { rect: { x: 0, y: 0, w: glyphBox, h: glyphBox }, styles: { display: 'block', width: `${ glyphBox }px`, height: `${ glyphBox }px` }, pseudo: {}, inFlow: true, words: '', href: null, glyphInk: { text: null, markup, boxed: false } },
	} ] ) );
	const declared = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': { 'min-height': `${ tile }px` }, ...( shape ? { [ shape.id ]: { width: `${ tile }px`, height: `${ tile }px` } } : {} ), [ glyph.id ]: { width: `${ glyphBox }px`, height: `${ glyphBox }px` } } ] ) );
	const container = { block: 'sgs/container', elements: { '': tiers( { display: 'block', width: 'auto' } ) }, settings: {} };
	const out = fillTree( { tree, nodes, reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/icon' === b ? cal : container ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { icon: tree[ 0 ].innerBlocks[ 0 ].attributes, out };
}

test( 'guard: a CSS tile keeps the size the draft draws it at when the glyph inside is sized smaller by its ink (a 48px tile, and one the size of the block\'s own default)', () => {
	for ( const tile of [ 48, 44 ] ) {
		const { icon, out } = runTile( { tile } );
		const iconSize = String( icon.iconSize?.desktop ?? icon.iconSize );
		assert.equal( iconSize, '16.5px', `the 20px glyph box of a mark spanning 20 of 24 units draws 16.5px of ink-sized glyph (tile ${ tile })` );
		const shape = icon.shapeSize?.desktop ?? {};
		assert.equal( shape.height, `${ tile }px`, `the ${ tile }px tile is written as the shape's height, not left to follow iconSize (writes: ${ JSON.stringify( out.writes.map( ( w ) => [ w.attr, w.prop, w.after ] ) ) })` );
		assert.equal( icon.shapeSizeLinked, false, 'the width does not drag the height' );
	}
} );

test( 'MUST FAIL: a tile the draft draws as its own element (the block\'s shape part) keeps its size when the glyph inside is sized by ink', () => {
	for ( const tile of [ 48, 44 ] ) {
		const { icon, out } = runTile( { tile, separate: true } );
		assert.equal( String( icon.iconSize?.desktop ?? icon.iconSize ), '16.5px', `tile ${ tile }` );
		const shape = icon.shapeSize?.desktop ?? {};
		assert.equal( shape.width, `${ tile }px`, `tile ${ tile }: the shape width (writes: ${ JSON.stringify( out.writes.map( ( w ) => [ w.attr, w.prop, w.after, w.how ] ) ) })` );
		assert.equal( shape.height, `${ tile }px`, `tile ${ tile }: the shape height` );
	}
} );

test( 'negative controls: a tile is not pinned where the ink fills the glyph box (no size change) or where the draft part paints no background or border', () => {
	const fills = runTile( { tile: 44, separate: true, markup: BARE } );
	assert.equal( String( fills.icon.iconSize?.desktop ?? fills.icon.iconSize ), '20px', 'the mark fills its 20px box: the glyph is written at the box' );
	assert.equal( fills.icon.shapeSize, undefined, 'nothing about the tile is written' );
	const bare = runTile( { tile: 44, separate: true, ground: 'rgba(0, 0, 0, 0)' } );
	assert.equal( String( bare.icon.iconSize?.desktop ?? bare.icon.iconSize ), '16.5px' );
	assert.equal( bare.icon.shapeSize, undefined, 'a part that paints nothing is no tile' );
} );

// ---- The space ink sizing takes from the glyph's box goes back to the padding and the gap around it (the WhatsApp button widths, ALL-001 / EC-255) ----

const PADDED = {
	block: 'sgs/whatsapp-cta',
	elements: { '': paint( { padding: '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'column-gap': '0px', 'row-gap': '0px' } ), [ ICON ]: paint( { width: '24px', height: '24px' } ) },
	settings: {
		iconSize: CAL.settings.iconSize,
		padding: { slot: '', slots: [ '' ], property: 'padding', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] },
		iconGap: { slot: '', slots: [ '' ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] },
	},
	discovered: {},
};

// A button of padding 12px holding a glyph box `box` square (and, with a label, an 8px gap and a 60px label). `glyphLeft`: the glyph is the first content.
function runPadded( { box = 21, markup = ASSET, label = true, tall = true, glyphLeft = true, boxed = false, pad = 12, gap = 8 } = {} ) {
	const skeleton = [ { name: 'sgs/whatsapp-cta', draftRef: '.wa', draftSlots: { [ ICON ]: 'icon' }, attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'inset' );
	const inner = box + ( label ? gap + 60 : 0 );
	const rootW = pad * 2 + inner;
	const rootH = pad * 2 + ( tall ? box : box + 10 );
	const glyphX = glyphLeft ? pad : pad + inner - box;
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, {
		'0:': snap( { 'padding-top': `${ pad }px`, 'padding-right': `${ pad }px`, 'padding-bottom': `${ pad }px`, 'padding-left': `${ pad }px`, 'column-gap': label ? `${ gap }px` : '0px', 'row-gap': label ? `${ gap }px` : '0px' }, { rect: { x: 0, y: 0, w: rootW, h: rootH } } ),
		[ `0:${ ICON }` ]: snap( { width: `${ box }px`, height: `${ box }px` }, { rect: { x: glyphX, y: pad, w: box, h: box }, glyphInk: { text: null, markup, boxed } } ),
	} ] ) );
	const declared = Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, { [ `0:${ ICON }` ]: { width: `${ box }px`, height: `${ box }px` } } ] ) );
	const out = fillTree( { tree, nodes, reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => PADDED, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const a = tree[ 0 ].attributes;
	const at = ( v ) => v?.desktop ?? v;
	return { a, out, size: String( at( a.iconSize ) ), pad: at( a.padding ) ?? {}, gap: at( a.iconGap ), notes: out.notes?.filter( ( n ) => /becomes/.test( n ) ) };
}

test( 'MUST FAIL: a label button whose glyph box is 21px and ink 17.5px gives the 3.5px back: half to the outer padding, half to the gap, and the same to the top and bottom where the glyph sets the height', () => {
	const r = runPadded();
	assert.equal( r.size, '17.5px' );
	assert.equal( r.pad.left, '13.75px', `outer side (${ JSON.stringify( r.notes ) })` );
	assert.equal( r.pad.right ?? '12px', '12px', 'the label side is the label\'s own' );
	assert.equal( r.pad.top, '13.75px' );
	assert.equal( r.pad.bottom, '13.75px' );
	assert.equal( r.gap, '9.75px' );
	assert.equal( runPadded( { glyphLeft: false } ).pad.right, '13.75px', 'a glyph on the right takes it on the right padding' );
} );

test( 'MUST FAIL: an icon-only button gives (box - ink)/2 to all four paddings and no gap', () => {
	const r = runPadded( { label: false } );
	assert.deepEqual( [ r.pad.left, r.pad.right, r.pad.top, r.pad.bottom ], [ '13.75px', '13.75px', '13.75px', '13.75px' ] );
	assert.equal( r.gap, undefined, 'there is no label, so no gap to give to' );
} );

test( 'MUST FAIL: the height keeps its padding where the label, not the glyph, sets the height', () => {
	const r = runPadded( { tall: false } );
	assert.equal( r.pad.top ?? '12px', '12px' );
	assert.equal( r.pad.left, '13.75px', 'the width still takes it' );
} );

test( 'an icon whose ink fills its box, or a glyph held by its box, writes nothing extra to the padding or the gap', () => {
	for ( const r of [ runPadded( { markup: BARE } ), runPadded( { boxed: true } ), runPadded( { markup: BADGE } ) ] ) {
		assert.equal( r.notes.length, 0, JSON.stringify( r.notes ) );
		assert.notEqual( r.pad.left, '13.75px' );
		assert.ok( ! r.gap || '8px' === r.gap, `gap ${ r.gap }` );
	}
} );

test( 'every glyph part that lists an inset belongs to a block that has the padding and gap settings the space goes to, and a block that lists none gets none', () => {
	const parts = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;
	const listed = Object.entries( parts ).filter( ( [ , p ] ) => Object.values( p ).some( ( e ) => e.inset ) ).map( ( [ b ] ) => b ).sort();
	assert.deepEqual( listed, [ 'sgs/button', 'sgs/whatsapp-cta' ] );
	for ( const block of listed ) {
		const attrs = JSON.parse( fs.readFileSync( new URL( `../../../plugins/sgs-blocks/src/blocks/${ block.replace( 'sgs/', '' ) }/block.json`, import.meta.url ), 'utf8' ) ).attributes;
		assert.ok( attrs.padding && attrs.iconGap, `${ block } holds padding and iconGap` );
	}
	const same = insetByInk( { block: 'sgs/icon', attributes: BRAND, targets: [ { id: 't', slot: '.sgs-icon__shape > .sgs-icon__glyph', glyph: true } ], target: { id: 't', slot: '' }, prop: 'padding-left', draft: { 1440: '12px' }, reads: { widths: {} } } );
	assert.deepEqual( same.draft, { 1440: '12px' } );
} );

test( 'a tile size the node already holds, at any device, is left whole by the pin', () => {
	const held = { shapeSize: { tablet: { width: '60px', height: '60px' } }, shapeSizeLinked: false };
	const { icon } = runTile( { tile: 44, separate: true, held } );
	assert.deepEqual( icon.shapeSize, held.shapeSize );
} );

test( 'the padding and gap of an element that is not the one holding the glyph take nothing back', () => {
	const targets = [ { id: 'root', slot: '' }, { id: 'glyph', slot: ICON, glyph: true } ];
	const read = { rect: { x: 12, y: 12, w: 21, h: 21 }, styles: {}, glyphInk: { text: null, markup: ASSET } };
	const reads = { widths: { 1440: { root: { rect: { x: 0, y: 0, w: 113, h: 45 }, styles: { 'padding-left': '12px' } }, glyph: read } } };
	const on = ( target, prop ) => insetByInk( { block: 'sgs/whatsapp-cta', attributes: {}, targets, target, prop, draft: { 1440: '12px' }, reads } ).draft[ 1440 ];
	assert.equal( on( targets[ 0 ], 'padding-left' ), '13.75px', 'the holder takes it' );
	assert.equal( on( targets[ 1 ], 'padding-left' ), '12px', 'the glyph part\'s own padding does not' );
} );

// ---- A toggle drawn as one element, where the block sizes the circle and the glyph apart ----

const TOGGLE = '.c:nth-of-type(2) > .h > .sgs-accordion-item__icons';
const toggle = ( read, tiled ) => sizeByInk( { block: 'sgs/accordion', slot: TOGGLE, attributes: { openIcon: 'plus' }, glyph: true, tiled, prop: 'width', draft: { 1440: '36px' }, snaps: { 1440: { glyphInk: read } } } ).draft[ 1440 ];

test( 'MUST FAIL: a plus typed straight into its painted circle is sized by its ink where the circle is a part with its own size', () => {
	assert.equal( toggle( { text: { w: 12, h: 12 }, markup: null, boxed: true }, true ), '18px', '12px of ink at 16 of 24 units, not the 36px circle' );
	assert.equal( toggle( { text: { w: 12, h: 12 }, markup: null, boxed: true }, false ), '36px', 'with no size of its own the circle is what the size draws' );
	assert.equal( toggle( { text: null, markup: ASSET, boxed: true }, true ), '36px', 'a drawing in a painted box stays sized by its box' );
} );

test( 'MUST FAIL: the circle is a part of its own only where a twin target reads the same element and a width setting paints that part', () => {
	const finder = { tpl: 'Root/31' };
	const glyph = { slot: '.a > .icon', finder };
	const cal = ( prop, state = null ) => ( { settings: { iconCircleSize: { ...CAL.settings.iconSize, slot: '.a > .icons', slots: [ '.a > .icons' ], property: prop, state } } } );
	const twin = { slot: '.a > .icons', finder: { tpl: 'Root/31' } };
	assert.equal( tileIsOwnPart( { targets: [ glyph, twin ], target: glyph, cal: cal( 'width' ) } ), true );
	assert.equal( tileIsOwnPart( { targets: [ glyph, twin ], target: glyph, cal: cal( 'background-color' ) } ), false, 'no size setting on it' );
	assert.equal( tileIsOwnPart( { targets: [ glyph, twin ], target: glyph, cal: cal( 'width', 'hover' ) } ), false, 'a hover size is not its size' );
	assert.equal( tileIsOwnPart( { targets: [ glyph, { ...twin, finder: { tpl: 'Root/30' } } ], target: glyph, cal: cal( 'width' ) } ), false, 'another element' );
	assert.equal( tileIsOwnPart( { targets: [ glyph, { slot: '', finder } ], target: glyph, cal: cal( 'width' ) } ), false, 'the block root is no tile part' );
	assert.equal( tileIsOwnPart( { targets: [ { slot: '.a > .icon' }, { slot: '.a > .icons' } ], target: { slot: '.a > .icon' }, cal: cal( 'width' ) } ), false, 'no element named' );
} );
test( 'MUST FAIL: a tile in a solid colour with no blue in it (black, pure red) keeps its size like any other', () => {
	const size = ( ground ) => runTile( { tile: 44, separate: true, ground } ).icon.shapeSize?.desktop;
	for ( const ground of [ 'rgb(0, 0, 0)', 'rgb(204, 0, 0)' ] ) {
		assert.deepEqual( size( ground ), size( 'rgb(37, 211, 102)' ), ground );
	}
	assert.equal( size( 'rgba(0, 0, 0, 0)' ), undefined );
} );

test( 'MUST FAIL BEFORE: a brand with a fixed-colour mark is sized by that mark in brand colours, and by the one-colour glyph in theme colours', () => {
	const shareOf = ( attributes ) => inkShare( liveGlyphSvg( { block: 'sgs/icon', slot: '.sgs-icon__glyph', attributes } ) );
	const oneColour = shareOf( { iconSource: 'brand', brandName: 'google', colourMode: 'theme' } );
	const mark = shareOf( { iconSource: 'brand', brandName: 'google', colourMode: 'brand-glyph' } );
	assert.ok( mark < oneColour - 0.03, `the four-colour mark fills less of its box (${ mark } against ${ oneColour })` );
	assert.equal( shareOf( { iconSource: 'brand', brandName: 'google' } ), mark, 'brand colours are on unless the mode is theme' );
	// The opposite: a brand with no fixed mark draws one glyph in every mode.
	assert.equal( shareOf( { iconSource: 'brand', brandName: 'whatsapp', colourMode: 'brand' } ), shareOf( { iconSource: 'brand', brandName: 'whatsapp', colourMode: 'theme' } ) );
} );

test( 'an icon on inherit is drawn in its row\'s colour mode; its own mode wins', () => {
	const nodes = [ { index: 0, children: [ 1 ] }, { index: 1 } ];
	const flat = [ { attributes: { colourMode: 'theme' } }, { attributes: { iconSource: 'brand' } } ];
	assert.equal( drawnAttributes( nodes, flat, 1 ).colourMode, 'theme' );
	flat[ 1 ].attributes.colourMode = 'brand';
	assert.equal( drawnAttributes( nodes, flat, 1 ).colourMode, 'brand' );
} );
