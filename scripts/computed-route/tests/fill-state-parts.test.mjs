// A state look on another instance of a repeated part (lib/fill-state-parts.mjs::partStateSlots, used by
// lib/fill-state.mjs::fillStates; Spec 48 FR-48-81, register row C3). Real case: Mama's navigation items hover to a pink pill
// (`style-hover="background:#F9D5D3"`) on plain links, while calibration measured `itemBgHover` on the first item (the one
// with a submenu) and the resting fill `itemBg` on the plain items: the framework DB ties both to the item `card`, so the hover
// look of a plain item is `itemBgHover`'s, and with the fill written the item radius paints (the block draws a radius only
// on a visible fill, plugins/sgs-blocks/includes/nav-menu-css.php).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { partStateSlots, paintingSlots } from '../lib/fill-state-parts.mjs';

const db = openDb();
const BLOCK = 'sgs/nav-bar-menu';
const BAR = '.sgs-nav-bar-menu__bar';
const LINK = ( i ) => `${ BAR } > .sgs-nav-bar-menu__item:nth-of-type(${ i }) > .sgs-nav-bar-menu__link`;
const FIRST = `${ BAR } > .sgs-nav-bar-menu__item:nth-of-type(1) > .sgs-nav-bar-menu__submenu-root > .sgs-nav-bar-menu__link`;
const setting = ( property, state, slots ) => ( { slot: slots[ 0 ], slots, reaches: slots, property, state, forms: [ 'hex', 'slug' ], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } );
// The calibration the nav block has: the resting fill on the plain items' ::before layer (items 3 and 4 here), the hover fill on
// the first item's, the hover and resting text colour on the link itself.
const cal = () => ( {
	elements: Object.fromEntries( [ '', LINK( 3 ), LINK( 4 ), `${ LINK( 3 ) }::before`, `${ LINK( 4 ) }::before`, `${ FIRST }::before`, FIRST ].map( ( p ) => [ p, {} ] ) ),
	settings: {
		itemBg: setting( 'background-color', null, [ `${ LINK( 3 ) }::before`, `${ LINK( 4 ) }::before` ] ),
		itemBgHover: setting( 'background-color', 'hover', [ `${ FIRST }::before` ] ),
		itemColour: setting( 'color', null, [ LINK( 3 ), LINK( 4 ) ] ),
		itemColourHover: setting( 'color', 'hover', [ FIRST ] ),
		itemBgCurrent: setting( 'background-color', 'current', [ `${ LINK( 7 ) }::before` ] ),
		itemBgOpen: setting( 'background-color', 'open', [ `${ LINK( 8 ) }::before` ] ),
		navBgHover: setting( 'background-color', 'hover', [ '::after' ] ),
	},
} );

test( 'MUST FAIL: the hover fill measured on the first item is the hover fill of a plain item the resting fill paints', () => {
	assert.deepEqual( partStateSlots( { db, cal: cal(), block: BLOCK, prop: 'background-color', slot: LINK( 3 ), state: 'hover' } ), [ `${ FIRST }::before` ] );
	assert.deepEqual( partStateSlots( { db, cal: cal(), block: BLOCK, prop: 'background-color', slot: LINK( 4 ), state: 'hover' } ), [ `${ FIRST }::before` ] );
} );

test( 'MUST FAIL: a state setting the slot assigner left without a canonical slot (itemBgCurrent) is the current fill of the plain item its element paints', () => {
	const args = { db, cal: cal(), block: BLOCK, prop: 'background-color', slot: LINK( 3 ), state: 'current' };
	assert.deepEqual( partStateSlots( args ), [ `${ LINK( 7 ) }::before` ] );
	assert.deepEqual( partStateSlots( { ...args, slot: LINK( 9 ) } ), [], 'an element no resting setting paints has none' );
} );

test( 'negative control: the slots are the state setting\'s own, only for a part the resting setting paints, and only for that state, property and block', () => {
	const args = { db, cal: cal(), block: BLOCK, prop: 'background-color', slot: LINK( 3 ), state: 'hover' };
	assert.deepEqual( partStateSlots( { ...args, slot: LINK( 9 ) } ), [], 'an element no resting setting of the property paints is no part of it' );
	assert.ok( ! partStateSlots( args ).includes( '::after' ), 'a hover fill of another part (the whole nav) is not an item fill' );
	assert.deepEqual( partStateSlots( { ...args, state: 'focus' } ), [], 'a state with no setting of the part has none' );
	assert.deepEqual( partStateSlots( { ...args, prop: 'color' } ), [ FIRST ], 'the text colour of the same part is its own pair of settings' );
	assert.deepEqual( partStateSlots( { ...args, prop: 'border-top-color' } ), [], 'a property no setting of the part holds' );
	assert.deepEqual( partStateSlots( { ...args, slot: FIRST } ), [], 'the slot the state setting was measured at is not its own alternate' );
	assert.deepEqual( partStateSlots( { ...args, block: 'sgs/container' } ), [], 'another block has no such part' );
	assert.deepEqual( partStateSlots( { ...args, db: null } ), [], 'no framework DB ties nothing to a part' );
	assert.deepEqual( partStateSlots( { ...args, state: 'open' } ), [], 'a state setting of another element (itemBgOpen, the open item) is no setting of the item' );
} );

const look = ( declared ) => ( { states: [ 'hover' ], family: 'pseudo', selector: 'a:hover', tokens: [ ':hover' ], declared, rendered: declared, read: 'entered' } );
const fillOne = ( slot, declared ) => fillStates( {
	tree: [ { name: BLOCK, attributes: { className: 'cr-ref-n-0' }, innerBlocks: [] } ],
	nodes: [ { index: 0, name: BLOCK, targets: [ { id: 't', slot } ] } ],
	reads: { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t: { styles: { 'background-color': 'rgba(0, 0, 0, 0)', color: 'rgb(58, 42, 34)' } } } ] ) ), states: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { looks: { t: [ look( declared ) ] } } ] ) ) },
	calFor: () => cal(), db, snapshot: { palette: [], spacing: [], fontSizes: [] },
} );

test( 'MUST FAIL: fillStates writes a plain item\'s hover fill as itemBgHover, in the draft\'s own colour', () => {
	const r = fillOne( LINK( 3 ), { 'background-color': 'rgb(249, 213, 211)' } );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'background-color' === u.property ), [] );
	const w = r.writes.filter( ( x ) => 'itemBgHover' === x.attr );
	assert.equal( w.length, 1 );
	assert.equal( w[ 0 ].state, 'hover' );
	assert.match( String( w[ 0 ].after ), /^#F9D5D3/i );
} );

test( 'negative control: an item no resting fill paints keeps its hover fill as a named gap', () => {
	const r = fillOne( LINK( 9 ), { 'background-color': 'rgb(249, 213, 211)' } );
	assert.equal( r.writes.filter( ( x ) => 'itemBgHover' === x.attr ).length, 0 );
} );

test( 'negative control: when the state setting was measured on the element itself that slot is the ordinary route, not an alternate', () => {
	const own = cal();
	own.settings.itemBgHover = setting( 'background-color', 'hover', [ `${ LINK( 3 ) }::before`, `${ FIRST }::before` ] );
	assert.deepEqual( partStateSlots( { db, cal: own, block: BLOCK, prop: 'background-color', slot: LINK( 3 ), state: 'hover' } ), [ `${ FIRST }::before` ] );
} );

// RF1 review: an open-panel look written through the hover setting (lib/fill-state.mjs, `asHover`) asks the part's other
// instances for the HOVER setting, not the open one: the block holds no open border colour, so asking with `open` finds nothing.
const openAsHoverRead = ( slot ) => {
	const c = cal();
	c.settings.itemBorderColour = setting( 'border-color', null, [ LINK( 3 ), LINK( 4 ) ] );
	c.settings.itemBorderColourHover = setting( 'border-color', 'hover', [ FIRST ] );
	c.elements[ FIRST ] = {};
	const declared = { 'border-bottom-color': 'rgb(20, 20, 20)' };
	const l = { states: [ 'open' ], family: 'script', selector: 'script hover (Page/90)', tokens: [], declared, rendered: declared, read: 'script', script: { kind: 'open-panel', events: [ 'hover' ], element: 'Page/90', items: [ { copy: 0, label: 'Late', look: true } ] } };
	return fillStates( {
		tree: [ { name: BLOCK, attributes: { className: 'cr-ref-n-0' }, innerBlocks: [] } ],
		nodes: [ { index: 0, name: BLOCK, targets: [ { id: 't', slot } ] } ],
		reads: { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t: { styles: { 'border-bottom-color': 'rgb(0, 0, 0)' } } } ] ) ), states: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { looks: { t: [ l ] } } ] ) ) },
		calFor: () => c, db, snapshot: { palette: [], spacing: [], fontSizes: [] },
	} );
};

test( 'MUST FAIL: an open-panel look written as a hover look reaches a plain item through the part\'s hover setting', () => {
	const r = openAsHoverRead( LINK( 3 ) );
	assert.deepEqual( r.writes.filter( ( w ) => 'fill-state-default-off' !== w.how ).map( ( w ) => [ w.attr, w.state ] ), [ [ 'itemBorderColourHover', 'hover' ] ], JSON.stringify( r.unmapped ) );
} );

// A `css_element` is shared by unrelated parts of one block (`wrapper`, `item`); the framework DB's own table shape, two rows.
test( 'MUST FAIL: a state setting with a canonical slot of its own is not tied to another part by a shared css_element', () => {
	const mem = new DatabaseSync( ':memory:' );
	mem.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, canonical_slot TEXT)' );
	const add = mem.prepare( 'INSERT INTO block_attributes VALUES (?, ?, ?, ?)' );
	add.run( 'x/y', 'wrapBg', 'wrapper', 'card' );
	add.run( 'x/y', 'panelBgHover', 'wrapper', 'panel' );
	add.run( 'x/y', 'wrapBgHover', 'wrapper', 'card' );
	add.run( 'x/y', 'wrapBgCurrent', 'wrapper', null );
	const c = { settings: {
		wrapBg: setting( 'background-color', null, [ '.a' ] ),
		panelBgHover: setting( 'background-color', 'hover', [ '.p' ] ),
		wrapBgHover: setting( 'background-color', 'hover', [ '.h' ] ),
		wrapBgCurrent: setting( 'background-color', 'current', [ '.c' ] ),
	} };
	const args = { db: mem, cal: c, block: 'x/y', prop: 'background-color', slot: '.a', state: 'hover' };
	assert.deepEqual( partStateSlots( args ), [ '.h' ], 'the panel\'s hover setting shares the element name but is another part' );
	assert.deepEqual( partStateSlots( { ...args, state: 'current' } ), [ '.c' ], 'a state setting with no slot still ties through its element' );
} );

// RF1 second review: quote's `attributionColour` (slot `text`) and `attributionColourHover` (slot `attribution`) sit on one
// element and are one part; gallery and media `captionColourHover` the same. A shared element still ties them when the resting
// settings there are the generic `text` slot, and still does not when a resting setting there is another specific part.
test( 'MUST FAIL: a state setting whose slot differs from the generic `text` slot of its resting sibling on the same element is that sibling\'s part', () => {
	const mem = new DatabaseSync( ':memory:' );
	mem.exec( 'CREATE TABLE block_attributes (block_slug TEXT, attr_name TEXT, css_element TEXT, canonical_slot TEXT)' );
	const add = mem.prepare( 'INSERT INTO block_attributes VALUES (?, ?, ?, ?)' );
	add.run( 'x/q', 'attributionColour', 'attribution', 'text' );
	add.run( 'x/q', 'attributionColourHover', 'attribution', 'attribution' );
	add.run( 'x/q', 'cardColour', 'card', 'card' );
	const c = { settings: {
		attributionColour: setting( 'color', null, [ '.a' ] ),
		attributionColourHover: setting( 'color', 'hover', [ '.h' ] ),
		cardColour: setting( 'color', null, [ '.card' ] ),
	} };
	assert.deepEqual( partStateSlots( { db: mem, cal: c, block: 'x/q', prop: 'color', slot: '.a', state: 'hover' } ), [ '.h' ], 'a resting setting of another element is no clash' );
} );

test( 'MUST FAIL: the real quote, gallery and media caption hover settings reach their resting text colour', () => {
	for ( const [ block, rest, hover ] of [ [ 'sgs/quote', 'attributionColour', 'attributionColourHover' ], [ 'sgs/gallery', 'captionColour', 'captionColourHover' ], [ 'sgs/media', 'captionColour', 'captionColourHover' ] ] ) {
		const c = { settings: { [ rest ]: setting( 'color', null, [ '.a' ] ), [ hover ]: setting( 'color', 'hover', [ '.h' ] ) } };
		assert.deepEqual( partStateSlots( { db, cal: c, block, prop: 'color', slot: '.a', state: 'hover' } ), [ '.h' ], block );
	}
} );

// `paintingSlots` is the applier's verify rows' question (lib/apply-state-verify.mjs): which parts' settings paint a property in a state.
test( 'paintingSlots: the calibrated parts, never the root, whose settings paint the property in the state', () => {
	const c = { settings: { textColourHover: setting( 'color', 'hover', [ '.t' ] ), iconColourHover: setting( 'color', 'hover', [ '.i' ] ), backgroundColourHover: setting( 'background-color', 'hover', [ '' ] ) } };
	const args = { db, cal: c, block: 'sgs/icon-list', prop: 'color', state: 'hover' };
	assert.deepEqual( paintingSlots( args ), { '.t': [ 'textColourHover' ], '.i': [ 'iconColourHover' ] } );
	assert.deepEqual( paintingSlots( { ...args, cal: { settings: { textColourHover: setting( 'color', 'hover', [ '' ] ) } } } ), {}, 'a setting calibrated on the root is no part' );
	assert.deepEqual( paintingSlots( { ...args, cal: null } ), {}, 'no calibration, no slots' );
} );
