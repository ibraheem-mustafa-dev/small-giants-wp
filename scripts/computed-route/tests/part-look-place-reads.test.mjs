// Where a part sits, how it is turned and how it moves (lib/part-look-place-reads.mjs), and the buy box rules and finders that use
// those readings (data/part-look-modes.json and data/part-locators.json, group buybox). Planted readings, the snapshot of Mama's
// product draft (tests/fixtures/part-locators-pick-tiles/mamas-product.html) and planted gallery pages; no site.
// Run: SGS_NO_SITE=1 node --test tests/part-look-place-reads.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { hoverShiftsOf, placeKindOf, placeRead } from '../lib/part-look-place-reads.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const data = ( f ) => JSON.parse( fs.readFileSync( new URL( `../data/${ f }`, import.meta.url ), 'utf8' ) );
const RULES = data( 'part-look-modes.json' ).blocks[ 'sgs/buybox' ].rules;
const GROUP = data( 'part-locators.json' ).groups.buybox;
const el = ( styles = {}, box = {}, x = {} ) => ( { key: 'f>a', host: 'Product', tpl: '7', text: '', box: { x: 0, y: 0, w: 100, h: 20, ...box }, styles, ...x } );
const at = ( wide, mid = wide, small = mid ) => ( { 1440: wide, 768: mid, 375: small } );
const matrix = ( deg, e = 0, f = 0 ) => {
	const r = deg * Math.PI / 180;
	return `matrix(${ [ Math.cos( r ), Math.sin( r ), -Math.sin( r ), Math.cos( r ), e, f ].join( ', ' ) })`;
};
const read = ( from, reads, shifts ) => placeRead( from, { reads, shifts } );

test( 'tilt: the turn in degrees, with its sign; an upright part is not written and copies that differ are a gap', () => {
	assert.equal( read( { tilt: { part: 'p' } }, { p: at( [ el( { transform: matrix( -4 ) } ) ] ) } ).value, -4 );
	assert.equal( read( { tilt: { part: 'p' } }, { p: at( [ el( { transform: matrix( 2.5 ) } ) ] ) } ).value, 2.5 );
	assert.equal( read( { tilt: { part: 'p' } }, { p: at( [ el( { transform: 'none' } ) ] ) } ).code, 'upright' );
	assert.ok( read( { tilt: { part: 'p' } }, { p: at( [ el( { transform: matrix( -4 ) } ), el( { transform: matrix( 4 ) } ) ] ) } ).gap );
	assert.equal( read( { tilt: { part: 'p' } }, {} ).code, 'notDrawn' );
} );

test( 'inset: the distance from the nearer edge of the box it sits in, across and down; widths that differ are a gap', () => {
	const frame = at( [ { key: 'f', box: { x: 0, y: 0, w: 500, h: 500 }, styles: {} } ] );
	const tag = ( right = '14px' ) => el( { left: '340px', right, top: '450px', bottom: '16px' }, { x: 346, y: 454, w: 140, h: 30 } );
	assert.equal( read( { inset: { part: 'p', within: 'frame', axis: 'x' } }, { frame, p: at( [ tag() ] ) } ).value, '14px' );
	assert.equal( read( { inset: { part: 'p', within: 'frame', axis: 'y' } }, { frame, p: at( [ tag() ] ) } ).value, '16px' );
	const badge = el( { left: '12px', right: '388px', top: '10px', bottom: '460px' }, { x: 12, y: 10 } );
	assert.deepEqual( [ 'x', 'y' ].map( ( axis ) => read( { inset: { part: 'p', within: 'frame', axis } }, { frame, p: at( [ badge ] ) } ).value ), [ '12px', '10px' ] );
	assert.ok( read( { inset: { part: 'p', within: 'frame', axis: 'x' } }, { frame, p: at( [ tag() ], [ tag( '8px' ) ] ) } ).gap );
	assert.equal( read( { inset: { part: 'p', within: 'frame', axis: 'x' } }, { frame, p: at( [ tag( 'auto' ) ] ) } ).code, 'notPlaced' );
	assert.equal( read( { inset: { part: 'p', within: 'frame', axis: 'x' } }, { p: at( [ tag() ] ) } ).code, 'notDrawn', 'a part in no such box has no inset' );
} );

test( 'MUST FAIL: barAtRest: a bar drawn on the first screen while its button is below it; a bar off screen or a button on screen write nothing', () => {
	const rule = { barAtRest: { part: 'bar', button: 'add' } };
	const bar = ( y ) => at( [ el( {}, { y, h: 60 } ) ] );
	const add = ( y ) => at( [ el( {}, { y } ) ] );
	assert.ok( read( rule, { bar: bar( 840 ), add: add( 1200 ) } ).evidence );
	assert.equal( read( rule, { bar: bar( 960 ), add: add( 1200 ) } ).code, 'notAtRest' );
	assert.equal( read( rule, { bar: bar( 840 ), add: add( 600 ) } ).code, 'notAtRest' );
} );

test( 'MUST FAIL: words that must hold a token write nothing without one', () => {
	const words = ( text ) => evaluateModes( { block: 'sgs/x', rules: [ { setting: 'w', from: { words: { part: 'bar', tokens: { pack: 'chosen' }, needsToken: true } } } ], rows: [ { attr_name: 'w' } ], reads: { bar: at( [ el( {}, {}, { text } ) ] ), chosen: at( [ el( {}, {}, { text: '12' } ) ] ) } } );
	assert.deepEqual( words( '12 Zookies' ).writes.map( ( w ) => w.value ), [ '{pack} Zookies' ] );
	assert.deepEqual( [ words( 'Zookies' ).writes.length, words( 'Zookies' ).gaps.length ], [ 0, 0 ] );
} );

test( 'spaceAbove: from the foot of the part above to the top of this one, whatever makes the space', () => {
	const photo = ( h ) => [ el( {}, { y: 100, w: h, h } ) ];
	const strip = ( y ) => [ el( {}, { y, w: 300, h: 80 } ) ];
	assert.equal( read( { spaceAbove: { part: 's', under: 'f' } }, { f: at( photo( 600 ), photo( 335 ) ), s: at( strip( 714 ), strip( 449 ) ) } ).value, '14px' );
	assert.equal( read( { spaceAbove: { part: 's', under: 'f' } }, { f: at( photo( 600 ) ), s: at( strip( 714 ), strip( 713 ) ) } ).value, '14px', 'a pixel of rounding is no difference' );
	assert.ok( read( { spaceAbove: { part: 's', under: 'f' } }, { f: at( photo( 600 ) ), s: at( strip( 714 ), strip( 710 ) ) } ).gap );
	assert.equal( read( { spaceAbove: { part: 's', under: 'f' } }, { f: at( photo( 600 ) ), s: at( strip( 100 ) ) } ).code, 'notPlaced', 'a strip beside the photo has no space above' );
} );

test( 'spaceAbove toContent counts the part\'s own top padding; ownPadding reads the room a part holds on one side', () => {
	const photo = [ el( {}, { y: 100, w: 300, h: 300 } ) ];
	const strip = [ el( { 'padding-top': '4px', 'padding-bottom': '6px', 'border-top-width': '0px' }, { y: 414, w: 300, h: 98 } ) ];
	assert.equal( read( { spaceAbove: { part: 's', under: 'f', toContent: true } }, { f: at( photo ), s: at( strip ) } ).value, '18px' );
	assert.equal( read( { spaceAbove: { part: 's', under: 'f' } }, { f: at( photo ), s: at( strip ) } ).value, '14px' );
	assert.equal( read( { ownPadding: { part: 's', side: 'bottom' } }, { s: at( strip ) } ).value, '6px' );
	assert.equal( read( { ownPadding: { part: 's', side: 'bottom' } }, { s: at( [ el( { 'padding-bottom': '0px' } ) ] ) } ).code, 'none' );
	assert.ok( read( { ownPadding: { part: 's', side: 'bottom' } }, { s: at( strip, [ el( { 'padding-bottom': '2px' } ) ] ) } ).gap );
} );

test( 'shift: a move at rest from transform and translate together; an unmoved part is not written', () => {
	const x = { shift: { part: 'p', axis: 'x' } };
	const y = { shift: { part: 'p', axis: 'y' } };
	assert.deepEqual( [ x, y ].map( ( f ) => read( f, { p: at( [ el( { transform: matrix( 0, -2, -3 ), translate: 'none' } ) ] ) } ).value ), [ '-2px', '-3px' ] );
	assert.deepEqual( [ x, y ].map( ( f ) => read( f, { p: at( [ el( { transform: 'none', translate: '4px 5px' } ) ] ) } ).value ), [ '4px', '5px' ] );
	assert.equal( read( x, { p: at( [ el( { transform: 'none' } ) ] ) } ).code, 'still' );
	assert.ok( read( x, { p: at( [ el( { transform: matrix( 0, -2, 0 ) } ), el( { transform: 'none' } ) ] ) } ).gap );
} );

const record = ( properties, x = {} ) => ( { mechanism: 'css-transition', trigger: { type: 'hover' }, element: { dc: 'Product', template_tpl_id: '7' }, properties, ...x } );
const MOVE = { property: 'transform', to: 'translate(-2px,-3px)' };

test( 'hover: the draft\'s hover move is read from its records, and whether the hover changes anything else', () => {
	const reads = { p: at( [ el() ] ) };
	const still = { hoverStill: { part: 'p' } };
	const moved = hoverShiftsOf( [ record( [ MOVE, { property: 'box-shadow', to: null, formula: 'state-bound' }, { property: 'background :active', to: '#fff' } ] ) ] );
	assert.deepEqual( [ 'x', 'y' ].map( ( axis ) => read( { shift: { part: 'p', axis, hover: true } }, reads, moved ).value ), [ '-2px', '-3px' ] );
	assert.ok( read( still, reads, moved ).evidence, 'a state the logic sets and a press are not the hover\'s' );
	const filled = hoverShiftsOf( [ record( [ MOVE, { property: 'background', to: '#fff' } ] ) ] );
	assert.equal( read( still, reads, filled ).code, 'noHover', 'a hover that also fills the option is not still' );
	assert.equal( read( { shift: { part: 'p', axis: 'x', hover: true } }, reads, filled ).value, '-2px' );
	assert.equal( hoverShiftsOf( [ record( [ { property: 'transform', to: 'scale(1.04)' } ] ), record( [ MOVE ], { trigger: { type: 'scroll' } } ) ] ).size, 0 );
	const two = { p: at( [ el(), el( {}, {}, { tpl: '8' } ) ] ) };
	assert.equal( read( still, two, moved ).code, 'noHover', 'every copy has to have the hover' );
} );

test( 'equalRow: copies on one row in equal widths are counted per holder; a wrapped or content-sized row is not written', () => {
	const pill = ( key, x, y, w = 106 ) => ( { key, box: { x, y, w, h: 50 } } );
	const rows = [ pill( 'div:0>button:0', 0, 9 ), pill( 'div:0>button:1', 114, 9 ), pill( 'div:0>button:2', 228, 9 ) ];
	assert.deepEqual( read( { equalRow: { part: 'p' } }, { p: at( rows ) } ).value, { desktop: 3 } );
	assert.equal( read( { equalRow: { part: 'p' } }, { p: at( rows, rows, [ rows[ 0 ], rows[ 1 ], pill( 'div:0>button:2', 0, 67 ) ] ) } ).code, 'notEqualRow' );
	assert.equal( read( { equalRow: { part: 'p' } }, { p: at( [ pill( 'div:0>button:0', 0, 9, 105 ), pill( 'div:0>button:1', 114, 9, 116 ) ] ) } ).code, 'notEqualRow' );
	assert.ok( read( { equalRow: { part: 'p' } }, { p: at( [ ...rows, pill( 'div:1>button:0', 0, 90 ), pill( 'div:1>button:1', 114, 90 ) ] ) } ).gap );
} );

test( 'columns: the tracks of a drawn grid per device, a device only where it differs; a flex row has none', () => {
	const grid = ( t ) => [ el( { display: 'grid', 'grid-template-columns': t } ) ];
	assert.deepEqual( read( { columns: { part: 'p' } }, { p: at( grid( '100px 100px 100px' ) ) } ).value, { desktop: 3 } );
	assert.deepEqual( read( { columns: { part: 'p' } }, { p: at( grid( '1px 1px 1px 1px' ), grid( '1px 1px 1px 1px' ), grid( '1px 1px' ) ) } ).value, { desktop: 4, mobile: 2 } );
	assert.equal( read( { columns: { part: 'p' } }, { p: at( [ el( { display: 'flex', 'grid-template-columns': '100px 100px' } ) ] ) } ).code, 'notGrid' );
} );

test( 'a rule with another kind of reading is not this module\'s', () => {
	assert.equal( placeKindOf( { text: 'p' } ), undefined );
	assert.equal( placeKindOf( undefined ), undefined );
} );

// ---- the buy box's finders and rules on drawn pages
let browser;
const pages = {};
const locate = async ( html, width = 1440 ) => {
	const page = await ( await browser.newContext( { viewport: { width, height: 900 } } ) ).newPage();
	await page.setContent( html );
	const out = await page.evaluate( findPartsInPage, { spec: { anchors: GROUP.anchors, parts: GROUP.parts, shopParts: {}, rootName: 'Product' }, names: Object.keys( GROUP.parts ), props: READ_PROPS, pages: {} } );
	await page.close();
	return out;
};
const widthsOf = ( found ) => Object.fromEntries( Object.entries( found ).map( ( [ k, v ] ) => [ k, at( v ) ] ) );
const written = ( reads, shifts = null ) => {
	const settings = [ ...new Set( RULES.map( ( r ) => r.setting ) ) ];
	return Object.fromEntries( evaluateModes( { block: 'sgs/buybox', rules: RULES, rows: settings.map( ( attr_name ) => ( { attr_name } ) ), reads, shifts } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
};
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	pages.mamas = await locate( fs.readFileSync( new URL( './fixtures/part-locators-pick-tiles/mamas-product.html', import.meta.url ), 'utf8' ) );
} );
after( async () => {
	await browser?.close();
} );
const words = ( part ) => ( pages.mamas[ part ] || [] ).map( ( i ) => i.text.replace( /\s+/g, ' ' ).trim() );

test( 'a Pick a set: each group\'s options are read as their own part', () => {
	assert.deepEqual( words( 'pick-option-chosen' ), [ '✓Strawberry' ], 'the chosen pill of the group that takes several' );
	assert.ok( words( 'pick-option' ).length > 0 && ! words( 'pick-option' ).includes( '✓Strawberry' ), 'at rest, the pills not picked' );
	assert.deepEqual( words( 'pick-pill-chosen' ), [ 'Classic oat', 'Milk choc', '✓Strawberry' ] );
	assert.deepEqual( words( 'pick-priced-pill' ), [ 'Classic oat', 'Vegan oat', 'Milk choc', 'White choc', 'Dark choc', 'No chips' ] );
	assert.equal( pages.mamas[ 'pick-priced-options' ].length, 2, 'the rows of the groups that take one, never the pack tiles' );
	assert.equal( pages.mamas[ 'pick-options' ].length, 1 );
	assert.equal( pages.mamas[ 'pick-tile-columns' ].length, 1 );
	assert.deepEqual( words( 'pick-summary' ), [ 'All 20 strawberry' ] );
} );

test( 'a Pick a set: the chosen lift, the pack columns, the pill layout, the sticker and the summary wording are written', () => {
	const out = written( widthsOf( pages.mamas ) );
	assert.deepEqual( out.pickTileColumns, { desktop: 3 } );
	assert.equal( out.pickPricedLayout, 'auto' );
	assert.deepEqual( [ out.pickerPillSelectedOffsetX, out.pickerPillSelectedOffsetY ], [ '-2px', '-2px' ] );
	assert.equal( out.summaryTextOne, 'All {pack} {picks}' );
	assert.equal( out.pickerDotTickInside, true );
	assert.equal( out.pickTilePriceLine, true );
	assert.deepEqual( [ out.galleryStickerText, out.galleryStickerShape, out.galleryStickerRotation ], [ 'baked with love', 'tag', -4 ] );
	assert.deepEqual( [ out.galleryStickerOffsetX, out.galleryStickerOffsetY, out.galleryTagOffsetX, out.galleryTagOffsetY ], [ '14px', '14px', '14px', '14px' ] );
	assert.deepEqual( [ out.thumbStripOffset, out.thumbStripEndSpace ], [ '18px', '6px' ], 'measured to the thumbnails themselves, with the room the strip holds under them' );
	assert.equal( out.thumbsPerRow, undefined, 'a scrolling row of thumbnails is no grid' );
} );

const THUMB = ( t ) => `<button style="aspect-ratio:1/1;border:1px solid #ccc;padding:0">${ t }</button>`;
const DOTS = '<div style="display:flex;gap:5px">' + '<button style="width:17px;height:17px;padding:0;border-radius:99px"></button>'.repeat( 3 ) + '</div>';
const CARD = `<div style="width:260px"><div style="width:260px;height:260px;background:#eee"></div>${ DOTS }<p>£109</p></div>`;
const GALLERY = ( t ) => `<div style="width:600px;display:flex;flex-direction:column;gap:2px"><div style="aspect-ratio:1/1;background:#eee"></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:2px">${ [ 'Front', 'Side', 'Worn', 'Case' ].map( ( w ) => THUMB( t ? w : '' ) ).join( '' ) }</div></div>`;
const PAGE = ( inner ) => `<!doctype html><body style="margin:0"><main>${ inner }</main></body>`;

test( 'thumbnails are the strip beside the large photo, with or without words in them, never the colour dots of a product card', async () => {
	for ( const t of [ true, false ] ) {
		const r = await locate( PAGE( GALLERY( t ) + CARD + CARD ) );
		assert.equal( r[ 'gallery-thumb' ].length, 4, `words in the thumbnails: ${ t }` );
		assert.equal( r[ 'main-photo-frame' ].length, 1 );
		assert.equal( Math.round( r[ 'main-photo-frame' ][ 0 ].box.w ), 600 );
		assert.equal( r[ 'gallery-thumb-chosen' ].length, 1 );
		const out = written( widthsOf( r ) );
		assert.deepEqual( [ out.thumbsPerRow, out.thumbStripOffset ], [ { desktop: 4 }, '2px' ] );
	}
	const swatch = `<div><div style="width:60px;height:60px;background:#eee"></div><div style="display:flex">${ '<button style="width:48px;height:48px;padding:0"></button>'.repeat( 3 ) }</div></div>`;
	assert.deepEqual( ( await locate( PAGE( swatch ) ) )[ 'gallery-thumb' ], [], 'a row of swatches beside a small square is no gallery' );
	const none = await locate( PAGE( CARD + CARD ) );
	assert.deepEqual( [ none[ 'gallery-thumb' ], none[ 'main-photo-frame' ] ], [ [], [] ], 'a page with product cards alone has no gallery' );
} );

test( 'the phone bar is the strip fixed to the screen that holds a price and a button, switched on where it is drawn', async () => {
	const bar = ( price ) => `<div style="position:fixed;left:0;right:0;bottom:0;display:flex"><div>${ price }</div><button>Add to basket</button></div>`;
	const drawer = '<div style="position:fixed;left:0;top:0;bottom:0;width:330px"><button>Close</button><p>Basket £9.50</p></div>';
	const r = await locate( PAGE( GALLERY( false ) ) + drawer + bar( '£21.50' ), 375 );
	assert.deepEqual( r[ 'sticky-bar' ].map( ( i ) => i.text.trim() ), [ '£21.50Add to basket' ], 'the bar, never the drawer beside it' );
	assert.deepEqual( ( await locate( PAGE( '' ) + bar( 'Cookies' ), 375 ) )[ 'sticky-bar' ], [], 'a cookie notice holds no price' );
	const add = [ el( {}, {}, { text: 'Add to basket' } ) ];
	assert.deepEqual( written( { 'add-to-cart': at( add ), 'sticky-bar': at( [], [], r[ 'sticky-bar' ] ) } ).stickyBar, { desktop: 'off', mobile: 'after-button' } );
	assert.equal( written( { 'add-to-cart': at( add ) } ).stickyBar, undefined );
} );

// A column the draft pins under its pinned header is read for how far below the header's bottom edge it pins (the live block adds its
// stickyOffset to the header height it publishes, which is the header's `top` plus its height).
const PINNED = ( top, header = '<div style="position:sticky;top:-32px;height:96px;width:100%">Header</div>' ) => `<!doctype html><body style="margin:0">${ header }<main><div style="position:sticky;top:${ top }">${ GALLERY( false ) }</div></main></body>`;

test( 'stickyBelow: the column the draft pins 108px from the top under a header that holds 64px of the screen is 44px below it', async () => {
	const r = await locate( PINNED( '108px' ) );
	assert.equal( r[ 'gallery-pin' ].length, 1 );
	assert.equal( r[ 'gallery-pin' ][ 0 ].styles[ 'sticky:below' ], '44' );
	assert.equal( written( widthsOf( r ) ).stickyOffset, '44px' );
} );

test( 'stickyBelow: a header pinned from the top edge counts whole, a column with no pinned header above it is read from the screen edge, and a column that is not pinned writes nothing', async () => {
	const flush = await locate( PINNED( '108px', '<div style="position:sticky;top:0;height:80px;width:100%">Header</div>' ) );
	assert.equal( written( widthsOf( flush ) ).stickyOffset, '28px' );
	const bare = await locate( PINNED( '24px', '' ) );
	assert.equal( written( widthsOf( bare ) ).stickyOffset, '24px', 'no pinned header: the whole top is the offset' );
	const loose = await locate( '<!doctype html><body style="margin:0"><main><div>' + GALLERY( false ) + '</div></main></body>' );
	assert.equal( loose[ 'gallery-pin' ].length, 0, 'a column that is not sticky is not the pinned column' );
	assert.equal( written( widthsOf( loose ) ).stickyOffset, undefined );
	const narrow = await locate( PINNED( '108px', '<div style="position:sticky;top:-32px;height:96px;width:200px">Menu</div>' ) );
	assert.equal( written( widthsOf( narrow ) ).stickyOffset, '108px', 'a sticky box that does not span the page is not its header' );
} );

test( 'stickyBelow readings: the copies must agree, a part not pinned or not drawn is no evidence, and a column flush with its header writes nothing', () => {
	const pin = ( below ) => el( { 'sticky:below': below } );
	const stickyBelow = ( reads ) => read( { stickyBelow: { part: 'p' } }, reads );
	assert.equal( stickyBelow( { p: at( [ pin( '44' ) ], [ pin( '40' ) ] ) } ).value, '44px', 'the widest width that draws it decides' );
	assert.ok( stickyBelow( { p: at( [ pin( '44' ), pin( '12' ) ] ) } ).gap );
	assert.equal( stickyBelow( { p: at( [ pin( '' ) ] ) } ).code, 'notPinned' );
	assert.equal( stickyBelow( { p: at( [ pin( '0' ) ] ) } ).code, 'flush' );
	assert.equal( stickyBelow( {} ).code, 'notDrawn' );
	assert.equal( placeKindOf( { stickyBelow: { part: 'p' } } ), 'stickyBelow' );
} );

test( 'the buy box rule that writes stickyOffset reads the pinned column, and the locator finds a sticky holder of the photo', () => {
	const rule = RULES.find( ( r ) => 'stickyOffset' === r.setting );
	assert.deepEqual( rule?.from, { stickyBelow: { part: 'gallery-pin' } } );
	assert.equal( rule.whenFound, 'gallery-pin' );
	assert.equal( GROUP.parts[ 'gallery-pin' ].stickyBelow, true );
	assert.deepEqual( GROUP.parts[ 'gallery-pin' ].match.position, [ 'sticky' ] );
} );

test( 'stripAcross: a name painted across its tile is a full-width strip; a narrow name or one with no ground is not', () => {
	const tile = { ...el( { 'border-left-width': '1px', 'border-right-width': '1px' } ), key: 'a:0>b:0', box: { x: 0, y: 0, w: 102, h: 110 } };
	const name = ( w, ground ) => ( { ...el( { 'background-color': ground } ), key: 'a:0>b:0>s:1', box: { x: 1, y: 80, w, h: 26 } } );
	const fills = ( label ) => read( { stripAcross: { part: 'n', holder: 't' } }, { n: at( [ label ] ), t: at( [ tile ] ) } );
	assert.equal( fills( name( 100, 'rgb(255, 255, 255)' ) ).value, true );
	assert.equal( fills( name( 57, 'rgb(255, 255, 255)' ) ).code, 'notFilling' );
	assert.equal( fills( name( 100, 'rgba(0, 0, 0, 0)' ) ).code, 'notFilling' );
	assert.equal( read( { stripAcross: { part: 'n', holder: 't' } }, { n: at( [ name( 100, 'red' ) ] ) } ).code, 'notHeld' );
	assert.equal( read( { stripAcross: { part: 'n', holder: 't' } }, {} ).code, 'notDrawn' );
	assert.equal( placeKindOf( { stripAcross: {} } ), 'stripAcross' );
	assert.equal( RULES.find( ( r ) => 'pickerOptionFullWidth' === r.setting ).from.stripAcross.holder, 'picker-option-tile' );
} );

test( 'MUST FAIL: a sentence that writes an option name in lower case sets the name case, and one that keeps its capital does not', () => {
	const read = ( line, name ) => evaluateModes( { block: 'sgs/x', rules: [ { setting: 'w', from: { nameCase: { part: 'line', names: 'chosen' } } } ], rows: [ { attr_name: 'w' } ], reads: { line: at( [ el( {}, {}, { text: line } ) ] ), chosen: at( [ el( {}, {}, { text: name } ) ] ) } } ).writes.map( ( w ) => w.value );
	assert.deepEqual( read( 'All 20 strawberry', 'Strawberry' ), [ 'lowercase' ] );
	assert.deepEqual( read( 'Your 12: 6 dark chocolate', 'Dark Chocolate' ), [ 'lowercase' ] );
	assert.deepEqual( read( 'All 20 Strawberry', 'Strawberry' ), [] );
	assert.deepEqual( read( 'All 20 mango', 'mango' ), [] );
	assert.deepEqual( read( 'Choose a flavour', 'Strawberry' ), [] );
} );

test( 'hover: a move is the same however it is spelled, measured from where the part rests; a turn or a growth is not one', () => {
	const moveOf = ( ...properties ) => {
		const m = hoverShiftsOf( [ record( properties ) ] ).get( 'Product|7' );
		return m ? [ m.x, m.y ] : null;
	};
	const t = ( to, from = null ) => ( { property: 'transform', from, to } );
	assert.deepEqual( moveOf( t( 'translateY(-2px)' ) ), [ 0, -2 ] );
	assert.deepEqual( moveOf( t( 'translateX(3px)' ) ), [ 3, 0 ] );
	assert.deepEqual( moveOf( t( 'translate3d(0,-4px,0)' ) ), [ 0, -4 ] );
	assert.deepEqual( moveOf( t( 'translate(-2px,-2px)', '{{ o.tf }}' ) ), [ -2, -2 ] );
	assert.deepEqual( moveOf( t( 'translateX(4px)', 'translateX(var(--ax,0px))' ) ), [ 4, 0 ] );
	assert.deepEqual( moveOf( t( 'translateY(-6px)', 'translateY(-2px)' ) ), [ 0, -4 ], 'from the resting place' );
	assert.deepEqual( moveOf( t( 'rotate(3deg) translateY(0px)', 'rotate(3deg)' ) ), null, 'nothing moves' );
	assert.deepEqual( moveOf( { property: 'translate', from: null, to: '0 -2px' } ), [ 0, -2 ] );
	assert.equal( moveOf( t( 'rotate(0deg) translateY(-4px)', 'rotate({{ r.rot }})' ) ), null, 'it straightens as it moves' );
	assert.equal( moveOf( t( 'translate(-4px,-4px) rotate(-.5deg)' ) ), null );
	assert.equal( moveOf( t( 'scale(1.05) translateY(-2px)' ) ), null );
	assert.equal( moveOf( t( 'scale(1)', 'scale(var(--pk,0))' ) ), null );
	assert.equal( moveOf( t( 'translateY(-2px)' ), { property: 'scale', from: null, to: '1.05' } ), null );
	assert.equal( moveOf( t( 'translateY(-50%)' ) ), null, 'a length that is not px is not read' );
} );
