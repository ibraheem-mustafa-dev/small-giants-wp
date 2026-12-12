// The residual Custom CSS writer on a node whose root is the same draft element as the root of the block above it
// (lib/fill-residual-css.mjs::heldByParent, Spec 48 FR-48-109). Real case: Mama's product page's "baked with love" ribbon, one draft
// element (position absolute, left 0px, bottom 22%) that the skeleton gives as a layer block (sgs/decorative-image) with a text block
// inside it at the same element. Fill wrote the position and offsets as the layer's own settings (positionLeft, positionBottom), and
// the text's rows for the same properties, which no setting of sgs/text paints, became a Custom CSS rule on the text that drew the
// position a second time inside the layer. The rows are settled as held by the layer; every other row, a text that is its own box, a
// value the layer does not hold, and a row of a part inside the text keep the rule. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const LAYER = 'sgs/decorative-image';
const TEXT = 'sgs/text';
const layerCal = ( { position = 'absolute' } = {} ) => ( {
	settings: {
		positionLeft: { slot: '', slots: [ '' ], property: 'left', state: null, reachedAt: W, effects: [] },
		positionBottom: { slot: '', slots: [ '' ], property: 'bottom', state: null, reachedAt: W, effects: [] },
	},
	elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', position, left: 'auto', bottom: 'auto' } ] ) ) },
} );
const textCal = { settings: {}, elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', position: 'static', left: 'auto', bottom: 'auto' } ] ) ) } };
const reason = ( p ) => `no-setting: no ${ p } setting on ${ TEXT } paints ""; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;

// A layer node (index 0) holding a text node (index 1); `same`: the text's root reads the layer's draft element, else a box inside it.
function world( { layerAttrs = { positionLeft: '0px', positionBottom: '22%' }, same = true } = {} ) {
	const flat = [ { name: LAYER, attributes: { ...layerAttrs }, ref: 'n0' }, { name: TEXT, attributes: {}, ref: 'n1' } ];
	const targets = [ [ { id: '0:', index: 0, slot: '', finder: 'a' } ], [ { id: '1:', index: 1, slot: '', finder: 'b' } ] ];
	const nodes = [ { index: 0, name: LAYER, parent: null, node: flat[ 0 ], children: [ 1 ], targets: targets[ 0 ] }, { index: 1, name: TEXT, parent: 0, node: flat[ 1 ], children: [], targets: targets[ 1 ] } ];
	const box = ( x, w ) => ( { rect: { x, y: 0, w, h: 40 }, styles: { display: 'block', position: 'absolute' }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( 0, 300 ), '1:': box( same ? 0 : 12, same ? 300 : 280 ) } ] ) );
	const declared = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { left: '0px', bottom: '22%' }, '1:': { left: '0px', bottom: '22%' } } ] ) );
	return { flat, nodes, reads: { widths, declared, sweep: {} }, refOf: ( n ) => n.ref };
}
const row = ( property, value, slot = '' ) => ( { node: 'n1', block: TEXT, slot, state: null, property, value, reason: reason( property ) } );
const run = ( w, rows, cals = { [ LAYER ]: layerCal(), [ TEXT ]: textCal } ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: ( block ) => cals[ block ] ?? null, snapshot, scope: 'home', date: '2026-12-10' } );
const css = ( w ) => w.flat[ 1 ].attributes.sgsCustomCss;
const ribbon = () => [ row( 'position', 'absolute' ), row( 'left', '0px' ), row( 'bottom', '22%' ) ];

test( 'MUST FAIL: the ribbon text\'s position and offsets are held by the layer that places the one draft element, so no rule is written on the text', () => {
	const w = world();
	const r = run( w, ribbon() );
	assert.equal( css( w ), undefined, 'no position rule on the text inside the layer' );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 3 );
	assert.match( r.answered.find( ( a ) => 'left' === a.property )?.settledDetail ?? '', /positionLeft holds it on sgs\/decorative-image/ );
	assert.match( r.answered.find( ( a ) => 'bottom' === a.property )?.settledDetail ?? '', /positionBottom holds it on sgs\/decorative-image/ );
	assert.match( r.answered.find( ( a ) => 'position' === a.property )?.settledDetail ?? '', /its look draws it on sgs\/decorative-image/ );
	assert.ok( r.notes.some( ( n ) => /positionBottom holds it there/.test( n ) ) );
} );

test( 'negative control: a text that is its own box inside the layer places itself, so it keeps its rule', () => {
	const w = world( { same: false } );
	run( w, ribbon() );
	assert.match( css( w ), /position: absolute/ );
	assert.match( css( w ), /left: 0px/ );
	assert.match( css( w ), /bottom: 22%/ );
} );

test( 'negative control: an offset the layer holds at another value, or does not hold, stays a rule; the position follows the layer\'s own paint', () => {
	const other = world( { layerAttrs: { positionLeft: '8px', positionBottom: '22%' } } );
	run( other, ribbon() );
	assert.match( css( other ), /left: 0px/, 'the layer holds 8px, the text states 0px' );
	assert.doesNotMatch( css( other ), /bottom:/, 'the bottom the layer holds is held' );
	const unset = world( { layerAttrs: {} } );
	run( unset, [ row( 'left', '0px' ) ] );
	assert.match( css( unset ), /left: 0px/, 'a layer holding no offset holds nothing' );
	const flow = world();
	const answered = run( flow, [ row( 'position', 'absolute' ) ], { [ LAYER ]: layerCal( { position: 'relative' } ), [ TEXT ]: textCal } ).answered;
	assert.equal( answered.length, 0, 'a layer that is not drawn absolute holds no absolute position' );
} );

test( 'negative control: a row of a part inside the text, or a property that is not a placement, is not the layer\'s', () => {
	const w = world();
	run( w, [ row( 'left', '0px', '.t__inner' ), row( 'font-size', '13px' ) ] );
	assert.doesNotMatch( css( w ) ?? '', /left: 0px/ );
} );
