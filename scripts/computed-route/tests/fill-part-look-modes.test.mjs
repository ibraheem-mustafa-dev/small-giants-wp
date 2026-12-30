// The part-look mode rules in Fill's output (RF7, lib/fill-part-look-modes.mjs): Fill runs part-look's offline draft read for the
// part-look surfaces of its page template and writes their mode values (a card's wishlist heart, brand overlay, saving badge, the buy
// box's button words) onto every node of the block; the related products' loop cards on a product page take the card's rules read
// on that page. Tests marked MUST FAIL fail without the code they name. A stand-in for part-look's read; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxShaped, fillReadsSetting, modeWrites, partLookModeWrites, partLookSurfacesFor, readLocators, settingDeclared, settingShape, siteOptionsOf, stopOnUnread } from '../lib/fill-part-look-modes.mjs';
import { openDb } from '../lib/db.mjs';
import { cleanTree } from '../lib/fill-skeleton.mjs';
import { contentAlignWrite, PRICE_ALIGN } from '../lib/fill-builtin-button.mjs';

const LOCATORS = readLocators();
const reads = ( justify ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, [ { styles: { 'justify-content': justify } } ] ] ) );
const rec = ( index, name, node = {} ) => ( { index, name, node } );
const PRODUCT = () => [ rec( 0, 'sgs/buybox' ), rec( 1, 'sgs/product-card', { itemTemplate: true } ) ];
const SHOP = () => [ rec( 0, 'sgs/container' ), rec( 1, 'sgs/product-card', { itemTemplate: true } ), rec( 2, 'sgs/product-card', { itemTemplate: true } ) ];
const flatOf = ( nodes, attrs = {} ) => nodes.map( ( n ) => ( { name: n.name, attributes: { ...( attrs[ n.index ] || {} ) } } ) );
const refOf = ( flat ) => ( n ) => `cr-ref-${ flat.indexOf( n ) }`;
const mode = ( attr, value, extra = {} ) => ( { attr, value, part: null, property: '(content)', mode: true, evidence: `the draft draws ${ attr }`, draft: { 1440: value }, ...extra } );
const RESULTS = () => ( {
	product: { block: 'sgs/buybox', build: { writes: [ mode( 'addToCartLabel', 'Add to basket' ), { attr: 'addToCartBackground', value: '#fff', property: 'background-color' }, mode( 'addToCartStyle', 'secondary', { preset: true } ) ], gaps: [ { block: 'sgs/buybox', setting: 'showStockStatus', what: 'the stock line holds a number', evidence: '3 left' }, { setting: 'priceColour', what: 'a look gap' } ] } },
	shop: { block: 'sgs/product-card', build: { writes: [ mode( 'showWishlist', true ), mode( 'showBrandOverlay', false ), mode( 'showSavingBadge', true ) ], gaps: [] } },
	'product-related': { block: 'sgs/product-card', build: { writes: [ mode( 'showWishlist', true ), mode( 'showBrandOverlay', false ), mode( 'showSavingBadge', true ) ], gaps: [] } },
} );
const wanted = ( nodes, template ) => partLookSurfacesFor( { locators: LOCATORS, template, nodes } );

test( 'MUST FAIL: the part-look surfaces a Fill surface reads: its own template\'s, and the card rules for a loop card drawn on another', () => {
	assert.deepEqual( wanted( PRODUCT(), 'single-product' ), [ { surface: 'product', block: 'sgs/buybox', cross: false }, { surface: 'product-related', block: 'sgs/product-card', cross: true } ] );
	assert.deepEqual( wanted( SHOP(), 'archive-product' ), [ { surface: 'shop', block: 'sgs/product-card', cross: false } ] );
	// Negative controls: one card (no loop) on a product page, a page with no shop block, the header's drawer (no page template) and the
	// signed-in account views are not read here.
	assert.deepEqual( wanted( [ rec( 0, 'sgs/buybox' ), rec( 1, 'sgs/product-card' ) ], 'single-product' ).map( ( w ) => w.surface ), [ 'product' ] );
	assert.deepEqual( wanted( [ rec( 0, 'sgs/container' ) ], 'archive-product' ), [] );
	assert.deepEqual( wanted( [ rec( 0, 'sgs/cart' ), rec( 1, 'sgs/account' ) ], null ), [] );
	assert.deepEqual( wanted( [ rec( 0, 'sgs/account' ) ], 'page' ), [] );
	assert.deepEqual( wanted( [ rec( 0, 'sgs/cart', { itemTemplate: true } ), rec( 1, 'sgs/account', { itemTemplate: true } ) ], 'single-product' ), [], 'not even as a loop card' );
} );

test( 'MUST FAIL: the rules\' values and a built-in button\'s preset are written on every node of the block; looks Fill reads itself and other blocks\' gaps are not', () => {
	const nodes = [ ...PRODUCT(), rec( 2, 'sgs/product-card' ) ];
	const flat = flatOf( nodes );
	const out = modeWrites( { results: RESULTS(), wanted: wanted( nodes, 'single-product' ), nodes, flat, refOf: refOf( flat ), attrExists: () => true } );
	assert.deepEqual( out.writes.map( ( w ) => `${ w.node } ${ w.attr }=${ JSON.stringify( w.after ) } ${ w.how }` ), [
		'cr-ref-0 addToCartLabel="Add to basket" part-look-mode', 'cr-ref-0 addToCartStyle="secondary" part-look-mode',
		'cr-ref-1 showWishlist=true part-look-mode', 'cr-ref-1 showBrandOverlay=false part-look-mode', 'cr-ref-1 showSavingBadge=true part-look-mode',
	], 'the single card (cr-ref-2) is no loop card, so the shop rules read on this page are not its' );
	assert.equal( flat[ 1 ].attributes.showSavingBadge, true );
	assert.deepEqual( out.unmapped.map( ( u ) => `${ u.node } ${ u.property }` ), [ 'cr-ref-0 (mode) showStockStatus' ], 'only a mode rule\'s gap is a row' );
} );

test( 'MUST FAIL: a missing setting and a value held differently are rows; an equal value is not written again', () => {
	const nodes = SHOP();
	const flat = flatOf( nodes, { 1: { showWishlist: false }, 2: { showWishlist: true } } );
	const out = modeWrites( { results: RESULTS(), wanted: wanted( nodes, 'archive-product' ), nodes, flat, refOf: refOf( flat ), attrExists: ( b, a ) => 'showSavingBadge' !== a } );
	assert.equal( flat[ 1 ].attributes.showWishlist, false, 'a value another writer put on the node stays' );
	assert.deepEqual( out.unmapped.map( ( u ) => `${ u.node } ${ u.reason.split( ':' )[ 0 ] }` ), [ 'cr-ref-1 conflict', 'cr-ref-1 part-look shop', 'cr-ref-2 part-look shop' ] );
	assert.match( out.unmapped[ 1 ].reason, /has no showSavingBadge setting/ );
	assert.deepEqual( out.writes.map( ( w ) => `${ w.node } ${ w.attr }` ), [ 'cr-ref-1 showBrandOverlay', 'cr-ref-2 showBrandOverlay' ] );
} );

// A page (no WooCommerce template) whose row of product tiles the skeleton placed tile by tile (rules.productTile: `loopItem`).
const TILES = () => [ rec( 0, 'sgs/container' ), rec( 1, 'sgs/product-card', { loopItem: true } ), rec( 2, 'sgs/product-card', { loopItem: true } ), rec( 3, 'sgs/product-card' ) ];

test( 'MUST FAIL: a page\'s product tiles take the card rules read on that page, so a tile shows no pickers the draft does not draw', async () => {
	assert.deepEqual( wanted( TILES(), null ), [ { surface: 'shop', block: 'sgs/product-card', cross: true } ], 'a page with no template' );
	assert.deepEqual( wanted( TILES(), 'page' ), [ { surface: 'shop', block: 'sgs/product-card', cross: true } ] );
	const nodes = TILES();
	const flat = flatOf( nodes );
	const results = { shop: { block: 'sgs/product-card', build: { writes: [ mode( 'showPickers', false ), mode( 'showLadder', false ), mode( 'cardContentSource', 'product' ) ], gaps: [] } } };
	const out = modeWrites( { results, wanted: wanted( nodes, null ), nodes, flat, refOf: refOf( flat ), attrExists: () => true } );
	assert.deepEqual( out.writes.map( ( w ) => `${ w.node } ${ w.attr }=${ JSON.stringify( w.after ) }` ), [
		'cr-ref-1 showPickers=false', 'cr-ref-1 showLadder=false', 'cr-ref-1 cardContentSource="product"',
		'cr-ref-2 showPickers=false', 'cr-ref-2 showLadder=false', 'cr-ref-2 cardContentSource="product"',
	], 'the lone card (cr-ref-3) is no tile of the loop' );
	// Fill reads the card rules on the page's own draft entry.
	let asked = null;
	const entry = { draftDir: 'sites/x/handoff', draftIndex: 'Gifts.dc.html', target: { postId: 9 } };
	const run = async ( args ) => {
		asked = args;
		return { report: { surfaces: results, refusals: [], unread: [], failures: [], notes: [] } };
	};
	const f2 = flatOf( nodes );
	const got = await partLookModeWrites( { client: 'x', repo: 'R', entry, nodes, flat: f2, refOf: refOf( f2 ), attrExists: () => true, out: 'O', run } );
	assert.deepEqual( [ asked.surfaces, asked.entries ], [ [ 'shop' ], { shop: entry } ] );
	assert.equal( got.writes.length, 6 );
	// Negative controls: a page whose cards are all lone cards reads nothing, and the marker never reaches the built tree.
	assert.deepEqual( wanted( [ rec( 0, 'sgs/product-card' ), rec( 1, 'sgs/product-card' ) ], null ), [] );
	assert.equal( 'loopItem' in cleanTree( [ { name: 'sgs/product-card', attributes: {}, loopItem: true, innerBlocks: [] } ] )[ 0 ], false );
} );

test( 'MUST FAIL: part-look reads the Fill surface\'s own draft entry, and a refused or failed read writes nothing', async () => {
	const nodes = PRODUCT();
	const entry = { draftDir: 'sites/x/handoff', draftIndex: 'Product.dc.html', target: { template: 'single-product' } };
	let asked = null;
	const fake = ( report ) => async ( args ) => {
		asked = args;
		return { report };
	};
	const run = async ( report, over = {} ) => {
		const flat = flatOf( nodes );
		return { flat, out: await partLookModeWrites( { client: 'x', repo: 'R', entry, nodes, flat, refOf: refOf( flat ), attrExists: () => true, out: 'O', run: fake( report ), ...over } ) };
	};
	const ok = await run( { surfaces: RESULTS(), refusals: [], unread: [], failures: [], notes: [ 'product: a note' ] } );
	assert.deepEqual( asked.surfaces, [ 'product', 'product-related' ] );
	assert.deepEqual( asked.entries, { product: entry }, 'the related cards are read on this page\'s own draft (entryOf product), not the shop page' );
	assert.deepEqual( [ asked.repo, asked.client, asked.out, asked.shots ], [ 'R', 'x', 'O', false ] );
	assert.equal( ok.out.writes.length, 5 );
	assert.ok( ok.out.notes.includes( 'part-look product: a note' ) );
	const refused = await run( { surfaces: RESULTS(), refusals: [ 'product-related: the draft\'s wrapper was not located at any width' ], unread: [], failures: [], notes: [] } );
	assert.deepEqual( refused.out.writes.map( ( w ) => w.attr ), [ 'addToCartLabel', 'addToCartStyle' ], 'the refused surface\'s rules are not written' );
	assert.match( refused.out.notes[ 0 ], /^part-look refused product-related: / );
	assert.deepEqual( refused.out.unread, [], 'a part the draft does not draw is no failed read' );
	const failed = await run( { surfaces: RESULTS(), refusals: [ 'product-related: any words' ], unread: [ { surface: 'product-related', why: 'any words' } ], failures: [], notes: [] } );
	assert.deepEqual( failed.out.unread, [ { surface: 'product-related', why: 'any words' } ] );
	const marks = [];
	const mark = ( why ) => marks.push( why );
	stopOnUnread( { surface: 'template-single-product', unread: refused.out.unread, mark } );
	assert.throws( () => stopOnUnread( { surface: 'template-single-product', unread: failed.out.unread, mark } ), /^Error: template-single-product: part-look product-related: any words$/ );
	assert.deepEqual( marks, [ 'template-single-product: part-look product-related: any words' ], 'the run is marked once, with the reason' );
	const thrown = await run( null, { run: async () => {
		throw new Error( 'no browser' );
	} } );
	assert.deepEqual( thrown.out.writes, [] );
	assert.match( thrown.out.notes[ 0 ], /the draft read failed, so no mode setting is written: no browser/ );
	assert.throws( () => stopOnUnread( { surface: 'product', unread: thrown.out.unread, mark } ), /no browser/, 'a reading that throws ends Fill' );
	asked = null;
	assert.deepEqual( ( await run( { surfaces: RESULTS() }, { entry: { ...entry, noDraft: 'woo page' } } ) ).out.writes, [] );
	assert.equal( asked, null, 'a surface with no draft page is not read' );
} );

test( 'MUST FAIL: a setting a mode rule writes holds the rule\'s value, never the plain style read for the same setting', () => {
	const nodes = [ { index: 0, name: 'sgs/account', node: {} } ];
	const flat = flatOf( nodes );
	const look = ( attr, value ) => ( { attr, value, part: 'title', property: 'margin', draft: { 1440: 0 } } );
	const results = { in: { block: 'sgs/account', build: { writes: [ look( 'titleMargin', '0px' ), look( 'otherMargin', '0px' ), mode( 'titleMargin', '14px' ) ], gaps: [] } } };
	const out = modeWrites( { results, wanted: [ { surface: 'in', block: 'sgs/account', cross: false } ], nodes, flat, refOf: refOf( flat ), attrExists: () => true, pairedByFill: () => false } );
	assert.deepEqual( flat[ 0 ].attributes, { titleMargin: '14px', otherMargin: '0px' } );
	assert.deepEqual( out.unmapped, [] );
	assert.deepEqual( out.kept.map( ( k ) => [ k.setting, k.value, k.reason ] ), [ [ 'titleMargin', '"0px"', 'rule' ] ] );
	assert.deepEqual( out.lost, [] );
} );

test( 'MUST FAIL: a write to one key of an object setting (the account’s tab words) is merged into that setting', () => {
	const nodes = [ { index: 0, name: 'sgs/account', node: {} } ];
	const flat = flatOf( nodes, { 0: { strings: { orders: 'Orders' } } } );
	const results = { 'my-account-in': { block: 'sgs/account', build: { writes: [ mode( 'strings.addresses', 'Addresses' ), mode( 'strings.orders', 'Orders' ), mode( 'strings.savedItems', 'Wishlist' ) ], gaps: [] } } };
	const wanted = [ { surface: 'my-account-in', block: 'sgs/account', cross: false } ];
	const out = modeWrites( { results, wanted, nodes, flat, refOf: refOf( flat ), attrExists: ( b, a ) => 'strings' === a } );
	assert.deepEqual( flat[ 0 ].attributes.strings, { orders: 'Orders', addresses: 'Addresses', savedItems: 'Wishlist' } );
	assert.deepEqual( out.writes.map( ( w ) => w.attr ), [ 'strings', 'strings' ], 'the equal key is not written again' );
	assert.deepEqual( out.unmapped, [] );
	// Negative controls: a key that differs is a conflict; a setting that is no object, and a block with no such setting, are rows.
	const held = flatOf( nodes, { 0: { strings: { orders: 'My orders' } } } );
	assert.match( modeWrites( { results, wanted, nodes, flat: held, refOf: refOf( held ), attrExists: () => true } ).unmapped[ 0 ].reason, /^conflict: strings.orders already holds "My orders"/ );
	const flatText = flatOf( nodes, { 0: { strings: 'x' } } );
	assert.match( modeWrites( { results, wanted, nodes, flat: flatText, refOf: refOf( flatText ), attrExists: () => true } ).unmapped[ 0 ].reason, /not an object to set addresses in/ );
	const none = flatOf( nodes );
	assert.match( modeWrites( { results, wanted, nodes, flat: none, refOf: refOf( none ), attrExists: () => false } ).unmapped[ 0 ].reason, /has no strings setting/ );
} );

test( 'MUST FAIL: a setting is checked in the framework database, so WooCommerce blocks’ extension settings are written', async () => {
	const db = openDb();
	const has = settingDeclared( db );
	assert.deepEqual( [ has( 'woocommerce/product-filter-chips', 'sgsChipCountPill' ), has( 'woocommerce/cart', 'sgsFieldLabelPosition' ), has( 'sgs/account', 'strings' ), has( 'woocommerce/product-filter-chips', 'noSuchSetting' ) ], [ true, true, true, false ] );
	const nodes = [ { index: 0, name: 'woocommerce/product-filter-chips', node: {} } ];
	const flat = flatOf( nodes );
	const report = { surfaces: { 'shop-chips': { block: 'woocommerce/product-filter-chips', build: { writes: [ mode( 'sgsChipCountPill', true ), mode( 'sgsChipSingle', true ), mode( 'noSuchSetting', 1 ) ], gaps: [] } } }, refusals: [], unread: [], failures: [], notes: [] };
	const out = await partLookModeWrites( { client: 'x', repo: 'R', entry: { target: { template: 'archive-product' } }, nodes, flat, refOf: refOf( flat ), db, out: 'O', run: async () => ( { report } ) } );
	assert.deepEqual( out.writes.map( ( w ) => w.attr ), [ 'sgsChipCountPill', 'sgsChipSingle' ] );
	assert.match( out.unmapped[ 0 ].reason, /has no noSuchSetting setting/ );
} );

// The shop's filter chips and sort select (WooCommerce's blocks, no calibration file): Fill's own pairing never reads them, so part-look's
// look values are theirs too, the shadow colour beside its shadow. A calibrated block keeps only its mode rules.
const look = ( attr, value, part, property, extra = {} ) => ( { attr, value, part, property, draft: { 1440: value, 768: value, 375: value }, defaultNotRead: true, ...extra } );
const CHIP_RESULTS = () => ( {
	'shop-chips': { block: 'woocommerce/product-filter-chips', build: {
		writes: [ look( 'sgsChipBorderWidth', '2px', 'chip', 'border-width' ), look( 'sgsChipCountBackground', 'mm-cocoa', 'chip-count', 'background-color' ), look( 'sgsChipSelectedShadow', '3px 3px 0 0', 'chip-selected', 'box-shadow' ), look( 'sgsChipSelectedShadowColour', 'mm-cocoa', 'chip-selected', 'box-shadow (companion of sgsChipSelectedShadow)', { companionOf: 'sgsChipSelectedShadow' } ), mode( 'sgsChipCountPill', true ) ],
		noSetting: [ { block: 'woocommerce/product-filter-chips', part: 'chip', selector: null, property: 'border-radius', draft: { 1440: { topLeft: 999 } }, state: 'rest' } ], gaps: [] } },
	shop: { block: 'sgs/product-card', build: { writes: [ mode( 'showWishlist', false ), look( 'ctaColourBackground', 'mm-yellow', 'cta', 'background-color' ) ], noSetting: [ { part: 'cta', property: 'padding', draft: { 1440: 1 } } ], gaps: [] } },
} );

test( 'MUST FAIL: a block Fill\'s own pairing never reads takes part-look\'s look values and companions; a calibrated block keeps only its rules', () => {
	const nodes = [ rec( 0, 'woocommerce/product-filter-chips' ), rec( 1, 'sgs/product-card', { itemTemplate: true } ) ];
	const flat = flatOf( nodes );
	const wantedHere = [ { surface: 'shop-chips', block: 'woocommerce/product-filter-chips', cross: false }, { surface: 'shop', block: 'sgs/product-card', cross: false } ];
	const pairedByFill = ( block ) => 'sgs/product-card' === block;
	const out = modeWrites( { results: CHIP_RESULTS(), wanted: wantedHere, nodes, flat, refOf: refOf( flat ), attrExists: () => true, pairedByFill } );
	assert.deepEqual( out.writes.map( ( w ) => `${ w.node } ${ w.attr }=${ JSON.stringify( w.after ) } ${ w.how }` ), [
		'cr-ref-0 sgsChipBorderWidth="2px" part-look-look', 'cr-ref-0 sgsChipCountBackground="mm-cocoa" part-look-look', 'cr-ref-0 sgsChipSelectedShadow="3px 3px 0 0" part-look-look', 'cr-ref-0 sgsChipSelectedShadowColour="mm-cocoa" part-look-look', 'cr-ref-0 sgsChipCountPill=true part-look-mode',
		'cr-ref-1 showWishlist=false part-look-mode',
	] );
	assert.deepEqual( [ out.writes[ 0 ].slot, out.writes[ 0 ].widths ], [ 'chip', [ 375, 768, 1440 ] ] );
	assert.equal( flat[ 1 ].attributes.ctaColourBackground, undefined, 'the card\'s look is its own pairing\'s' );
	assert.deepEqual( out.unmapped.map( ( u ) => `${ u.node } ${ u.slot } ${ u.property }` ), [ 'cr-ref-0 chip border-radius', 'cr-ref-1 cta padding' ], 'a look no setting holds is a Fill row on the first node of its block' );
	assert.ok( out.unmapped.every( ( u ) => /^part-look (shop-chips|shop): a look the draft element carries and no setting of its part holds$/.test( u.reason ) ) );
	// Negative control: with no pairedByFill (every block read by Fill's own pairing), only the rules are written.
	const plain = flatOf( nodes );
	const old = modeWrites( { results: CHIP_RESULTS(), wanted: wantedHere, nodes, flat: plain, refOf: refOf( plain ), attrExists: () => true } );
	assert.deepEqual( old.writes.map( ( w ) => w.attr ), [ 'sgsChipCountPill', 'showWishlist' ] );
	assert.equal( old.unmapped.length, 2, 'the gaps are the same whoever pairs the setting' );
} );

test( 'MUST FAIL: partLookModeWrites hands Fill\'s pairing test to the writer', async () => {
	const nodes = [ rec( 0, 'woocommerce/product-filter-chips' ) ];
	const flat = flatOf( nodes );
	const report = { surfaces: CHIP_RESULTS(), refusals: [], unread: [], failures: [], notes: [] };
	const out = await partLookModeWrites( { client: 'x', repo: 'R', entry: { target: { template: 'archive-product' } }, nodes, flat, refOf: refOf( flat ), attrExists: () => true, pairedByFill: () => false, out: 'O', run: async () => ( { report } ) } );
	assert.deepEqual( out.writes.map( ( w ) => w.attr ), [ 'sgsChipBorderWidth', 'sgsChipCountBackground', 'sgsChipSelectedShadow', 'sgsChipSelectedShadowColour', 'sgsChipCountPill' ] );
} );

// A card's button that hovers sideways is held by its motion hover, which the loop cards read on another page need too; the CSS writer takes
// the surface's own reads alone.
test( 'MUST FAIL: the hover move and paint timing of a loop-card read reach the motion writers, for the loop cards only; the CSS writer is handed none', async () => {
	const nodes = [ rec( 0, 'sgs/buybox' ), rec( 1, 'sgs/product-card' ), rec( 2, 'sgs/product-card', { loopItem: true } ) ];
	const flat = flatOf( nodes );
	const row = ( property, state ) => ( { block: 'sgs/product-card', part: 'cta', property, state } );
	const surfaces = { 'product-related': { block: 'sgs/product-card', build: { writes: [], gaps: [] }, paint: { cta: {} }, cssLooks: [ row( 'transform', 'hover' ), row( 'transition', 'rest' ), row( 'color', 'hover' ), row( 'transform', 'active' ) ] } };
	const report = { surfaces, refusals: [], unread: [], failures: [], notes: [] };
	const out = await partLookModeWrites( { client: 'x', repo: 'R', entry: { target: { template: 'single-product' } }, nodes, flat, refOf: refOf( flat ), attrExists: () => true, out: 'O', run: async () => ( { report } ) } );
	assert.deepEqual( out.moveLooks.map( ( l ) => [ l.property, l.state, l.only ] ), [ [ 'transform', 'hover', [ 2 ] ], [ 'transition', 'rest', [ 2 ] ] ] );
	assert.deepEqual( out.cssLooks, [] );
	assert.deepEqual( out.paints.map( ( p ) => [ p.block, p.only, p.movingOnly ] ), [ [ 'sgs/product-card', [ 2 ], true ] ] );
} );

// A calibrated block's part its default look leaves undrawn (a product card's brand overlay, saving badge and no-photo label) has no
// calibration entry, so Fill's own pairing cannot read it: part-look's look value for it is written, and a setting the calibration
// does hold stays Fill's own pairing's.
test( 'MUST FAIL: a setting a calibrated block\'s calibration holds no entry for takes part-look\'s look value, with its companion; a calibrated setting does not', () => {
	const nodes = [ rec( 0, 'sgs/product-card', { loopItem: true } ) ];
	const results = { shop: { block: 'sgs/product-card', build: { writes: [
		mode( 'showBrandOverlay', true ),
		look( 'brandFontFamily', 'heading', 'brand', 'font-family' ),
		look( 'brandFontSize', { desktop: 12.5 }, 'brand', 'font-size' ),
		look( 'brandFontSizeUnit', 'px', 'brand', 'font-size (companion of brandFontSize)', { companionOf: 'brandFontSize' } ),
		look( 'savingBadgeTextTransform', 'uppercase', 'savingBadge', 'text-transform' ),
		look( 'titleFontSize', { desktop: 16 }, 'title', 'font-size' ),
		look( 'titleFontSizeUnit', 'px', 'title', 'font-size (companion of titleFontSize)', { companionOf: 'titleFontSize' } ),
	], gaps: [] } } };
	const cal = { settings: { titleFontSize: { slot: '.title' } } };
	const flat = flatOf( nodes );
	const out = modeWrites( { results, wanted: [ { surface: 'shop', block: 'sgs/product-card', cross: false } ], nodes, flat, refOf: refOf( flat ), attrExists: () => true, pairedByFill: ( block, w ) => fillReadsSetting( cal, w ) } );
	assert.deepEqual( out.writes.map( ( w ) => `${ w.attr }=${ JSON.stringify( w.after ) } ${ w.how }` ), [
		'showBrandOverlay=true part-look-mode', 'brandFontFamily="heading" part-look-look', 'brandFontSize={"desktop":12.5} part-look-look', 'brandFontSizeUnit="px" part-look-look', 'savingBadgeTextTransform="uppercase" part-look-look',
	] );
	assert.equal( flat[ 0 ].attributes.titleFontSize, undefined, 'a calibrated setting stays Fill\'s own pairing\'s' );
	assert.equal( flat[ 0 ].attributes.titleFontSizeUnit, undefined, 'and so does its companion' );
	// fillReadsSetting: no calibration (Fill reads nothing), a setting with an entry, a companion of one, and one without.
	assert.deepEqual( [ fillReadsSetting( null, { attr: 'x' } ), fillReadsSetting( cal, { attr: 'titleFontSize' } ), fillReadsSetting( cal, { attr: 'titleFontSizeUnit', companionOf: 'titleFontSize' } ), fillReadsSetting( cal, { attr: 'brandFontSize' } ), fillReadsSetting( cal, { attr: 'brandFontSizeUnit', companionOf: 'brandFontSize' } ) ], [ false, true, true, false, false ] );
} );

test( 'MUST FAIL: a mode rule that names a site option sets the option, never a setting of the block, and a block that is not on the page sets nothing', () => {
	const nodes = [ rec( 0, 'sgs/account' ) ];
	const flat = flatOf( nodes );
	const prefix = mode( 'ordersNumberPrefix', 'EC-', { siteOption: { option: 'sgs_order_numbering', key: 'prefix' } } );
	const results = { 'my-account-in': { block: 'sgs/account', build: { writes: [ prefix, mode( 'hideUnofferedTabs', true ) ], gaps: [] } } };
	const w = [ { surface: 'my-account-in', block: 'sgs/account', cross: false } ];
	// attrExists is false for every setting: the old path would have raised a "no such setting" row for the prefix.
	const out = modeWrites( { results, wanted: w, nodes, flat, refOf: refOf( flat ), attrExists: ( b, a ) => 'hideUnofferedTabs' === a } );
	assert.deepEqual( out.siteOptions, [ { option: 'sgs_order_numbering', key: 'prefix', value: 'EC-', record: 'part-look my-account-in: the draft draws ordersNumberPrefix' } ] );
	assert.deepEqual( out.writes.map( ( x ) => x.attr ), [ 'hideUnofferedTabs' ], 'the block keeps no ordersNumberPrefix' );
	assert.equal( out.unmapped.some( ( r ) => /ordersNumberPrefix/.test( r.reason ) ), false, 'and no "block has no such setting" row is raised for it' );
	assert.equal( flat[ 0 ].attributes.ordersNumberPrefix, undefined );
	// Negative controls: no account block on the page, or a rule with no site option.
	assert.deepEqual( modeWrites( { results, wanted: w, nodes: [], flat: [], refOf: refOf( [] ), attrExists: () => true } ).siteOptions, [] );
	const plain = modeWrites( { results: { 'my-account-in': { block: 'sgs/account', build: { writes: [ mode( 'ordersNumberPrefix', 'EC-' ) ], gaps: [] } } }, wanted: w, nodes, flat: flatOf( nodes ), refOf: refOf( flat ), attrExists: () => true } );
	assert.deepEqual( plain.siteOptions, [] );
	assert.equal( plain.writes.length, 1, 'without a site option the rule still writes the setting' );
} );

test( 'MUST FAIL: the site options the mode writes become one record per option, with each rule\'s evidence', () => {
	assert.deepEqual( siteOptionsOf( [ { option: 'a', key: 'x', value: 1, record: 'r1' }, { option: 'a', key: 'y', value: 'b', record: 'r2' }, { option: 'c', key: 'z', value: true, record: 'r1' } ] ), [
		{ option: 'a', records: [ 'r1', 'r2' ], value: { x: 1, y: 'b' } },
		{ option: 'c', records: [ 'r1' ], value: { z: true } },
	] );
	assert.deepEqual( siteOptionsOf( [] ), [] );
	assert.deepEqual( siteOptionsOf( undefined ), [] );
} );

test( 'MUST FAIL: a box setting that holds one box for every device takes the box the devices share, and devices that differ are a row', () => {
	const box = ( left ) => ( { top: '0px', right: '0px', bottom: '0px', left } );
	const nodes = [ rec( 0, 'sgs/account' ) ];
	const flat = flatOf( nodes );
	const results = { account: { block: 'sgs/account', build: { writes: [ mode( 'menuSidebarBorderWidth', { desktop: box( '1px' ) } ), mode( 'menuTabRowBorderWidth', { tablet: box( '2px' ), mobile: box( '3px' ) } ), mode( 'navWidth', { desktop: '240px' } ) ], gaps: [] } } };
	const shapes = { menuSidebarBorderWidth: 'box_only', menuTabRowBorderWidth: 'box_only', navWidth: 'tier_object' };
	const out = modeWrites( { results, wanted: [ { surface: 'account', block: 'sgs/account', cross: false } ], nodes, flat, refOf: refOf( flat ), attrExists: () => true, attrShape: ( b, a ) => shapes[ a ] } );
	assert.deepEqual( flat[ 0 ].attributes, { menuSidebarBorderWidth: box( '1px' ), navWidth: { desktop: '240px' } } );
	assert.match( out.unmapped[ 0 ].reason, /menuTabRowBorderWidth holds one box for every device and the draft's differ/ );
	assert.deepEqual( out.lost, [] );
	// Negative controls: one box already flat, a tier setting's one device, and a value that is no object.
	assert.deepEqual( boxShaped( box( '1px' ), 'box_only' ), { value: box( '1px' ) } );
	assert.deepEqual( boxShaped( { tablet: box( '1px' ) }, 'tier_object' ), { value: { tablet: box( '1px' ) } } );
	assert.deepEqual( boxShaped( '4px', 'box_only' ), { value: '4px' } );
	assert.deepEqual( boxShaped( { desktop: box( '1px' ), mobile: box( '1px' ) }, 'box_only' ), { value: box( '1px' ) } );
	assert.equal( settingShape( openDb() )( 'sgs/tabs', 'tabPadding' ), 'box_only' );
	assert.equal( settingShape( openDb() )( 'sgs/text', 'noSuchSetting' ), null );
} );

test( 'MUST FAIL: the alignment of a button that lays its words out as text is written though Fill\'s own pairing reads the button', () => {
	const nodes = [ rec( 0, 'sgs/buybox' ) ];
	const flat = flatOf( nodes );
	const own = contentAlignWrite( { attr: 'addToCartContentAlign', part: 'add-to-cart', instances: reads( 'normal' ), own: PRICE_ALIGN } ).write;
	const results = { product: { block: 'sgs/buybox', build: { writes: [ own ], gaps: [] } } };
	const out = modeWrites( { results, wanted: [ { surface: 'product', block: 'sgs/buybox', cross: false } ], nodes, flat, refOf: refOf( flat ), attrExists: () => true, pairedByFill: () => true } );
	assert.deepEqual( flat[ 0 ].attributes.addToCartContentAlign, { desktop: 'center' } );
	assert.equal( out.kept.length, 0 );
	// Negative control: a flex button's computed alignment is Fill's own pairing's, as any look it reads.
	assert.equal( contentAlignWrite( { attr: 'a', part: 'add-to-cart', instances: reads( 'center' ), own: PRICE_ALIGN } ).write.asText, undefined );
} );

