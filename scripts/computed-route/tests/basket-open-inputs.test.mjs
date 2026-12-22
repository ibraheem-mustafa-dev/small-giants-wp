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
import { buildLook } from '../lib/fill-part-look.mjs';

const db = openDb();
const read = ( f ) => fs.readFileSync( new URL( `../${ f }`, import.meta.url ), 'utf8' );
const defaultOf = ( b, a ) => JSON.parse( db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a )?.default_value ?? 'null' );
const declares = ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );

test( 'MUST FAIL: the run\'s site is given to part-look for its products and uploaded pictures, and to no live read', async () => {
	let asked = null;
	const run = async ( args ) => ( ( asked = args ), { report: { surfaces: {}, refusals: [], failures: [], notes: [] } } );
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
		assert.deepEqual( flat[ 0 ].attributes[ opacity ], { desktop: 0.45 }, block );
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
