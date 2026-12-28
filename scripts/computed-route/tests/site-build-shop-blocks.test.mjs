// The shop options land on the owner blocks of the shop template (Spec 48 FR-48-61, shop plan Task 4; lib/site-build-shop-blocks.mjs,
// lib/site-build-shop-options.mjs::shopBlockTree, lib/site-build-plan.mjs). The one table of which block and attribute each Customizer id
// became is the plugin's includes/woocommerce/shop-settings/settings.json; the writer is the inverse of that folder's read.php, and one
// test reads the written tree back through read.php itself (php, no WordPress). Tests marked MUST FAIL fail without the writer.
// Synthetic trees and a temp repo; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CONTAINER_BRIDGE, SHOP_ROWS, SHOP_SETTINGS, findBlock, placeFilterSwitch, placeFilterToggle, placeShopSettings, slotOf } from '../lib/site-build-shop-blocks.mjs';
import { SHOP_OPTIONS, SITE_OPTIONS, shopBlockTree, shopCopyTree } from '../lib/site-build-shop-options.mjs';
import { planBuild } from '../lib/site-build-plan.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const node = ( name, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks } );
// A shop template with every owner block the options name: the filter panel container, the filter drawer, the toggle button, the sort, the count and the list.
const TREE = ( over = {} ) => [
	node( 'sgs/container', { className: 'sgs-shop-filters cr-ref-shop-3' }, [ node( 'woocommerce/product-filters', { className: 'cr-ref-shop-4', ...( over.filters || {} ) } ) ] ),
	node( 'sgs/button', { className: 'sgs-shop-filters__toggle cr-ref-shop-5', ...( over.toggle || {} ) } ),
	node( 'woocommerce/catalog-sorting', { ...( over.sort || {} ) } ),
	node( 'woocommerce/product-results-count', { ...( over.count || {} ) } ),
	node( 'woocommerce/product-collection', {}, [ node( 'woocommerce/product-template', { className: 'cr-ref-shop-9', ...( over.grid || {} ) } ) ] ),
];
const decided = ( o ) => Object.fromEntries( Object.entries( o ).map( ( [ k, v ] ) => [ k, { value: v, evidence: `evidence of ${ k }` } ] ) );
const attrsOf = ( tree, name, match ) => findBlock( tree, name, match ).attributes;

const SET = {
	sgs_shop_columns: 3, sgs_shop_columns_tablet: 3, sgs_shop_columns_mobile: 2,
	sgs_shop_card_min_width: 250, sgs_shop_card_min_width_tablet: 250, sgs_shop_card_min_width_mobile: 150,
	sgs_shop_col_gap: 28, sgs_shop_col_gap_tablet: 22, sgs_shop_col_gap_mobile: 14,
	sgs_shop_row_gap: 40, sgs_shop_row_gap_tablet: 22, sgs_shop_row_gap_mobile: 14,
	sgs_shop_narrow_layout: 'grid',
	sgs_shop_filter_drawer_breakpoint: 1060,
	sgs_shop_count_label: '%d frames', sgs_shop_count_label_single: '%d frame',
	sgs_shop_sort_menu: 'menu_order|Featured\nprice|Price: low to high\nsgs_biggest_saving|Biggest saving',
	sgs_shop_sort_biggest_saving_enabled: true, sgs_shop_sort_rrp_meta_key: '_sgs_rrp', sgs_shop_sort_brand_az_enabled: false, sgs_shop_sort_size: 13.5,
	sgs_shop_result_count_enabled: true, sgs_shop_result_count_label: 'Show %d frames', sgs_shop_clear_label: 'Clear', sgs_shop_drawer_caps: true,
	sgs_shop_filter_panel_style: 'plain', sgs_shop_filter_desktop_heading: false,
	sgs_shop_toggle_count: true, sgs_shop_toggle_place: 'toolbar', sgs_shop_sticky_trigger: false,
};

test( 'MUST FAIL: every decided option lands on the attribute settings.json names, in the shape read.php reads', () => {
	const input = TREE();
	const got = placeShopSettings( input, decided( SET ) );
	assert.deepEqual( got.unplaced, [] );
	assert.deepEqual( got.left, [] );
	assert.deepEqual( got.other, [] );
	const grid = attrsOf( got.tree, 'woocommerce/product-template' );
	assert.deepEqual( grid.sgsShopGridColumns, { desktop: 3, tablet: 3, mobile: 2 } );
	assert.deepEqual( grid.sgsShopCardMinWidth, { desktop: '250px', tablet: '250px', mobile: '150px' } );
	assert.deepEqual( grid.sgsShopGridGap, { desktop: '40px 28px', tablet: '22px', mobile: '14px' }, 'a gap is "row column", one length when both sides match' );
	assert.equal( grid.sgsShopNarrowLayout, 'grid' );
	assert.equal( grid.className, 'cr-ref-shop-9', 'the block\'s other attributes stay' );
	assert.deepEqual( attrsOf( got.tree, 'woocommerce/product-filters' ), {
		className: 'cr-ref-shop-4', sgsShopDrawerBreakpoint: '1060', sgsShopHideDesktopHeading: true, sgsShopDrawerApplyShowsCount: true,
		sgsShopDrawerApplyLabel: 'Show %d frames', sgsShopDrawerClearLabel: 'Clear', sgsShopDrawerCaps: true,
	} );
	assert.deepEqual( attrsOf( got.tree, 'woocommerce/product-results-count' ), { sgsShopCountLabel: '%d frames', sgsShopCountLabelSingle: '%d frame' } );
	assert.deepEqual( attrsOf( got.tree, 'woocommerce/catalog-sorting' ), {
		sgsShopSortOptions: [ { value: 'menu_order', label: 'Featured' }, { value: 'price', label: 'Price: low to high' }, { value: 'sgs_biggest_saving', label: 'Biggest saving' } ],
		sgsShopSortBiggestSaving: true, sgsShopSortRrpMetaKey: '_sgs_rrp', sgsShopSortBrandAz: false, sgsShopSortSize: { desktop: '13.5px' },
	} );
	assert.deepEqual( attrsOf( got.tree, 'sgs/container', 'sgs-shop-filters' ), { className: 'sgs-shop-filters cr-ref-shop-3', sgsShopPanelStyle: 'plain' } );
	// The Filter button's kit: the count is on (the default: nothing written), the place is the toolbar, the floating trigger off (the hide switch on).
	assert.deepEqual( attrsOf( got.tree, 'sgs/button', 'sgs-shop-filters__toggle' ), { className: 'sgs-shop-filters__toggle cr-ref-shop-5', sgsShopTogglePlace: 'toolbar', sgsShopHideStickyTrigger: true } );
	// Every written option names where it went, and the input tree is not touched.
	assert.equal( got.written.length + got.exists.length, Object.keys( SET ).length );
	assert.deepEqual( input, TREE(), 'the input tree is left as it was' );
} );

test( 'MUST FAIL: the tables are the only map: an option of the data file is placed by settings.json or the container bridge, is a site option, or sets the on-off switch\'s place', () => {
	const never = [ 'sgs_shop_columns_wide', 'sgs_shop_gap_phone' ];
	const place = [ 'sgs_shop_filter_boolean_position' ];
	for ( const o of SHOP_OPTIONS.filter( ( x ) => x.read && ! never.includes( x.option ) ) ) {
		const where = slotOf( o.option ) ? 'block' : SITE_OPTIONS.includes( o.option ) ? 'site option' : place.includes( o.option ) ? 'switch place' : 'nowhere';
		assert.notEqual( where, 'nowhere', `${ o.option } is decided by the clone but no block, site option or switch place takes it: it would be written to nothing` );
	}
	assert.equal( slotOf( 'sgs_shop_hide_zero_decimals' ), null );
	assert.equal( slotOf( 'sgs_shop_filter_boolean_position' ), null, 'the switch\'s place is the block\'s place in the tree, not an attribute' );
	assert.equal( slotOf( 'sgs_shop_columns_wide' ).row.attr, 'sgsShopColumnsWide', 'an id is matched whole, not by its start' );
	assert.equal( slotOf( 'sgs_shop_no_such_option' ), null );
	assert.deepEqual( slotOf( 'sgs_shop_row_gap_tablet' ), { row: SHOP_SETTINGS.find( ( r ) => 'sgsShopGridGap' === r.attr ), part: 'tablet:row' } );
	assert.deepEqual( CONTAINER_BRIDGE.map( ( r ) => Object.keys( r.ids )[ 0 ] ), [ 'sgs_shop_filters_width', 'sgs_shop_layout_gap', 'sgs_shop_filter_sticky_gap' ] );
	assert.ok( CONTAINER_BRIDGE.every( ( r ) => SHOP_ROWS.includes( r ) ), 'the bridge is in the default table' );
	assert.deepEqual( CONTAINER_BRIDGE.map( ( r ) => [ r.match, r.attr ] ), [ [ 'sgs-shop-layout', 'gridTemplateColumns' ], [ 'sgs-shop-layout', 'gap' ], [ 'sgs-shop-filters', 'pinGap' ] ], 'read from settings.json copy.container, as the shop settings copy reads it' );
	// Every option placed above is one the table owns, so an option moved to another block follows the table.
	const moved = SHOP_SETTINGS.map( ( r ) => ( 'sgsShopCountLabel' === r.attr ? { ...r, blocks: [ 'woocommerce/product-collection' ] } : r ) );
	const got = placeShopSettings( TREE(), decided( { sgs_shop_count_label: '%d frames' } ), moved );
	assert.equal( attrsOf( got.tree, 'woocommerce/product-collection' ).sgsShopCountLabel, '%d frames' );
	assert.equal( attrsOf( got.tree, 'woocommerce/product-results-count' ).sgsShopCountLabel, undefined );
} );

// The shop layout the theme draws: a wrapper holding the filter column (the aside) and the product list.
const LAYOUT = ( over = {} ) => [ node( 'sgs/container', { className: 'sgs-shop-layout', ...( over.layout || {} ) }, [
	node( 'sgs/container', { className: 'sgs-shop-filters', ...( over.aside || {} ) }, [ node( 'woocommerce/product-filters', { className: 'f' }, [ node( 'woocommerce/product-filter-active' ) ] ) ] ),
	node( 'woocommerce/product-collection', {}, [ node( 'woocommerce/product-template' ) ] ),
] ) ];

test( 'MUST FAIL: the filter column\'s width, the gap beside it and the sticky gap land on the containers\' own attributes, the inverse of the container bridge', () => {
	const input = LAYOUT();
	const got = placeShopSettings( input, decided( { sgs_shop_filters_width: 270, sgs_shop_layout_gap: 40, sgs_shop_filter_sticky_gap: 24 } ) );
	assert.deepEqual( got.unplaced, [] );
	assert.deepEqual( got.tree[ 0 ].attributes, { className: 'sgs-shop-layout', gridTemplateColumns: { desktop: '270px 1fr' }, gap: { desktop: '40px' } } );
	assert.deepEqual( got.tree[ 0 ].innerBlocks[ 0 ].attributes, { className: 'sgs-shop-filters', pinGap: { desktop: '24px' } } );
	assert.deepEqual( input, LAYOUT(), 'the input tree is left as it was' );
	// A held value that matches (the first track of a template, the column side of a gap) is kept; a differing one is noted and left.
	const held = placeShopSettings( LAYOUT( { layout: { gridTemplateColumns: { desktop: '270px 2fr' }, gap: { desktop: '10px 40px' } } } ), decided( { sgs_shop_filters_width: 270, sgs_shop_layout_gap: 40 } ) );
	assert.deepEqual( held.exists.sort(), [ 'sgs_shop_filters_width', 'sgs_shop_layout_gap' ] );
	assert.deepEqual( held.written, [] );
	const differ = placeShopSettings( LAYOUT( { layout: { gridTemplateColumns: { desktop: '300px 1fr' }, gap: { desktop: '10px 20px' } } } ), decided( { sgs_shop_filters_width: 270, sgs_shop_layout_gap: 40 } ) );
	assert.equal( differ.left.length, 2 );
	assert.match( differ.left.find( ( l ) => /^sgs_shop_filters_width:/.test( l ) ), /sgs\/container holds gridTemplateColumns\.desktop "300px 1fr" in the template, the draft's "270px 1fr"/ );
	assert.deepEqual( differ.tree[ 0 ].attributes.gridTemplateColumns, { desktop: '300px 1fr' } );
	// A tree with no container carrying the class says so.
	const none = placeShopSettings( [ node( 'sgs/container', { className: 'cr-ref-shop-7' } ) ], decided( { sgs_shop_filters_width: 270, sgs_shop_filter_sticky_gap: 24 } ) );
	assert.deepEqual( none.written, [] );
	assert.match( none.unplaced.find( ( u ) => 'sgs_shop_filters_width' === u.option ).why, /no sgs\/container carrying the class sgs-shop-layout, so gridTemplateColumns has nowhere to land/ );
	assert.match( none.unplaced.find( ( u ) => 'sgs_shop_filter_sticky_gap' === u.option ).why, /carrying the class sgs-shop-filters, so pinGap has nowhere to land/ );
} );

test( 'MUST FAIL: the on-off filter is an sgs/filter-switch block, first or last in the filter panel by the old setting\'s place, never twice', () => {
	const cfg = { attribute: 'polarised', term: 'polarised-lenses', label: 'Polarised only' };
	const top = LAYOUT();
	assert.deepEqual( placeFilterSwitch( top, cfg, 'top' ), { placed: true, notes: [] } );
	const panel = findBlock( top, 'woocommerce/product-filters' ).innerBlocks;
	assert.deepEqual( panel.map( ( n ) => n.name ), [ 'sgs/filter-switch', 'woocommerce/product-filter-active' ] );
	assert.deepEqual( panel[ 0 ].attributes, { enabled: true, attribute: 'polarised', term: 'polarised-lenses', label: 'Polarised only' } );
	const bottom = LAYOUT();
	placeFilterSwitch( bottom, { ...cfg, label: '' }, 'bottom' );
	const last = findBlock( bottom, 'woocommerce/product-filters' ).innerBlocks.at( -1 );
	assert.equal( last.name, 'sgs/filter-switch' );
	assert.equal( 'label' in last.attributes, false, 'no label: the block prints "<term> only"' );
	// Placed twice (a tree that already holds it): no second block, a differing term is noted and left.
	const again = placeFilterSwitch( top, { ...cfg, term: 'other' }, 'bottom' );
	assert.equal( again.placed, false );
	assert.equal( findBlock( top, 'woocommerce/product-filters' ).innerBlocks.filter( ( n ) => 'sgs/filter-switch' === n.name ).length, 1 );
	assert.match( again.notes[ 0 ], /sgs\/filter-switch holds term "polarised-lenses" in the template, the draft's "other"; it is left/ );
	// No filter panel to sit in.
	assert.match( placeFilterSwitch( [ node( 'sgs/container' ) ], cfg, 'top' ).notes[ 0 ], /no woocommerce\/product-filters/ );
} );

test( 'MUST FAIL: the Filter button is an sgs/button with the toggle class on its own row ahead of the layout, and the kit options land on it', () => {
	const tree = [ node( 'sgs/container', { className: 'main' }, LAYOUT() ) ];
	assert.deepEqual( placeFilterToggle( tree, 'Filter' ), { placed: true, notes: [] } );
	const main = tree[ 0 ].innerBlocks;
	assert.deepEqual( main.map( ( n ) => n.name ), [ 'sgs/button', 'sgs/container' ], 'ahead of the wrapper holding the column and the product list' );
	assert.deepEqual( main[ 0 ].attributes, { label: 'Filter', className: 'sgs-shop-filters__toggle' } );
	const kit = placeShopSettings( tree, decided( { sgs_shop_toggle_place: 'toolbar', sgs_shop_sticky_trigger: false, sgs_shop_toggle_count: false } ) );
	assert.deepEqual( kit.tree[ 0 ].innerBlocks[ 0 ].attributes, { label: 'Filter', className: 'sgs-shop-filters__toggle', sgsShopTogglePlace: 'toolbar', sgsShopHideStickyTrigger: true, sgsShopHideToggleCount: true } );
	// A column with no sgs-shop-layout wrapper (as the shop settings copy treats it): no block, a note, the tree unchanged.
	const loose = [ node( 'sgs/container', {}, [ node( 'sgs/container', { className: 'sgs-shop-filters' } ), node( 'woocommerce/product-collection' ) ] ) ];
	const r = placeFilterToggle( loose );
	assert.equal( r.placed, false );
	assert.match( r.notes[ 0 ], /no sgs\/container carrying the class sgs-shop-layout/ );
	assert.deepEqual( loose[ 0 ].innerBlocks.map( ( n ) => n.name ), [ 'sgs/container', 'woocommerce/product-collection' ] );
	// Two layout wrappers: the button goes ahead of the first, as the copy (migrate.php) places it.
	const twice = [ node( 'sgs/container', { className: 'main' }, [ ...LAYOUT(), node( 'sgs/text' ), node( 'sgs/container', { className: 'sgs-shop-layout' } ) ] ) ];
	placeFilterToggle( twice );
	assert.deepEqual( twice[ 0 ].innerBlocks.map( ( n ) => n.name ), [ 'sgs/button', 'sgs/container', 'sgs/text', 'sgs/container' ] );
	// Already there: no second one. No filter column: noted.
	assert.equal( placeFilterToggle( tree, 'Filter' ).placed, false );
	assert.equal( tree[ 0 ].innerBlocks.filter( ( n ) => 'sgs/button' === n.name ).length, 1 );
	assert.match( placeFilterToggle( [ node( 'sgs/container' ) ] ).notes[ 0 ], /no sgs\/container carrying the class sgs-shop-filters/ );
} );

test( 'MUST FAIL: a value the template\'s block already holds is kept when it matches, noted and never overwritten when it differs; a blank one is set', () => {
	const tree = TREE( { grid: { sgsShopGridColumns: { desktop: 4, tablet: '3' }, sgsShopCardMinWidth: { desktop: 250 } }, filters: { sgsShopDrawerClearLabel: 'Reset' }, count: { sgsShopCountLabel: '%d frames' } } );
	const got = placeShopSettings( tree, decided( { ...SET, sgs_shop_col_gap: 28, sgs_shop_row_gap: 28 } ) );
	const grid = attrsOf( got.tree, 'woocommerce/product-template' );
	assert.deepEqual( grid.sgsShopGridColumns, { desktop: 4, tablet: '3', mobile: 2 }, 'desktop differs and stays, tablet matches (3 and "3"), mobile was blank' );
	assert.deepEqual( grid.sgsShopCardMinWidth, { desktop: 250, tablet: '250px', mobile: '150px' }, 'a bare 250 matches 250px and stays as the block holds it' );
	assert.equal( attrsOf( got.tree, 'woocommerce/product-filters' ).sgsShopDrawerClearLabel, 'Reset' );
	assert.equal( attrsOf( got.tree, 'woocommerce/product-results-count' ).sgsShopCountLabel, '%d frames' );
	assert.equal( got.left.length, 2 );
	assert.match( got.left.find( ( l ) => /^sgs_shop_columns:/.test( l ) ), /woocommerce\/product-template holds sgsShopGridColumns\.desktop 4 in the template, the draft's 3 \(evidence of sgs_shop_columns\); it is left/ );
	assert.match( got.left.find( ( l ) => /^sgs_shop_clear_label:/.test( l ) ), /holds sgsShopDrawerClearLabel "Reset" in the template, the draft's "Clear"/ );
	assert.ok( got.exists.includes( 'sgs_shop_count_label' ) && got.exists.includes( 'sgs_shop_columns_tablet' ) && got.exists.includes( 'sgs_shop_card_min_width' ) );
	assert.ok( ! got.written.some( ( w ) => 'sgs_shop_clear_label' === w.option || 'sgs_shop_columns' === w.option ) );
	// Negative control: a tree with none of the attributes is written to, every option once.
	const clean = placeShopSettings( TREE(), decided( SET ) );
	assert.equal( clean.left.length, 0 );
	assert.ok( clean.written.some( ( w ) => 'sgs_shop_columns' === w.option && 'desktop' === w.part && 3 === w.value && 'woocommerce/product-template' === w.block && 'sgsShopGridColumns' === w.attr ) );
} );

test( 'MUST FAIL: a default writes nothing: a select\'s blank option, a hide switch left on, an upright narrow layout the block already has', () => {
	const set = decided( { sgs_shop_filter_panel_style: 'panel', sgs_shop_toggle_place: 'row', sgs_shop_toggle_count: true, sgs_shop_sticky_trigger: true, sgs_shop_filter_desktop_heading: true, sgs_shop_filter_drawer_breakpoint: 768 } );
	const got = placeShopSettings( TREE(), set );
	assert.deepEqual( got.written, [] );
	assert.deepEqual( got.exists.sort(), Object.keys( SET ).filter( ( k ) => Object.hasOwn( set, k ) ).sort() );
	assert.deepEqual( attrsOf( got.tree, 'sgs/container', 'sgs-shop-filters' ), { className: 'sgs-shop-filters cr-ref-shop-3' } );
	// The same decisions against a block holding the other choice are noted, never overwritten.
	const held = placeShopSettings( TREE( { toggle: { sgsShopTogglePlace: 'toolbar', sgsShopHideToggleCount: true } } ), set );
	assert.equal( held.left.length, 2 );
	assert.match( held.left.find( ( l ) => /^sgs_shop_toggle_place:/.test( l ) ), /sgs\/button holds sgsShopTogglePlace "toolbar" in the template, the draft's default/ );
	assert.match( held.left.find( ( l ) => /^sgs_shop_toggle_count:/.test( l ) ), /holds sgsShopHideToggleCount true in the template, the draft's default/ );
	assert.equal( attrsOf( held.tree, 'sgs/button', 'sgs-shop-filters__toggle' ).sgsShopTogglePlace, 'toolbar' );
} );

test( 'MUST FAIL: the hide switches turn the draft\'s choice round (a setting on is no attribute), and a boolean the draft turns off is written false', () => {
	const off = placeShopSettings( TREE(), decided( { sgs_shop_toggle_count: false, sgs_shop_sticky_trigger: false, sgs_shop_filter_desktop_heading: false, sgs_shop_drawer_caps: false, sgs_shop_result_count_enabled: false } ) );
	assert.deepEqual( attrsOf( off.tree, 'sgs/button', 'sgs-shop-filters__toggle' ), { className: 'sgs-shop-filters__toggle cr-ref-shop-5', sgsShopHideToggleCount: true, sgsShopHideStickyTrigger: true } );
	assert.deepEqual( attrsOf( off.tree, 'woocommerce/product-filters' ), { className: 'cr-ref-shop-4', sgsShopHideDesktopHeading: true, sgsShopDrawerCaps: false, sgsShopDrawerApplyShowsCount: false } );
	const on = placeShopSettings( TREE(), decided( { sgs_shop_toggle_count: true, sgs_shop_drawer_caps: true } ) );
	assert.equal( attrsOf( on.tree, 'sgs/button', 'sgs-shop-filters__toggle' ).sgsShopHideToggleCount, undefined );
	assert.equal( attrsOf( on.tree, 'woocommerce/product-filters' ).sgsShopDrawerCaps, true );
} );

test( 'MUST FAIL: the drawer width is written exactly as the custom width, with no snap; the tiers the block offers keep their own values', () => {
	const at = ( px ) => placeShopSettings( TREE(), decided( { sgs_shop_filter_drawer_breakpoint: px } ) );
	const drawer = ( px ) => attrsOf( at( px ).tree, 'woocommerce/product-filters' ).sgsShopDrawerBreakpoint;
	assert.equal( drawer( 1060 ), '1060' );
	assert.equal( at( 1060 ).written[ 0 ].snapped, undefined, 'a custom width moves nowhere' );
	assert.equal( drawer( 782 ), '782' );
	assert.equal( drawer( 895 ), '895' );
	assert.equal( drawer( 1024 ), '1024', 'a width exactly at the tablet tier is that tier' );
	assert.equal( drawer( 768 ), undefined, 'the default width writes nothing' );
	for ( const px of [ 0, 100, 1060.5, 5000 ] ) {
		assert.equal( at( px ).unplaced.length, 1, `${ px }px has no home on the control` );
		assert.equal( drawer( px ), undefined );
	}
} );

test( 'MUST FAIL: an owner block the tree lacks, or a button without the class the table names, takes nothing and is reported', () => {
	const noClass = [ node( 'sgs/button', { className: 'cr-ref-shop-5' } ), node( 'woocommerce/product-template' ) ];
	const got = placeShopSettings( noClass, decided( { sgs_shop_toggle_place: 'toolbar', sgs_shop_clear_label: 'Clear', sgs_shop_columns: 3 } ) );
	assert.deepEqual( got.unplaced.map( ( u ) => u.option ).sort(), [ 'sgs_shop_clear_label', 'sgs_shop_toggle_place' ] );
	assert.match( got.unplaced.find( ( u ) => 'sgs_shop_toggle_place' === u.option ).why, /no sgs\/button carrying the class sgs-shop-filters__toggle/ );
	assert.match( got.unplaced.find( ( u ) => 'sgs_shop_clear_label' === u.option ).why, /no woocommerce\/product-filters/ );
	assert.equal( attrsOf( got.tree, 'sgs/button' ).sgsShopTogglePlace, undefined, 'a button of another look is never given the filter button\'s settings' );
	assert.deepEqual( got.written.map( ( w ) => w.option ), [ 'sgs_shop_columns' ] );
	// Every block of the type takes the value, as the copy (migrate.php) writes them and css.php prints each from its own
	// attributes; a block holding its own value keeps it, and the placement is reported once.
	const two = [ node( 'woocommerce/product-filters', { className: 'a' } ), node( 'woocommerce/product-filters', { className: 'b' } ), node( 'woocommerce/product-filters', { sgsShopDrawerClearLabel: 'Reset' } ) ];
	const both = placeShopSettings( two, decided( { sgs_shop_clear_label: 'Clear' } ) );
	assert.deepEqual( both.tree.map( ( n ) => n.attributes.sgsShopDrawerClearLabel ), [ 'Clear', 'Clear', 'Reset' ] );
	assert.deepEqual( both.written.map( ( w ) => w.option ), [ 'sgs_shop_clear_label' ] );
} );

test( 'MUST FAIL: a gap needs both sides for a device; a lone column or row gap is reported, never paired with a guess', () => {
	const got = placeShopSettings( TREE(), decided( { sgs_shop_col_gap: 24, sgs_shop_row_gap: 40, sgs_shop_col_gap_tablet: 20, sgs_shop_row_gap_mobile: 12, sgs_shop_col_gap_mobile: 'wide' } ) );
	assert.deepEqual( attrsOf( got.tree, 'woocommerce/product-template' ).sgsShopGridGap, { desktop: '40px 24px' } );
	assert.deepEqual( got.unplaced.map( ( u ) => u.option ).sort(), [ 'sgs_shop_col_gap_mobile', 'sgs_shop_col_gap_tablet', 'sgs_shop_row_gap_mobile' ] );
	assert.match( got.unplaced.find( ( u ) => 'sgs_shop_col_gap_tablet' === u.option ).why, /the tablet gap needs both its column and row gap, and the draft decided only one \(the row gap is not read\)/ );
	assert.match( got.unplaced.find( ( u ) => 'sgs_shop_col_gap_mobile' === u.option ).why, /"wide" is not a length in pixels/ );
	// Gap values and column counts outside what the block takes are reported, not clamped.
	const wide = placeShopSettings( TREE(), decided( { sgs_shop_columns: 40, sgs_shop_card_min_width_tablet: -3 } ) );
	assert.deepEqual( wide.written, [] );
	assert.equal( wide.unplaced.length, 2 );
} );

test( 'MUST FAIL: a length setting takes the reader\'s written length as it is and a bare number as pixels', () => {
	const at = ( v ) => placeShopSettings( [ node( 'woocommerce/product-filters' ) ], decided( { sgs_shop_filter_drawer_pad_inline: v } ) );
	for ( const [ said, kept ] of [ [ '24px', '24px' ], [ 24, '24px' ], [ '42px', '42px' ], [ '1.5rem', '1.5rem' ] ] ) {
		assert.deepEqual( attrsOf( at( said ).tree, 'woocommerce/product-filters' ).sgsShopDrawerPaddingInline, { desktop: kept }, String( said ) );
	}
	assert.equal( at( 'calc(1px + 2px)' ).unplaced.length, 1 );
} );

test( 'MUST FAIL: the sort menu lines become rows of an ordering key and its words, and a line with no words is refused', () => {
	const ok = placeShopSettings( TREE(), decided( { sgs_shop_sort_menu: 'menu_order|Featured\nprice-desc|Price | high to low' } ) );
	assert.deepEqual( attrsOf( ok.tree, 'woocommerce/catalog-sorting' ).sgsShopSortOptions, [ { value: 'menu_order', label: 'Featured' }, { value: 'price-desc', label: 'Price | high to low' } ] );
	const bad = placeShopSettings( TREE(), decided( { sgs_shop_sort_menu: 'menu_order|Featured\nprice' } ) );
	assert.equal( bad.unplaced.length, 1 );
	assert.equal( attrsOf( bad.tree, 'woocommerce/catalog-sorting' ).sgsShopSortOptions, undefined );
} );

// The inverse proof: the written tree read back through the plugin's own read.php and css.php (php, no WordPress) answers each Customizer id
// with the value the clone decided (the drawer width as its tier, a setting left at its default as nothing).
const hasPhp = () => {
	try {
		execFileSync( 'php', [ '-v' ], { stdio: 'ignore' } );
		return true;
	} catch {
		return false;
	}
};
const blocksOf = ( tree ) => tree.map( ( n ) => ( { blockName: n.name, attrs: n.attributes, innerBlocks: blocksOf( n.innerBlocks || [] ) } ) );
test( 'MUST FAIL: read.php reads the written tree back as the value each option was decided', { skip: ! hasPhp() && 'php is not installed' }, () => {
	const got = placeShopSettings( TREE(), decided( SET ) );
	const out = JSON.parse( execFileSync( 'php', [ path.join( HERE, 'fixtures', 'shop-blocks', 'read-back.php' ) ], { input: JSON.stringify( blocksOf( got.tree ) ), encoding: 'utf8' } ) );
	const px = ( v ) => ( null == v ? null : parseFloat( v ) );
	// The R settings: the theme reads the value in the Customizer's shape (null: the theme keeps its own default).
	const asked = {
		...SET,
		sgs_shop_filter_drawer_breakpoint: 1060, // a custom width, as the draft states it
		sgs_shop_toggle_count: null, sgs_shop_filter_panel_style: 'plain',
	};
	const rows = SHOP_SETTINGS.filter( ( r ) => 'R' === r.read || r.also_read );
	for ( const [ id, want ] of Object.entries( asked ) ) {
		const row = rows.find( ( r ) => Object.hasOwn( r.ids, id ) );
		if ( ! row ) {
			continue;
		}
		assert.deepEqual( out.setting[ id ], want, `${ id } reads back as ${ JSON.stringify( want ) }` );
	}
	// The S settings: the tiers and the gap pairs css.php reads.
	assert.deepEqual( out.columns, { desktop: 3, tablet: 3, mobile: 2 } );
	assert.deepEqual( [ 'desktop', 'tablet', 'mobile' ].map( ( t ) => px( out.tiers.sgsShopCardMinWidth[ t ] ) ), [ 250, 250, 150 ] );
	assert.equal( px( out.tiers.sgsShopSortSize.desktop ), 13.5 );
	assert.deepEqual( out.gaps.desktop, { row: '40px', column: '28px' } );
	assert.deepEqual( out.gaps.tablet, { row: '22px', column: '22px' } );
	assert.deepEqual( out.gaps.mobile, { row: '14px', column: '14px' } );
	// The container bridge reads the placed width, gap and sticky gap back as the custom properties the theme's stylesheet uses.
	const layout = placeShopSettings( LAYOUT(), decided( { sgs_shop_filters_width: 270, sgs_shop_layout_gap: 40, sgs_shop_filter_sticky_gap: 24 } ) );
	const bridge = JSON.parse( execFileSync( 'php', [ path.join( HERE, 'fixtures', 'shop-blocks', 'read-back.php' ) ], { input: JSON.stringify( blocksOf( layout.tree ) ), encoding: 'utf8' } ) ).bridge;
	assert.match( bridge[ 'sgs-shop-layout' ], /--sgs-shop-layout-gap-setting:40px;/ );
	assert.match( bridge[ 'sgs-shop-layout' ], /--sgs-shop-filters-width-setting:270px;/ );
	assert.match( bridge[ 'sgs-shop-filters' ], /--sgs-shop-filter-sticky-gap:24px;/ );
	// What the draft leaves at the theme's default reads back as nothing set.
	const plain = placeShopSettings( TREE(), decided( { sgs_shop_filter_panel_style: 'panel', sgs_shop_toggle_count: true } ) );
	const dflt = JSON.parse( execFileSync( 'php', [ path.join( HERE, 'fixtures', 'shop-blocks', 'read-back.php' ) ], { input: JSON.stringify( blocksOf( plain.tree ) ), encoding: 'utf8' } ) );
	assert.equal( dflt.setting.sgs_shop_filter_panel_style, null );
	assert.equal( dflt.setting.sgs_shop_toggle_count, null );
} );

// The site build: the shop options step puts the values on the archive-product tree before the plan hashes and builds it.
const repoWith = ( files ) => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'site-build-shop-blocks-' ) );
	for ( const [ rel, body ] of Object.entries( files ) ) {
		fs.mkdirSync( path.dirname( path.join( repo, rel ) ), { recursive: true } );
		fs.writeFileSync( path.join( repo, rel ), 'string' === typeof body ? body : JSON.stringify( body ) );
	}
	return repo;
};
const ALL = [ 375, 768, 1440 ];
const box = ( x, y, w, h ) => Object.fromEntries( ALL.map( ( width ) => [ width, { x, y, w, h } ] ) );
const el = ( key, parent, extra = {} ) => ( {
	key, parentKey: parent, tag: 'div', template: 'Root', words: '', allText: '', srcOwnText: '', snippet: '<div>', attrs: { style: extra.style ?? '' },
	visible: { 375: true, 768: true, 1440: true }, position: { 375: 'static', 768: 'static', 1440: 'static' }, box: extra.box ?? {},
} );
// Three cards a row at every width in an auto-fill grid, six cards, 24px between (so the narrow layout, the one grid decision the step makes, is upright cards).
const SHOP_INVENTORY = () => ( { elements: [
	el( 'Root', null ), el( 'Root/28#0', 'Root', { style: 'display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); gap: 24px;', box: box( 0, 0, 760, 600 ) } ),
	...[ 0, 1, 2, 3, 4, 5 ].map( ( i ) => el( `Root/30#${ i }`, 'Root/28#0', { box: box( ( i % 3 ) * 264, Math.floor( i / 3 ) * 224, 240, 200 ) } ) ),
] } );
const SHOP_FILES = ( tree ) => ( {
	'sites/c/build/surfaces.json': { shop: { target: { template: 'archive-product' } } },
	'sites/c/build/skeleton/shop.inventory.json': SHOP_INVENTORY(),
	'sites/c/build/skeleton/shop.proposal.json': { commerceRegion: { key: 'Root/28#0' } },
	'sites/c/build/trees/template/archive-product.json': tree,
} );
const row = { route: 'shop', slug: 'shop', title: 'Shop', parent: null, template: 'archive-product', menus: [], postType: 'page', collection: 'static', flags: [], id: null };
const state = () => ( {
	holders: {}, posts: {}, marked: {}, menus: [], locations: {}, registeredLocations: [ 'primary', 'footer' ], templates: { page: [] },
	options: { show_on_front: 'posts', page_on_front: '0', page_for_posts: '0', permalink_structure: '/%postname%/' }, pointers: { header: 0, footer: 0, drawer: 0 }, templateHashes: {}, customTemplates: [],
} );
const SHOP_TREE = () => [ node( 'sgs/container', {}, [ node( 'woocommerce/product-collection', {}, [ node( 'woocommerce/product-template', { className: 'cr-ref-shop-11' } ) ] ) ] ) ];
const shopTemplate = ( files ) => planBuild( { rows: [ row ], state: state(), repo: repoWith( files ), client: 'c' } ).actions.find( ( a ) => 'template' === a.type && 'archive-product' === a.template );

test( 'MUST FAIL: shopBlockTree puts what the shop draft draws on the template tree; a site with no shop surface keeps its tree as it is', () => {
	const repo = repoWith( SHOP_FILES( SHOP_TREE() ) );
	const got = shopBlockTree( { repo, client: 'c', tree: SHOP_TREE() } );
	assert.equal( attrsOf( got.tree, 'woocommerce/product-template' ).sgsShopNarrowLayout, 'grid' );
	// The grid's columns, gap and card minimum are Fill's: the step puts none of them on the list (R251).
	assert.deepEqual( [ 'sgsShopGridColumns', 'sgsShopGridGap', 'sgsShopCardMinWidth' ].filter( ( a ) => undefined !== attrsOf( got.tree, 'woocommerce/product-template' )[ a ] ), [] );
	const none = shopBlockTree( { repo: repoWith( {} ), client: 'c', tree: SHOP_TREE() } );
	assert.deepEqual( none, { tree: SHOP_TREE(), notes: [] } );
	// A tree with no product list says why its columns were not written.
	const bare = shopBlockTree( { repo, client: 'c', tree: [ node( 'sgs/container' ) ] } );
	assert.ok( bare.notes.some( ( n ) => /^shop options: sgs_shop_narrow_layout is not written: the shop template tree has no woocommerce\/product-template/.test( n ) ) );
} );

test( 'MUST FAIL: the site build\'s plan builds the archive-product template with the shop options on its blocks, and a changed draft value rebuilds it', () => {
	const a = shopTemplate( SHOP_FILES( SHOP_TREE() ) );
	assert.ok( a, 'the plan builds the shop template' );
	assert.deepEqual( attrsOf( a.tree, 'woocommerce/product-template' ).sgsShopNarrowLayout, 'grid' );
	// The tree file on disk is not changed (the value is placed in the plan's copy).
	const files = SHOP_FILES( SHOP_TREE() );
	const repo = repoWith( files );
	planBuild( { rows: [ row ], state: state(), repo, client: 'c' } );
	assert.equal( JSON.parse( fs.readFileSync( path.join( repo, 'sites/c/build/trees/template/archive-product.json' ), 'utf8' ) )[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.sgsShopNarrowLayout, undefined );
	// A different draft decides a different value, so the hash differs and the template is rebuilt: one card a row on the phone leaves the
	// narrow layout as it is.
	const two = SHOP_FILES( SHOP_TREE() );
	two[ 'sites/c/build/skeleton/shop.inventory.json' ].elements.forEach( ( e ) => {
		if ( e.key.startsWith( 'Root/30#' ) ) {
			const i = Number( e.key.split( '#' )[ 1 ] );
			e.box[ 375 ] = { x: 0, y: i * 224, w: 240, h: 200 };
		}
	} );
	const b = shopTemplate( two );
	assert.equal( attrsOf( b.tree, 'woocommerce/product-template' ).sgsShopNarrowLayout, undefined );
	assert.notEqual( a.hash, b.hash );
	// A tree whose block the person (or an earlier run) set differently keeps it and the plan says so.
	const held = SHOP_TREE();
	held[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.sgsShopNarrowLayout = '';
	const plan = planBuild( { rows: [ row ], state: state(), repo: repoWith( SHOP_FILES( held ) ), client: 'c' } );
	assert.equal( attrsOf( plan.actions.find( ( x ) => 'template' === x.type ).tree, 'woocommerce/product-template' ).sgsShopNarrowLayout, 'grid', 'a blank value is unset: the draft\'s is written' );
} );

test( 'MUST FAIL: the plan applies the shop options to the archive-product copy and to another shop template holding the filter column, to no other', () => {
	const panel = () => [ node( 'sgs/container', { className: 'sgs-shop-filters' }, [ node( 'woocommerce/product-filters' ) ] ), ...SHOP_TREE() ];
	const columns = ( slug, tree ) => {
		const files = { ...SHOP_FILES( SHOP_TREE() ), [ `sites/c/build/trees/template/${ slug }.json` ]: tree };
		files[ 'sites/c/build/surfaces.json' ] = { ...files[ 'sites/c/build/surfaces.json' ], other: { target: { template: slug } } };
		const plan = planBuild( { rows: [ row, { ...row, route: 'other', slug: 'other', title: 'Other', template: slug } ], state: state(), repo: repoWith( files ), client: 'c' } );
		const a = plan.actions.find( ( x ) => 'template' === x.type && slug === x.template );
		assert.ok( a, `the plan builds ${ slug }` );
		return attrsOf( a.tree, 'woocommerce/product-template' ).sgsShopNarrowLayout;
	};
	assert.equal( columns( 'product-search-results', panel() ), 'grid' );
	assert.equal( columns( 'product-search-results', SHOP_TREE() ), undefined );
	assert.equal( columns( 'page', panel() ), undefined );
	// The on-off filter's term, read from the site, reaches the step.
	assert.match( fs.readFileSync( path.join( HERE, '..', 'lib', 'site-build-plan.mjs' ), 'utf8' ), /shopBlockTree\( \{ repo, client, tree: pick\.tree, termSlug: shopSwitchTerm \} \)/ );
} );

// A site run makes its own template copies between the passes and builds them; without the shop options on the copy, a run that rebuilt the
// shop template dropped the count's words, the drawer's width and the grid per device (EC-080, EC-094, EC-095).
test( 'MUST FAIL: shopCopyTree puts the shop options on the shop copy of a site run, reading the drawer width from that copy and not the older one on disk', () => {
	const fresh = () => [ { name: 'sgs/container', attributes: { className: 'sgs-shop-filters' }, ownAlternativeBelow: { setting: 'sgs_shop_filter_drawer_breakpoint', scope: 'theme-mod', value: 1060 }, innerBlocks: [ node( 'woocommerce/product-filters' ) ] }, ...SHOP_TREE() ];
	// The copy on disk is an earlier Fill's, with no drawer mark.
	const repo = repoWith( SHOP_FILES( SHOP_TREE() ) );
	let asked = 0;
	const got = shopCopyTree( { repo, client: 'c', slug: 'archive-product', tree: fresh(), termOf: () => ( asked++, '' ) } );
	assert.deepEqual( attrsOf( got.tree, 'woocommerce/product-template' ).sgsShopNarrowLayout, 'grid' );
	assert.equal( attrsOf( got.tree, 'woocommerce/product-filters' ).sgsShopDrawerBreakpoint, '1060', 'the drawer width comes from the copy being built' );
	assert.equal( asked, 1 );
	// Another shop template holding the filter column takes them too; a template without it, and the page template, keep their trees and never ask the site.
	assert.ok( attrsOf( shopCopyTree( { repo, client: 'c', slug: 'product-search-results', tree: fresh() } ).tree, 'woocommerce/product-template' ).sgsShopNarrowLayout );
	for ( const [ slug, tree ] of [ [ 'product-search-results', SHOP_TREE() ], [ 'page', fresh() ] ] ) {
		assert.deepEqual( shopCopyTree( { repo, client: 'c', slug, tree, termOf: () => ( asked++, '' ) } ), { tree, notes: [] } );
	}
	assert.equal( asked, 1 );
	// A client with no shop surface keeps the copy as it is.
	assert.deepEqual( shopCopyTree( { repo: repoWith( {} ), client: 'c', slug: 'archive-product', tree: fresh() } ), { tree: fresh(), notes: [] } );
	// The site run places them on every copy it makes, before it writes and builds it.
	const run = fs.readFileSync( path.join( HERE, '..', 'site-run.mjs' ), 'utf8' );
	assert.match( run, /const shop = shopCopyTree\( \{ repo: REPO, client, slug, tree: c\.tree, termOf: shopTerm \} \);\n\t+c\.tree = shop\.tree;/ );
	assert.ok( run.indexOf( 'c.tree = shop.tree;' ) < run.indexOf( 'writeCopy( build, slug, c.tree, c.shell );' ) );
} );
