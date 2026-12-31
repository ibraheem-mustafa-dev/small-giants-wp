// The theme's shop options (Spec 48 FR-48-61; lib/site-build-shop-options.mjs, data/shop-options.json): the site build decides
// each sgs_shop_* option the shop draft draws from the shop surface's artefacts, puts it on its block in the template
// (tests/site-build-shop-blocks.test.mjs) or writes the one site option, never overwrites a value the site holds, and reports every option it cannot decide. Tests marked MUST FAIL fail without the step.
// Synthetic artefacts and a stand-in PHP runner, plus Eye Care's saved shop artefacts; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { READERS, SHOP_OPTIONS, decideShopOptions, ownAlternatives, placeSwatchGap, planShopOptions, planShopBlocks, readShopArtefacts, runShopOptions, shopBlockTree, shopOptionsApplyPhp, shopOptionsStatePhp, SITE_OPTIONS } from '../lib/site-build-shop-options.mjs';
import { sortOptionsOf } from '../lib/template-piece-shop-sort.mjs';
import { inventoryIndex } from '../lib/template-piece-draft.mjs';
import { logicOf } from '../lib/shop-parts-logic.mjs';
import { placeShopSettings } from '../lib/site-build-shop-blocks.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );

const SOURCE = `<x-dc>
<div>
  <div>
    <span>{{ resultCount }}</span>
    <button onClick="{{ toggleFilters }}" style="text-transform:uppercase">Filter {{ activeCountLabel }}</button>
    <select value="{{ sort }}">
      <option value="featured">Featured</option>
      <option value="low">Price: low to high</option>
      <option value="save">Biggest saving</option>
      <option value="brand">Brand A–Z</option>
    </select>
  </div>
  <aside style="background:transparent">
    <div>
      <div><span>Gender</span></div>
      <div><span>Brand</span></div>
      <div><span>Polarised only</span></div>
    </div>
    <div>
      <button onClick="{{ clearAll }}" style="text-transform:uppercase">Clear</button>
      <button onClick="{{ toggleFilters }}" style="text-transform:uppercase">Show {{ resultCount }}</button>
    </div>
  </aside>
  <div><div><span>{{ p.priceLabel }}</span></div></div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Shop extends DCLogic {
  renderVals() {
    const f = this.state;
    const products = C.map(p => { const save = p.rrp - p.price; return Object.assign({}, p, { saveRaw: save }); });
    let results = products;
    if (f.sort === 'low') results.sort((a, b) => a.price - b.price);
    if (f.sort === 'save') results.sort((a, b) => b.saveRaw - a.saveRaw);
    if (f.sort === 'brand') results.sort((a, b) => a.brand.localeCompare(b.brand));
    return { results, sort: f.sort, resultCount: results.length + (results.length === 1 ? ' frame' : ' frames') };
  }
}
</script>`;

const ALL = [ 375, 768, 1440 ];
const box = ( x, y, w, h ) => Object.fromEntries( ALL.map( ( width ) => [ width, { x, y, w, h } ] ) );
const el = ( tpl, parent, tag, words = '', extra = {} ) => ( {
	key: `Root/${ tpl }#0`, parentKey: null == parent ? null : `Root/${ parent }#0`, tag, template: 'Root', tpl, words, allText: extra.allText ?? words, srcOwnText: extra.own ?? words,
	snippet: extra.snippet ?? `<${ tag }>`, attrs: { style: extra.style ?? '' }, visible: extra.visible ?? { 375: true, 768: true, 1440: true },
	position: extra.position ?? { 375: 'static', 768: 'static', 1440: 'static' }, box: extra.box ?? box( 0, 0, 10, 10 ),
} );
const railShown = { 375: false, 768: false, 1440: true };
const INVENTORY = () => ( { elements: [
	el( 0, null, 'div' ), el( 1, 0, 'div' ),
	el( 2, 1, 'span', '16 frames', { own: '{{ resultCount }}', box: box( 20, 200, 60, 20 ) } ),
	el( 3, 1, 'button', 'Filter', { own: 'Filter {{ activeCountLabel }}', box: box( 100, 195, 80, 44 ), visible: { 375: true, 768: true, 1440: false } } ),
	el( 4, 1, 'select', '', { snippet: '<sc-raw-select value="{{ sort }}" style="font-size:13.5px">', style: 'font-size: 13.5px;', box: box( 200, 195, 120, 44 ) } ),
	el( 5, 4, 'option', 'Featured', { snippet: '<option value="featured">' } ), el( 6, 4, 'option', 'Price: low to high', { snippet: '<option value="low">' } ),
	el( 7, 4, 'option', 'Biggest saving', { snippet: '<option value="save">' } ), el( 8, 4, 'option', 'Brand A–Z', { snippet: '<option value="brand">' } ),
	el( 9, 0, 'aside', '', { style: 'background: transparent;', visible: railShown, box: { 1440: { x: 52, y: 280, w: 270, h: 900 } } } ),
	el( 10, 9, 'div', '', { visible: railShown } ),
	el( 11, 10, 'div', '', { visible: railShown, allText: 'Gender' } ), el( 12, 11, 'span', 'Gender', { visible: railShown } ),
	el( 13, 10, 'div', '', { visible: railShown, allText: 'Brand' } ), el( 14, 13, 'span', 'Brand', { visible: railShown } ),
	el( 15, 10, 'div', '', { visible: railShown, allText: 'Polarised only' } ), el( 16, 15, 'span', 'Polarised only', { visible: railShown } ),
	el( 20, 0, 'div', '', { box: { 1440: { x: 362, y: 280, w: 1026, h: 900 } } } ), el( 22, 20, 'div' ), el( 23, 22, 'span', '£139 £12.50' ),
] } );
const PROPOSAL = () => ( {
	commerceRegion: { key: 'Root/20#0' },
	filterRail: { key: 'Root/9#0', toggle: 'Root/3#0', groups: [ { kind: 'facet', key: 'Root/11#0' }, { kind: 'brand', key: 'Root/13#0' } ] },
	templatePieces: { placed: [ { id: 'results-count', block: 'woocommerce/product-results-count', run: [ 'Root/2#0' ] } ] },
} );
const RAIL_NODE = ( value ) => ( { name: 'sgs/container', attributes: {}, ownAlternativeBelow: { setting: 'sgs_shop_filter_drawer_breakpoint', scope: 'theme-mod', ...( null == value ? {} : { value } ) }, innerBlocks: [] } );
const ARTEFACTS = ( over = {} ) => ( {
	key: 'shop', entry: {}, inventory: INVENTORY(), proposal: PROPOSAL(), tree: [ { name: 'sgs/container', attributes: {}, innerBlocks: [ RAIL_NODE( 1060 ) ] } ], source: SOURCE,
	productFields: { name: [ 'name' ], price: [ 'price' ], rrp: [ 'rrp' ], brand: [ 'brand' ] },
	catalogue: { facets: [ { kind: 'boolean', label: 'Polarised', toggleLabel: 'Polarised only', slug: 'polarised', terms: [ { name: 'Yes' } ] } ] },
	...over,
} );
const values = ( d ) => Object.fromEntries( Object.entries( d.set ).map( ( [ k, v ] ) => [ k, v.value ] ) );

test( 'MUST FAIL: the shop draft decides the theme\'s shop options: the drawer width, count words, sort menu, prices, panel, drawer words and filter button', () => {
	const d = decideShopOptions( ARTEFACTS() );
	assert.deepEqual( values( d ), {
		sgs_shop_filter_drawer_breakpoint: 1060,
		sgs_shop_count_label: '%d frames',
		sgs_shop_count_label_single: '%d frame',
		sgs_shop_sort_menu: 'menu_order|Featured\nprice|Price: low to high\nsgs_biggest_saving|Biggest saving\nsgs_brand_az|Brand A–Z',
		sgs_shop_sort_biggest_saving_enabled: true,
		sgs_shop_sort_rrp_meta_key: '_sgs_rrp',
		sgs_shop_sort_brand_az_enabled: true,
		sgs_shop_hide_zero_decimals: true,
		sgs_shop_result_count_enabled: true,
		sgs_shop_result_count_label: 'Show %d frames',
		sgs_shop_clear_label: 'Clear',
		sgs_shop_drawer_caps: true,
		sgs_shop_filter_panel_style: 'plain',
		sgs_shop_filter_desktop_heading: false,
		sgs_shop_toggle_count: true,
		sgs_shop_toggle_place: 'toolbar',
		sgs_shop_sticky_trigger: false,
		sgs_shop_filter_boolean_position: 'bottom',
		sgs_shop_sort_arrow: 'browser',
		sgs_shop_sort_size: 13.5,
	} );
	// Every option of the data file is either decided or reported with its reason, once.
	const named = [ ...Object.keys( d.set ), ...d.unread.map( ( u ) => u.option ) ];
	assert.deepEqual( [ ...named ].sort(), SHOP_OPTIONS.map( ( o ) => o.option ).sort() );
	assert.ok( d.unread.every( ( u ) => u.why ) );
} );

test( 'MUST FAIL: a painted chip outside the panel is the filled pill, a plain one is not, and a drop-down drawn by the draft takes no browser arrow', () => {
	const catalogue = { facets: [ { terms: [ { name: 'Men' } ] } ] };
	const chip = ( style, inRail = false ) => ( { key: 'Root/1#0', tag: 'button', words: 'Men', attrs: { style }, visible: { 1440: true }, inRail } );
	const look = ( added ) => READERS.activeLook( { rail: {}, catalogue, added } );
	assert.equal( look( [ chip( 'background: rgb(20, 20, 20); color: rgb(250, 248, 245);' ) ] ).value, 'pills' );
	assert.equal( look( [ chip( 'background: #fff;' ) ] ).value, undefined );
	assert.equal( look( [ chip( 'background: rgb(20, 20, 20);', true ) ] ).value, undefined, 'a chip inside the panel says nothing' );
	// A white button of the panel's own template listed outside it is one of the panel's choices and does not undo the reading.
	const choice = ( key, inRail ) => ( { ...chip( 'background: rgb(255, 255, 255);', inRail ), key } );
	assert.equal( look( [ { ...chip( 'background: rgb(20, 20, 20);' ), key: 'Root/1#0' }, choice( 'Root/2#1', true ), choice( 'Root/2#5', false ) ] ).value, 'pills' );
	for ( const css of [ 'select{appearance:none}', '.a, select { -webkit-appearance: none; }' ] ) {
		assert.equal( values( decideShopOptions( ARTEFACTS( { source: `${ SOURCE }<style>${ css }</style>` } ) ) ).sgs_shop_sort_arrow, undefined, css );
	}
	const drawn = INVENTORY();
	drawn.elements.find( ( e ) => 4 === e.tpl ).attrs = { style: 'appearance: none; font-size: 13.5px;' };
	assert.equal( values( decideShopOptions( ARTEFACTS( { inventory: drawn } ) ) ).sgs_shop_sort_arrow, undefined );
	// What the readers answer, the writer places on the block settings.json names.
	const placed = placeShopSettings( [ node( 'woocommerce/catalog-sorting' ), node( 'woocommerce/product-filter-removable-chips' ) ], { sgs_shop_sort_arrow: { value: 'browser', evidence: 't' }, sgs_shop_active_look: { value: 'pills', evidence: 't' } } );
	assert.deepEqual( placed.tree.map( ( n ) => Object.values( n.attributes ) ), [ [ 'browser' ], [ 'pills' ] ] );
} );

test( 'negative controls: a draft that draws otherwise decides otherwise, and one that draws nothing decides nothing', () => {
	const inv = INVENTORY();
	const set = ( tpl, patch ) => Object.assign( inv.elements.find( ( e ) => e.tpl === tpl ), patch );
	set( 9, { attrs: { style: 'background: rgb(243, 240, 235); border: 1px solid rgb(0, 0, 0);' } } );
	set( 3, { srcOwnText: 'Filter', box: box( 20, 260, 335, 44 ), position: { 375: 'fixed', 768: 'fixed', 1440: 'static' } } );
	set( 23, { words: '£139.00 £12.50' } );
	set( 12, { visible: { 375: false, 768: false, 1440: false } } );
	const tag = el( 17, 9, 'p', 'Refine', { visible: railShown } );
	inv.elements.splice( inv.elements.indexOf( inv.elements.find( ( e ) => 10 === e.tpl ) ), 0, tag );
	const d = values( decideShopOptions( ARTEFACTS( { inventory: inv } ) ) );
	assert.equal( d.sgs_shop_filter_panel_style, 'panel' );
	// A border alone (no fill) is a panel too.
	const bordered = INVENTORY();
	Object.assign( bordered.elements.find( ( e ) => 9 === e.tpl ), { attrs: { style: 'background: transparent; border: 1px solid rgb(0, 0, 0);' } } );
	assert.equal( values( decideShopOptions( ARTEFACTS( { inventory: bordered } ) ) ).sgs_shop_filter_panel_style, 'panel' );
	assert.equal( d.sgs_shop_toggle_count, false );
	assert.equal( d.sgs_shop_toggle_place, 'row' );
	assert.equal( d.sgs_shop_sticky_trigger, true );
	assert.equal( d.sgs_shop_hide_zero_decimals, false );
	assert.equal( d.sgs_shop_filter_desktop_heading, true );
	// A sort option the theme does not offer leaves the menu, and a saving the logic does not show as rrp minus price is no saving.
	const plain = SOURCE.replace( 'const save = p.rrp - p.price;', 'const save = p.price;' );
	const noSave = decideShopOptions( ARTEFACTS( { source: plain } ) );
	assert.equal( noSave.set.sgs_shop_sort_menu, undefined );
	assert.match( noSave.unread.find( ( u ) => 'sgs_shop_sort_menu' === u.option ).why, /"Biggest saving" order in a way neither WooCommerce nor the theme offers/ );
	assert.equal( noSave.set.sgs_shop_sort_biggest_saving_enabled, undefined );
	assert.equal( noSave.set.sgs_shop_sort_brand_az_enabled.value, true );
	// No rail, no count piece, no toggle, no source: nothing is decided from them.
	const bare = decideShopOptions( ARTEFACTS( { proposal: { commerceRegion: { key: 'Root/20#0' } }, tree: [], source: null } ) );
	assert.deepEqual( Object.keys( bare.set ), [ 'sgs_shop_hide_zero_decimals', 'sgs_shop_sort_size' ] );
} );

test( 'MUST FAIL: a node marked ownAlternativeBelow gives its value to the shop setting id it names; with no value it is reported, never guessed', () => {
	assert.deepEqual( ownAlternatives( [ RAIL_NODE( 1059.6 ) ] ).set, { sgs_shop_filter_drawer_breakpoint: { value: 1060, evidence: 'sgs/container swaps for its own alternative below 1059.6px (ownAlternativeBelow.value, the draft\'s threshold read by Fill)' } } );
	const none = ownAlternatives( [ RAIL_NODE( null ) ] );
	assert.deepEqual( none.set, {} );
	assert.match( none.unread[ 0 ].why, /marked ownAlternativeBelow but Fill named no threshold/ );
	// A mark of another scope, or a setting that is no sgs_ option, gives nothing.
	assert.deepEqual( ownAlternatives( [ { ...RAIL_NODE( 900 ), ownAlternativeBelow: { setting: 'sgs_x', scope: 'attribute', value: 900 } } ] ), { set: {}, unread: [] } );
	assert.deepEqual( ownAlternatives( [ { ...RAIL_NODE( 900 ), ownAlternativeBelow: { setting: 'blogname', scope: 'theme-mod', value: 900 } } ] ), { set: {}, unread: [] } );
	const d = decideShopOptions( ARTEFACTS( { tree: [ RAIL_NODE( null ) ] } ) );
	assert.equal( d.unread.filter( ( u ) => 'sgs_shop_filter_drawer_breakpoint' === u.option ).length, 1 );
} );

test( 'MUST FAIL: the plan sets what the site leaves blank, keeps what matches and never overwrites what differs', () => {
	const decided = { set: { a: { value: 'x', evidence: 'e' }, b: { value: true, evidence: 'e' }, c: { value: 270, evidence: 'e' }, d: { value: 'y', evidence: 'e' } } };
	const plan = planShopOptions( decided, { mods: { a: null, b: '1', c: 300, d: '' } } );
	assert.deepEqual( plan.set, { a: 'x', d: 'y' } );
	assert.deepEqual( plan.exists, [ 'b' ] );
	assert.equal( plan.left.length, 1 );
	assert.match( plan.left[ 0 ], /^c is 300 on the site, the draft's 270/ );
	assert.doesNotMatch( shopOptionsApplyPhp( { a: 'x' } ), /set_theme_mod/, 'no shop theme mod is written: nothing reads one' );
	// The whole-pound prices setting is a site option on SGS > Shop settings, so the write and the read name option functions.
	assert.deepEqual( SITE_OPTIONS, [ 'sgs_shop_hide_zero_decimals', 'sgs_shop_separate_bag_lines' ] );
	assert.match( shopOptionsApplyPhp( { a: 'x' } ), /update_option\( \$m, \$v \? '1' : '' \)/ );
	assert.match( shopOptionsStatePhp( [ 'a' ] ), /get_option\( \$m, null \)/ );
	assert.doesNotMatch( shopOptionsStatePhp( [ 'a' ] ), /get_theme_mod/ );
} );

test( 'runShopOptions writes only the site option with --apply and reads it back; a dry run writes nothing, and no theme mod is written', () => {
	const tmp = fs.mkdtempSync( path.join( REPO, 'scripts', 'computed-route', 'tests', '.tmp-shop-options-' ) );
	try {
		const build = path.join( tmp, 'sites', 'demo', 'build' );
		fs.mkdirSync( path.join( build, 'skeleton' ), { recursive: true } );
		fs.mkdirSync( path.join( build, 'trees', 'template' ), { recursive: true } );
		fs.mkdirSync( path.join( tmp, 'sites', 'demo', 'handoff' ), { recursive: true } );
		fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( { shop: { target: { template: 'archive-product' }, draftDir: 'sites/demo/handoff', draftIndex: 'Shop.dc.html' } } ) );
		fs.writeFileSync( path.join( build, 'skeleton', 'shop.inventory.json' ), JSON.stringify( INVENTORY() ) );
		fs.writeFileSync( path.join( build, 'skeleton', 'shop.proposal.json' ), JSON.stringify( PROPOSAL() ) );
		fs.writeFileSync( path.join( build, 'trees', 'template', 'archive-product.json' ), JSON.stringify( [ RAIL_NODE( 1060 ), { name: 'woocommerce/product-filters', attributes: {}, innerBlocks: [] }, { name: 'woocommerce/product-results-count', attributes: { sgsShopCountLabel: '%d pairs' }, innerBlocks: [] } ] ) );
		fs.writeFileSync( path.join( tmp, 'sites', 'demo', 'handoff', 'Shop.dc.html' ), SOURCE );
		const mods = {};
		const writes = [];
		const runPhp = ( php ) => {
			const asked = /base64_decode\( '([^']+)' \)/.exec( php )?.[ 1 ];
			const v = JSON.parse( Buffer.from( asked, 'base64' ).toString() );
			assert.ok( ! php.includes( 'set_theme_mod' ), 'no shop theme mod is written' );
			if ( php.includes( 'update_option' ) ) {
				writes.push( v );
				Object.assign( mods, v );
				return JSON.stringify( { set: Object.keys( v ) } );
			}
			return JSON.stringify( { mods: Object.fromEntries( v.map( ( m ) => [ m, mods[ m ] ?? null ] ) ) } );
		};
		const log = [];
		assert.equal( runShopOptions( { repo: tmp, client: 'demo', runPhp, apply: false, log: ( l ) => log.push( l ), error: ( l ) => log.push( l ) } ), 0 );
		assert.equal( writes.length, 0 );
		assert.ok( ! log.some( ( l ) => /sgs_shop_filters_width|sgs_shop_layout_gap/.test( l ) ), 'the rail width and gap are Fill\'s: the step names neither' );
		assert.ok( log.some( ( l ) => /not written: sgs_shop_toggle_look: /.test( l ) ) );
		assert.equal( runShopOptions( { repo: tmp, client: 'demo', runPhp, apply: true, log: () => {}, error: ( l ) => log.push( l ) } ), 0 );
		assert.equal( writes.length, 1 );
		assert.deepEqual( Object.keys( writes[ 0 ] ), [ 'sgs_shop_hide_zero_decimals' ], 'the one write is the SGS > Shop settings site option' );
		// The options a block owns (settings.json) are no theme mod any more: they land on the template's blocks when the site build makes it.
		assert.equal( writes[ 0 ].sgs_shop_filter_drawer_breakpoint, undefined );
		assert.equal( mods.sgs_shop_count_label, undefined );
		assert.ok( log.some( ( l ) => /sgs_shop_sort_size is not written: the shop template tree has no woocommerce\/catalog-sorting/.test( l ) ), 'an option whose block the template lacks is reported' );
		assert.ok( log.some( ( l ) => /^  sgs_shop_filter_drawer_breakpoint -> woocommerce\/product-filters sgsShopDrawerBreakpoint = 1060: set on the block when the site build makes the archive-product template/.test( l ) ), 'the dry run says where the drawer width lands' );
		assert.ok( log.some( ( l ) => /^note: shop options: sgs_shop_count_label: woocommerce\/product-results-count holds sgsShopCountLabel "%d pairs" in the template, the draft's "%d frames"/.test( l ) ), 'a value the block holds that differs is noted' );
	} finally {
		fs.rmSync( tmp, { recursive: true, force: true } );
	}
} );

test( 'MUST FAIL: the sort options map the saving downwards and the brand as text to the theme\'s own orders', () => {
	const index = inventoryIndex( INVENTORY() );
	const got = sortOptionsOf( { index, select: index.byKey.get( 'Root/4#0' ), L: logicOf( SOURCE ), fields: { price: [ 'price' ], rrp: [ 'rrp' ], brand: [ 'brand' ] } } );
	assert.deepEqual( got.map( ( o ) => [ o.words, o.order ] ), [ [ 'Featured', 'menu_order' ], [ 'Price: low to high', 'price' ], [ 'Biggest saving', 'sgs_biggest_saving' ], [ 'Brand A–Z', 'sgs_brand_az' ] ] );
	// Negative controls: no brand field, no rrp field: neither order is the theme's.
	const bare = sortOptionsOf( { index, select: index.byKey.get( 'Root/4#0' ), L: logicOf( SOURCE ), fields: { price: [ 'price' ] } } );
	assert.deepEqual( bare.map( ( o ) => o.order ), [ 'menu_order', 'price', null, null ] );
} );

test( 'site-build.mjs runs the shop options step on its own flag, in a dry run and after a whole build', () => {
	const src = fs.readFileSync( path.join( REPO, 'scripts', 'computed-route', 'site-build.mjs' ), 'utf8' );
	assert.match( src, /args\.includes\( '--shop-options' \)[\s\S]*?runShopOptions\( \{ repo, client, runPhp: wpEvalRunner/ );
	assert.match( src, /runAccountRegistration\( \{ rows, repo, client, runPhp, apply: false \} \) \|\| runShopOptions\( \{ repo, client, runPhp, apply: false \} \)/ );
	assert.match( src, /0 !== runShopOptions\( \{ repo, client, runPhp, apply: true \} \)/ );
	assert.match( src, /provisionalIds, shopSwitchTerm: shopSwitchTerm\(\) \} \)/ );
} );

test( 'Eye Care\'s saved shop artefacts decide its sort menu, panel, heading and on-off row as its draft draws them, and no rail width or gap (Fill writes those)', () => {
	const a = readShopArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	const d = values( decideShopOptions( a ) );
	assert.equal( d.sgs_shop_sort_menu, 'menu_order|Featured\nprice|Price: low to high\nprice-desc|Price: high to low\nsgs_biggest_saving|Biggest saving\nsgs_brand_az|Brand A–Z' );
	assert.equal( d.sgs_shop_filter_panel_style, 'plain' );
	assert.equal( d.sgs_shop_filters_width, undefined );
	assert.equal( d.sgs_shop_layout_gap, undefined );
	assert.equal( d.sgs_shop_filter_desktop_heading, false );
	assert.equal( d.sgs_shop_filter_boolean_position, 'bottom' );
	assert.equal( d.sgs_shop_hide_zero_decimals, true );
} );

test( 'MUST FAIL: with no filter button named by the proposal, the button outside the rail running a handler the rail\'s own buttons run is it', () => {
	const inv = INVENTORY();
	Object.assign( inv.elements.find( ( e ) => 3 === e.tpl ), { snippet: '<button sc-camel-on-click="{{ toggleFilters }}" data-dc-tpl="3">' } );
	const proposal = { ...PROPOSAL(), filterRail: { ...PROPOSAL().filterRail, toggle: undefined } };
	const d = values( decideShopOptions( ARTEFACTS( { inventory: inv, proposal } ) ) );
	assert.deepEqual( [ d.sgs_shop_toggle_count, d.sgs_shop_toggle_place, d.sgs_shop_sticky_trigger ], [ true, 'toolbar', false ] );
	// Negative control: a button running a handler no rail button runs is no filter button.
	Object.assign( inv.elements.find( ( e ) => 3 === e.tpl ), { snippet: '<button sc-camel-on-click="{{ openCart }}" data-dc-tpl="3">' } );
	assert.equal( values( decideShopOptions( ARTEFACTS( { inventory: inv, proposal } ) ) ).sgs_shop_toggle_count, undefined );
} );

test( 'MUST FAIL: a stored false matches a draft false, and a stray % in the count words is written %% for the theme\'s sprintf', () => {
	const plan = planShopOptions( { set: { a: { value: false, evidence: 'e' }, b: { value: true, evidence: 'e' } } }, { mods: { a: false, b: '0' } } );
	assert.deepEqual( plan.exists, [ 'a' ] );
	assert.equal( plan.left.length, 1, 'a stored 0 against a draft true is left and noted' );
	const inv = INVENTORY();
	Object.assign( inv.elements.find( ( e ) => 2 === e.tpl ), { words: '16 frames, 100 % fresh'.replace( '100 ', '' ) } );
	const d = values( decideShopOptions( ARTEFACTS( { inventory: inv } ) ) );
	assert.equal( d.sgs_shop_count_label, '%d frames, %% fresh' );
} );


const node = ( name, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks } );
const SHOP_LAYOUT = () => [ node( 'sgs/container', { className: 'main' }, [ node( 'sgs/container', { className: 'sgs-shop-layout' }, [
	node( 'sgs/container', { className: 'sgs-shop-filters' }, [ node( 'woocommerce/product-filters', {}, [ node( 'woocommerce/product-filter-active' ) ] ) ] ),
	node( 'woocommerce/product-collection', {}, [ node( 'woocommerce/product-template' ) ] ),
] ) ] ) ];
const flat = ( list ) => list.flatMap( ( n ) => [ n, ...flat( n.innerBlocks || [] ) ] );
const findNode = ( list, name ) => flat( list ).find( ( n ) => name === n.name );

test( 'MUST FAIL: the on-off switch takes the width the draft draws it at, and keeps its own where the row holds no single wide box without words', () => {
	const widthWith = ( ...boxes ) => {
		const a = ARTEFACTS();
		a.inventory.elements.push( ...boxes );
		return findNode( planShopBlocks( a, SHOP_LAYOUT(), 'polarised' ).tree, 'sgs/filter-switch' ).attributes.trackWidth;
	};
	const track = el( 17, 15, 'span', '', { box: box( 280, 700, 42, 24 ) } );
	assert.equal( widthWith( track, el( 18, 17, 'span', '', { box: box( 283, 703, 18, 18 ) } ) ), '42px', 'the knob inside is as wide as tall' );
	assert.equal( widthWith( track, el( 19, 15, 'span', '', { box: box( 100, 700, 30, 12 ) } ) ), undefined, 'two such boxes name no switch' );
	assert.equal( widthWith( el( 17, 11, 'span', '', { box: box( 280, 300, 42, 24 ) } ) ), undefined, 'a box of another row is no switch' );
} );

test( 'MUST FAIL: the shop template takes the on-off filter as an sgs/filter-switch block at the row place, the draft Filter button as an sgs/button with its kit, and the layout container as Fill left it; no shop option is left for a theme mod', () => {
	const plan = planShopBlocks( ARTEFACTS(), SHOP_LAYOUT(), 'polarised' );
	const panel = findNode( plan.tree, 'woocommerce/product-filters' );
	assert.deepEqual( panel.innerBlocks.map( ( n ) => n.name ), [ 'woocommerce/product-filter-active', 'sgs/filter-switch' ], 'the draft on-off row follows its groups: the last block of the panel' );
	assert.deepEqual( panel.innerBlocks[ 1 ].attributes, { enabled: true, attribute: 'polarised', term: 'polarised', label: 'Polarised only' } );
	const wrapper = plan.tree[ 0 ].innerBlocks;
	assert.deepEqual( wrapper.map( ( n ) => n.name ), [ 'sgs/button', 'sgs/container' ], 'the Filter button sits ahead of the layout' );
	assert.deepEqual( wrapper[ 0 ].attributes, { label: 'Filter', className: 'sgs-shop-filters__toggle', sgsShopTogglePlace: 'toolbar', sgsShopHideStickyTrigger: true } );
	assert.deepEqual( wrapper[ 1 ].attributes, { className: 'sgs-shop-layout' }, 'the layout container keeps the tracks and gap Fill wrote on it: the step adds none' );
	assert.equal( findNode( plan.tree, 'sgs/container' ) && wrapper[ 1 ].innerBlocks[ 0 ].attributes.sgsShopPanelStyle, 'plain' );
	assert.deepEqual( plan.other, [], 'every decided option has a block, a site option or the switch place' );
	assert.ok( ! plan.placed.written.some( ( w ) => 'sgs_shop_filter_boolean_position' === w.option ) );
	assert.ok( plan.lines.some( ( l ) => l.startsWith( 'on-off filter -> sgs/filter-switch' ) ) && plan.lines.some( ( l ) => l.startsWith( 'filter button -> sgs/button' ) ) );
	// The line names where the button landed: a toolbar button has the sort menu only where the tree holds one.
	const landed = ( p ) => p.lines.find( ( l ) => l.startsWith( 'filter button' ) ).split( 'ahead of the ' )[ 1 ];
	assert.equal( landed( plan ), 'shop layout' );
	assert.equal( landed( planShopBlocks( ARTEFACTS(), [ { name: 'woocommerce/catalog-sorting', attributes: {}, innerBlocks: [] }, ...SHOP_LAYOUT() ], 'polarised' ) ), 'sort menu' );
} );

test( 'MUST FAIL: no switch is placed when the term is not on the site yet or the catalogue has no on-off facet; no filter button when the draft has none', () => {
	const none = planShopBlocks( ARTEFACTS(), SHOP_LAYOUT(), '' );
	assert.equal( findNode( none.tree, 'sgs/filter-switch' ), undefined );
	assert.ok( none.notes.some( ( n ) => n.includes( 'has no term on the site yet, so the switch is not placed' ) ) );
	assert.equal( findNode( planShopBlocks( ARTEFACTS( { catalogue: null } ), SHOP_LAYOUT(), 'polarised' ).tree, 'sgs/filter-switch' ), undefined );
	const proposal = { ...PROPOSAL(), filterRail: { ...PROPOSAL().filterRail, toggle: undefined } };
	const noButton = planShopBlocks( ARTEFACTS( { proposal, source: null } ), SHOP_LAYOUT(), 'polarised' );
	assert.equal( findNode( noButton.tree, 'sgs/button' ), undefined, 'a draft with no filter button gets none' );
	assert.equal( shopBlockTree( { repo: '.', client: 'x', tree: SHOP_LAYOUT(), artefacts: null } ).notes.length, 0 );
} );

// The Filter button's look (EC-081): the draft's button below the drawer width, as its computed style reads, picks the theme's outlined
// button where it is a thin line round its words on a light ground with no icon.
const LOOK = ( over = {} ) => ( {
	'font-size': '12.5px', 'background-color': 'rgb(255, 255, 255)',
	...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `border-${ s }-width`, '1px' ], [ `border-${ s }-style`, 'solid' ], [ `border-${ s }-color`, 'rgb(20, 20, 20)' ] ] ) ),
	...over,
} );
const withToggle = ( resolved, extra = [] ) => {
	const inv = INVENTORY();
	inv.elements.find( ( e ) => 3 === e.tpl ).resolved = { 375: resolved, 768: resolved, 1440: null };
	inv.elements.push( ...extra );
	return values( decideShopOptions( ARTEFACTS( { inventory: inv } ) ) ).sgs_shop_toggle_look;
};

test( 'MUST FAIL: a filter button drawn as a 1px line round its words on a white ground, with no icon, takes the outlined look', () => {
	assert.equal( withToggle( LOOK() ), 'outlined' );
	assert.equal( withToggle( LOOK( { 'background-color': 'rgba(0, 0, 0, 0)' } ) ), 'outlined', 'no ground is outlined too' );
} );

test( 'negative controls: a filled button, a button with an icon, a thick or partial border, and a button not measured keep the theme\'s default', () => {
	assert.equal( withToggle( LOOK( { 'background-color': 'rgb(20, 20, 20)' } ) ), undefined, 'a dark ground under the line is the filled button' );
	assert.equal( withToggle( LOOK(), [ el( 30, 3, 'svg' ) ] ), undefined, 'an icon inside is the filled button' );
	assert.equal( withToggle( LOOK( { 'border-top-width': '3px', 'border-right-width': '3px', 'border-bottom-width': '3px', 'border-left-width': '3px' } ) ), undefined );
	assert.equal( withToggle( LOOK( { 'border-left-width': '0px' } ) ), undefined, 'a line on some sides only is no outline' );
	assert.equal( withToggle( LOOK( { 'border-left-color': 'rgb(200, 0, 0)' } ) ), undefined );
	assert.equal( values( decideShopOptions( ARTEFACTS() ) ).sgs_shop_toggle_look, undefined );
} );

// The filter list's text size (EC-087): the rail's tickable rows (a catalogue term's or a brand's words outside any button) read the size
// the draft draws them at the widest width, every row agreeing; the chips (buttons) and the group labels are not rows.
const ROW = ( tpl, words, size, parent = 10 ) => ( { ...el( tpl, parent, 'span', words, { visible: railShown } ), resolved: { 375: null, 768: null, 1440: { 'font-size': size } } } );
const withRows = ( rows, extra = [] ) => {
	const inv = INVENTORY();
	inv.elements.push( ...rows, ...extra );
	return decideShopOptions( ARTEFACTS( { inventory: inv, catalogue: { facets: [ { slug: 'size', terms: [ { name: 'Medium' } ] } ], products: [ { brand: 'Gucci' }, { brand: 'Prada' } ] } } ) );
};

test( 'MUST FAIL: the rail\'s list rows set the filter list text size at the size the draft draws them', () => {
	const d = withRows( [ ROW( 30, 'Gucci', '14.5px' ), ROW( 31, 'Prada', '14.5px' ) ], [ el( 32, 10, 'button', '', { visible: railShown } ), ROW( 33, 'Medium', '13px', 32 ) ] );
	assert.equal( values( d ).sgs_shop_filter_list_size, 14.5, 'the chip inside a button is no row' );
	assert.match( d.set.sgs_shop_filter_list_size.evidence, /2 list rows read 14.5px/ );
} );

test( 'negative controls: rows of different sizes, no rows and no rail decide no list size', () => {
	assert.equal( values( withRows( [ ROW( 30, 'Gucci', '14.5px' ), ROW( 31, 'Prada', '16px' ) ] ) ).sgs_shop_filter_list_size, undefined );
	assert.equal( values( withRows( [ ROW( 30, 'Zzz', '14.5px' ) ] ) ).sgs_shop_filter_list_size, undefined );
	assert.equal( values( withRows( [ ROW( 30, 'Gucci', 'normal' ) ] ) ).sgs_shop_filter_list_size, undefined );
	const noRail = ARTEFACTS( { proposal: { ...PROPOSAL(), filterRail: null } } );
	assert.equal( values( decideShopOptions( noRail ) ).sgs_shop_filter_list_size, undefined );
} );

test( 'the group heading settings and the price label colour are read off the rail, and nothing where it has neither', () => {
	const RAIL = { key: 'Root/1#0' };
	const node = ( tpl, parent, tag, words, style = '', attrs = {}, snippet = `<${ tag }>`, resolved = {} ) => ( { key: `Root/${ tpl }#0`, parentKey: null == parent ? null : `Root/${ parent }#0`, tag, template: 'Root', tpl, words, attrs: { style, ...attrs }, snippet, resolved, visible: { 1440: true }, box: {} } );
	const head = ( n, gap ) => [
		node( n, 1, 'button', '', '', {}, '<button aria-expanded="{{ open }}">' ), node( n + 1, n, 'span', 'Cut' ), node( n + 2, n, 'span', '', `display: flex; gap: ${ gap };` ),
		node( n + 3, n + 2, 'span', '7', 'color: rgb(1, 2, 3);', {}, '<span>', { 1440: { 'font-size': '11px' } } ), node( n + 4, n + 2, 'svg', '' ),
	];
	const decide = ( elements ) => decideShopOptions( { inventory: { elements }, proposal: { filterRail: RAIL } }, SHOP_OPTIONS.filter( ( o ) => /^sgs_shop_(filter_group|price_label)/.test( o.option ) ) );
	const rail = [ node( 1, null, 'aside', '' ), ...head( 10, '7px' ), ...head( 20, '7px' ),
		node( 30, 1, 'div', '' ), node( 31, 30, 'input', '', '', { type: 'range' } ), node( 32, 30, 'div', '', 'color: #abcdef;' ), node( 33, 32, 'span', '£5' ), node( 34, 32, 'span', '£90' ) ];
	const got = Object.fromEntries( Object.entries( decide( rail ).set ).map( ( [ k, v ] ) => [ k, v.value ] ) );
	assert.deepEqual( got, { sgs_shop_price_label_colour: '#abcdef', sgs_shop_filter_group_gap: '7px', sgs_shop_filter_group_count_size: '11px', sgs_shop_filter_group_count_colour: 'rgb(1, 2, 3)' } );
	// Headings that disagree on the gap state no one gap; a rail with no heading and no range states nothing.
	assert.equal( decide( [ node( 1, null, 'aside', '' ), ...head( 10, '7px' ), ...head( 20, '9px' ) ] ).set.sgs_shop_filter_group_gap, undefined );
	assert.deepEqual( decide( [ node( 1, null, 'aside', '' ), node( 2, 1, 'span', 'Brand' ) ] ).set, {} );
} );


// A rail with a price group (heading with a worded amount and a drawn arrow, the range, the row of prices) and tickable rows.
const PRICE_RAIL = ( { words = 'up to £340', range = { y: 145.8, h: 16 }, rowStyle = { 'min-height': '38px', 'padding-top': '7px', 'padding-bottom': '7px' }, arrow = 7.6 } = {} ) => {
	const node = ( tpl, parent, tag, text = '', extra = {} ) => ( { key: `Root/${ tpl }#0`, parentKey: null == parent ? null : `Root/${ parent }#0`, tag, template: 'Root', tpl, words: text, attrs: extra.attrs ?? {}, snippet: extra.snippet ?? `<${ tag }>`, resolved: extra.resolved ?? {}, visible: { 1440: true }, box: extra.box ? { 1440: extra.box } : {} } );
	return [
		node( 1, null, 'aside' ), node( 2, 1, 'div' ),
		node( 3, 2, 'button', '', { snippet: '<button aria-expanded="{{ open }}">', box: { x: 0, y: 91.8, w: 270, h: 52 } } ), node( 4, 3, 'span', 'Price' ), node( 5, 3, 'span' ),
		node( 6, 5, 'span', words ), node( 7, 5, 'svg' ), node( 8, 7, 'path', '', { box: { x: 259, y: 110, w: arrow, h: 3.8 } } ),
		node( 9, 2, 'div' ), node( 10, 9, 'input', '', { attrs: { type: 'range' }, box: { x: 2, y: range.y, w: 266, h: range.h } } ), node( 11, 9, 'div', '', { box: { x: 0, y: 167.5, w: 270, h: 18 } } ),
		node( 20, 1, 'div' ), node( 21, 20, 'label', '', { resolved: { 1440: rowStyle } } ), node( 22, 21, 'input', '', { attrs: { type: 'checkbox' } } ),
		node( 23, 20, 'label', '', { resolved: { 1440: rowStyle } } ), node( 24, 23, 'input', '', { attrs: { type: 'checkbox' } } ),
	];
};
const priceRail = ( elements, source = '' ) => Object.fromEntries( Object.entries( decideShopOptions( { inventory: { elements }, proposal: { filterRail: { key: 'Root/1#0' } }, source: source || null },
	SHOP_OPTIONS.filter( ( o ) => /^sgs_shop_(price_(track|bar|heading)|filter_group_arrow|filter_list_row)/.test( o.option ) ) ).set ).map( ( [ k, v ] ) => [ k, v.value ] ) );

test( 'MUST FAIL: an arrow\'s width counts its stroke, scaled as its svg is; without a stroke or a view box it is the drawing alone', () => {
	const rail = ( svg ) => PRICE_RAIL( { arrow: 7.58 } ).map( ( e ) => ( 'svg' === e.tag ? { ...e, ...svg, attrs: { ...e.attrs, ...svg.attrs } } : e ) );
	const width = ( svg ) => priceRail( rail( svg ) ).sgs_shop_filter_group_arrow_size;
	const box = { 1440: { x: 257, y: 103, w: 13, h: 13 } };
	assert.equal( width( { box, attrs: { viewBox: '0 0 24 24' }, svg: '<svg stroke-width="2">' } ), '8.3px' );
	assert.equal( width( { box, attrs: { viewBox: '0 0 24 24' }, svg: '<svg stroke-width="6">' } ), '9.9px' );
	assert.equal( width( { box, attrs: { viewBox: '0 0 24 24' }, svg: '<svg>' } ), '7.6px' );
	assert.equal( width( { box, svg: '<svg stroke-width="2">' } ), '7.6px' );
} );

test( 'MUST FAIL: the price bar\'s thickness and spacing, the heading\'s price words, the arrow width and the tickable rows\' height are read off the rail', () => {
	assert.deepEqual( priceRail( PRICE_RAIL() ), {
		sgs_shop_price_track: '8px', sgs_shop_price_bar_above: '6px', sgs_shop_price_bar_below: '10px', sgs_shop_price_heading_value: 'up to %s',
		sgs_shop_filter_group_arrow_size: '7.6px', sgs_shop_filter_list_row: '7px', sgs_shop_filter_list_row_height: '38px',
	} );
	// Another draft: a taller input box, an exact amount and no stated row height.
	assert.deepEqual( priceRail( PRICE_RAIL( { words: '€90', range: { y: 149.8, h: 24 }, rowStyle: { 'min-height': '0px', 'padding-top': '4px', 'padding-bottom': '4px' }, arrow: 10 } ) ), {
		sgs_shop_price_track: '8px', sgs_shop_price_bar_above: '14px', sgs_shop_price_bar_below: '2px', sgs_shop_price_heading_value: '%s',
		sgs_shop_filter_group_arrow_size: '10px', sgs_shop_filter_list_row: '4px',
	} );
} );

test( 'negative controls: a range the draft styles itself decides no bar or heading words, and a heading with no amount no words', () => {
	const styled = priceRail( PRICE_RAIL(), '<x-dc><style>input::-webkit-slider-thumb{width:20px}</style></x-dc>' );
	assert.deepEqual( Object.keys( styled ).filter( ( k ) => /price_/.test( k ) ), [] );
	assert.equal( priceRail( PRICE_RAIL( { words: '12' } ) ).sgs_shop_price_heading_value, undefined );
} );

test( 'MUST FAIL: the swatch filter\'s chips take the draft\'s swatch row gap; a word-chip filter keeps the chip gap', () => {
	const chips = () => ( { name: 'woocommerce/product-filter-chips', attributes: { sgsChipGap: { desktop: '8px' } }, innerBlocks: [] } );
	const group = ( className ) => [ { name: 'sgs/heading', attributes: { className }, innerBlocks: [] }, { name: 'woocommerce/product-filter-attribute', attributes: {}, innerBlocks: [ chips() ] } ];
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ ...group( 'sgs-shop-filters__group-heading sgs-filter-swatches' ), ...group( 'sgs-shop-filters__group-heading' ) ] } ];
	assert.equal( placeSwatchGap( tree, '12px' ), 1 );
	assert.deepEqual( tree[ 0 ].innerBlocks.filter( ( n ) => n.innerBlocks.length ).map( ( n ) => n.innerBlocks[ 0 ].attributes.sgsChipGap.desktop ), [ '12px', '8px' ] );
} );

test( 'MUST FAIL: the plan writes the rail\'s own swatch row gap onto the swatch filter, and writes nothing for a rail with no swatch', () => {
	const SWATCHES = SOURCE.replace( '</aside>', '<div style="display:flex;flex-wrap:wrap;gap:12px"><sc-for list="{{ items }}" as="i"><button title="{{ i.name }}" style="width:30px;background: {{ i.hex }}"></button></sc-for></div></aside>' );
	const tree = () => [ { name: 'sgs/heading', attributes: { className: 'sgs-filter-swatches' }, innerBlocks: [] }, { name: 'woocommerce/product-filter-attribute', attributes: {}, innerBlocks: [ { name: 'woocommerce/product-filter-chips', attributes: {}, innerBlocks: [] } ] } ];
	const gapOf = ( over ) => findNode( planShopBlocks( ARTEFACTS( over ), tree() ).tree, 'woocommerce/product-filter-chips' ).attributes.sgsChipGap;
	assert.deepEqual( gapOf( { source: SWATCHES } ), { desktop: '12px' } );
	assert.equal( gapOf( {} ), undefined );
} );

// A group heading with a count and a drawn arrow: the arrow's box at x 100, its drawing inset in it.
const HEAD_RAIL = ( { gap = '10px', box = { x: 100, y: 0, w: 12, h: 12 }, path = { x: 102.7, y: 3, w: 6.6, h: 3 }, svg = {} } = {} ) => {
	const node = ( tpl, parent, tag, words = '', extra = {} ) => ( { key: `Root/${ tpl }#0`, parentKey: null == parent ? null : `Root/${ parent }#0`, tag, template: 'Root', tpl, words, attrs: {}, snippet: `<${ tag }>`, resolved: {}, ...extra } );
	return [
		node( 1, null, 'aside' ), node( 3, 1, 'button', '', { snippet: '<button aria-expanded="{{ open }}">' } ),
		node( 5, 3, 'span', '', { attrs: { style: `display: flex; gap: ${ gap };` } } ), node( 6, 5, 'span', '7' ),
		node( 7, 5, 'svg', '', { box: box ? { 1440: box } : {}, ...svg } ), node( 8, 7, 'path', '', { box: path ? { 1440: path } : {} } ),
	];
};
const headGap = ( elements ) => decideShopOptions( { inventory: { elements }, proposal: { filterRail: { key: 'Root/1#0' } } }, SHOP_OPTIONS.filter( ( o ) => 'sgs_shop_filter_group_gap' === o.option ) ).set.sgs_shop_filter_group_gap?.value;

test( 'MUST FAIL: the gap beside a drawn arrow is measured to the drawing on both sides', () => {
	// 10 stated + 2.7 inset + 6.6 x (1 - 0.7071) / 2 = 13.67.
	assert.equal( headGap( HEAD_RAIL() ), '13.7px' );
	// A drawing that fills its box adds only the theme arrow's own reach: 10 + 0 + 12 x 0.1464.
	assert.equal( headGap( HEAD_RAIL( { path: { x: 100, y: 3, w: 12, h: 6 } } ) ), '11.8px' );
	// A stroke widens the drawing: its half comes off the inset (stroke 2 in a 24 view box of 12px is 0.707 across).
	assert.equal( headGap( HEAD_RAIL( { svg: { attrs: { viewBox: '0 0 24 24' }, svg: '<svg stroke-width="2">' } } ) ), '13.4px' );
} );

test( 'negative control: an arrow whose drawing is not measured leaves the stated gap', () => {
	assert.equal( headGap( HEAD_RAIL( { path: null } ) ), '10px' );
	assert.equal( headGap( HEAD_RAIL( { box: null } ) ), '10px' );
	assert.equal( headGap( HEAD_RAIL( { gap: '0.5em' } ) ), '0.5em' );
} );
