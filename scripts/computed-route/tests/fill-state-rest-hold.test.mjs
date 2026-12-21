// A part that keeps its resting colour through its row's hover (Spec 48 FR-48-81, lib/fill-state-rest-hold.mjs). The real case: the Mama's
// drawer's trailing arrow stays cocoa while the row's words turn pink on hover and press. sgs/nav-drawer-menu paints the row's hover colour
// on the link, and the arrow inherits it; the only hover setting Fill can reach for the arrow (itemColourHover, through the row's carried
// colour) already holds the row's pink. The live shop holds the arrow with the resting setting itemTrailingIconColour, which paints the arrow itself, so the
// row's hover never reaches it. Fill used to name the arrow's hover row unmapped ("itemColourHover already holds ...").
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { holdDefaults } from '../lib/fill-state.mjs';
import { parseColour } from '../lib/normalise.mjs';

const db = openDb();
const snapshot = { palette: [ { slug: 'primary-text', colour: parseColour( 'rgb(58, 42, 34)' ) }, { slug: 'accent', colour: parseColour( 'rgb(224, 69, 123)' ) } ], fontFamilies: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const BLOCK = 'sgs/nav-drawer-menu';
// Two rows: the block's settings paint every row's link through one setting (its `slots`), while the draft's targets are the first row's.
const LINK = '.sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const LINK_2 = '.sgs-nav-drawer-menu__item:nth-of-type(2) > .sgs-nav-drawer-menu__link';
const TRAIL = `${ LINK } > .sgs-nav-drawer-menu__trailing-icon`;
const COCOA = 'rgb(58, 42, 34)';
const PINK = 'rgb(224, 69, 123)';
const per = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const setting = ( slot, extra = {} ) => ( { slot, slots: [ slot ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const calOf = ( more = {} ) => ( { elements: { [ LINK ]: {}, [ LINK_2 ]: {}, [ TRAIL ]: {} }, settings: {
	itemColour: setting( LINK, { slots: [ LINK, LINK_2 ] } ),
	itemColourHover: setting( LINK, { slots: [ LINK, LINK_2 ], state: 'hover', effects: [ `${ LINK }|color`, `${ LINK_2 }|color` ] } ),
	itemTrailingIconColour: setting( TRAIL ),
	...more,
} } );
// The arrow draws its own colour at rest (`own`: it declares one) or inherits the row's.
const run = ( { own = true, hoverDeclared = false, attributes = {}, cal = calOf(), arrowColour = COCOA, rowHover = 'accent' } = {} ) => {
	const node = { name: BLOCK, attributes: { className: 'cr-ref-x-0', itemColour: 'primary-text', itemColourHover: rowHover, ...attributes }, innerBlocks: [] };
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, { link: { tag: 'a', styles: { color: COCOA } }, arrow: { tag: 'span', styles: { color: arrowColour } } } ] ) ),
		declared: Object.fromEntries( W.map( ( w ) => [ w, { link: { color: COCOA }, ...( own ? { arrow: { color: arrowColour } } : {} ) } ] ) ),
		states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { link: [ { states: [ 'hover' ], declared: { color: PINK }, rendered: { color: PINK }, read: 'entered' } ], ...( hoverDeclared ? { arrow: [ { states: [ 'hover' ], declared: { color: PINK }, rendered: { color: PINK }, read: 'entered' } ] } : {} ) } } ] ) ),
	};
	const rec = { index: 0, name: BLOCK, targets: [ { id: 'link', slot: LINK }, { id: 'arrow', slot: TRAIL } ] };
	const taken = new Map( [ [ 'itemColourHover', rowHover ] ] );
	const out = holdDefaults( { node, ref: 'cr-ref-x-0', rec, target: rec.targets[ 1 ], cal, db, snapshot, reads, drafts: new Map( hoverDeclared ? [ [ 'hover||color', { state: 'hover', prop: 'color', pseudo: '' } ] ] : [] ), held: new Set( [ 'hover' ] ), interaction: new Set( [ 'hover' ] ), taken } );
	return { ...out, attrs: node.attributes, taken };
};

test( "MUST FAIL: an arrow that keeps its own colour through its row's hover is held by its own resting setting, not named unmapped", () => {
	const r = run();
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.state, w.how ] ), [ [ 'itemTrailingIconColour', 'hover', 'fill-state-hold-rest' ] ] );
	assert.equal( r.attrs.itemTrailingIconColour, 'primary-text', 'the draft\'s resting colour, as its token' );
	assert.equal( r.attrs.itemColourHover, 'accent', 'the row\'s own hover colour is untouched' );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'color' === u.property ), [], 'no "already holds" row' );
} );

test( 'negative control: an arrow that declares no colour follows its row, so nothing is written for it', () => {
	const r = run( { own: false } );
	assert.equal( r.attrs.itemTrailingIconColour, undefined );
	assert.deepEqual( r.writes, [] );
} );

test( 'negative control: an arrow whose own hover look the draft declares is the state pass\'s, never held at rest', () => {
	const r = run( { hoverDeclared: true } );
	assert.equal( r.attrs.itemTrailingIconColour, undefined );
	assert.deepEqual( r.writes, [] );
} );

test( 'a resting setting that already carries the draft\'s colour holds it: no second write and no gap row', () => {
	const r = run( { attributes: { itemTrailingIconColour: 'primary-text' } } );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'color' === u.property ), [] );
} );

test( 'a resting setting set to another colour is never overwritten, and the row stays a named gap', () => {
	const r = run( { attributes: { itemTrailingIconColour: 'accent' } } );
	assert.equal( r.attrs.itemTrailingIconColour, 'accent' );
	assert.deepEqual( r.writes, [] );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property ) );
} );

test( 'a part with a hover setting of its own is held by that setting, never by its resting one', () => {
	const cal = calOf( { itemTrailingIconColourHover: setting( TRAIL, { state: 'hover' } ) } );
	const r = run( { cal } );
	assert.equal( r.attrs.itemTrailingIconColour, undefined );
} );

test( 'a block with no resting colour setting on the part keeps the named gap', () => {
	const cal = calOf();
	delete cal.settings.itemTrailingIconColour;
	const r = run( { cal } );
	assert.deepEqual( r.writes, [] );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property ) );
} );

test( 'no hover setting reaches the part at all (only a side effect of another look): its own resting setting holds it', () => {
	const cal = calOf( { itemTrailingIconFillHover: setting( TRAIL, { property: 'fill', state: 'hover', effects: [ `${ TRAIL }|color` ] } ) } );
	delete cal.settings.itemColourHover;
	const r = run( { cal, attributes: { itemColourHover: undefined } } );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.how ] ), [ [ 'itemTrailingIconColour', 'fill-state-hold-rest' ] ] );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'color' === u.property ), [] );
} );

test( 'negative control: a row whose hover colour is the arrow\'s own colour needs no second hold, so the resting setting is left alone', () => {
	const r = run( { rowHover: 'primary-text' } );
	assert.equal( r.attrs.itemTrailingIconColour, undefined );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'color' === u.property ), [] );
} );

test( 'a resting setting that also paints another element is not the part\'s own: it would carry that element\'s colour too', () => {
	const cal = calOf();
	cal.settings.itemTrailingIconColour = setting( TRAIL, { slots: [ TRAIL, LINK ] } );
	const r = run( { cal } );
	assert.equal( r.attrs.itemTrailingIconColour, undefined );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property ) );
} );
