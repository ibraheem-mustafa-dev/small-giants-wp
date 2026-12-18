// A part of a repeated item follows the ancestor look of another item (Spec 48 FR-48-81, G161). An accordion's `iconColourHover` is one
// value for the icon of every item. The icon target read is the open item's (its header holds the open colour and has no hover look),
// while the closed item's header turns blue on hover and its icon inherits it. The hold wrote the resting ink for the setting, so every
// icon stayed navy under the blue header. Against the real framework DB and the real accordion calibration shape, planted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { ancestorLook } from '../lib/fill-state-reach.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const H1 = '.sgs-container:nth-of-type(1) > .sgs-accordion-item__header';
const H2 = '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header';
const ICON1 = `${ H1 } > .sgs-accordion-item__icons > .sgs-accordion-item__icon-open`;
const INK = 'rgb(30, 42, 60)';
const BLUE = 'rgb(10, 126, 168)';
const snapshot = { palette: [ { slug: 'ink', colour: { r: 30, g: 42, b: 60, a: 1 } }, { slug: 'brand-blue', colour: { r: 10, g: 126, b: 168, a: 1 } } ], spacing: [], fontSizes: [] };
const setting = ( slot, extra = {} ) => ( { slot, slots: [ slot ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const cal = () => ( { elements: { '': {}, [ H1 ]: {}, [ H2 ]: {}, [ ICON1 ]: {} }, settings: {
	headerColourHover: setting( H1, { state: 'hover', slots: [ H1, H2 ] } ),
	iconColour: setting( ICON1 ),
	iconColourHover: setting( ICON1, { state: 'hover', effects: [ `${ ICON1 }|color` ], look: { [ ICON1 ]: { color: Object.fromEntries( W.map( ( w ) => [ w, 'rgb(0, 0, 0)' ] ) ) } } } ),
} } );
const targets = ( withHover ) => [ { id: 'root', slot: '' }, { id: 'h1', slot: H1 }, { id: 'h2', slot: H2 }, { id: 'i1', slot: ICON1 } ].filter( ( t ) => withHover || 'h2' !== t.id );
const reads = ( { h2Hover = true } = {} ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, { root: { tag: 'div', styles: {} }, h1: { tag: 'button', styles: { color: BLUE } }, h2: { tag: 'button', styles: { color: INK } }, i1: { tag: 'span', styles: { color: INK } } } ] ) ),
	declared: Object.fromEntries( W.map( ( w ) => [ w, { h1: { color: BLUE }, h2: { color: INK }, i1: {} } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: h2Hover ? { h2: [ { states: [ 'hover' ], declared: { color: BLUE }, rendered: { color: BLUE } } ] } : {} } ] ) ),
} );
export const run = ( opts = {} ) => {
	const tree = [ { name: 'sgs/accordion', attributes: { className: 'cr-ref-x-0', iconColour: 'ink' }, innerBlocks: [ { name: 'sgs/accordion-item', attributes: {}, innerBlocks: [ { name: 'sgs/container', attributes: {}, innerBlocks: [] } ] } ] } ];
	const r = reads( opts );
	const rec = { index: 0, name: 'sgs/accordion', targets: targets( true ) };
	const out = fillStates( { tree, nodes: [ rec ], reads: r, calFor: () => cal(), db, snapshot } );
	return { ...out, attrs: tree[ 0 ].attributes, rec, reads: r };
};

test( 'MUST FAIL: the icon of an item whose own header does not change follows the header another item turns blue, so the icon hover colour is blue, not the resting ink', () => {
	const r = run();
	assert.equal( r.attrs.iconColourHover, 'brand-blue' );
} );

test( 'negative control: with no item whose header changes on hover, the icon is held at its resting colour', () => {
	const r = run( { h2Hover: false } );
	assert.equal( r.attrs.iconColourHover, 'ink' );
} );

test( 'ancestorLook: a sibling instance\'s ancestor is found only through the slot with its item index ignored', () => {
	const { rec, reads: rd } = run();
	const icon = rec.targets.find( ( t ) => 'i1' === t.id );
	assert.equal( ancestorLook( rd, rec, icon, 'hover', 'color' )?.id, 'h2' );
	const lone = { ...rec, targets: rec.targets.map( ( t ) => ( 'h2' === t.id ? { ...t, slot: '.sgs-other > .sgs-accordion-item__header' } : t ) ) };
	assert.equal( ancestorLook( rd, lone, icon, 'hover', 'color' ), null, 'a differently shaped path is another part' );
} );

test( 'negative control: an element that declares its own colour never follows another item\'s ancestor', () => {
	const { rec, reads: rd } = run();
	const icon = rec.targets.find( ( t ) => 'i1' === t.id );
	W.forEach( ( w ) => ( rd.declared[ w ].i1.color = INK ) );
	assert.equal( ancestorLook( rd, rec, icon, 'hover', 'color' ), null );
} );

const ICON2 = `${ H2 } > .sgs-accordion-item__icons > .sgs-accordion-item__icon-open`;
const withMatching = ( declaredColour ) => {
	const { rec, reads: rd } = run();
	rec.targets.push( { id: 'i2', slot: ICON2 } );
	W.forEach( ( w ) => ( rd.declared[ w ].i2 = declaredColour ? { color: BLUE } : {} ) );
	return { rec, rd, icon: rec.targets.find( ( t ) => 'i1' === t.id ) };
};

test( 'MUST FAIL: the same part of the other instance that paints a colour of its own does not inherit its ancestor, so the setting does not follow that ancestor', () => {
	const { rec, rd, icon } = withMatching( true );
	assert.equal( ancestorLook( rd, rec, icon, 'hover', 'color' ), null );
} );

test( 'negative control: the same part of the other instance that declares no colour inherits, so the setting follows the ancestor', () => {
	const { rec, rd, icon } = withMatching( false );
	assert.equal( ancestorLook( rd, rec, icon, 'hover', 'color' )?.id, 'h2' );
} );
