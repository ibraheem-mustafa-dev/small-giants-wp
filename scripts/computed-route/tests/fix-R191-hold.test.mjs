// Card R191, offline half: a held state value is written only together with the resting value it holds against. Indus About's timeline
// list read gold at 1440 alone (the draft draws the strip at the other widths), so lib/fill-state.mjs::holdDefaults wrote textColourHover =
// the draft's gold to hold the block's own hover colour off, while the resting colour row of the same element was left open by the main
// pass (its per-width shape goes to the width ladder later): the clone showed slate at rest and gold on hover (the LIVE test
// tests/fix-R191.test.mjs, which needs a rerun). The calibration is the sgs/timeline record's colour settings
// (tests/fixtures/fix-R191/timeline.calibration.json). Mutation list: tests/fix-R191-hold.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb, settingStates } from '../lib/db.mjs';
import { holdDefaults, interactionStates } from '../lib/fill-state.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const cal = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R191', 'timeline.calibration.json' ), 'utf8' ) );
const db = openDb();
const GOLD = 'rgb(216, 202, 80)';
const LIST = '.sgs-timeline__list';

// A hold of the target at `slot` that the draft reads gold at 1440 alone; `open` the main pass's unmapped rows.
function hold( { slot = LIST, widths = { 1440: GOLD }, open = [], attributes = {} } = {} ) {
	const target = { id: 't0', slot, finder: {}, state: null };
	const rec = { name: 'sgs/timeline', index: 0, targets: [ target ] };
	const node = { name: 'sgs/timeline', attributes: { ...attributes } };
	const reads = { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t0: widths[ w ] ? { styles: { color: widths[ w ] }, tag: 'ul' } : { missing: true } } ] ) ), declared: {} };
	const r = holdDefaults( { node, ref: 'n0', rec, target, cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, reads, drafts: new Map(), held: settingStates( db, 'sgs/timeline' ), interaction: interactionStates( db ), taken: new Map(), open } );
	return { node, ...r };
}
const row = ( over = {} ) => ( { node: 'n0', block: 'sgs/timeline', slot: LIST, property: 'color', value: JSON.stringify( { 1440: GOLD } ), reason: 'per-width: the draft states it at 1440 alone', ...over } );

test( 'harness: with nothing open the hold is written (the card\'s starting point)', () => {
	const r = hold();
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'textColourHover' ] );
	assert.equal( r.node.attributes.textColourHover, '#D8CA50' );
} );

test( 'MUST FAIL: no hover colour is written beside a resting colour the main pass left open; a default-state gap row says so', () => {
	const r = hold( { open: [ row() ] } );
	assert.deepEqual( r.writes, [], `wrote ${ JSON.stringify( r.writes.map( ( w ) => w.attr ) ) }` );
	assert.equal( r.node.attributes.textColourHover, undefined );
	const gap = r.unmapped.find( ( u ) => 'color' === u.property && 'hover' === u.state );
	assert.ok( gap, 'a default-state gap row for the colour on hover' );
	assert.match( gap.reason, /^default-state: sgs\/timeline changes color on hover by itself/ );
	assert.match( gap.reason, /only with the resting value it holds against/ );
	assert.equal( gap.slot, LIST );
} );

test( 'MUST FAIL: the same at the root, where the resting row is open on the root', () => {
	const r = hold( { slot: '', open: [ row( { slot: '' } ) ] } );
	assert.deepEqual( r.writes, [] );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property && 'hover' === u.state && /only with the resting value/.test( u.reason ) ) );
} );

test( 'negative controls: an open row of another property, another node, another element, or a state look holds nothing back', () => {
	for ( const o of [ { property: 'background-color' }, { node: 'n1' }, { slot: '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)' }, { state: 'hover' } ] ) {
		const r = hold( { open: [ row( o ) ] } );
		assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'textColourHover' ], `open row ${ JSON.stringify( o ) } must not stop the hold` );
	}
} );

test( 'negative control: a hover value a declared look already wrote is never replaced by a hold, open row or not', () => {
	const r = hold( { open: [ row() ], attributes: { textColourHover: '#111111' } } );
	assert.equal( r.node.attributes.textColourHover, '#111111' );
} );
