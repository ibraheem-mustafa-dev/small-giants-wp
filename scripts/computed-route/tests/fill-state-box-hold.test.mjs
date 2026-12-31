// A part that keeps its colour while the box round it changes (Spec 48 FR-48-81). A card's hover recolours everything in it; the
// draft states the address's colour and the colour of the line under a link word, so both stay. A hover setting that prints only
// under the pointer on the part itself cannot hold them there: the resting settings do. Against the real framework DB (which
// holds each setting's printed selector) and a planted calibration of the map card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { answersAbove } from '../lib/fill-state-rest-hold.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const BAR = '.sgs-business-info > .sgs-business-map__bar';
const ADDRESS = `${ BAR } > .sgs-business-map__address`;
const LINE = `${ BAR } > .sgs-business-map__directions`;
const INK = 'rgb(20, 20, 20)';
const BROWN = 'rgb(111, 97, 82)';
const rgb = ( r, g, b ) => ( { r, g, b, a: 1 } );
const snapshot = { palette: [ { slug: 'ink', colour: rgb( 20, 20, 20 ) }, { slug: 'brown', colour: rgb( 111, 97, 82 ) } ], spacing: [], fontSizes: [] };
const setting = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const black = Object.fromEntries( W.map( ( w ) => [ w, 'rgb(0, 0, 0)' ] ) );
const cal = () => ( { elements: { '': {}, [ ADDRESS ]: {}, [ LINE ]: {} }, settings: {
	textColour: setting( '', 'color' ),
	textColourHover: setting( '', 'color', { state: 'hover' } ),
	// The block record names the address twice: inside the business info wrapper and as the map draws it on its own.
	mapAddressColour: setting( ADDRESS, 'color', { slots: [ ADDRESS, '.sgs-business-map__bar > .sgs-business-map__address' ] } ),
	mapAddressColourHover: setting( ADDRESS, 'color', { state: 'hover', effects: [ `${ ADDRESS }|color` ], look: { [ ADDRESS ]: { color: black } } } ),
	mapDirectionsLineColour: setting( LINE, 'border-bottom-color' ),
} } );
// stated: whether the draft states the address's colour and the line's colour itself.
const reads = ( { stated = true, boxHover = BROWN } = {} ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, {
		root: { el: '1', tag: 'a', styles: { color: INK } },
		address: { el: '1.0', tag: 'span', text: '1 Road', styles: { color: INK, 'border-bottom-color': INK, 'border-bottom-width': '0px' } },
		line: { el: '1.1', tag: 'span', text: 'Directions', styles: { color: INK, 'border-bottom-color': INK, 'border-bottom-width': '1px' } },
	} ] ) ),
	declared: Object.fromEntries( W.map( ( w ) => [ w, { root: {}, address: stated ? { color: INK } : {}, line: stated ? { 'border-bottom-color': INK } : {} } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { root: [ { states: [ 'hover' ], declared: { color: boxHover }, rendered: { color: boxHover } } ] } } ] ) ),
} );
const run = ( opts ) => {
	const tree = [ { name: 'sgs/business-info', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const rec = { index: 0, name: 'sgs/business-info', targets: [ { id: 'root', slot: '' }, { id: 'address', slot: ADDRESS }, { id: 'line', slot: LINE } ] };
	fillStates( { tree, nodes: [ rec ], reads: reads( opts ), calFor: () => cal(), db, snapshot } );
	return tree[ 0 ].attributes;
};

test( 'the record says which hover settings hold under the pointer on a box round their element', () => {
	assert.equal( answersAbove( db, 'sgs/business-info', 'mapAddressColourHover', 'hover' ), false );
	assert.equal( answersAbove( db, 'sgs/button', 'iconColourHover', 'hover' ), true );
	assert.equal( answersAbove( db, 'sgs/cart', 'badgeTextColourHover', 'hover' ), true );
} );

test( 'MUST FAIL: the address the draft colours itself keeps its colour by its resting setting, not its own hover', () => {
	const a = run();
	assert.equal( a.textColourHover, 'brown' );
	assert.equal( a.mapAddressColour, 'ink' );
	assert.equal( a.mapAddressColourHover, undefined );
} );

test( 'MUST FAIL: the line the draft colours itself keeps its colour while its words follow the card', () => {
	assert.equal( run().mapDirectionsLineColour, 'ink' );
} );

test( 'negative control: nothing is held where the card changes no colour', () => {
	const a = run( { boxHover: INK } );
	assert.equal( a.mapAddressColour, undefined );
	assert.equal( a.mapDirectionsLineColour, undefined );
} );

test( 'negative control: a line the draft gives no colour of its own follows the words', () => {
	assert.equal( run( { stated: false } ).mapDirectionsLineColour, undefined );
} );
