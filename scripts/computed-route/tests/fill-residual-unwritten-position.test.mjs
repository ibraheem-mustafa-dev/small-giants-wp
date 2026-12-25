// The residual writer and offsets whose position it does not write: an offset without its position moves nothing, or moves the
// wrong box (labels floating off their drawing and widening the page). Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRow, residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/box', title: 'Box', category: 'sgs', type: 'dynamic' } ], block_attributes: ext( 'sgs/box' ) } ) );

const W = [ 375, 768, 1440 ];
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const TAG = '.b__tag';

function css( reason, painted = 'static' ) {
	const flat = [ { name: 'sgs/box', attributes: {}, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ TAG }`, index: 0, slot: TAG, finder: 'b' } ];
	const nodes = [ { index: 0, name: 'sgs/box', parent: null, node: flat[ 0 ], children: [], targets } ];
	const snap = ( x, y, position ) => ( { rect: { x, y, w: 40, h: 40 }, styles: { display: 'block', position }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { ...snap( 0, 0, 'relative' ), rect: { x: 0, y: 0, w: 300, h: 300 } }, [ `0:${ TAG }` ]: snap( 10, 10, 'absolute' ) } ] ) );
	const cal = { settings: {}, elements: Object.fromEntries( [ '', TAG ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', position: TAG === k ? painted : 'static' } ] ) ) ] ) ) };
	const unmapped = [ [ 'position', 'absolute', reason ], [ 'top', '10px', 'no-setting: no top setting' ], [ 'left', '10px', 'no-setting: no left setting' ], [ 'color', 'red', 'no-setting: no color setting' ] ].map( ( [ property, value, why ] ) => ( { node: 'n0', block: 'sgs/box', slot: TAG, state: null, property, value, reason: why } ) );
	residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped, calFor: () => cal, snapshot, scope: 'page', date: '2026-12-25' } );
	return flat[ 0 ].attributes.sgsCustomCss ?? '';
}

test( 'MUST FAIL: offsets are not written where the position is another pass\'s to write and none did', () => {
	const out = css( 'motion-only: a setting is named for it' );
	assert.doesNotMatch( out, /top:|left:/ );
	assert.match( out, /color: red/ );
} );

test( 'MUST FAIL: a position keyword a setting\'s choices cannot hold is judged as CSS, never left behind its offsets', () => {
	const out = css( 'shape: absolute is not one of none, top, bottom' );
	assert.ok( /position: absolute/.test( out ) === /top: 10px/.test( out ), out );
} );

test( 'negative control: a part the block already places keeps its offsets', () => {
	const out = css( 'reach-only: a setting is named for it', 'absolute' );
	assert.match( out, /top: 10px/ );
} );

test( 'MUST FAIL: a setting whose choices lack the position keyword is no home for it, so it is written as CSS', () => {
	const cal = { settings: { pin: { slot: TAG, property: 'position' } }, elements: {} };
	const row = { node: 'n0', block: 'sgs/box', slot: TAG, state: null, property: 'position', value: 'absolute', reason: 'shape: absolute is not one of none, top, bottom' };
	assert.equal( classifyRow( row, { calFor: () => cal, db } ).cls, 'residual' );
	assert.equal( classifyRow( { ...row, reason: 'no-setting: no position setting' }, { calFor: () => cal, db } ).cls, 'route' );
} );
