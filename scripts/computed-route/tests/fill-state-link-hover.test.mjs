// The theme's link hover colour (`styles.elements.link[':hover']`) is a hover look no calibration lists, since a block is measured with
// no link. On a link whose colour no resting setting of the block paints, the draft's resting colour is held on hover
// (Spec 48 FR-48-81, lib/fill-hover-cover.mjs::linkHoverLook).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [ { slug: 'link-hover', colour: { r: 111, g: 97, b: 82, a: 1 } } ], spacing: [], fontSizes: [] };
const rawSnapshot = { styles: { elements: { link: { ':hover': { color: { text: 'var:preset|color|link-hover' } } } } } };
const W = [ 375, 768, 1440 ];
const SVG = '.sgs-icon__link > .sgs-icon__shape > .sgs-icon__glyph > svg';
const INK = 'rgb(20, 20, 20)';
const cal = { elements: { '': {}, [ SVG ]: {} }, settings: {
	iconColour: { slot: SVG, slots: [ SVG ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], reaches: [ SVG ] },
	iconColourHover: { slot: SVG, slots: [ SVG ], property: 'color', state: 'hover', forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], reaches: [ '', SVG ] },
} };
const run = ( { tag = 'button', attributes = { linkUrl: '/my-account/' }, raw = rawSnapshot, colour = INK } = {} ) => {
	const attrs = { className: 'cr-ref-x-0', ...attributes };
	const tree = [ { name: 'sgs/icon', attributes: attrs, innerBlocks: [] } ];
	const rec = { index: 0, name: 'sgs/icon', targets: [ { id: 'root', slot: '' }, { id: 'svg', slot: SVG } ] };
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { root: { tag, styles: { color: colour } }, svg: { tag: 'svg', styles: { color: colour } } } ] ) ), states: Object.fromEntries( W.map( ( w ) => [ w, { looks: {} } ] ) ) };
	fillStates( { tree, nodes: [ rec ], reads, calFor: () => cal, db, snapshot, rawSnapshot: raw } );
	return tree[ 0 ].attributes;
};

test( 'MUST FAIL: an icon the block renders as a link holds its resting colour on hover, though the draft draws a button', () => {
	assert.ok( run().iconColourHover, 'the glyph would take the theme link hover colour' );
} );

test( 'MUST FAIL: an icon the draft draws as a link holds it too', () => {
	assert.ok( run( { tag: 'a', attributes: {} } ).iconColourHover );
} );

test( 'negative control: no link, no hold', () => {
	assert.equal( run( { attributes: {} } ).iconColourHover, undefined );
} );

test( 'negative control: a glyph with its own colour setting is never reached by the theme link hover', () => {
	assert.equal( run( { attributes: { linkUrl: '/x/', iconColour: 'ink' } } ).iconColourHover, undefined );
} );

test( 'negative control: a theme whose link hover is the resting colour changes nothing', () => {
	assert.equal( run( { colour: 'rgb(111, 97, 82)' } ).iconColourHover, undefined );
} );

test( 'negative control: a theme with no link hover colour changes nothing', () => {
	assert.equal( run( { raw: {} } ).iconColourHover, undefined );
} );
