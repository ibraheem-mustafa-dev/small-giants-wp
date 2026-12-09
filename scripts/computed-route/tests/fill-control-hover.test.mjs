// The hover of a control a block wraps (a basket's trigger inside the block that also holds the drawer), Spec 48 FR-48-109: the
// trigger's words turn with the trigger (lib/fill-state.mjs::holdDefaults), and the block's root gets no rule for what a setting of the
// trigger or of the words inside it paints (lib/fill-residual-css.mjs). Planted database, look and reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';

const BLOCK = 'sgs/bag';
const attr = ( name, extra = {} ) => ( { block_slug: BLOCK, attr_name: name, attr_type: 'string', source: 'sgs', ...extra } );
const ROWS = [
	attr( 'look', { enum_values: '["icon","pill"]', default_value: '"icon"', role: 'behaviour' } ),
	attr( 'lookMobile', { enum_values: '["","icon","pill"]', default_value: '""', role: 'behaviour' } ),
	attr( 'iconBgHover', { css_property: 'background-color', css_element: 'icon', css_state: 'hover', role: 'color' } ),
	attr( 'pillBgHover', { css_property: 'background-color', css_element: 'pill', css_state: 'hover', role: 'color' } ),
	attr( 'pillTextHover', { css_property: 'color', css_element: 'pill', css_state: 'hover', role: 'color' } ),
	...[ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => attr( a, { source: 'sgs-ext' } ) ),
];
const db = openDb( fixtureDb( { blocks: [ { slug: BLOCK, title: 'Bag', category: 'sgs', type: 'dynamic' } ], block_attributes: ROWS, states: [ { state: 'hover', family: 'pointer-keyboard', kind: 'pseudo-class', token: ':hover', reach: 'force-pseudo', note: 'hover' } ] } ) );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const TRIGGER = '.bag__trigger';
const LABEL = `${ TRIGGER } > .bag__label`;
const setting = ( slot, property, effects = [] ) => ( { slot, slots: [ slot ], property, state: 'hover', forms: [ 'hex' ], reachedAt: W, effects } );
const cal = {
	elements: Object.fromEntries( [ '', TRIGGER, LABEL ].map( ( p ) => [ p, every( { display: 'block', color: 'rgb(0, 0, 0)', 'background-color': 'rgba(0, 0, 0, 0)' } ) ] ) ),
	settings: {
		iconBgHover: setting( TRIGGER, 'background-color' ),
		pillBgHover: setting( TRIGGER, 'background-color' ),
		// The block turns the label's words on hover by itself (its site look in that state).
		pillTextHover: { ...setting( LABEL, 'color' ), look: { [ LABEL ]: { color: every( 'rgb(9, 9, 9)' ) } } },
	},
};
// The draft's button is read for the root and the trigger alike; its words are an element inside it with no colour of their own.
const HOVER = { 'background-color': 'rgb(20, 20, 20)', color: 'rgb(250, 248, 245)' };
const targets = [ { id: 'r', slot: '' }, { id: 't', slot: TRIGGER }, { id: 'l', slot: LABEL } ];
const box = { x: 0, y: 0, w: 80, h: 40 };
const snap = ( rect ) => ( { tag: 'button', rect, styles: { display: 'block', color: 'rgb(0, 0, 0)', 'background-color': 'rgba(0, 0, 0, 0)' } } );
const readsOf = ( { own = null, hover = HOVER, root = box } = {} ) => ( {
	widths: every( { r: snap( root ), t: snap( box ), l: snap( { x: 8, y: 8, w: 30, h: 20 } ) } ),
	declared: every( { r: {}, t: {}, l: own ? { color: own } : {} } ),
	states: every( { looks: { r: hover ? [ { states: [ 'hover' ], declared: hover, rendered: hover } ] : [], t: hover ? [ { states: [ 'hover' ], declared: hover, rendered: hover } ] : [] } } ),
	sweep: {},
} );
const states = ( reads ) => {
	const tree = [ { name: BLOCK, attributes: { className: 'cr-ref-x-0', look: 'pill' }, innerBlocks: [] } ];
	const out = fillStates( { tree, nodes: [ { index: 0, name: BLOCK, targets } ], reads, calFor: () => cal, db, snapshot } );
	return { ...out, attrs: tree[ 0 ].attributes };
};

test( 'MUST FAIL: the words of a button that turns light on hover are held at the light colour, not at their resting one', () => {
	const { attrs } = states( readsOf() );
	assert.equal( String( attrs.pillTextHover ).toLowerCase(), '#faf8f5' );
	assert.equal( String( attrs.pillBgHover ).toLowerCase(), '#141414' );
	assert.equal( attrs.iconBgHover, undefined );
} );

test( 'words with a colour of their own, and a button whose hover leaves them alone, are held at rest (negative control)', () => {
	assert.equal( String( states( readsOf( { own: 'rgb(0, 0, 0)' } ) ).attrs.pillTextHover ).toLowerCase(), '#000000' );
	assert.equal( String( states( readsOf( { hover: null } ) ).attrs.pillTextHover ).toLowerCase(), '#000000' );
} );

const rootRows = [ 'background-color', 'color' ].map( ( property ) => ( { node: 'n0', block: BLOCK, slot: '', property, state: 'hover', value: JSON.stringify( every( HOVER[ property ] ) ), reason: `no-setting: ${ BLOCK } has no setting for ${ property } (hover); equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: none | 5 judges: nothing written` } ) );
const residual = ( { attributes, reads = readsOf(), snap: snapOf = snapshot } ) => {
	const flat = [ { name: BLOCK, attributes: { ...attributes }, ref: 'n0' } ];
	const out = residualCssWrites( { nodes: [ { index: 0, name: BLOCK, parent: null, node: flat[ 0 ], children: [], targets } ], flat, refOf: ( n ) => n.ref, reads, db, unmapped: rootRows, calFor: () => cal, snapshot: snapOf, scope: 'header', date: '2026-12-09' } );
	return { out, css: flat[ 0 ].attributes.sgsCustomCss ?? '' };
};

test( 'MUST FAIL: a hover the trigger\'s own setting paints is never a rule on the root, which holds the drawer too', () => {
	const { out, css } = residual( { attributes: { pillBgHover: '#141414' } } );
	assert.doesNotMatch( css, /background-color/ );
	assert.ok( out.answered.some( ( a ) => 'background-color' === a.property && /pillBgHover paints it/.test( a.settledDetail ) ) );
} );

test( 'a hover no setting holds, and a trigger that is another element than the root, keep their rule (negative control)', () => {
	assert.match( residual( { attributes: {} } ).css, /&:hover \{ background-color: #?[^;]+;/ );
	assert.match( residual( { attributes: { pillBgHover: '#141414' }, reads: readsOf( { root: { x: 0, y: 0, w: 300, h: 90 } } ) } ).css, /background-color/ );
} );

test( 'MUST FAIL: the words\' hover colour a setting inside the trigger holds is never a rule on the root', () => {
	const { out, css } = residual( { attributes: { pillBgHover: '#141414', pillTextHover: '#faf8f5' } } );
	assert.doesNotMatch( css, /color/ );
	assert.ok( out.answered.some( ( a ) => 'color' === a.property && /pillTextHover paints it on .* sits inside it and holds the same value/.test( a.settledDetail ) ) );
	// The words are hidden on a phone (an icon trigger there): an empty box at that width neither holds nor breaks the rule.
	const phone = readsOf();
	phone.widths = { ...phone.widths, 375: { ...phone.widths[ 375 ], l: snap( { x: 900, y: 900, w: 0, h: 0 } ) } };
	assert.doesNotMatch( residual( { attributes: { pillBgHover: '#141414', pillTextHover: '#faf8f5' }, reads: phone } ).css, /[^-]color: / );
	const palette = { ...snapshot, palette: [ { slug: 'paper', colour: { r: 250, g: 248, b: 245, a: 1 } } ] };
	assert.doesNotMatch( residual( { attributes: { pillBgHover: '#141414', pillTextHover: 'paper' }, snap: palette } ).css, /[^-]color: /, 'a palette slug holds its colour' );
} );

test( 'words inside the trigger holding another colour, and a look that is not inherited, keep the root\'s rule (negative control)', () => {
	assert.match( residual( { attributes: { pillBgHover: '#141414', pillTextHover: '#000000' } } ).css, /&:hover \{ color: / );
	const moved = residual( { attributes: { pillTextHover: '#faf8f5' }, reads: readsOf( { root: { x: 0, y: 0, w: 300, h: 90 } } ) } );
	assert.match( moved.css, /background-color/, 'the label sits inside the root, but background is not inherited' );
	assert.doesNotMatch( moved.css, /[^-]color: /, 'the label sits inside the larger root and holds its colour' );
} );
