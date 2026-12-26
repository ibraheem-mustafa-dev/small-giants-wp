// A part read only as the picked copy of its control (a chosen pill's words) shows the picked look: the resting setting that paints
// the part is never held at it through a pointer state (lib/fill-state.mjs::holdDefaults), which would give every copy the picked look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const BLOCK = 'sgs/pills';
const attr = ( name, extra = {} ) => ( { block_slug: BLOCK, attr_name: name, attr_type: 'string', source: 'sgs', ...extra } );
const db = openDb( fixtureDb( { blocks: [ { slug: BLOCK, title: 'Pills', category: 'sgs', type: 'dynamic' } ], block_attributes: [ attr( 'pillColour', { css_property: 'color', css_element: 'pill', role: 'color' } ), attr( 'iconColourHover', { css_property: 'color', css_element: 'icon', css_state: 'hover', role: 'color' } ) ], states: [ { state: 'hover', family: 'pointer-keyboard', kind: 'pseudo-class', token: ':hover', reach: 'force-pseudo', note: 'hover' } ] } ) );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const PILL = '.p__pill';
const cal = {
	elements: Object.fromEntries( [ '', PILL, '.p__icon' ].map( ( p ) => [ p, every( { display: 'block', color: 'rgb(30, 30, 30)', 'background-color': 'rgb(240, 240, 240)' } ) ] ) ),
	settings: {
		pillColour: { slot: PILL, slots: [ PILL ], property: 'color', state: null, forms: [ 'hex' ], reachedAt: W, effects: [] },
		// The block's hover ground repaints the pill's words by itself.
		iconColourHover: { slot: '.p__icon', slots: [ '.p__icon' ], property: 'color', state: 'hover', forms: [ 'hex' ], reachedAt: W, effects: [] },
		pillHoverGround: { slot: PILL, slots: [ PILL ], property: 'background-color', state: 'hover', forms: [ 'hex' ], reachedAt: W, effects: [ `${ PILL }|color` ] },
	},
};
const reads = {
	widths: every( { a: { tag: 'span', rect: { x: 0, y: 0, w: 80, h: 30 }, styles: { display: 'block', color: 'rgb(255, 255, 255)' } } } ),
	declared: every( { a: {} } ),
	states: every( { looks: { a: [] } } ),
	sweep: {},
};
const run = ( target ) => {
	const tree = [ { name: BLOCK, attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	fillStates( { tree, nodes: [ { index: 0, name: BLOCK, targets: [ target ] } ], reads, calFor: () => cal, db, snapshot } );
	return tree[ 0 ].attributes;
};

test( 'MUST FAIL: a picked part\'s words never become the resting colour of every copy', () => {
	assert.equal( run( { id: 'a', slot: PILL, state: 'current' } ).pillColour, undefined );
} );

test( 'negative control: a part read at rest is held at its own resting colour', () => {
	assert.equal( String( run( { id: 'a', slot: PILL } ).pillColour ).toLowerCase(), '#ffffff' );
} );
