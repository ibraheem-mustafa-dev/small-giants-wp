// R188 (IN-067): the draft's 1100px perspective sits on the card's wrapper; the clone adds a wrapper between, so a perspective
// residual written on the ancestor is inert for the tilting card and the card keeps its own 800px default (hover area offset ~10px).
// The perspective belongs on the tilting element (its own persp-self field), so no residual `perspective` rule is written on the ancestor.
// Run: node tools/run-tests.mjs tests/fix-R188.test.mjs. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote', 'sgsMotion' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/container', title: 'Container', category: 'sgs', type: 'dynamic' }, { slug: 'sgs/card', title: 'Card', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ ...ext( 'sgs/container' ), ...ext( 'sgs/card' ) ],
} ) );
const W = [ 375, 768, 1440 ];
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const cal = { settings: {}, elements: Object.fromEntries( [ '' ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block' } ] ) ) ] ) ) };

// A wrapper (the draft's perspective element) holding a card the draft tilts with the pointer (Follow pointer on its hover state).
function world() {
	const tilt = { v: 1, elements: { root: { hover: { state: { values: { followPointer: true, maxAngle: 8 } } } } } };
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'wrap' }, { name: 'sgs/card', attributes: { sgsMotion: tilt }, ref: 'card' } ];
	const mk = ( i, parent ) => ( { index: i, name: flat[ i ].name, parent, node: flat[ i ], children: [], targets: [ { id: `${ i }:`, index: i, slot: '', finder: `f${ i }` } ] } );
	const nodes = [ mk( 0, null ), mk( 1, 0 ) ];
	nodes[ 0 ].children = [ nodes[ 1 ] ];
	const box = ( h ) => ( { rect: { x: 0, y: 0, w: 300, h }, styles: { display: 'block' }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( 200 ), '1:': box( 100 ) } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}

test( 'R188: an ancestor perspective over a pointer-tilting card is not written as a residual rule on the ancestor', () => {
	const w = world();
	const row = { node: 'wrap', block: 'sgs/container', slot: '', state: null, property: 'perspective', value: '1100px', reason: 'no-setting: no perspective setting on sgs/container paints ""; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting\'s measured effect reaches perspective on this element | 5 judges: nothing written' };
	residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: [ row ], calFor: () => cal, snapshot, scope: 'home', date: '2026-12-12' } );
	assert.equal( w.flat[ 0 ].attributes.sgsCustomCss, undefined, `expected no perspective rule on the wrapper, got ${ w.flat[ 0 ].attributes.sgsCustomCss }` );
} );
