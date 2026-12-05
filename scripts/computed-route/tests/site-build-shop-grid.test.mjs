// The shop options step reads the listing's grid per device (Spec 48 FR-48-61; lib/site-build-shop-options.mjs, data/shop-options.json):
// the column count a draft fixes, the minimum card width an auto-fill draft needs, both gaps, each for desktop (1440), tablet (768)
// and mobile (375), from the cards' measured boxes. The theme holds them per device (theme/sgs-theme/inc/shop-grid-device-settings.php).
// Tests marked MUST FAIL fail without the reader. Synthetic inventories carrying the measurements of Mama's (fixed counts, gaps 14, 22, 28)
// and Eye Care's (auto-fill, minimum 150 below 768 and 250 from 768) saved shop drafts; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP_OPTIONS, decideShopOptions } from '../lib/site-build-shop-options.mjs';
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
const GRID = ( v ) => Object.fromEntries( Object.entries( v ).filter( ( [ k ] ) => /^sgs_shop_(columns|card_min_width|col_gap|row_gap|narrow_layout)/.test( k ) && 'sgs_shop_columns_wide' !== k ) );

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

test( 'MUST FAIL: a draft with a fixed column count is read per device: the count, both gaps, and no minimum width', () => {
	const d = decideShopOptions( MAMAS() );
	assert.deepEqual( GRID( values( d ) ), {
		sgs_shop_columns: 3, sgs_shop_columns_tablet: 3, sgs_shop_columns_mobile: 2,
		sgs_shop_col_gap: 28, sgs_shop_col_gap_tablet: 22, sgs_shop_col_gap_mobile: 14,
		sgs_shop_row_gap: 28, sgs_shop_row_gap_tablet: 22, sgs_shop_row_gap_mobile: 14,
	} );
	assert.match( d.set.sgs_shop_columns_mobile.evidence, /at 375 the listing \(335px wide\) shows 2 cards a row/ );
	for ( const o of [ 'sgs_shop_card_min_width', 'sgs_shop_card_min_width_tablet', 'sgs_shop_card_min_width_mobile', 'sgs_shop_narrow_layout' ] ) {
		assert.ok( d.unread.some( ( u ) => u.option === o ), `${ o } is reported, not written` );
	}
	assert.match( d.unread.find( ( u ) => 'sgs_shop_card_min_width_mobile' === u.option ).why, /fixes its column count/ );
} );

test( 'MUST FAIL: an auto-fill draft is read per device: the minimum card width that gives the drawn count, both gaps, upright cards on the phone, no count', () => {
	const d = decideShopOptions( EYE() );
	assert.deepEqual( GRID( values( d ) ), {
		sgs_shop_card_min_width: 250, sgs_shop_card_min_width_tablet: 250, sgs_shop_card_min_width_mobile: 150,
		sgs_shop_col_gap: 18, sgs_shop_col_gap_tablet: 18, sgs_shop_col_gap_mobile: 10,
		sgs_shop_row_gap: 18, sgs_shop_row_gap_tablet: 18, sgs_shop_row_gap_mobile: 10,
		sgs_shop_narrow_layout: 'grid',
	} );
	assert.match( d.set.sgs_shop_card_min_width.evidence, /declares a 250px minimum/ );
	assert.match( d.set.sgs_shop_card_min_width_mobile.evidence, /120px to 162px/ );
	for ( const o of [ 'sgs_shop_columns', 'sgs_shop_columns_tablet', 'sgs_shop_columns_mobile' ] ) {
		assert.ok( d.unread.some( ( u ) => u.option === o ), `${ o } is reported, not written` );
	}
} );

test( 'a minimum width the draft states is used only where it gives the drawn count; where it does not, the roundest width that does is written', () => {
	// Declared 300: right at 1440 (1044 / 318 = 3) and 768 would give 2 (682 / 318) so also right; at 375 it gives 1, the draft draws 2.
	const d = values( decideShopOptions( EYE( 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 18px;' ) ) );
	assert.equal( d.sgs_shop_card_min_width, 300 );
	assert.equal( d.sgs_shop_card_min_width_tablet, 300 );
	assert.equal( d.sgs_shop_card_min_width_mobile, 150 );
	// A declared minimum that gives another count at 1440 (200 gives 4 there; the draft draws 3) is not used: the roundest width that gives 3
	// (244px to 330px: 250 and 300 are multiples of 50, 300 is nearer the middle).
	const off = values( decideShopOptions( EYE( 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: 18px;' ) ) );
	assert.equal( off.sgs_shop_card_min_width, 300 );
	assert.equal( off.sgs_shop_card_min_width_tablet, 250, 'at 768 (210px to 323px) 250 is nearer the middle' );
} );

test( 'a minimum no width between 120px and 480px can give is reported as unsatisfiable, never written', () => {
	// Three columns in 335px with no gap need a minimum of 84 to 111px: below the theme\'s 120px floor.
	const a = ARTEFACTS( 'display: grid; grid-template-columns: repeat(auto-fill, minmax(80px, 1fr)); gap: 0px;', 12, {
		375: { count: 3, w: 111.6, h: 200, x0: 20, gap: 0, rowGap: 0, top: 100 },
		768: { count: 6, w: 121.3, h: 200, x0: 20, gap: 0, rowGap: 0, top: 100 },
		1440: { count: 6, w: 200, h: 200, x0: 20, gap: 0, rowGap: 0, top: 100 },
	}, { 375: { x: 20, y: 100, w: 335, h: 800 }, 768: { x: 20, y: 100, w: 728, h: 400 }, 1440: { x: 20, y: 100, w: 1200, h: 400 } } );
	const d = decideShopOptions( a );
	assert.equal( d.set.sgs_shop_card_min_width_mobile, undefined );
	assert.match( d.unread.find( ( u ) => 'sgs_shop_card_min_width_mobile' === u.option ).why, /shop-columns-unsatisfiable: .*3 columns in 335px/ );
	assert.equal( d.set.sgs_shop_col_gap_mobile.value, 0, 'its gaps are still written' );
} );

test( 'negative controls: a grid of unknown kind, one column, every card in one row, or fewer than two cards decides no count or minimum', () => {
	// Unknown kind (flex): counts and minimums are not decided, gaps are.
	const flex = decideShopOptions( EYE( 'display: flex; flex-wrap: wrap; gap: 18px;' ) );
	assert.deepEqual( GRID( values( flex ) ), {
		sgs_shop_col_gap: 18, sgs_shop_col_gap_tablet: 18, sgs_shop_col_gap_mobile: 10,
		sgs_shop_row_gap: 18, sgs_shop_row_gap_tablet: 18, sgs_shop_row_gap_mobile: 10,
	} );
	assert.match( flex.unread.find( ( u ) => 'sgs_shop_columns' === u.option ).why, /neither a fixed count nor an auto-fill/ );
	// One column on the phone: no gap between two cards to read, so no mobile column gap and no mobile minimum.
	const one = EYE();
	for ( const e of one.inventory.elements.filter( ( x ) => x.key.startsWith( 'Root/30#' ) ) ) {
		const i = Number( e.key.split( '#' )[ 1 ] );
		e.box[ 375 ] = { x: 20, y: 300 + i * 340, w: 335, h: 330 };
	}
	const oneD = decideShopOptions( one );
	assert.equal( oneD.set.sgs_shop_col_gap_mobile, undefined );
	assert.match( oneD.unread.find( ( u ) => 'sgs_shop_col_gap_mobile' === u.option ).why, /one card a row/ );
	assert.equal( oneD.set.sgs_shop_card_min_width_mobile, undefined );
	assert.equal( oneD.set.sgs_shop_row_gap_mobile.value, 10, 'the row gap needs two cards, not two columns' );
	assert.equal( oneD.set.sgs_shop_narrow_layout, undefined, 'one column on the phone leaves the narrow layout as it is' );
	// Every card in the first row: the draft may draw more columns than cards, so no count.
	const few = MAMAS();
	few.inventory.elements = few.inventory.elements.filter( ( x ) => ! /^Root\/30#[3-4]$/.test( x.key ) );
	const fewD = decideShopOptions( few );
	assert.equal( fewD.set.sgs_shop_columns, undefined );
	assert.match( fewD.unread.find( ( u ) => 'sgs_shop_columns' === u.option ).why, /every card sits in the first row/ );
	// Fewer than two cards, or none shown at a width: nothing about it is read.
	const lone = MAMAS();
	lone.inventory.elements = lone.inventory.elements.filter( ( x ) => ! /^Root\/30#[1-4]$/.test( x.key ) );
	assert.deepEqual( GRID( values( decideShopOptions( lone ) ) ), {} );
	const hidden = MAMAS();
	hidden.inventory.elements.filter( ( x ) => x.key.startsWith( 'Root/30#' ) ).forEach( ( x ) => { x.visible = { 375: false, 768: true, 1440: true }; } );
	const hiddenD = decideShopOptions( hidden );
	assert.equal( hiddenD.set.sgs_shop_columns_mobile, undefined );
	assert.equal( hiddenD.set.sgs_shop_columns_tablet.value, 3 );
	// No listing at all.
	const none = MAMAS();
	none.proposal = {};
	assert.deepEqual( GRID( values( decideShopOptions( none ) ) ), {} );
} );

test( 'the minimum width range excludes the width at which one more column would fit and includes the one at which this count just fits', () => {
	// 2 columns in 530px with a 10px gap: a 170px minimum fits 3 (540 / 180), a 171px one does not; a 260px minimum still fits 2 (540 / 270), 261px does not.
	const lay = { count: 2, w: 260, h: 200, x0: 20, gap: 10, rowGap: 10, top: 100 };
	const a = ARTEFACTS( 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 90px), 1fr)); gap: 10px;', 8, { 375: lay, 768: lay, 1440: lay }, { 375: { x: 20, y: 100, w: 530, h: 800 }, 768: { x: 20, y: 100, w: 530, h: 800 }, 1440: { x: 20, y: 100, w: 530, h: 800 } } );
	const d = decideShopOptions( a );
	assert.match( d.set.sgs_shop_card_min_width_mobile.evidence, /from 171px to 260px/ );
	assert.equal( d.set.sgs_shop_card_min_width_mobile.value, 200 );
} );

test( 'a gap outside 0 to 64px is reported, never written', () => {
	const wide = ARTEFACTS( 'display: grid; grid-template-columns: repeat(3, 1fr); gap: 80px;', 8, {
		375: { count: 2, w: 100, h: 200, x0: 20, gap: 80, rowGap: 80, top: 100 },
		768: { count: 3, w: 100, h: 200, x0: 20, gap: 80, rowGap: 80, top: 100 },
		1440: { count: 3, w: 100, h: 200, x0: 20, gap: 80, rowGap: 80, top: 100 },
	}, { 375: { x: 20, y: 100, w: 280, h: 800 }, 768: { x: 20, y: 100, w: 380, h: 800 }, 1440: { x: 20, y: 100, w: 380, h: 800 } } );
	const d = decideShopOptions( wide );
	assert.equal( d.set.sgs_shop_col_gap, undefined );
	assert.equal( d.set.sgs_shop_row_gap_mobile, undefined );
	assert.match( d.unread.find( ( u ) => 'sgs_shop_col_gap' === u.option ).why, /80px apart at 1440, outside the theme's 0 to 64px/ );
	assert.match( d.unread.find( ( u ) => 'sgs_shop_row_gap' === u.option ).why, /80px apart at 1440, outside the theme's 0 to 64px/ );
	assert.equal( d.set.sgs_shop_columns.value, 3, 'the counts are still written' );
} );

test( 'the data file lists each grid option with its reader, the close icon options with the reason they are not read, and every option is decided or reported once', () => {
	const by = Object.fromEntries( SHOP_OPTIONS.map( ( o ) => [ o.option, o ] ) );
	const readers = {
		sgs_shop_columns: 'gridColumnsDesktop', sgs_shop_columns_tablet: 'gridColumnsTablet', sgs_shop_columns_mobile: 'gridColumnsMobile',
		sgs_shop_card_min_width: 'gridMinWidthDesktop', sgs_shop_card_min_width_tablet: 'gridMinWidthTablet', sgs_shop_card_min_width_mobile: 'gridMinWidthMobile',
		sgs_shop_col_gap: 'gridColGapDesktop', sgs_shop_col_gap_tablet: 'gridColGapTablet', sgs_shop_col_gap_mobile: 'gridColGapMobile',
		sgs_shop_row_gap: 'gridRowGapDesktop', sgs_shop_row_gap_tablet: 'gridRowGapTablet', sgs_shop_row_gap_mobile: 'gridRowGapMobile',
		sgs_shop_narrow_layout: 'narrowLayout',
	};
	for ( const [ option, read ] of Object.entries( readers ) ) {
		assert.equal( by[ option ]?.read, read, option );
		assert.ok( by[ option ].evidence, `${ option } says what in the draft decides it` );
	}
	for ( const option of [ 'sgs_shop_filter_close_size', 'sgs_shop_filter_close_stroke' ] ) {
		assert.equal( by[ option ]?.read, null, option );
		assert.match( by[ option ].why, /drawer-open read/ );
	}
	assert.equal( SHOP_OPTIONS.length, new Set( SHOP_OPTIONS.map( ( o ) => o.option ) ).size, 'no option is listed twice' );
	const d = decideShopOptions( MAMAS() );
	const named = [ ...Object.keys( d.set ), ...d.unread.map( ( u ) => u.option ) ];
	assert.deepEqual( [ ...named ].sort(), SHOP_OPTIONS.map( ( o ) => o.option ).sort() );
} );

// Where the grid lands (shop plan Task 4): on the product list block of the shop template, per device, not in theme mods.
const LIST = () => [ { name: 'woocommerce/product-collection', attributes: {}, innerBlocks: [ { name: 'woocommerce/product-template', attributes: { className: 'cr-ref-shop-11' }, innerBlocks: [] } ] } ];
const listAttrs = ( tree ) => tree[ 0 ].innerBlocks[ 0 ].attributes;

test( 'MUST FAIL: a fixed grid lands as column counts and gaps on the product list block, an auto-fill grid as minimum card widths', () => {
	const fixed = placeShopSettings( LIST(), decideShopOptions( MAMAS() ).set );
	assert.deepEqual( fixed.unplaced.map( ( u ) => u.option ), [] );
	assert.deepEqual( listAttrs( fixed.tree ), {
		className: 'cr-ref-shop-11',
		sgsShopGridColumns: { desktop: 3, tablet: 3, mobile: 2 },
		sgsShopGridGap: { desktop: '28px', tablet: '22px', mobile: '14px' },
	} );
	const auto = placeShopSettings( LIST(), decideShopOptions( EYE() ).set );
	const a = listAttrs( auto.tree );
	assert.equal( a.sgsShopGridColumns, undefined, 'an auto-fill grid has no column count' );
	assert.deepEqual( a.sgsShopCardMinWidth, { desktop: '250px', tablet: '250px', mobile: '150px' } );
	assert.deepEqual( a.sgsShopGridGap, { desktop: '18px', tablet: '18px', mobile: '10px' } );
	assert.equal( a.sgsShopNarrowLayout, 'grid', 'two cards a row on the phone keep the cards upright' );
} );
