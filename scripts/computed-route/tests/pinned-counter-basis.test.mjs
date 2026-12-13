// The pinned timeline's counter names the card nearest the centre when the draft's own script says so (Spec 48 FR-48-80,
// lib/motion-behaviour-settings.mjs::pinnedTimelineOf). The Indus draft's updatePins prints `String(best + 1)` and colours the year
// of the entry whose index is `best` in the active colour (`i === best`): one index, the card nearest the centre, so the counter is the
// block's `active` basis (`panelCounterBasis`) and not the pin's progress. Before this the counter was written with the default
// (progress) basis, so mid-scroll it could name another card than the one painted active (2026-12-13, Indus About: counter 02 / 05
// while the card nearest the centre was the fourth).
// Pure functions over the real Indus records (tests/fixtures/fix-R067/indus-pinned-records.json, the intake's records of updatePins)
// and the fact record's template. Mutation list: tests/pinned-counter-basis.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { recogniseBehaviour } from '../lib/motion-behaviours.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const RECORDS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R067', 'indus-pinned-records.json' ), 'utf8' ) ).records;
const RECORD = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R067', 'indus-story-heritage.record.json' ), 'utf8' ) );
const byId = ( id, list = RECORDS ) => list.find( ( r ) => r.id === id );
const COUNTER = byId( 'J-11' );
const settings = ( counter, records = RECORDS ) => ( recogniseBehaviour( counter, { records, template: RECORD.template ?? { elements: Object.fromEntries( Object.values( RECORD.elements ).map( ( e ) => [ e.template.key.replace( /^Indus Foods Website v2/, 'Indus Foods Website v2' ), e.template ] ) ) } } )?.blocks?.[ 'sgs/timeline' ] ?? [] );
const attrs = ( list ) => Object.fromEntries( list.map( ( x ) => [ x.attr, x.value ] ) );
const plain = ( id, over ) => ( { ...byId( id ), ...over } );

test( 'MUST FAIL: the counter that prints the index the active year is painted by counts the active entry (basis active)', () => {
	assert.deepEqual( attrs( settings( COUNTER ) ), { panelCounter: true, panelCounterFormat: 'padded-index-of-total', panelCounterBasis: 'active' } );
} );

test( 'negative controls: no colour write of the function compares the index, a different variable, another function, a write that is no colour, a counter with no index', () => {
	const without = ( drop ) => RECORDS.filter( ( r ) => ! drop.includes( r.id ) );
	const basis = ( records, counter = COUNTER ) => attrs( settings( counter, records ) ).panelCounterBasis;
	assert.equal( basis( without( [ 'J-09', 'J-10' ] ) ), undefined, 'no write marks an active entry: the counter follows the progress' );
	const other = ( id ) => plain( id, { source: { ...byId( id ).source, code: byId( id ).source.code.replace( 'best', 'other' ) }, properties: byId( id ).properties.map( ( q ) => ( { ...q, formula: String( q.formula ).replace( 'best', 'other' ) } ) ) } );
	assert.equal( basis( [ ...without( [ 'J-09', 'J-10' ] ), other( 'J-09' ), other( 'J-10' ) ] ), undefined, 'the entry painted active is another variable than the one the counter prints' );
	const moved = ( id ) => plain( id, { source: { ...byId( id ).source, function: 'elsewhere' } } );
	assert.equal( basis( [ ...without( [ 'J-09', 'J-10' ] ), moved( 'J-09' ), moved( 'J-10' ) ] ), undefined, 'a write of another function marks nothing the counter shares' );
	const notColour = ( id ) => plain( id, { properties: byId( id ).properties.map( ( q ) => ( { ...q, property: 'opacity' } ) ) } );
	assert.equal( basis( [ ...without( [ 'J-09', 'J-10' ] ), notColour( 'J-09' ), notColour( 'J-10' ) ] ), undefined, 'a comparison that paints no colour is no active mark' );
	const noIndex = plain( 'J-11', { source: { ...COUNTER.source, code: "cnt.textContent = String(Math.round(p * 5)).padStart(2, '0') + ' / 05'" } } );
	assert.equal( basis( RECORDS, noIndex ), undefined, 'a counter that prints no entry index follows the progress' );
	assert.deepEqual( attrs( settings( noIndex ) ), { panelCounter: true, panelCounterFormat: 'padded-index-of-total' }, 'the rest of the counter is written as before' );
} );
