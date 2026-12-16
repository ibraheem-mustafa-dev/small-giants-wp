// The shop options step and the listing's grid (Spec 48 FR-48-61; lib/site-build-shop-options.mjs, data/shop-options.json). The grid's
// columns, gaps and card minimum width are written by Fill through the main resolver (tests/fill-shop-grid-host-record.test.mjs), so this
// step decides none of them and lists none; what it still decides from the cards' measured boxes is the narrow layout (upright cards
// when an auto-fill grid shows two or more a row on the phone). Synthetic inventories carrying the measurements of Mama's (fixed counts,
// gaps 14, 22, 28) and Eye Care's (auto-fill, minimum 150 below 768 and 250 from 768) saved shop drafts; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP_OPTIONS, decideShopOptions, railBeside } from '../lib/site-build-shop-options.mjs';
import { placeShopSettings } from '../lib/site-build-shop-blocks.mjs';

const ALL = [ 375, 768, 1440 ];
const el = ( key, parent, extra = {} ) => ( {
	key, parentKey: parent, tag: 'div', template: 'Root', words: '', allText: '', srcOwnText: '', snippet: '<div>', attrs: { style: extra.style ?? '' },
	visible: extra.visible ?? { 375: true, 768: true, 1440: true }, position: { 375: 'static', 768: 'static', 1440: 'static' }, box: extra.box ?? {},
} );

// Cards from a measured layout: per width, { w: card width, h: card height, x0: left edge, gap, rowGap, count, top }.
function cardsOf( n, layout ) {
	const cards = [];
	for ( let i = 0; i < n; i++ ) {
		const box = {};
		for ( const width of ALL ) {
			const l = layout[ width ];
			const row = Math.floor( i / l.count );
			const col = i % l.count;
			box[ width ] = { x: l.x0 + col * ( l.w + l.gap ), y: l.top + row * ( l.h + l.rowGap ), w: l.w, h: l.h };
		}
		cards.push( el( `Root/30#${ i }`, 'Root/28#0', { box } ) );
	}
	return cards;
}
const ARTEFACTS = ( style, n, layout, listingBox ) => ( {
	key: 'shop', entry: {}, tree: [], source: null, productFields: {}, catalogue: null,
	proposal: { commerceRegion: { key: 'Root/28#0' } },
	inventory: { elements: [ el( 'Root', null ), el( 'Root/28#0', 'Root', { style, box: listingBox } ), ...cardsOf( n, layout ) ] },
} );
const values = ( d ) => Object.fromEntries( Object.entries( d.set ).map( ( [ k, v ] ) => [ k, v.value ] ) );
const GRID = ( v ) => Object.fromEntries( Object.entries( v ).filter( ( [ k ] ) => /^sgs_shop_(columns|card_min_width|col_gap|row_gap|narrow_layout|filters_width|layout_gap)/.test( k ) ) );
const MAIN_ROAD = /^sgs_shop_(columns|card_min_width|col_gap|row_gap|filters_width|layout_gap)/;

// Mama's saved shop draft: 5 products, a fixed count (2 below 768, 3 from 768), gaps 14, 22 and 28.
const MAMAS = () => ARTEFACTS( 'display: grid; grid-template-columns: repeat(3, minmax(0px, 1fr)); gap: 28px;', 5, {
	375: { count: 2, w: 160.5, h: 326.2, x0: 20, gap: 14, rowGap: 14, top: 538 },
	768: { count: 3, w: 220, h: 481.8, x0: 32, gap: 22, rowGap: 22, top: 496.8 },
	1440: { count: 3, w: 394.7, h: 609.5, x0: 100, gap: 28.1, rowGap: 27.9, top: 571.9 },
}, { 375: { x: 20, y: 538, w: 335, h: 1024.9 }, 768: { x: 32, y: 496.8, w: 704, h: 1030.4 }, 1440: { x: 100, y: 571.9, w: 1240, h: 1246.9 } } );

// Eye Care's saved shop draft: 16 products on an auto-fill grid, minimum 150 and gap 10 below 768, 250 and 18 from 768.
const EYE = ( style = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 18px;' ) => ARTEFACTS( style, 16, {
	375: { count: 2, w: 162.5, h: 331, x0: 20, gap: 10, rowGap: 10, top: 306.8 },
	768: { count: 2, w: 323, h: 444, x0: 52, gap: 18, rowGap: 18, top: 280.8 },
	1440: { count: 3, w: 330, h: 455.3, x0: 362, gap: 18, rowGap: 18, top: 280.8 },
}, { 375: { x: 20, y: 306.8, w: 335, h: 2626.5 }, 768: { x: 52, y: 280.8, w: 664, h: 3695 }, 1440: { x: 362, y: 280.8, w: 1026, h: 2813 } } );

test( 'MUST FAIL: the step decides none of the grid\'s counts, gaps or minimum widths and none of the rail\'s width and gap: Fill writes them', () => {
	for ( const draft of [ MAMAS(), EYE() ] ) {
		const d = decideShopOptions( draft );
		assert.deepEqual( Object.keys( d.set ).filter( ( k ) => MAIN_ROAD.test( k ) && 'sgs_shop_columns_wide' !== k ), [], 'nothing it decides is a grid or rail size' );
		assert.deepEqual( d.unread.map( ( u ) => u.option ).filter( ( k ) => MAIN_ROAD.test( k ) && ! /_wide$/.test( k ) ), [], 'nor is any reported as not decided: Fill\'s gap rows say what no setting holds' );
	}
	assert.deepEqual( SHOP_OPTIONS.map( ( o ) => o.option ).filter( ( k ) => MAIN_ROAD.test( k ) && ! /^sgs_shop_columns_wide$/.test( k ) ), [] );
} );

test( 'an auto-fill draft showing two cards a row on the phone keeps its cards upright (the narrow layout)', () => {
	const d = decideShopOptions( EYE() );
	assert.deepEqual( GRID( values( d ) ), { sgs_shop_narrow_layout: 'grid' } );
	assert.match( d.set.sgs_shop_narrow_layout.evidence, /upright/ );
} );

test( 'negative controls: a fixed count, one card a row on the phone, a grid of unknown kind or no listing leaves the narrow layout as it is', () => {
	assert.match( decideShopOptions( MAMAS() ).unread.find( ( u ) => 'sgs_shop_narrow_layout' === u.option ).why, /a fixed column count of 2 or more keeps the cards upright by itself/ );
	const one = EYE();
	for ( const e of one.inventory.elements.filter( ( x ) => x.key.startsWith( 'Root/30#' ) ) ) {
		const i = Number( e.key.split( '#' )[ 1 ] );
		e.box[ 375 ] = { x: 20, y: 300 + i * 340, w: 335, h: 330 };
	}
	const oneD = decideShopOptions( one );
	assert.equal( oneD.set.sgs_shop_narrow_layout, undefined, 'one column on the phone leaves the narrow layout as it is' );
	assert.match( oneD.unread.find( ( u ) => 'sgs_shop_narrow_layout' === u.option ).why, /one card a row/ );
	const flex = decideShopOptions( EYE( 'display: flex; flex-wrap: wrap; gap: 18px;' ) );
	assert.equal( flex.set.sgs_shop_narrow_layout, undefined );
	const none = MAMAS();
	none.proposal = {};
	assert.deepEqual( GRID( values( decideShopOptions( none ) ) ), {} );
} );

test( 'the data file lists the narrow layout with its reader, the close icon options with the reason they are not read, and every option is decided or reported once', () => {
	const by = Object.fromEntries( SHOP_OPTIONS.map( ( o ) => [ o.option, o ] ) );
	assert.equal( by.sgs_shop_narrow_layout?.read, 'narrowLayout' );
	assert.ok( by.sgs_shop_narrow_layout.evidence );
	for ( const option of [ 'sgs_shop_filter_close_size', 'sgs_shop_filter_close_stroke' ] ) {
		assert.equal( by[ option ]?.read, null, option );
		assert.match( by[ option ].why, /drawer-open read/ );
	}
	assert.match( by.sgs_shop_columns_wide.why, /written per device by Fill/ );
	assert.equal( SHOP_OPTIONS.length, new Set( SHOP_OPTIONS.map( ( o ) => o.option ) ).size, 'no option is listed twice' );
	const d = decideShopOptions( MAMAS() );
	const named = [ ...Object.keys( d.set ), ...d.unread.map( ( u ) => u.option ) ];
	assert.deepEqual( [ ...named ].sort(), SHOP_OPTIONS.map( ( o ) => o.option ).sort() );
} );

// Where the narrow layout lands (shop plan Task 4): on the product list block of the shop template, not in a theme mod.
const LIST = () => [ { name: 'woocommerce/product-collection', attributes: {}, innerBlocks: [ { name: 'woocommerce/product-template', attributes: { className: 'cr-ref-shop-11' }, innerBlocks: [] } ] } ];
const listAttrs = ( tree ) => tree[ 0 ].innerBlocks[ 0 ].attributes;

test( 'the narrow layout lands on the product list block and leaves the sizes Fill wrote alone', () => {
	const list = LIST();
	list[ 0 ].innerBlocks[ 0 ].attributes.sgsShopGridColumns = { desktop: 3 };
	const placed = placeShopSettings( list, decideShopOptions( EYE() ).set );
	assert.deepEqual( placed.unplaced.map( ( u ) => u.option ), [] );
	assert.deepEqual( listAttrs( placed.tree ), { className: 'cr-ref-shop-11', sgsShopGridColumns: { desktop: 3 }, sgsShopNarrowLayout: 'grid' } );
} );

test( 'a listing at 375 whose cards were not measured leaves the narrow layout as it is, with the reason', () => {
	const none = EYE();
	for ( const e of none.inventory.elements.filter( ( x ) => x.key.startsWith( 'Root/30#' ) ) ) {
		delete e.box[ 375 ];
	}
	const d = decideShopOptions( none );
	assert.equal( d.set.sgs_shop_narrow_layout, undefined );
	const why = d.unread.find( ( u ) => 'sgs_shop_narrow_layout' === u.option )?.why;
	assert.ok( why, 'the reason is reported' );
	assert.doesNotMatch( why, /one card a row/, 'unmeasured is not one card a row' );
} );

test( 'MUST FAIL: the layout container is for a filter column drawn left of the list at 1440, its right edge at or before the list\'s left edge', () => {
	const at = ( rx, rw, lx ) => ( { rail: { box: { 1440: { x: rx, w: rw } } }, listing: { box: { 1440: { x: lx, w: 800 } } } } );
	assert.equal( railBeside( at( 100, 260, 380 ) ), true, 'a gap between them' );
	assert.equal( railBeside( at( 100, 280, 380 ) ), true, 'edges touching' );
	assert.equal( railBeside( at( 100, 300, 380 ) ), false, 'overlapping' );
	assert.equal( railBeside( at( 900, 260, 100 ) ), false, 'column to the right' );
	assert.equal( railBeside( { rail: null, listing: { box: { 1440: { x: 380, w: 800 } } } } ), false, 'no column' );
	assert.equal( railBeside( { rail: { box: { 1440: { x: 100, w: 260 } } }, listing: null } ), false, 'no listing' );
} );
