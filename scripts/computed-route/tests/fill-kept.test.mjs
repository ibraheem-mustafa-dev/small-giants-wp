// A setting one of Fill's post-passes wrote from another draft element than the one Solve's pair reads is kept: the draft's burger
// button pulls itself to the screen edge with margin-left -8px, Fill writes that as the nav block's own margin, and Solve, which
// reads the nav element's margin (0), would write the 0 back. The write reaches Solve as a decided setting through the origin map.
// Run: node --test tests/fill-kept.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeRound } from '../solve.mjs';
import { decidedByRef } from '../lib/solve-loop-body.mjs';
import { keptByRef, withKept, KEPT_HOWS } from '../lib/fill-kept.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const MARGIN = { tablet: { left: '-8px' } };
const cal = () => ( { elements: { '': {} }, settings: { margin: { slot: '', property: 'margin' } } } );
const nodes = () => [ { name: 'sgs/nav-bar-menu', attributes: { className: 'cr-ref-h-4', margin: structuredClone( MARGIN ) } } ];
const rows = [ { kind: 'style', key: 'margin-left', draft: '0px', live: '-8px', ref: 'cr-ref-h-4', path: '' } ];
const runAt = ( width ) => ( { state: 'opening', width, pairs: { nav: { draft: { styles: { 'margin-left': '0px' } }, diffs: rows.map( ( r ) => ( { ...r } ) ) } } } );
const report = () => ( { runs: [ runAt( 375 ), runAt( 768 ), runAt( 1440 ) ] } );
const opts = { db, snapshot, log: [], stateMap: { opening: null }, calFor: cal, round: 1 };
const write = ( how, extra = {} ) => ( { node: 'cr-ref-h-4', index: 0, block: 'sgs/nav-bar-menu', slot: '.toggle-wrap > .burger', prop: 'margin-left', attr: 'margin', how, ...extra } );

test( 'MUST FAIL: a margin Fill moved from a part onto the block is kept, so Solve does not write the root element\'s 0 over it', () => {
	const kept = keptByRef( [ write( 'part-margin' ) ], nodes() );
	assert.deepEqual( kept, { 'cr-ref-h-4': { margin: MARGIN } } );
	const held = nodes();
	const r = writeRound( report(), held, { ...opts, owned: kept } );
	assert.deepEqual( r.writes, [], 'no write' );
	assert.deepEqual( held[ 0 ].attributes.margin, MARGIN, 'the burger stays pulled to the edge' );
	assert.deepEqual( Object.values( r.gaps ).map( ( g ) => g.code ), [ 'owned' ] );
	const free = nodes();
	const w = writeRound( report(), free, opts );
	assert.deepEqual( w.writes.map( ( x ) => x.attr ), [ 'margin' ], 'negative control: nothing kept, Solve writes the 0' );
	assert.equal( free[ 0 ].attributes.margin.tablet.left, '0px' );
} );

test( 'MUST FAIL: the kept value is the one the node holds when Fill finishes, and only the listed passes keep one', () => {
	const later = nodes();
	later[ 0 ].attributes.margin = { tablet: { left: '-8px' }, mobile: { left: '-8px' } };
	assert.deepEqual( keptByRef( [ write( 'part-margin' ) ], later )[ 'cr-ref-h-4' ].margin, later[ 0 ].attributes.margin, 'a later pass\'s extension is kept too' );
	for ( const how of [ 'tiers', 'single', 'width-ladder', 'dimension', 'motion', 'decided' ] ) {
		assert.deepEqual( keptByRef( [ write( how ) ], nodes() ), {}, `${ how } is an ordinary write: Solve may correct it` );
	}
	assert.deepEqual( [ ...KEPT_HOWS ].sort(), [ 'grid-cells', 'held-band', 'host-sole-child', 'part-margin' ] );
	const gone = nodes();
	delete gone[ 0 ].attributes.margin;
	assert.deepEqual( keptByRef( [ write( 'part-margin' ) ], gone ), {}, 'a setting the node no longer holds keeps nothing' );
	assert.deepEqual( keptByRef( [ write( 'host-sole-child', { attr: 'margin' } ), write( 'held-band' ) ], nodes() ), { 'cr-ref-h-4': { margin: MARGIN } } );
} );

test( 'MUST FAIL: kept settings join the origin map beside the skeleton\'s decided ones, and Solve reads them by ref', () => {
	const origin = { 'cr-ref-h-4': { tpl: 'Root/15#0', decided: { burgerSize: 22 } }, 'cr-ref-h-5': { tpl: 'Root/16#0' } };
	withKept( origin, { 'cr-ref-h-4': { margin: MARGIN }, 'cr-ref-h-9': { margin: MARGIN }, 'cr-ref-h-5': { padding: { desktop: { top: '1px' } } } } );
	assert.deepEqual( origin[ 'cr-ref-h-4' ].decided, { burgerSize: 22, margin: MARGIN }, 'the skeleton\'s decision stays' );
	assert.deepEqual( origin[ 'cr-ref-h-5' ].decided, { padding: { desktop: { top: '1px' } } } );
	assert.equal( Object.hasOwn( origin, 'cr-ref-h-9' ), false, 'a node with no origin entry gets none' );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-kept-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'c', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'c', 'build', 'header.origin.json' ), JSON.stringify( origin ) );
	assert.deepEqual( decidedByRef( { repo, client: 'c', surface: 'header' } )[ 'cr-ref-h-4' ], { burgerSize: 22, margin: MARGIN } );
	fs.rmSync( repo, { recursive: true, force: true } );
	assert.match( fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' ), /withKept\( origin, keptByRef\( writes, flat, nodes, refOf \) \);/, 'fill.mjs hands its writes to the origin map it writes' );
} );
