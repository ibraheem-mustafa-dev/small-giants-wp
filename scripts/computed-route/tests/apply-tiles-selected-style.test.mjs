// A picked tile the draft draws with no tick, over a live tile that draws one, takes the selected style that has no tick:
// selectedStyle 'background' when the picked tile differs from the resting one by its ground, 'border' when only its border differs.
// A draft that draws a tick (the Indus enquiry form), a live tile with no tick and a style already saved write nothing new.
// Run: node tools/run-tests.mjs tests/apply-tiles-selected-style.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { tiles } from '../lib/apply-family-tiles.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const snapshot = loadSnapshot( path.join( HERE, '..', '..', '..', 'sites', 'indus-foods', 'theme-snapshot.json' ) );
const calFor = ( block ) => loadCalibration( FIXTURE_RECORDS, block, 'indus-foods' );
const at = ( f ) => ( { 1440: f } );
const tile = ( bg, borderColour, borderWidth ) => ( { 'background-color': bg, 'border-top-color': borderColour, 'border-top-width': borderWidth, 'box-shadow': 'none', color: 'rgb(44, 62, 80)', transform: 'none', translate: 'none', scale: 'none', rotate: 'none' } );
const tick = { position: 'static', display: 'flex', top: 'auto', width: '14px', color: 'rgb(255, 255, 255)', 'background-color': 'rgba(0, 0, 0, 0)', placement: 'inline-start' };
const cornerTick = { ...tick, position: 'absolute', placement: 'corner' };
const hiddenTick = { ...tick, display: 'none', placement: null };
// Mama's contact form: the cream pills rest at #FFFAF0 with a 2px cocoa border, the picked one is yellow; the draft draws no tick.
const MAMAS_REST = tile( 'rgb(255, 250, 240)', 'rgb(61, 43, 31)', '2px' );
const MAMAS_PICKED = tile( 'rgb(249, 207, 110)', 'rgb(61, 43, 31)', '2px' );
const read = ( { rest = MAMAS_REST, selected = MAMAS_PICKED, check } ) => ( {
	rest: { tile: rest, tplId: '49', dc: 'Page' },
	hover: { tile: rest },
	selected: { tile: selected, check },
	multi: false,
} );
const form = { block: 'sgs/form', attrs: {} };
const ctx = ( d, l, saved = {} ) => ( { target: { ref: 'cr-ref-x-1', tpl: 'Root/9#0' }, block: 'sgs/form-field-tiles', saved, recordsIndex: new Map(), calFor, db, snapshot, all: { blocks: { 'cr-ref-x-0': form } }, draft: at( { probes: d } ), live: at( { probes: l } ) } );
const items = ( d, l, saved ) => tiles.decide( ctx( d, l, saved ) );
const writes = ( list ) => list.filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes.map( ( w ) => [ w.attr, w.value ] ) );
const styleWrites = ( d, l, saved ) => writes( items( d, l, saved ) ).filter( ( w ) => 'selectedStyle' === w[ 0 ] );
const show = ( d, l ) => 'writes: ' + JSON.stringify( writes( items( d, l ) ) );

test( 'no tick in the draft (no element), a tick live, picked tile differs by ground: selectedStyle background', () => {
	const d = read( { check: null } );
	const l = read( { check: tick } );
	assert.deepEqual( styleWrites( d, l ), [ [ 'selectedStyle', 'background' ] ], show( d, l ) );
} );

test( 'no tick in the draft (element hidden), a corner tick live: selectedStyle background', () => {
	const d = read( { check: hiddenTick } );
	const l = read( { check: cornerTick } );
	assert.deepEqual( styleWrites( d, l ), [ [ 'selectedStyle', 'background' ] ], show( d, l ) );
} );

test( 'picked tile differs from rest only by its border: selectedStyle border', () => {
	const selected = tile( 'rgb(255, 250, 240)', 'rgb(249, 207, 110)', '3px' );
	const d = read( { selected, check: null } );
	const l = read( { selected, check: tick } );
	assert.deepEqual( styleWrites( d, l ), [ [ 'selectedStyle', 'border' ] ], show( d, l ) );
} );

test( 'picked tile differs by ground and border: background wins', () => {
	const selected = tile( 'rgb(249, 207, 110)', 'rgb(10, 126, 168)', '3px' );
	const d = read( { selected, check: null } );
	const l = read( { selected, check: tick } );
	assert.deepEqual( styleWrites( d, l ), [ [ 'selectedStyle', 'background' ] ], show( d, l ) );
} );

test( 'picked tile looks the same as rest (a lift or a shadow marks it): still the style with no tick', () => {
	const d = read( { selected: MAMAS_REST, check: null } );
	const l = read( { selected: MAMAS_REST, check: tick } );
	assert.deepEqual( styleWrites( d, l ), [ [ 'selectedStyle', 'background' ] ], show( d, l ) );
} );

test( 'control: the draft draws a tick too (the Indus enquiry form): no selectedStyle write, for a corner and an inline tick', () => {
	const indusRest = tile( 'rgb(247, 249, 250)', 'rgba(0, 0, 0, 0)', '2px' );
	const indusPicked = tile( 'rgb(10, 126, 168)', 'rgb(10, 126, 168)', '2px' );
	for ( const t of [ tick, cornerTick ] ) {
		const d = read( { rest: indusRest, selected: indusPicked, check: t } );
		assert.deepEqual( styleWrites( d, d ), [], show( d, d ) );
	}
});

test( 'control: the live tile draws no tick either: no selectedStyle write', () => {
	const d = read( { check: null } );
	assert.deepEqual( styleWrites( d, d ), [], show( d, d ) );
	assert.deepEqual( styleWrites( read( { check: hiddenTick } ), read( { check: hiddenTick } ) ), [] );
} );

test( 'control: the style is already saved and the tick still shows: reported as no-setting, not written again', () => {
	const d = read( { check: null } );
	const l = read( { check: tick } );
	const list = items( d, l, { selectedStyle: 'background' } );
	assert.deepEqual( writes( list ).filter( ( w ) => 'selectedStyle' === w[ 0 ] ), [] );
	assert.ok( list.some( ( i ) => 'no-setting' === i.status && 'selectedStyle' === i.prop ), JSON.stringify( list.map( ( i ) => [ i.status, i.prop ] ) ) );
} );

test( 'the write is checked: the live picked tile shows no tick afterwards', () => {
	const d = read( { check: null } );
	const l = read( { check: tick } );
	const op = items( d, l ).find( ( i ) => 'op' === i.status && 'selectedStyle' === i.prop );
	assert.ok( op, 'an op for selectedStyle' );
	assert.deepEqual( op.checks.map( ( c ) => [ c.prop, c.want, c.probe ] ), [ [ 'placement', null, [ 'selected', 'check' ] ] ] );
} );

// The pose is the whole move as a visitor sees it (translate and transform composed): a draft moves the picked pill by `transform`,
// the block's setting prints `translate`.
const posed = ( f, m ) => ( { ...f, pose: m } );
const STILL = 'matrix(1, 0, 0, 1, 0, 0)';
const LIFTED = 'matrix(1, 0, 0, 1, -2, -2)';
const moveWrites = ( d, l, saved ) => writes( items( d, l, saved ) ).filter( ( w ) => 'tileSelectedOffset' === w[ 0 ] );
const lifted = { ...posed( MAMAS_PICKED, LIFTED ), transform: 'matrix(1, 0, 0, 1, -2, -2)' };

test( 'a picked tile the draft lifts: tileSelectedOffset holds the move', () => {
	const d = read( { rest: posed( MAMAS_REST, STILL ), selected: lifted, check: null } );
	const l = read( { rest: posed( MAMAS_REST, STILL ), selected: posed( MAMAS_PICKED, STILL ), check: null } );
	assert.deepEqual( moveWrites( d, l ), [ [ 'tileSelectedOffset', { x: '-2px', y: '-2px' } ] ], show( d, l ) );
} );

test( 'a live picked tile already moved through translate reads as the same move: nothing written', () => {
	const d = read( { rest: posed( MAMAS_REST, STILL ), selected: lifted, check: null } );
	const l = read( { rest: posed( MAMAS_REST, STILL ), selected: { ...posed( MAMAS_PICKED, LIFTED ), translate: '-2px -2px' }, check: null } );
	assert.deepEqual( moveWrites( d, l ), [], show( d, l ) );
} );

test( 'a picked tile the draft keeps still over a live one that moves: the move is emptied', () => {
	const d = read( { rest: posed( MAMAS_REST, STILL ), selected: posed( MAMAS_PICKED, STILL ), check: null } );
	const l = read( { rest: posed( MAMAS_REST, STILL ), selected: { ...posed( MAMAS_PICKED, LIFTED ), translate: '-2px -2px' }, check: null } );
	assert.deepEqual( moveWrites( d, l, { tileSelectedOffset: { x: '-2px', y: '-2px' } } ), [ [ 'tileSelectedOffset', {} ] ], show( d, l ) );
} );
