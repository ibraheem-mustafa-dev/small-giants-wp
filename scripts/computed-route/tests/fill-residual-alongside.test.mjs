// The residual Custom CSS writer on one draft element drawn by two nested parts of a block (lib/fill-residual-css.mjs::heldAlongside,
// Spec 48 FR-48-109): a list's row is the draft's one link, which the clone draws as the item and the link inside it. Fill wrote the
// padding as the item's setting (itemPaddingBlock, calibrated on the item), and the link's own row, which no setting paints, became
// a second rule on the link, so every row carried the padding twice (Eye Care mega panels, 48px rows against the draft's 38px,
// EC-040). A row whose property a setting this instance holds already paints on another part that reads the same draft element, at
// the draft's value, is settled as written there. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/list', title: 'List', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		...ext( 'sgs/list' ),
		// The block-axis padding setting (the list's itemPaddingBlock): one value for the top and the bottom side.
		{ block_slug: 'sgs/list', attr_name: 'itemPad', attr_type: 'string', css_property: 'padding-block', css_element: 'item', role: 'spacing' },
		// A per-device setting of the same property family on the item.
		{ block_slug: 'sgs/list', attr_name: 'itemPadTier', attr_type: 'object', css_property: 'padding-left', css_element: 'item', role: 'spacing' },
	],
} ) );

const W = [ 375, 768, 1440 ];
const ITEM = '.l__item';
const LINK = `${ ITEM } > .l__text > .l__link`;
const cal = {
	settings: {
		itemPad: { slot: ITEM, slots: [ ITEM ], property: 'padding', state: null, reachedAt: W, effects: [] },
		itemPadTier: { slot: ITEM, slots: [ ITEM ], property: 'padding-left', state: null, reachedAt: W, effects: [] },
	},
	elements: Object.fromEntries( [ '', ITEM, LINK ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'padding-top': '0px', 'padding-left': '0px' } ] ) ) ] ) ),
};
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const reason = ( p ) => `no-setting: no ${ p } setting on sgs/list paints "${ LINK }"; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;

// One list node whose item and link parts read `same` ? one draft element : two (the link a box inside the item's).
function world( { attrs = {}, same = true } = {} ) {
	const flat = [ { name: 'sgs/list', attributes: { ...attrs }, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ ITEM }`, index: 0, slot: ITEM, finder: 'b' }, { id: `0:${ LINK }`, index: 0, slot: LINK, finder: 'c' } ];
	const nodes = [ { index: 0, name: 'sgs/list', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = ( h ) => ( { rect: { x: 0, y: 0, w: 300, h }, styles: { display: 'block' }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( 80 ), [ `0:${ ITEM }` ]: box( 40 ), [ `0:${ LINK }` ]: box( same ? 40 : 20 ) } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const row = ( property, value ) => ( { node: 'n0', block: 'sgs/list', slot: LINK, state: null, property, value, reason: reason( property ) } );
const run = ( w, rows ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: () => cal, snapshot, scope: 'mega', date: '2026-12-10' } );
const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss;
const pads = [ row( 'padding-top', '5px' ), row( 'padding-bottom', '5px' ) ];

test( 'MUST FAIL: the link\'s padding rows are the item setting\'s, which already holds them, so no second rule is written', () => {
	const w = world( { attrs: { itemPad: '5px' } } );
	const r = run( w, pads );
	assert.equal( css( w ), undefined, 'no padding rule on the link' );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 2 );
	assert.match( r.answered[ 0 ].settledDetail, /itemPad holds it on \.l__item, which reads the same draft element at the same value/ );
	assert.ok( r.notes.some( ( n ) => /itemPad holds it on/.test( n ) ) );
} );

test( 'negative control: a setting holding another value holds nothing, so the link keeps its rule', () => {
	const w = world( { attrs: { itemPad: '8px' } } );
	run( w, pads );
	assert.equal( css( w ), '& .l__item > .l__text > .l__link { padding-top: 5px; padding-bottom: 5px; }' );
} );

test( 'negative control: a setting this instance does not hold, or one the draft element is not shared with, holds nothing', () => {
	const unset = world();
	run( unset, pads );
	assert.match( css( unset ), /padding-top: 5px/ );
	const apart = world( { attrs: { itemPad: '5px' }, same: false } );
	run( apart, pads );
	assert.match( css( apart ), /padding-top: 5px/, 'two draft elements each hold their own padding' );
} );

test( 'negative control: a side the setting does not paint is not held by it (a block-axis setting is no home for padding-left)', () => {
	const w = world( { attrs: { itemPad: '5px' } } );
	run( w, [ row( 'padding-left', '5px' ) ] );
	assert.match( css( w ), /padding-left: 5px/ );
} );

test( 'MUST FAIL: a per-device setting holds the row at each width it states, falling outwards', () => {
	const held = world( { attrs: { itemPadTier: { desktop: '12px', mobile: '4px' } } } );
	const r = run( held, [ { ...row( 'padding-left', { 375: '4px', 768: '12px', 1440: '12px' } ), value: JSON.stringify( { 375: '4px', 768: '12px', 1440: '12px' } ) } ] );
	assert.equal( css( held ), undefined );
	assert.equal( r.answered.length, 1 );
	const off = world( { attrs: { itemPadTier: { desktop: '12px', mobile: '9px' } } } );
	run( off, [ { ...row( 'padding-left', '12px' ), value: JSON.stringify( { 375: '4px', 768: '12px', 1440: '12px' } ) } ] );
	assert.match( css( off ), /padding-left/, 'mobile holds 9px where the draft states 4px' );
} );

test( 'negative control: a per-side padding object is not one value, so it holds nothing', () => {
	const w = world( { attrs: { itemPad: { desktop: { top: '5px', right: '0px', bottom: '5px', left: '0px' } } } } );
	run( w, pads );
	assert.match( css( w ), /padding-top: 5px/ );
} );

test( 'negative control: a hover row is not the resting setting\'s, so it keeps its own rule', () => {
	const w = world( { attrs: { itemPad: '5px' } } );
	const r = run( w, [ { ...row( 'padding-top', '5px' ), state: 'hover' } ] );
	assert.equal( r.rules.length, 1 );
	assert.equal( css( w ), '& .l__item > .l__text > .l__link:hover { padding-top: 5px; }' );
} );
