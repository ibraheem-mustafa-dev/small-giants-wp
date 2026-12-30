// The width ladder's last rung (lib/fill-width-ladder.mjs, rung 4) for a grid no setting holds: where the draft declares an auto-fill or
// auto-fit track list at every read width, the rule is that list over every width (lib/fill-auto-tracks.mjs), not a window of
// proportional tracks round each step of the sweep, which puts each flip of the column count within 16px of the draft's. Real inputs: the
// Eye Care mega menu list's declared list and tier reads; controls: a fixed count and a list that differs between widths keep the windows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLadderWrites } from '../lib/fill-width-ladder.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const AUTO = 'repeat(auto-fill, minmax(150px, 1fr))';
const columns = ( w ) => Math.max( 1, Math.floor( ( w - 104 + 20 ) / 170 ) );
const tracks = ( w ) => Array.from( { length: columns( w ) }, () => `${ Math.round( ( ( w - 104 - 20 * ( columns( w ) - 1 ) ) / columns( w ) ) * 1000 ) / 1000 }px` ).join( ' ' );
const sweep = Array.from( { length: 101 }, ( _, i ) => 320 + i * 16 ).map( ( width ) => ( { width, value: tracks( width ) } ) );

function ladder( { declared = AUTO, flow = {}, read = tracks } = {} ) {
	const flat = [ { name: 'sgs/timeline', attributes: {}, ref: 'n0' } ];
	const id = '0:';
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, node: flat[ 0 ], children: [], targets: [ { id, index: 0, slot: '', finder: 'x' } ] } ];
	const values = Object.fromEntries( W.map( ( w ) => [ w, read( w ) ] ) );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { [ id ]: { rect: { x: 0, y: 0, w: 700, h: 300 }, layoutDisplay: 'grid', styles: { display: 'grid', 'grid-template-columns': values[ w ] } } } ] ) );
	const row = { node: 'n0', block: 'sgs/timeline', slot: '', property: 'grid-template-columns', value: JSON.stringify( values ), reason: 'no-setting: no grid-template-columns setting on the root paints ""' };
	const reads = { widths, declared: Object.fromEntries( W.map( ( w ) => [ w, { [ id ]: { 'grid-template-columns': 'function' === typeof declared ? declared( w ) : declared, ...flow } } ] ) ), sweep: { [ id ]: { 'grid-template-columns': sweep } } };
	const out = widthLadderWrites( { earlier: [], nodes, flat, refOf: ( n ) => n.ref, reads, db, unmapped: [ row ], calFor: () => null, scope: 'home', date: '2026-12-21', resolver: () => ( { status: 'gap', gap: 'no-setting', detail: '' } ) } );
	return { out, css: String( flat[ 0 ].attributes.sgsCustomCss ?? '' ), note: String( flat[ 0 ].attributes.sgsCustomCssNote ?? '' ) };
}

test( 'MUST FAIL: a declared auto-fill list is written once over every width, with the row flow the proportional rule also states', () => {
	const { out, css } = ladder();
	assert.equal( css, `& { grid-template-columns: ${ AUTO }; grid-auto-flow: row; }` );
	assert.ok( ! /@media/.test( css ) );
	assert.equal( out.answered.length, 1 );
	assert.equal( out.unmapped.length, 0 );
} );

test( 'MUST FAIL: the label and the rule hold the declared list also where a read track list is no px list (no proportions to state)', () => {
	const { css, note } = ladder( { read: ( w ) => ( 375 === w ? 'none' : tracks( w ) ) } );
	assert.equal( css, `& { grid-template-columns: ${ AUTO }; grid-auto-flow: row; }` );
	assert.ok( note.includes( AUTO ), note );
} );

test( 'negative control: a fixed track count keeps the windows of proportional tracks', () => {
	const { css } = ladder( { declared: ( w ) => `repeat(${ columns( w ) }, minmax(0px, 1fr))` } );
	assert.match( css, /@media/ );
	assert.match( css, /repeat\(\d, minmax\(0, 1fr\)\)/ );
} );

test( 'negative control: an auto-fill list at some widths only keeps the windows', () => {
	const { css } = ladder( { declared: ( w ) => ( 1440 === w ? 'repeat(7, minmax(0px, 1fr))' : AUTO ) } );
	assert.match( css, /@media/ );
} );

test( 'a draft that declares another flow keeps the block\'s own: the list is written without the row flow', () => {
	const { css } = ladder( { flow: { 'grid-auto-flow': 'column' } } );
	assert.equal( css, `& { grid-template-columns: ${ AUTO }; }` );
} );
