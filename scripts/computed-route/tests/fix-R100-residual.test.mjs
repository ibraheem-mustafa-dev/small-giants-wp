// R100 hazard check: with a dot layer (lib/skeleton-current-slide.mjs::controlSlots) the dot button's own slot is read at the draft
// dot as well as the painted dot (::before). The draft dot's width could reach the residual pass for the button's box and swallow
// the painted dot's; it does not, because a rule on one copy of a repeated part (:nth-of-type) is refused. So the button's box is
// written only by a setting that paints it, never by a Custom CSS rule, and the painted dot's width stays with its setting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const BUTTON = '.dots > .dot:nth-of-type(1)';
const DOT = `${ BUTTON }::before`;
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/slider', title: 'Slider', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		...[ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: 'sgs/slider', attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) ),
		{ block_slug: 'sgs/slider', attr_name: 'dotSize', attr_type: 'object', css_property: 'width', role: 'spacing' },
	],
} ) );
const W = [ 375, 768, 1440 ];
const cal = { settings: { dotSize: { slot: DOT, slots: [ DOT ], property: 'width', state: null, reachedAt: W, effects: [] } }, elements: {} };
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const gap = ( p ) => `no-setting: sgs/slider has no setting for ${ p }; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;

// One slider node reading the given slots at one draft element; `slots` are the targets, `rows` the unmapped width rows.
function pass( slots ) {
	const flat = [ { name: 'sgs/slider', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/slider', parent: null, node: flat[ 0 ], children: [], targets: slots.map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot } ) ) } ];
	const read = { rect: { x: 0, y: 0, w: 8, h: 8 }, styles: { display: 'flex' }, layoutDisplay: 'flex', el: '0.1' };
	const widths = Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( slots.map( ( s ) => [ `0:${ s }`, read ] ) ) ] ) );
	const unmapped = slots.map( ( slot ) => ( { node: 'n0', block: 'sgs/slider', slot, state: null, property: 'width', value: '8px', reason: gap( 'width' ) } ) );
	const r = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped, calFor: () => cal, snapshot, scope: 'home', date: '2026-12-13' } );
	return { r, css: String( flat[ 0 ].attributes.sgsCustomCss ?? '' ) };
}

test( 'R100: the dot button\'s own width row is never a Custom CSS rule on one dot copy, so it cannot take the painted dot\'s width', () => {
	const { r, css } = pass( [ BUTTON, DOT ] );
	assert.ok( ! /width/.test( css ), `no width rule is written on a dot copy: ${ css }` );
	assert.ok( r.refused.some( ( x ) => x.slot === BUTTON && /one copy of a repeated part/.test( x.reason ) ), JSON.stringify( r.refused ) );
} );

test( 'R100 negative control: the same button reached by a path that names no single copy keeps its width rule', () => {
	const { css } = pass( [ '.dots > .dot' ] );
	assert.match( css, /width: 8px/ );
} );
