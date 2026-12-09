// The hold of a block's own hover on a part the draft reads in two looks (lib/fill-state.mjs::holdDefaults): a slider's current
// dot is read in its current state (draftSlotStates), so its value is that state's look, not the resting look the block's plain
// hover starts from. The part's resting copy holds the hover setting. Planted database, look and reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const BLOCK = 'sgs/dots';
const attr = ( name, extra = {} ) => ( { block_slug: BLOCK, attr_name: name, attr_type: 'string', source: 'sgs', ...extra } );
const db = openDb( fixtureDb( { blocks: [ { slug: BLOCK, title: 'Dots', category: 'sgs', type: 'dynamic' } ], block_attributes: [ attr( 'dotColourHover', { css_property: 'background-color', css_element: 'dot', css_state: 'hover', role: 'color' } ) ], states: [ { state: 'hover', family: 'pointer-keyboard', kind: 'pseudo-class', token: ':hover', reach: 'force-pseudo', note: 'hover' } ] } ) );
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const nth = ( n ) => `.d__dots > .d__dot:nth-of-type(${ n })::before`;
const DOTS = [ nth( 1 ), nth( 2 ) ];
const cal = {
	elements: Object.fromEntries( [ '', ...DOTS ].map( ( p ) => [ p, every( { display: 'block', 'background-color': 'rgb(96, 109, 128)' } ) ] ) ),
	// The block turns its dots blue on hover by itself (its site look in that state).
	settings: { dotColourHover: { slot: DOTS[ 0 ], slots: DOTS, property: 'background-color', state: 'hover', forms: [ 'hex' ], reachedAt: W, effects: [], look: Object.fromEntries( DOTS.map( ( d ) => [ d, { 'background-color': every( 'rgb(15, 126, 128)' ) } ] ) ) } },
};
const GOLD = 'rgb(216, 202, 80)';
const WHITE = 'rgba(255, 255, 255, 0.5)';
const snap = ( bg ) => ( { tag: 'span', rect: { x: 0, y: 0, w: 8, h: 8 }, styles: { display: 'block', 'background-color': bg } } );
const reads = {
	widths: every( { c: snap( GOLD ), r: snap( WHITE ) } ),
	declared: every( { c: {}, r: {} } ),
	states: every( { looks: { c: [], r: [] } } ),
	sweep: {},
};
const run = ( targets ) => {
	const tree = [ { name: BLOCK, attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const out = fillStates( { tree, nodes: [ { index: 0, name: BLOCK, targets } ], reads, calFor: () => cal, db, snapshot } );
	return { out, attrs: tree[ 0 ].attributes };
};
const CURRENT = { id: 'c', slot: nth( 1 ), state: 'current' };
const RESTING = { id: 'r', slot: nth( 2 ) };

test( 'MUST FAIL: the dots\' hover is held at the resting dot\'s colour, not the current dot\'s, and no conflict is reported', () => {
	const { out, attrs } = run( [ CURRENT, RESTING ] );
	assert.equal( String( attrs.dotColourHover ).toLowerCase(), '#ffffff80' );
	assert.ok( ! out.unmapped.some( ( u ) => /already holds/.test( u.reason ) ), JSON.stringify( out.unmapped ) );
} );

test( 'a stated part with no resting copy of its own still holds, and a resting dot alone holds as before (negative control)', () => {
	assert.equal( String( run( [ CURRENT ] ).attrs.dotColourHover ).toLowerCase(), '#d8ca50' );
	assert.equal( String( run( [ RESTING ] ).attrs.dotColourHover ).toLowerCase(), '#ffffff80' );
	// A stated target beside a resting one of another part still holds its own part.
	assert.equal( String( run( [ CURRENT, { id: 'r', slot: '.d__other' } ] ).attrs.dotColourHover ).toLowerCase(), '#d8ca50' );
} );
