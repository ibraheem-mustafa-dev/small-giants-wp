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
		// The inline-axis padding setting (the list's itemPaddingInline): "start end" text.
		{ block_slug: 'sgs/list', attr_name: 'itemPadInline', attr_type: 'string', css_property: 'padding-inline', css_element: 'item', role: 'spacing' },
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
		itemPadInline: { slot: ITEM, slots: [ ITEM ], property: 'padding-inline', state: null, reachedAt: W, effects: [] },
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

test( 'MUST FAIL: a "start end" setting holds each side\'s row with that side\'s own value', () => {
	const w = world( { attrs: { itemPadInline: '16px 0px' } } );
	run( w, [ row( 'padding-left', '16px' ), row( 'padding-right', '0px' ) ] );
	assert.equal( css( w ), undefined, 'no second indent on the link' );
	const off = world( { attrs: { itemPadInline: '0px 16px' } } );
	run( off, [ row( 'padding-left', '16px' ) ] );
	assert.match( css( off ), /padding-left: 16px/, 'the start side holds 0px where the draft states 16px' );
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

// A strip's link that is the tile and the name at once (Eye Care home brand strip, EC-066): the tile's border settings (a four-sided
// width box, a style, a palette-slug colour) paint the one draft element the name part also reads, and the name part's own border
// rows, which no setting of the name paints, were a second separator beside the first. The setting holds the row where it paints the
// property by the framework DB, is set, is calibrated on the part reading the same element, and holds the draft's value.
const sdb = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/strip', title: 'Strip', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		...ext( 'sgs/strip' ),
		{ block_slug: 'sgs/strip', attr_name: 'tileBorderWidth', attr_type: 'number', css_property: 'border-width', css_element: 'tile', role: 'visual' },
		{ block_slug: 'sgs/strip', attr_name: 'tileBorderStyle', attr_type: 'string', css_property: 'border-style', css_element: 'tile', role: 'visual' },
		{ block_slug: 'sgs/strip', attr_name: 'tileBorderColour', attr_type: 'string', css_property: 'border-color', css_element: 'tile', role: 'color' },
		{ block_slug: 'sgs/strip', attr_name: 'tileGap', attr_type: 'string', css_property: 'padding-block', css_element: 'tile', role: 'spacing' },
	],
} ) );
const TILE = '.s__tile';
const NAME = `${ TILE } > .s__name`;
const scal = {
	settings: Object.fromEntries( [ [ 'tileBorderWidth', 'border-width' ], [ 'tileBorderStyle', 'border-style' ], [ 'tileBorderColour', 'border-color' ], [ 'tileGap', 'padding-block' ] ].map( ( [ a, prop ] ) => [ a, { slot: TILE, slots: [ TILE ], property: prop, state: null, reachedAt: W, effects: [] } ] ) ),
	elements: Object.fromEntries( [ '', TILE, NAME ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'flex' } ] ) ) ] ) ),
};
const ssnap = { palette: [ { slug: 'acc-soft', colour: { r: 230, g: 225, b: 218, a: 1 } } ], spacing: [], fontSizes: [], fontFamilies: [] };
function sworld( attrs, { same = true } = {} ) {
	const flat = [ { name: 'sgs/strip', attributes: { ...attrs }, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ TILE }`, index: 0, slot: TILE, finder: 'b' }, { id: `0:${ NAME }`, index: 0, slot: NAME, finder: 'c' } ];
	const nodes = [ { index: 0, name: 'sgs/strip', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = ( h ) => ( { rect: { x: 0, y: 0, w: 174, h }, styles: { display: 'flex' }, layoutDisplay: 'flex' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { ...box( 90 ), rect: { x: 0, y: 0, w: 900, h: 90 } }, [ `0:${ TILE }` ]: box( 40 ), [ `0:${ NAME }` ]: box( same ? 40 : 20 ) } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const srow = ( property, value, extra = {} ) => ( { node: 'n0', block: 'sgs/strip', slot: NAME, state: null, property, value, reason: `no-setting: no ${ property } setting on sgs/strip paints "${ NAME }"; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ property } on this part`, ...extra } );
const srun = ( w, rows ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: sdb, unmapped: rows, calFor: () => scal, snapshot: ssnap, scope: 'home', date: '2026-12-10' } );
const sep = { tileBorderWidth: { top: '0px', right: '1px', bottom: '0px', left: '0px' }, tileBorderStyle: { desktop: 'solid' }, tileBorderColour: { desktop: 'acc-soft' } };
const sepRows = () => [ srow( 'border-right-width', '1px' ), srow( 'border-right-style', 'solid' ), srow( 'border-right-color', 'rgb(230, 225, 218)' ) ];

test( 'MUST FAIL: the name part\'s separator rows are the tile\'s border settings, held at the draft\'s side, style and palette colour', () => {
	const w = sworld( sep );
	const r = srun( w, sepRows() );
	assert.equal( w.flat[ 0 ].attributes.sgsCustomCss, undefined, 'no second separator on the name part' );
	assert.equal( r.answered.length, 3 );
	assert.deepEqual( [ ...new Set( r.answered.map( ( a ) => a.settledDetail.split( ' ' )[ 0 ] ) ) ].sort(), [ 'tileBorderColour', 'tileBorderStyle', 'tileBorderWidth' ] );
} );

test( 'negative control: a border width on another side, another width, another colour or an unset setting keeps the rule', () => {
	const leftSide = sworld( sep );
	srun( leftSide, [ srow( 'border-left-width', '1px' ) ] );
	assert.match( leftSide.flat[ 0 ].attributes.sgsCustomCss, /border-left-width: 1px/, 'the box holds 0px on the left' );
	const wider = sworld( { ...sep, tileBorderWidth: { top: '0px', right: '2px', bottom: '0px', left: '0px' } } );
	srun( wider, [ srow( 'border-right-width', '1px' ) ] );
	assert.match( wider.flat[ 0 ].attributes.sgsCustomCss, /border-right-width: 1px/ );
	const other = sworld( { ...sep, tileBorderColour: { desktop: 'ink' } } );
	srun( other, [ srow( 'border-right-color', 'rgb(230, 225, 218)' ) ] );
	assert.match( other.flat[ 0 ].attributes.sgsCustomCss, /border-right-color/, 'the slug names another colour' );
	const unset = sworld( {} );
	srun( unset, sepRows() );
	assert.match( unset.flat[ 0 ].attributes.sgsCustomCss, /border-right-width: 1px/ );
	const apart = sworld( sep, { same: false } );
	srun( apart, sepRows() );
	assert.match( apart.flat[ 0 ].attributes.sgsCustomCss, /border-right-width: 1px/, 'two draft elements each hold their own border' );
} );

test( 'negative control: a per-side object on a setting that is not four-sided holds nothing', () => {
	const w = sworld( { tileGap: { top: '5px', right: '0px', bottom: '5px', left: '0px' } } );
	srun( w, [ srow( 'padding-top', '5px' ) ] );
	assert.match( w.flat[ 0 ].attributes.sgsCustomCss, /padding-top: 5px/ );
} );

test( 'MUST FAIL: a setting filed under the shared name of a part holds it, when the record lists the part\'s own class at that place', () => {
	const SHARED = `${ ITEM } > .l-media`;
	const OWN = '.l__image';
	const picture = ( classes ) => {
		const look = {
			settings: { itemPadTier: { slot: SHARED, slots: [ SHARED ], property: 'padding-left', state: null, reachedAt: W, effects: [] } },
			pathClasses: { [ SHARED ]: classes },
			elements: Object.fromEntries( [ '', SHARED, OWN, LINK ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'padding-left': '0px' } ] ) ) ] ) ),
		};
		const w = world( { attrs: { itemPadTier: { desktop: '5px', tablet: '5px', mobile: '5px' } } } );
		// The picture read under its own name, and the link the row is about, both on one draft element; no part is read at the shared name.
		W.forEach( ( x ) => { w.reads.widths[ x ][ `0:${ OWN }` ] = w.reads.widths[ x ][ `0:${ ITEM }` ]; } );
		w.nodes[ 0 ].targets[ 1 ] = { ...w.nodes[ 0 ].targets[ 1 ], id: `0:${ OWN }`, slot: OWN };
		residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ row( 'padding-left', '5px' ) ], calFor: () => look, snapshot, scope: 'mega', date: '2026-12-10' } );
		return css( w );
	};
	assert.equal( picture( [ 'l-media', 'l__image' ] ), undefined, 'one element under two names: the setting already holds it' );
	assert.equal( picture( [ 'l-media' ] ), `& ${ LINK } { padding-left: 5px; }`, 'another element of that shared name is not this part' );
} );
