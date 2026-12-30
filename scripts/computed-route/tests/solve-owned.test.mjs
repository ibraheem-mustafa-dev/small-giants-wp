// Solve never writes over a setting the skeleton decided from the draft (a block's `decided`, carried to Solve in the
// surface's origin map): the edge strip a footer draws as its top border is no border on the draft's footer element, so a
// styling answer would otherwise take the border away again.
// Run: node --test tests/solve-owned.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeRound } from '../solve.mjs';
import { decidedByRef } from '../lib/solve-loop-body.mjs';
import { originMap } from '../lib/fill-skeleton.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const BORDER = { top: '5px', right: '0px', bottom: '0px', left: '0px' };
const cal = () => ( { elements: { '': {} }, settings: { borderWidth: { slot: '', property: 'border-width', sides: [ 'flat', 'device' ] }, fontSize: { slot: '', property: 'font-size' } } } );
const tree = () => [ { name: 'sgs/site-footer', attributes: { className: 'cr-ref-f-0', borderWidth: structuredClone( BORDER ) } } ];
const rows = [ { kind: 'style', key: 'border-top-width', draft: '0px', live: '5px', ref: 'cr-ref-f-0', path: '' } ];
const runAt = ( width ) => ( { state: 'opening', width, pairs: { foot: { draft: { styles: { 'border-top-width': '0px' } }, diffs: rows.map( ( r ) => ( { ...r } ) ) } } } );
const report = () => ( { runs: [ runAt( 375 ), runAt( 768 ), runAt( 1440 ) ] } );
const opts = { db, snapshot, log: [], stateMap: { opening: null }, calFor: cal, round: 1 };

test( 'MUST FAIL: a decided border is not written over; with nothing decided the same row is written', () => {
	const kept = tree();
	const r = writeRound( report(), kept, { ...opts, owned: { 'cr-ref-f-0': { borderWidth: structuredClone( BORDER ) } } } );
	assert.deepEqual( r.writes, [], 'no write' );
	assert.deepEqual( kept[ 0 ].attributes.borderWidth, BORDER, 'the decided border stays' );
	assert.deepEqual( Object.values( r.gaps ).map( ( g ) => g.code ), [ 'owned' ], 'reported as a decided setting' );
	const free = tree();
	const w = writeRound( report(), free, opts );
	assert.deepEqual( w.writes.map( ( x ) => x.attr ), [ 'borderWidth' ], 'negative control: undecided, Solve writes it' );
	assert.equal( free[ 0 ].attributes.borderWidth.desktop.top, '0px' );
	const other = tree();
	writeRound( report(), other, { ...opts, owned: { 'cr-ref-f-9': { borderWidth: structuredClone( BORDER ) } } } );
	assert.equal( other[ 0 ].attributes.borderWidth.desktop.top, '0px', 'another block\'s decided setting does not hold this one' );
} );

test( 'MUST FAIL: the origin map carries each node\'s decided settings, and Solve reads them by ref', () => {
	const nodes = [ { index: 0, node: { draftRef: { tpl: 'Root/1#0' }, decided: { borderWidth: BORDER } } }, { index: 1, node: { draftRef: { tpl: 'Root/2#0' } } } ];
	const map = originMap( nodes, { 0: 'cr-ref-f-0', 1: 'cr-ref-f-1' } );
	assert.deepEqual( map[ 'cr-ref-f-0' ].decided, { borderWidth: BORDER } );
	assert.equal( Object.hasOwn( map[ 'cr-ref-f-1' ], 'decided' ), false, 'a node that decided nothing carries none' );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'solve-owned-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'c', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'c', 'build', 'footer.origin.json' ), JSON.stringify( map ) );
	assert.deepEqual( decidedByRef( { repo, client: 'c', surface: 'footer' } ), { 'cr-ref-f-0': { borderWidth: BORDER } } );
	assert.deepEqual( decidedByRef( { repo, client: 'c', surface: 'header' } ), {}, 'no origin map, nothing decided' );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a stand-in Fill saved for another property of the draft is not written over, whichever Fill pass wrote it last', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'solve-owned-' ) );
	const save = ( stamp, writes ) => {
		const dir = path.join( repo, 'sites', 'c', 'build', 'qa', 'fill', 'cart', stamp );
		fs.mkdirSync( dir, { recursive: true } );
		fs.writeFileSync( path.join( dir, 'fill-report.json' ), JSON.stringify( { writes } ) );
	};
	const width = ( after, extra = {} ) => ( { node: 'cr-ref-c-3', attr: 'maxWidth', prop: 'max-width', after, ...extra } );
	save( '2026-12-01T00-00-00', [ width( { desktop: '90px' }, { standIn: 'width' } ) ] );
	save( '2026-12-02T00-00-00', [ width( { desktop: '140px' }, { standIn: 'width' } ), width( { desktop: '140px', mobile: '120px' } ), { node: 'cr-ref-c-5', attr: 'maxWidth', prop: 'max-width', after: { desktop: '420px' } } ] );
	const owned = decidedByRef( { repo, client: 'c', surface: 'cart' } );
	assert.deepEqual( owned, { 'cr-ref-c-3': { maxWidth: { desktop: '140px', mobile: '120px' } } }, 'the newest Fill\'s last value; a width the draft states as such is not held' );
	assert.deepEqual( decidedByRef( { repo, client: 'c', surface: 'header' } ), {}, 'another surface holds nothing' );
	const wide = [ { kind: 'style', key: 'max-width', draft: '100%', live: '140px', ref: 'cr-ref-c-3', path: '' } ];
	const at = ( width_ ) => ( { state: 'opening', width: width_, pairs: { logo: { draft: { styles: { 'max-width': '100%' } }, diffs: wide.map( ( r ) => ( { ...r } ) ) } } } );
	const picture = () => [ { name: 'sgs/media', attributes: { className: 'cr-ref-c-3', maxWidth: { desktop: '140px', mobile: '120px' } } } ];
	const widthCal = () => ( { elements: { '': {} }, settings: { maxWidth: { slot: '', property: 'max-width' } } } );
	const go = ( tree_, o ) => writeRound( { runs: [ at( 375 ), at( 768 ), at( 1440 ) ] }, tree_, { ...opts, calFor: widthCal, ...o } );
	const free = picture();
	assert.deepEqual( go( free, {} ).writes.map( ( w ) => w.attr ), [ 'maxWidth' ], 'negative control: not held, Solve writes the draft\'s own ceiling' );
	const held = picture();
	assert.deepEqual( go( held, { owned } ).writes, [], 'held, nothing is written' );
	assert.deepEqual( held[ 0 ].attributes.maxWidth, { desktop: '140px', mobile: '120px' } );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a padding Fill worked out is not written back to the draft\'s; a plain copied padding stays Solve\'s to correct', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'solve-owned-' ) );
	const dir = path.join( repo, 'sites', 'c', 'build', 'qa', 'fill', 'home', '2026-12-01T00-00-00' );
	fs.mkdirSync( dir, { recursive: true } );
	const saved = { mobile: { top: '6px', right: '37px', bottom: '14px', left: '3px' } };
	const record = ( node, extra = {} ) => ( { node, attr: 'padding', prop: 'padding-left', after: saved, ...extra } );
	fs.writeFileSync( path.join( dir, 'fill-report.json' ), JSON.stringify( { writes: [ record( 'cr-ref-c-7', { standIn: 'padding-left' } ), record( 'cr-ref-c-8' ) ] } ) );
	const owned = decidedByRef( { repo, client: 'c', surface: 'home' } );
	assert.deepEqual( owned, { 'cr-ref-c-7': { padding: saved } } );
	const padRows = ( ref ) => [ { kind: 'style', key: 'padding-left', draft: '20px', live: '3px', ref, path: '' } ];
	const padAt = ( ref ) => ( width ) => ( { state: 'opening', width, pairs: { row: { draft: { styles: { 'padding-left': '20px' } }, diffs: padRows( ref ) } } } );
	const padCal = () => ( { elements: { '': {} }, settings: { padding: { slot: '', property: 'padding', sides: [ 'flat', 'device' ] } } } );
	const go = ( ref ) => {
		const picture = [ { name: 'sgs/container', attributes: { className: ref, padding: structuredClone( saved ) } } ];
		return writeRound( { runs: [ 375, 768, 1440 ].map( padAt( ref ) ) }, picture, { ...opts, calFor: padCal, owned } ).writes.map( ( w ) => w.attr );
	};
	assert.deepEqual( go( 'cr-ref-c-7' ), [], 'worked out: held' );
	assert.deepEqual( [ ...new Set( go( 'cr-ref-c-8' ) ) ], [ 'padding' ], 'copied: Solve still corrects it' );
	fs.rmSync( repo, { recursive: true, force: true } );
} );
