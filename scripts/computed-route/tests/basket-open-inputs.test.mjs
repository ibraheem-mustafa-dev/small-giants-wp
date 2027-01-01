// The basket's open panel as Fill writes it (a client draft's header): the site the run is aimed at reaches the rules that name a site
// product or an uploaded picture, a see-through backdrop's alpha is held once, a header line the pointer does not change takes no hover
// colour, and a typed close cross is sized by its ink and line. Planted computed styles and writes.
// Run: node --test tests/basket-open-inputs.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { partLookModeWrites } from '../lib/fill-part-look-modes.mjs';
import { alphaPairs, oneAlpha, scrimWrites, drawerScrimBlocks } from '../lib/fill-scrim.mjs';
import { READ_PROPS, buildLook, findPartsInPage, heightPadded, sharedReadFlags, spacedBelow } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { partResolver } from '../lib/part-look-resolve.mjs';
import { modeWrites } from '../lib/fill-part-look-modes.mjs';
import { itemSpacing } from '../lib/part-look-item-spacing.mjs';
import { lineSetting } from '../lib/fill-item-lines.mjs';
import { recordRows } from '../lib/setting-record.mjs';

const db = openDb();
const read = ( f ) => fs.readFileSync( new URL( `../${ f }`, import.meta.url ), 'utf8' );
const defaultOf = ( b, a ) => JSON.parse( db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a )?.default_value ?? 'null' );
const declares = ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );

test( 'MUST FAIL: the run\'s site is given to part-look for its products and uploaded pictures, and to no live read', async () => {
	let asked = null;
	const run = async ( args ) => ( ( asked = args ), { report: { surfaces: {}, refusals: [], unread: [], failures: [], notes: [] } } );
	const nodes = [ { index: 0, name: 'sgs/cart', node: {} } ];
	await partLookModeWrites( { client: 'x', repo: 'R', entry: { target: {} }, surfaceKey: 'header', nodes, flat: [ { name: 'sgs/cart', attributes: {} } ], refOf: () => 'r', attrExists: () => true, out: 'O', run, site: 'local-x' } );
	assert.equal( asked.inputSite, 'local-x' );
	assert.equal( asked.site, undefined, 'negative control: no live page of the site is read' );
	assert.match( read( 'part-look.mjs' ), /modeInputs\( \{ repo, client, site: site \?\? inputSite \} \)/ );
	assert.match( read( 'fill.mjs' ), /partLookModeWrites\( \{ readCache, client: o\.client, repo, site, entry/ );
} );

const write = ( block, attr, after, index = 0 ) => ( { node: `n${ index }`, index, block, slot: '', prop: attr, attr, before: null, after, widths: [], how: 'part-look-look' } );
const settle = ( block, writes, attributes = {} ) => {
	const flat = [ { name: block, attributes: { ...attributes, ...Object.fromEntries( writes.map( ( w ) => [ w.attr, w.after ] ) ) } } ];
	oneAlpha( { writes, flat, pairs: alphaPairs( db ), defaultOf } );
	return { flat, writes };
};

test( 'MUST FAIL: a see-through colour beside an opacity setting keeps its alpha in the opacity alone, on every block with such a pair', () => {
	for ( const [ block, colour, opacity ] of [ [ 'sgs/cart', 'scrimColour', 'scrimOpacity' ], [ 'sgs/nav-drawer', 'scrimColour', 'scrimOpacity' ], [ 'sgs/modal', 'scrimColour', 'scrimOpacity' ], [ 'sgs/gallery', 'scrimColour', 'scrimOpacity' ], [ 'sgs/nav-bar-menu', 'scrimColour', 'scrimOpacity' ], [ 'sgs/product-search', 'scrimColour', 'scrimOpacity' ], [ 'sgs/hero', 'backgroundOverlayColour', 'backgroundOverlayOpacity' ] ] ) {
		const { flat, writes } = settle( block, [ write( block, colour, '#3A2A2273' ) ] );
		assert.equal( flat[ 0 ].attributes[ colour ], '#3A2A22', block );
		assert.equal( writes[ 0 ].after, '#3A2A22', block );
		// An overlay's opacity setting holds 0 to 100, a scrim's 0 to 1.
		assert.deepEqual( flat[ 0 ].attributes[ opacity ], { desktop: 'sgs/hero' === block ? 45 : 0.45 }, block );
	}
} );

test( 'a stated strength stays; opaque colours, tokens and colours with no opacity setting are left alone (negative controls)', () => {
	const two = settle( 'sgs/cart', [ write( 'sgs/cart', 'scrimColour', '#14141473' ), write( 'sgs/cart', 'scrimOpacity', { desktop: 0.28 } ) ] );
	assert.deepEqual( [ two.flat[ 0 ].attributes.scrimColour, two.flat[ 0 ].attributes.scrimOpacity, two.writes.length ], [ '#141414', { desktop: 0.28 }, 2 ] );
	for ( const value of [ '#3A2A22', '#3A2A22FF', 'mm-cocoa' ] ) {
		const got = settle( 'sgs/cart', [ write( 'sgs/cart', 'scrimColour', value ) ] );
		assert.deepEqual( got.flat[ 0 ].attributes, { scrimColour: value }, value );
	}
	const alone = settle( 'sgs/cart', [ write( 'sgs/cart', 'panelHeadBorderColour', '#3A2A2273' ) ] );
	assert.equal( alone.flat[ 0 ].attributes.panelHeadBorderColour, '#3A2A2273' );
	const clear = settle( 'sgs/hero', [ write( 'sgs/hero', 'backgroundOverlayColour', '#00000000' ) ] );
	assert.deepEqual( clear.flat[ 0 ].attributes, { backgroundOverlayColour: '#00000000' }, 'a transparent colour is not made opaque' );
	const short = settle( 'sgs/cart', [ write( 'sgs/cart', 'scrimColour', '#3218' ) ] );
	assert.deepEqual( [ short.flat[ 0 ].attributes.scrimColour, short.flat[ 0 ].attributes.scrimOpacity ], [ '#332211', { desktop: 0.53 } ] );
} );

test( 'MUST FAIL: the backdrop pass after a look-read see-through colour leaves one alpha, the backdrop\'s own strength', () => {
	const facts = JSON.parse( read( 'tests/fixtures/scrim/mamas-header.facts.json' ) );
	for ( const [ strength, css ] of [ [ 0.45, 'rgba(58, 42, 34, 0.45)' ], [ 0.55, 'rgba(58, 42, 34, 0.55)' ] ] ) {
		facts.elements[ 'SiteHeader/55' ].template.style.static = facts.elements[ 'SiteHeader/55' ].template.style.static.map( ( [ p, v ] ) => ( 'background-color' === p ? [ p, css ] : [ p, v ] ) );
		const writes = [ write( 'sgs/cart', 'scrimColour', '#3A2A2273' ) ];
		const flat = [ { name: 'sgs/cart', attributes: { scrimColour: '#3A2A2273' } } ];
		const scrim = scrimWrites( { nodes: [ { index: 0, name: 'sgs/cart' } ], flat, refOf: ( n ) => n.name, facts, scrimBlocks: drawerScrimBlocks( db ), defaultOf, declares } );
		writes.push( ...scrim.writes );
		oneAlpha( { writes, flat, pairs: alphaPairs( db ), defaultOf } );
		assert.equal( flat[ 0 ].attributes.scrimColour, '#3A2A22' );
		assert.deepEqual( flat[ 0 ].attributes.scrimOpacity, { desktop: strength } );
	}
} );

const locators = JSON.parse( read( 'data/part-locators.json' ) ).groups;
const cartRows = db.prepare( "SELECT * FROM block_attributes WHERE block_slug = 'sgs/cart'" ).all();
const names = cartRows.map( ( r ) => r.attr_name );
const sides = ( kind, value ) => Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `border-${ s }-${ kind }`, 'object' === typeof value ? ( value[ s ] ?? value.other ) : value ] ) );
// A header row underlined on its bottom side alone: the other sides compute the text colour.
const head = ( hover ) => ( {
	key: 'div:0>div:0', tag: 'div', box: { w: 440, h: 69 }, text: 'Your basket',
	styles: { ...sides( 'width', { bottom: '2px', other: '0px' } ), ...sides( 'style', { bottom: 'solid', other: 'none' } ), ...sides( 'color', { bottom: 'rgb(234, 219, 192)', other: 'rgb(58, 42, 34)' } ) },
	hover: { 'border-top-color': hover },
} );
const headLook = ( hover ) => buildLook( {
	block: 'sgs/cart', rows: cartRows.filter( ( r ) => [ 'panelHeadBorderColour', 'panelHeadBorderColourHover' ].includes( r.attr_name ) ), names,
	locators: { parts: { panelHead: {} } }, reads: { panelHead: { 1440: [ head( hover ) ], 768: [ head( hover ) ], 375: [ head( hover ) ] } },
} ).writes.map( ( w ) => w.attr );

test( 'MUST FAIL: a line the pointer does not change takes no hover colour from the text colour of its undrawn sides', () => {
	assert.deepEqual( headLook( 'rgb(58, 42, 34)' ), [ 'panelHeadBorderColour' ] );
} );

test( 'a border colour the hover does change is still written (negative control)', () => {
	assert.deepEqual( headLook( 'rgb(200, 0, 0)' ).sort(), [ 'panelHeadBorderColour', 'panelHeadBorderColourHover' ] );
} );

const closeParts = () => Object.values( locators ).find( ( g ) => g.parts?.panelCloseIcon ).parts;
const closeLook = ( glyph, asked = null ) => {
	const inst = { key: 'button:0', tag: 'button', box: { w: 48, h: 48 }, text: '×', styles: { 'glyph:w': '11.375', 'glyph:h': '11.375', 'glyph:share': '0.5833', ...glyph } };
	return buildLook( {
		block: 'sgs/cart', rows: cartRows.filter( ( r ) => r.attr_name.startsWith( 'closeIcon' ) ), names, locators: { parts: { panelCloseIcon: {} } },
		reads: { panelCloseIcon: { 1440: [ inst ], 768: [ inst ], 375: [ inst ] } },
		// (a list given as `asked` records what the resolver is asked to hold, and holds nothing)
		resolver: { holds: ( row ) => !! asked && asked.push( row.attr_name ) < 0, resolve: () => null, paintsOwn: () => false },
	} );
};

test( 'MUST FAIL: a typed close cross is sized by its ink and line, never asked of the paint predictor', () => {
	assert.equal( closeParts().panelCloseIcon.glyphCross, 'x' );
	const asked = [];
	const got = Object.fromEntries( closeLook( { 'glyph:cross': 'x', 'glyph:line': '1.6' }, asked ).writes.map( ( w ) => [ w.attr, w.value ] ) );
	// ink 11.375 = 12 units of the glyph at the size plus the 1.6px line.
	assert.deepEqual( got.closeIconSize, { desktop: '19.5px' } );
	assert.equal( got.closeIconStrokeWidth, '1.6px' );
	assert.deepEqual( asked, [] );
} );

test( 'a part that names no cross, or a read with no line, is asked of the resolver as before and gains no line width (negative control)', () => {
	for ( const glyph of [ {}, { 'glyph:cross': 'x', 'glyph:line': '' } ] ) {
		const asked = [];
		const got = closeLook( glyph, asked );
		assert.ok( asked.includes( 'closeIconSize' ) );
		assert.deepEqual( got.writes.map( ( w ) => w.attr ), [ 'closeIconSize' ] );
	}
} );

// ── The filled panel: rows the draft spaces and lines itself, a control's height, a stepper's weight ────────────────────────
const row = ( o = {} ) => ( { styles: { 'padding-top': '16px', 'padding-bottom': '16px', 'border-bottom-width': '1px', 'border-bottom-style': 'solid', 'border-bottom-color': 'rgb(234, 219, 192)', ...o } } );
const list = { styles: { display: 'block', 'padding-top': '4px', 'row-gap': 'normal' } };
const spec = JSON.parse( read( 'data/part-look-modes.json' ) ).blocks[ 'sgs/cart' ].itemList;
const spaced = ( rows, extra = {} ) => {
	const at = ( v ) => ( { 1440: v, 768: v, 375: v } );
	return itemSpacing( { block: 'sgs/cart', spec, db, reads: { item: at( rows ), panelBody: at( [ list ] ), giftBox: at( [ { styles: { 'margin-top': '18px' } } ] ) }, writes: [ { attr: 'panelBodyPadding', value: { desktop: { top: '4px', left: '20px' } } } ], ...extra } );
};
const valuesOf = ( got ) => Object.fromEntries( got.writes.map( ( w ) => [ w.attr, w.value ] ) );

// The framework DB's one row the rule asks for, with and without the outer-lines choice.
const linesDb = ( edges ) => ( { prepare: () => ( { get: () => ( { support_value: JSON.stringify( { separators: { separators: { axes: [ 'row' ], edges } } } ) } ) } ) } );

test( 'MUST FAIL: a line the draft also draws under the last row is the setting\'s outer line, where the block offers one', () => {
	const got = spaced( [ row(), row() ], { db: linesDb( true ) } );
	assert.deepEqual( valuesOf( got ).separators, { row: { style: 'solid', width: { desktop: '1px' }, colour: '#EADBC0' }, edges: 'end' } );
	assert.deepEqual( got.gaps, [] );
} );

test( 'MUST FAIL: rows padded and lined by the draft become the block\'s row gap, list padding, follower margin and separators', () => {
	const got = spaced( [ row(), row() ], { db: linesDb( false ) } );
	assert.deepEqual( valuesOf( got ), {
		panelBodyGap: { desktop: '33px' },
		panelBodyPadding: { desktop: { top: '20px', left: '20px' } },
		giftBoxMargin: { desktop: { top: '2px' } },
		separators: { row: { style: 'solid', width: { desktop: '1px' }, colour: '#EADBC0' } },
	} );
	assert.equal( got.gaps.length, 1, 'the line under the last row has no setting' );
	assert.equal( got.gaps[ 0 ].setting, 'separators' );
} );

test( 'unpadded rows, rows that differ and a single row write nothing (negative controls)', () => {
	const bare = { 'padding-top': '0px', 'padding-bottom': '0px' };
	assert.deepEqual( spaced( [ row( bare ), row( bare ) ] ).writes, [] );
	assert.deepEqual( spaced( [ row(), row( { 'padding-top': '8px' } ) ] ).writes, [] );
	assert.deepEqual( spaced( [ row() ] ).writes, [] );
	assert.deepEqual( spaced( [ row(), row() ], { spec: undefined } ).writes, [] );
} );

const button = ( styles = {}, tag = 'button' ) => ( { 1440: [ { tag, styles: { 'decl:height': '56px', 'font-size': '17px', 'padding-top': '0px', 'padding-bottom': '0px', 'line-height': 'normal', ...styles } } ] } );
const padOf = ( b, lh = 1.55 ) => heightPadded( b, lh )[ 1440 ][ 0 ].styles[ 'padding-top' ];

test( 'MUST FAIL: a control\'s stated height on a part with no height setting is its padding, from the block\'s own line box', () => {
	assert.equal( padOf( button() ), '14px' );
	assert.equal( padOf( button( { 'decl:height': '', 'decl:min-height': '44px', 'font-size': '12.5px' } ) ), '12px' );
	assert.equal( padOf( button( {}, 'a' ), null ), '17px', 'with no body line height, the draft\'s own line box' );
} );

test( 'a box that is no control, one with no stated height and one already padded that tall are as read (negative controls)', () => {
	assert.equal( padOf( button( {}, 'div' ) ), '0px' );
	assert.equal( padOf( button( { 'decl:height': '' } ) ), '0px' );
	assert.equal( padOf( button( { 'padding-top': '18px', 'padding-bottom': '18px' } ) ), '18px' );
} );

test( 'MUST FAIL: a control that holds one piece of content above another is more than one line, so its height is not turned into padding', () => {
	const card = { 'decl:height': '', 'decl:min-height': '66px', 'font-size': '16px', 'padding-top': '10px', 'padding-bottom': '10px', display: 'grid', 'content:stacked': 'true' };
	assert.equal( padOf( button( card ) ), '10px' );
	assert.equal( padOf( button( { ...card, 'content:stacked': '' } ) ), '20px', 'one line: padded as before' );
} );

test( 'MUST FAIL: the page read says which controls hold content above content: a two-line grid card and a column tile, not a row of icon and words', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<!doctype html><body style="font:16px/1.2 sans-serif">
			<button id="card" style="display:grid;grid-template-columns:auto 1fr auto;align-items:center;min-height:66px"><span style="width:12px;height:12px;display:block"></span><span style="display:flex;flex-direction:column"><b>Standard</b><span style="font-size:13px">3 to 5 days</span></span><b>£3.95</b></button>
			<button id="tile" style="display:flex;flex-direction:column"><svg width="24" height="24"></svg><span>Card</span></button>
			<button id="row" style="display:flex;align-items:center;position:relative"><svg width="24" height="40"></svg><span>Pay now</span><i style="position:absolute;top:-30px;left:0">New</i></button></body>` );
		const part = ( id ) => ( { from: 'page', match: { tag: [ 'button' ] }, pick: id } );
		const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { card: part( 'first' ), row: part( 'last' ), all: { from: 'page', match: { tag: [ 'button' ] } } } }, names: [ 'card', 'row', 'all' ], props: READ_PROPS, pages: {} } );
		assert.deepEqual( found.all.map( ( i ) => i.styles[ 'content:stacked' ] ), [ 'true', 'true', '' ] );
	} finally {
		await browser.close();
	}
} );

const rowsNamed = ( names2 ) => cartRows.filter( ( r ) => names2.includes( r.attr_name ) );
const lookOf = ( attrs, parts, reads ) => Object.fromEntries( buildLook( { block: 'sgs/cart', rows: rowsNamed( attrs ), names, locators: { parts }, reads, bodyLineHeight: 1.55 } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
const every = ( i ) => ( { 1440: [ i ], 768: [ i ], 375: [ i ] } );
const inst = ( tag, styles ) => every( { key: `${ tag }:0`, tag, box: { w: 100, h: 56 }, text: 'x', styles } );

test( 'MUST FAIL: the empty basket\'s button is padded to the draft\'s height, and a part with a height setting is not', () => {
	const styles = { 'decl:height': '56px', 'font-size': '17px', 'padding-top': '0px', 'padding-bottom': '0px', 'padding-left': '28px', 'padding-right': '28px' };
	assert.deepEqual( lookOf( [ 'emptyCtaPadding' ], { emptyCta: {} }, { emptyCta: inst( 'button', styles ) } ).emptyCtaPadding, { desktop: { top: '14px', right: '28px', bottom: '14px', left: '28px' } } );
	const held = lookOf( [ 'itemRemovePadding', 'itemRemoveMinHeight' ], { itemRemove: {} }, { itemRemove: inst( 'button', styles ) } ).itemRemovePadding;
	assert.equal( held.desktop.top, '0px' );
} );

test( 'MUST FAIL: the stepper\'s weight is read from its number, as its locator names', () => {
	const parts = Object.values( locators ).find( ( g ) => g.parts?.panelCloseIcon ).parts;
	assert.deepEqual( parts.itemQty.propsFrom, { 'font-weight': 'itemQtyNumber' } );
	const both = { itemQty: parts.itemQty };
	const own = { itemQty: inst( 'div', { 'font-weight': '400' } ) };
	assert.equal( lookOf( [ 'itemQtyFontWeight' ], both, { ...own, itemQtyNumber: inst( 'span', { 'font-weight': '700' } ) } ).itemQtyFontWeight, '700' );
	assert.equal( lookOf( [ 'itemQtyFontWeight' ], both, own ).itemQtyFontWeight, '400', 'no number read: the part\'s own (negative control)' );
	for ( const name of [ 'freeDeliveryText', 'itemDetail', 'itemRemove' ] ) {
		assert.ok( parts[ name ].keepInitial.includes( 'line-height' ), `${ name } reads a normal line height as a ratio` );
	}
} );

test( 'MUST FAIL: a block whose line the setting record accepts rather than proves (a list built by script) still has its line setting', () => {
	assert.deepEqual( lineSetting( db, 'sgs/cart' ), { attr: 'separators', edges: true, part: 'sgs-cart__item', gap: null } );
	assert.equal( lineSetting( db, 'sgs/hero' ), null, 'negative control: a block with no Separators support' );
} );

test( 'MUST FAIL: the next element\'s own top margin is part of the gap below the part where nothing else holds it', () => {
	const message = { styles: { 'margin-bottom': '8px', 'next:space': '12px', 'next:key': 'k2' } };
	const at = { 1440: [ message ] };
	assert.equal( spacedBelow( at, () => true )[ 1440 ][ 0 ].styles[ 'margin-bottom' ], '20px' );
	assert.equal( spacedBelow( at, () => false )[ 1440 ][ 0 ].styles[ 'margin-bottom' ], '8px', 'the next part holds its own margin (negative control)' );
	assert.equal( spacedBelow( { 1440: [ { styles: { 'margin-bottom': '0px', 'next:space': '12px' } } ] }, () => true )[ 1440 ][ 0 ].styles[ 'margin-bottom' ], '0px', 'no margin of its own to extend' );
	const parts = { emptyMessage: {}, emptyCta: {} };
	const reads = { emptyMessage: inst( 'p', { 'margin-bottom': '8px', 'next:space': '12px', 'next:key': 'button:0' } ), emptyCta: inst( 'button', {} ) };
	assert.deepEqual( lookOf( [ 'emptyMessageGap' ], parts, reads ).emptyMessageGap, { desktop: '20px' } );
} );

test( 'MUST FAIL: a tap area equal to the default is still written where the cross\'s size drops that default', () => {
	const resolver = partResolver( { block: 'sgs/cart', cal: { elements: {}, settings: {} }, db, snapshot: null, record: recordRows( db, 'sgs/cart' ).rows } );
	const rowOf = ( name ) => cartRows.find( ( r ) => r.attr_name === name );
	assert.deepEqual( resolver.switchedOffBy( rowOf( 'closeSize' ) ), [ 'panelCloseIcon' ] );
	assert.deepEqual( resolver.switchedOffBy( rowOf( 'emptyCtaPadding' ) ), [], 'negative control' );
	// A sibling that only sets another value of the property on that element drops no default.
	const valued = partResolver( { block: 'sgs/cart', cal: { elements: {}, settings: {} }, db, snapshot: null, record: [ { setting: 'closeSize', part: 'p', props: [ 'min-height' ], kind: 'value' }, { setting: 'closeIconSize', part: 'p', props: [ 'min-height' ], kind: 'value' } ] } );
	assert.deepEqual( valued.switchedOffBy( rowOf( 'closeSize' ) ), [] );
	const got = buildLook( {
		block: 'sgs/cart', rows: rowsNamed( [ 'closeSize' ] ), names, locators: { parts: { panelClose: {} } },
		reads: { panelClose: inst( 'button', { 'decl:min-height': '44px', 'decl:min-width': '44px', 'min-height': '44px', 'min-width': '44px' } ), panelCloseIcon: inst( 'button', {} ) },
		resolver: { holds: () => true, switchedOffBy: resolver.switchedOffBy, resolve: () => null, paintsOwn: () => false },
	} );
	assert.deepEqual( got.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'closeSize', '44px' ] ] );
} );

test( 'MUST FAIL: every second spelling of a part reads it as the part is read (all locator groups)', () => {
	let aliases = 0;
	for ( const group of Object.values( locators ) ) {
		const shared = sharedReadFlags( group.parts || {} );
		for ( const [ name, p ] of Object.entries( group.parts || {} ) ) {
			const target = p.sameAs ? shared[ p.sameAs ] : null;
			for ( const property of target?.keepInitial || [] ) {
				aliases++;
				assert.ok( shared[ name ].keepInitial?.includes( property ), `${ name } reads ${ property } as ${ p.sameAs } does` );
			}
		}
	}
	assert.ok( aliases >= 3 );
	assert.deepEqual( sharedReadFlags( { a: { keepInitial: [ 'line-height' ] }, b: { from: 'page' } } ).b, { from: 'page' }, 'a part that stands for no other is left (negative control)' );
} );

// A further element after the rows (`then`) keeps its own distance too: the card under the gift box.
const followed = ( { gift = true, card = true, rows = [ row(), row() ] } = {} ) => {
	const at = ( v ) => ( { 1440: v, 768: v, 375: v } );
	const margin = ( m ) => at( [ { styles: { 'margin-top': m } } ] );
	return itemSpacing( { block: 'sgs/cart', spec, db: linesDb( true ), reads: { item: at( rows ), panelBody: at( [ list ] ), ...( gift ? { giftBox: margin( '18px' ) } : {} ), ...( card ? { upsell: margin( '14px' ) } : {} ) } } );
};
const ruleText = ( got ) => got.rules.map( ( r ) => [ r.sel, r.css[ 1440 ][ 'margin-top' ], r.css[ 375 ][ 'margin-top' ] ] );

test( 'MUST FAIL: the element after the follower keeps its distance from it, and from the rows where nothing stands between', () => {
	const got = followed();
	assert.deepEqual( ruleText( got ), [
		[ '.sgs-cart__panel-upsell', '-2px', '-2px' ],
		[ ':is(.sgs-cart__panel-extras--after-items, .sgs-cart__panel-gift--after-items):not([hidden]) + .sgs-cart__panel-upsell', '-19px', '-19px' ],
	] );
	const holder = got.writes.find( ( w ) => 'panelExtrasPadding' === w.attr );
	assert.deepEqual( holder.value, { desktop: { bottom: '0px' } } );
	assert.equal( holder.adds, true );
	assert.deepEqual( holder.when, { panelExtrasPlacement: 'after-items' } );
} );

test( 'with no follower drawn the further element is spaced from the rows alone, and the holding box is left alone', () => {
	const got = followed( { gift: false } );
	assert.deepEqual( ruleText( got ), [ [ '.sgs-cart__panel-upsell', '-2px', '-2px' ] ] );
	assert.ok( ! got.writes.some( ( w ) => 'panelExtrasPadding' === w.attr ) );
} );

test( 'no further element drawn, or rows the draft does not pad, write no rule (negative controls)', () => {
	const bare = { 'padding-top': '0px', 'padding-bottom': '0px' };
	for ( const got of [ followed( { card: false } ), followed( { rows: [ row( bare ), row( bare ) ] } ) ] ) {
		assert.deepEqual( got.rules, [] );
		assert.ok( ! got.writes.some( ( w ) => 'panelExtrasPadding' === w.attr ) );
	}
} );

test( 'MUST FAIL: a rule\'s one side joins the box the node holds, on the placement it was measured for', () => {
	const write = { attr: 'panelExtrasPadding', value: { desktop: { bottom: '0px' } }, mode: true, adds: true, when: { panelExtrasPlacement: 'after-items' }, property: '(content)', part: null, draft: {} };
	const on = ( attributes ) => {
		const node = { name: 'sgs/cart', attributes: structuredClone( attributes ) };
		const got = modeWrites( { results: { header: { block: 'sgs/cart', build: { writes: [ write ] } } }, wanted: [ { surface: 'header', block: 'sgs/cart' } ], nodes: [ { name: 'sgs/cart', index: 0 } ], flat: [ node ], refOf: () => 'n0', attrExists: () => true, modes: { blocks: {} } } );
		return { node, got };
	};
	assert.deepEqual( on( { panelExtrasPadding: { desktop: { top: '0px' } } } ).node.attributes.panelExtrasPadding, { desktop: { top: '0px', bottom: '0px' } } );
	const other = on( { panelExtrasPadding: { desktop: { top: '0px', bottom: '8px' } } } );
	assert.deepEqual( other.node.attributes.panelExtrasPadding, { desktop: { top: '0px', bottom: '8px' } } );
	assert.equal( other.got.unmapped.length, 1 );
	assert.equal( on( { panelExtrasPlacement: 'below-totals' } ).node.attributes.panelExtrasPadding, undefined );
} );
