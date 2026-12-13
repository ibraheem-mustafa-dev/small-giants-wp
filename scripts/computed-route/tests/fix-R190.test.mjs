// R190 (D9-d): a pinned timeline's entries carry opacity 0.942 and scale 0.992 read at ONE scroll position; the block's own
// proximity focus (panelProximityFocus) owns those values, so Fill settles the rows as owned by that setting instead of raising
// them to residual Custom CSS ("& .sgs-timeline__list > .sgs-timeline__entry { opacity: 0.942; ... scale: 0.992 }"). The ownership
// is the block's own `sgs.ownsCss` on that attribute (block.json), stored by the seeder in `block_attributes.owns_css`: the test
// reads it from a DB copy seeded from this checkout's block.json (tests/fixtures/owns-css-seeded-db.mjs), so it needs no reseed of
// the shared DB; once the shared DB is reseeded the same row is there.
// Real rows: Indus about, node cr-ref-about-37 (sgs/timeline, panelProximityFocus true). Run: node tools/run-tests.mjs tests/fix-R190.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { motionSettled } from '../lib/fill-motion-settle.mjs';
import { seededDb } from './fixtures/owns-css-seeded-db.mjs';

const db = seededDb();
test.after( () => db.close() );
const ENTRY = '.sgs-timeline__list > .sgs-timeline__entry';
const nodes = [ { index: 0, name: 'sgs/timeline', targets: [ { id: '0:', slot: '' }, { id: `0:${ ENTRY }`, slot: ENTRY } ] } ];
const row = ( property, value, extra = {} ) => ( { node: 'cr-ref-about-37', block: 'sgs/timeline', slot: ENTRY, property, value, state: null, reason: 'no-setting: no setting of sgs/timeline paints it on this part', ...extra } );
const rows = () => [ row( 'opacity', '0.942' ), row( 'scale', '0.992' ) ];
const run = ( attributes, unmapped = rows(), withDb = db ) => motionSettled( { unmapped, writes: [], nodes, flat: [ { ref: 'cr-ref-about-37', attributes } ], refOf: ( x ) => x.ref, mdb: { targetsOf: () => [] }, db: withDb, calFor: () => null, reads: null, rawSnapshot: null } );

test( 'R190: entry opacity and scale on a timeline with proximity focus are owned by that setting, not raised as residual CSS', () => {
	const r = run( { panelProximityFocus: true } );
	assert.deepEqual( r.unmapped.map( ( x ) => `${ x.property }: ${ x.value }` ), [], `expected opacity and scale settled as owned by the proximity focus, got raised: ${ r.unmapped.map( ( x ) => `${ x.property } ${ x.value }` ).join( ', ' ) }` );
	assert.deepEqual( r.answered.map( ( a ) => a.property ).sort(), [ 'opacity', 'scale' ] );
	assert.match( r.answered[ 0 ].settledDetail, /panelProximityFocus .*owns (opacity|scale)/ );
	assert.ok( r.answered.every( ( a ) => a.widths.length > 0 ), 'each answer names the widths it settles' );
} );

test( 'the ownership is the block.json row in the DB: block.json names the two properties on panelProximityFocus, and nothing else on the block owns them', () => {
	const owned = db.prepare( "SELECT attr_name, owns_css FROM block_attributes WHERE block_slug = 'sgs/timeline' AND owns_css IS NOT NULL" ).all();
	assert.deepEqual( owned.map( ( o ) => [ o.attr_name, JSON.parse( o.owns_css ) ] ), [ [ 'panelProximityFocus', [ 'opacity', 'scale' ] ] ] );
} );

test( 'negative controls: without proximity focus, with it off, for another property, for a state read or without a DB the rows stay raised', () => {
	assert.equal( run( {} ).unmapped.length, 2 );
	assert.equal( run( { panelProximityFocus: false } ).unmapped.length, 2 );
	const colour = run( { panelProximityFocus: true }, [ row( 'color', 'rgb(0, 0, 0)' ), row( 'transform', 'none' ) ] );
	assert.equal( colour.unmapped.length, 2, 'a property the setting does not own is not settled' );
	const hover = run( { panelProximityFocus: true }, [ row( 'opacity', '0.5', { state: 'hover' } ) ] );
	assert.equal( hover.unmapped.length, 1, 'a state read is not the resting value the setting draws' );
	assert.equal( run( { panelProximityFocus: true }, rows(), null ).unmapped.length, 2 );
	const other = run( { panelProximityFocus: true }, [ row( 'opacity', '0.5', { block: 'sgs/container' } ) ] );
	assert.equal( other.unmapped.length, 1, 'another block with no such setting keeps its rows' );
} );
