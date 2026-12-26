// A write that changes the selected style writes every paint of the picked tile from the draft, not only what differed under
// the old style, and a tile's border is read on all four sides.
// Run: node tools/run-tests.mjs tests/apply-tiles-selected-paint.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { tiles } from '../lib/apply-family-tiles.mjs';
import { foldOps } from '../lib/apply-ops.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const snapshot = loadSnapshot( path.join( HERE, '..', '..', '..', 'sites', 'indus-foods', 'theme-snapshot.json' ) );
const calFor = ( block ) => loadCalibration( FIXTURE_RECORDS, block, 'indus-foods' );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const sides = ( part, list ) => Object.fromEntries( SIDES.map( ( s, i ) => [ `border-${ s }-${ part }`, Array.isArray( list ) ? list[ i ] : list ] ) );
const tile = ( bg, colour, width ) => ( { 'background-color': bg, ...sides( 'color', colour ), ...sides( 'width', width ), 'box-shadow': 'none', color: 'rgb(255, 255, 255)', transform: 'none', translate: 'none', scale: 'none', rotate: 'none' } );
const NAVY = 'rgb(30, 42, 60)';
const PALE = 'rgb(220, 227, 233)';
const corner = { position: 'absolute', display: 'flex', top: '4px', width: '14px', color: 'rgb(255, 255, 255)', 'background-color': 'rgba(0, 0, 0, 0)' };
const read = ( selected, check, rest = tile( 'rgb(255, 255, 255)', PALE, '1px' ) ) => ( { rest: { tile: rest, tplId: '1', dc: 'Page' }, hover: null, selected: { tile: selected, check }, multi: false } );
const at = ( f ) => ( { 1440: f } );
const run = ( d, l, saved = {} ) => tiles.decide( { target: { ref: 'cr-ref-x-1' }, block: 'sgs/form-field-tiles', saved, recordsIndex: new Map(), calFor, db, snapshot, all: { blocks: {} }, draft: at( { probes: d } ), live: at( { probes: l } ) } );
const saved = ( d, l, held = {} ) => {
	const ops = run( d, l, held ).filter( ( i ) => 'op' === i.status ).map( ( i ) => ( { ...i, postId: 1, ref: 'a' } ) );
	return [ ...foldOps( ops, { 1: { blocks: { a: { attrs: held } } } } ).get( 1 )?.values() ?? [] ][ 0 ]?.node.attributes ?? {};
};

// The draft's chosen reply pill is navy with a navy border all round; the live one, under the checkmark style, already reads
// that border colour at the top, so only the new style's own look would have left it pale.
const draft = read( tile( NAVY, NAVY, '1px' ), null );
const live = read( tile( NAVY, NAVY, [ '1px', '2px', '2px', '2px' ] ), corner );
const all = { desktop: { top: '2px', right: '2px', bottom: '2px', left: '2px' } };

test( 'a new selected style writes the picked border colour and ground the old style already painted right', () => {
	const got = saved( draft, live, { tileSelectedBorderWidth: all } );
	assert.equal( got.selectedStyle, 'background' );
	assert.equal( got.tileSelectedBorderColour, '#1E2A3C', JSON.stringify( got ) );
	assert.ok( got.tileSelectedBackgroundColour, JSON.stringify( got ) );
} );

test( 'every side of the picked border is written, over a saved box and over none', () => {
	for ( const held of [ { tileSelectedBorderWidth: all }, {} ] ) {
		const box = saved( draft, live, held ).tileSelectedBorderWidth;
		assert.deepEqual( Object.values( box?.desktop ?? {} ), [ '1px', '1px', '1px', '1px' ], JSON.stringify( box ) );
	}
} );

test( 'a side other than the top that differs is read', () => {
	const same = tile( NAVY, NAVY, '1px' );
	const got = saved( read( same, null ), read( tile( NAVY, NAVY, [ '1px', '1px', '3px', '1px' ] ), null ), { tileSelectedBorderWidth: { desktop: { top: '1px', right: '1px', bottom: '3px', left: '1px' } } } );
	assert.equal( got.tileSelectedBorderWidth.desktop.bottom, '1px', JSON.stringify( got ) );
} );

test( 'the style stays: a paint the live pick already shows is not written', () => {
	const tick = { ...corner };
	const picked = tile( NAVY, NAVY, '1px' );
	assert.deepEqual( run( read( picked, tick ), read( picked, tick ) ).filter( ( i ) => 'op' === i.status ), [] );
} );

test( 'draft sides of different colours: no setting holds them, and none is written', () => {
	const uneven = tile( NAVY, [ NAVY, NAVY, PALE, NAVY ], '1px' );
	const rows = run( read( uneven, corner ), read( tile( NAVY, PALE, '1px' ), corner ) );
	assert.deepEqual( rows.filter( ( i ) => 'op' === i.status ), [] );
	assert.match( rows.find( ( i ) => /border-top-color/.test( i.prop ) ).why, /different values/ );
} );
