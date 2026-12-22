// A drawn state look the element's own settings cannot hold is held by the setting that can (Spec 48 FR-48-81,
// lib/fill-state-host.mjs): an enclosing block's part setting painting every such child, or the state setting of a part inside
// the element that draws the colour by inheritance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const each = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const HOME = '.sgs-mega-panel__content > .sgs-mega-group';
const SVG = '.sgs-icon__link > .sgs-icon__shape > .sgs-icon__glyph > svg';
const setting = ( slot, property, state ) => ( { slot, slots: [ slot ], property, state, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], reaches: [ slot ] } );
const PANEL = { elements: { '': {}, [ HOME ]: {} }, settings: { groupBg: setting( HOME, 'background-color', null ), groupBgHover: setting( HOME, 'background-color', 'hover' ) } };
const GROUP = { elements: { '': {} }, settings: {} };
const ICON = { elements: { '': {}, [ SVG ]: {} }, settings: { iconColour: setting( SVG, 'color', null ), iconColourHover: setting( SVG, 'color', 'hover' ) } };
const CALS = { 'sgs/mega-panel': PANEL, 'sgs/mega-group': GROUP, 'sgs/icon': ICON };

const hover = ( id, prop, value ) => ( { [ id ]: [ { states: [ 'hover' ], selector: 'a:hover', tokens: [ ':hover' ], declared: { [ prop ]: value }, rendered: { [ prop ]: value }, read: 'entered' } ] } );
const readsOf = ( styles, looks ) => ( {
	widths: each( Object.fromEntries( Object.entries( styles ).map( ( [ id, s ] ) => [ id, { tag: 'div', styles: s } ] ) ) ),
	states: each( { looks } ),
} );

// A panel with two cards; `grounds` is each card's hover ground, null where the draft's card has none.
const cards = ( grounds, attributes = {} ) => {
	const group = ( i ) => ( { name: 'sgs/mega-group', attributes: { className: `cr-ref-x-${ i }` }, innerBlocks: [] } );
	const tree = [ { name: 'sgs/mega-panel', attributes: { className: 'cr-ref-x-0', ...attributes }, innerBlocks: [ group( 1 ), group( 2 ) ] } ];
	const nodes = [ { index: 0, name: 'sgs/mega-panel', targets: [] }, ...[ 1, 2 ].map( ( i ) => ( { index: i, parent: 0, name: 'sgs/mega-group', targets: [ { id: `g${ i }`, slot: '' } ] } ) ) ];
	const looks = Object.assign( {}, ...grounds.map( ( g, i ) => ( g ? hover( `g${ i + 1 }`, 'background-color', g ) : {} ) ) );
	const out = fillStates( { tree, nodes, reads: readsOf( { g1: { 'background-color': 'rgb(255, 255, 255)' }, g2: { 'background-color': 'rgb(255, 255, 255)' } }, looks ), calFor: ( b ) => CALS[ b ], db, snapshot } );
	return { attrs: tree[ 0 ].attributes, out };
};
const CREAM = 'rgb(247, 244, 239)';

test( 'MUST FAIL: every card\'s hover ground is held by the panel\'s group setting, and its gap rows go', () => {
	const { attrs, out } = cards( [ CREAM, CREAM ] );
	assert.ok( attrs.groupBgHover );
	assert.deepEqual( out.unmapped.filter( ( r ) => 'background-color' === r.property ), [] );
} );

test( 'negative control: cards asking different grounds write nothing', () => {
	assert.equal( cards( [ CREAM, 'rgb(0, 0, 0)' ] ).attrs.groupBgHover, undefined );
} );

test( 'negative control: a card the draft gives no hover ground keeps the shared setting unwritten', () => {
	assert.equal( cards( [ CREAM, null ] ).attrs.groupBgHover, undefined );
} );

test( 'negative control: a value the panel already holds is never overwritten', () => {
	assert.equal( cards( [ CREAM, CREAM ], { groupBgHover: 'ink' } ).attrs.groupBgHover, 'ink' );
} );

const icon = ( svgColour ) => {
	const tree = [ { name: 'sgs/icon', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const nodes = [ { index: 0, name: 'sgs/icon', targets: [ { id: 'root', slot: '' }, { id: 'svg', slot: SVG } ] } ];
	fillStates( { tree, nodes, reads: readsOf( { root: { color: 'rgb(20, 20, 20)' }, svg: { color: svgColour } }, hover( 'root', 'color', 'rgb(111, 97, 82)' ) ), calFor: ( b ) => CALS[ b ], db, snapshot } );
	return tree[ 0 ].attributes;
};

test( 'MUST FAIL: a link\'s hover colour is written to the glyph that draws it by inheritance', () => {
	assert.ok( icon( 'rgb(20, 20, 20)' ).iconColourHover );
} );

test( 'negative control: a glyph in its own colour is left alone', () => {
	assert.equal( icon( 'rgb(200, 0, 0)' ).iconColourHover, undefined );
} );

// A block whose root is a plain box holding a button of its own, with one hover colour setting on that button.
const BUTTON = '.sgs-google-reviews__aggregate > .sgs-google-reviews__write-review';
const BOX = { elements: { '': {}, [ BUTTON ]: {} }, settings: { writeReviewColourText: setting( BUTTON, 'color', null ), writeReviewColourTextHover: { ...setting( BUTTON, 'color', 'hover' ), reaches: [ '', BUTTON ], look: { '': { color: each( 'rgb(216, 202, 80)' ) }, [ BUTTON ]: { color: each( 'rgb(216, 202, 80)' ) } } } } };
const wrapper = ( tag ) => {
	const tree = [ { name: 'sgs/google-reviews', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const nodes = [ { index: 0, name: 'sgs/google-reviews', targets: [ { id: 'root', slot: '' }, { id: 'button', slot: BUTTON } ] } ];
	const reads = readsOf( { root: { color: 'rgb(20, 20, 20)' }, button: { color: 'rgb(26, 115, 232)' } }, {} );
	W.forEach( ( w ) => ( reads.widths[ w ].button.tag = tag ) );
	fillStates( { tree, nodes, reads, calFor: () => BOX, db, snapshot } );
	return String( tree[ 0 ].attributes.writeReviewColourTextHover ?? '' ).toLowerCase();
};

test( 'MUST FAIL: a wrapper\'s hold never gives a link inside it the wrapper\'s colour on hover', () => {
	assert.notEqual( wrapper( 'a' ), '#141414' );
} );

test( 'negative control: a part inside that is no control is still held with its wrapper', () => {
	assert.equal( wrapper( 'span' ), '#141414' );
} );
