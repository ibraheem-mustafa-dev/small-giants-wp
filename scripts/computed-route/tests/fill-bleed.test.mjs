// A full-bleed element's `width: 100vw` is held by its margin setting's end side, not a Custom CSS rule (lib/fill-bleed.mjs,
// called from lib/fill-residual-css.mjs::residualCssWrites): the Indus About timeline stage declares margin-left
// calc(50% - 50vw) and width 100vw; the route writes the start margin as that rule (lib/resolve.mjs::fluidForm), and the finished
// About builds the same section with sgs/container margin left and right calc(50% - 50vw), no width rule. A box whose width is
// auto fills its container less its margins, so the end margin `100% - 100vw - start` leaves it exactly the viewport wide.
// Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bleedMargin, endMarginFor } from '../lib/fill-bleed.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const BLEED = 'calc(50% - 50vw)';
const spans = { 1440: { x: 0, w: 1440 } };
const ok = ( extra = {} ) => bleedMargin( { prop: 'width', values: { 1440: '100vw' }, margin: { desktop: { left: BLEED } }, paintWidth: () => 'auto', rects: spans, ...extra } );

test( 'MUST FAIL: the viewport width beside a viewport start margin becomes the end margin', () => {
	assert.deepEqual( ok(), { attr: 'margin', value: { desktop: { left: BLEED, right: BLEED } } } );
} );

test( 'endMarginFor: the symmetric bleed is its own answer; any other start takes the exact general form', () => {
	assert.equal( endMarginFor( 'calc(50%  -  50vw)' ), BLEED );
	assert.equal( endMarginFor( 'calc(-50vw + 50%)' ), 'calc(100% - 100vw - (calc(-50vw + 50%)))' );
} );

test( 'negative controls: no end margin where any condition fails', () => {
	assert.equal( ok( { prop: 'max-width' } ), null, 'another property' );
	assert.equal( ok( { state: 'hover' } ), null, 'a state' );
	assert.equal( ok( { values: { 1440: '1200px' } } ), null, 'not a viewport width' );
	assert.equal( ok( { values: { 1440: '50vw' } } ), null, 'half the viewport' );
	assert.equal( ok( { margin: { desktop: { left: '-100px' } } } ), null, 'a pixel start margin is no viewport rule' );
	assert.equal( ok( { margin: undefined } ), null, 'no margin written' );
	assert.equal( ok( { margin: { desktop: { left: BLEED }, mobile: { right: '0px' } } } ), null, 'an end margin is already held' );
	assert.equal( ok( { paintWidth: () => '100%' } ), null, 'the block sizes the element itself' );
	assert.equal( ok( { rects: { 1440: { x: 0, w: 1200 } } } ), null, 'the draft box does not span the screen' );
	assert.equal( ok( { rects: { 1440: { x: 120, w: 1440 } } } ), null, 'the draft box does not start at the screen edge' );
	assert.equal( ok( { rects: {} } ), null, 'no rendered box read' );
} );

// Through the residual pass: the width row is answered by the margin, and no Custom CSS rule holds it.
const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/box', title: 'Box', category: 'sgs', type: 'dynamic' } ], block_attributes: [ ...ext( 'sgs/box' ), { block_slug: 'sgs/box', attr_name: 'margin', attr_type: 'object', css_property: 'margin', role: 'spacing' } ] } ) );
const cal = ( width ) => ( { settings: {}, elements: { '': { 1440: { display: 'block', width } } } } );
function run( { width = 'auto', rect = { x: 0, y: 0, w: 1440, h: 400 } } = {} ) {
	const flat = [ { name: 'sgs/box', attributes: { margin: { desktop: { left: BLEED } } }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/box', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' } ] } ];
	const reads = { widths: { 1440: { '0:': { rect, styles: { display: 'block', width: '1440px' }, layoutDisplay: 'block' } } }, sweep: {} };
	const row = { node: 'n0', block: 'sgs/box', slot: '', state: null, property: 'width', value: '100vw', values: { 1440: '100vw' }, reason: 'no-setting: sgs/box has no setting for width; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting\'s measured effect reaches width on this element | 5 judges: nothing written' };
	const r = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, db, unmapped: [ row ], calFor: () => cal( width ), snapshot: { palette: [], spacing: [], fontSizes: [] }, scope: 'about', date: '2026-12-09' } );
	return { r, attrs: flat[ 0 ].attributes };
}

test( 'MUST FAIL THROUGH THE RESIDUAL PASS: the width is held by margin right, with no Custom CSS rule', () => {
	const { r, attrs } = run();
	assert.deepEqual( attrs.margin, { desktop: { left: BLEED, right: BLEED } } );
	assert.equal( attrs.sgsCustomCss, undefined );
	assert.equal( r.writes.filter( ( w ) => 'bleed-margin' === w.how ).length, 1 );
	assert.equal( r.answered.length, 1 );
} );

test( 'negative control through the residual pass: a block that sizes the element keeps the Custom CSS rule', () => {
	const { attrs } = run( { width: '100%' } );
	assert.deepEqual( attrs.margin, { desktop: { left: BLEED } } );
	assert.match( attrs.sgsCustomCss || '', /width: 100vw/ );
} );
