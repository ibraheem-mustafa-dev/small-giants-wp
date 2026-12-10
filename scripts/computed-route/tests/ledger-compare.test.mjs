// Comparing two clone-ledger runs (lib/ledger-compare.mjs). A row is identified by surface + draftKey + part + property + pseudo +
// state + width, so a rebuild that renumbers the clone's cr-ref classes still lines the rows up.
// MUST FAIL: a row in the before run only is gone, one in the after run only is new, a row at an unread width is neither, a
// row the clone moved nearer to the draft is closer and a farther one is further.
// Negative controls: the same run twice reports nothing gone, new or moved; a renumbered ref alone changes nothing; a
// judged-equal row is no fault; a row with no draftKey matches by ref.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowKey, entriesOf, distance, compareSurface, compareRuns, summaryMarkdown } from '../lib/ledger-compare.mjs';

const row = ( over = {} ) => ( { ref: 'cr-ref-s-1', draftKey: 'Root/1#0', part: '', property: 'font-size', state: 'rest', stage: 'block-render', draft: '14px', live: { value: '9.5px' }, widths: [ 1440 ], ...over } );
const ledger = ( rows, widths = [ 375, 768, 1440 ] ) => ( { surface: 's', widths, rows } );
const cmp = ( b, a, o ) => compareSurface( 's', ledger( b ), ledger( a ), o );

test( 'MUST FAIL: a row only in the before run is gone, and a row only in the after run is new', () => {
	const r = cmp( [ row(), row( { property: 'color', draft: 'rgb(0, 0, 0)', live: { value: 'rgb(9, 9, 9)' } } ) ], [ row(), row( { property: 'gap', draft: '4px', live: { value: '0px' } } ) ] );
	assert.deepEqual( r.gone.map( ( e ) => e.property ), [ 'color' ] );
	assert.deepEqual( r.new.map( ( e ) => e.property ), [ 'gap' ] );
	assert.deepEqual( r.still.map( ( e ) => e.property ), [ 'font-size' ] );
} );

test( 'MUST FAIL: one saved row holds several widths and each width is compared on its own', () => {
	const r = cmp( [ row( { widths: [ 375, 1440 ] } ) ], [ row( { widths: [ 375 ] } ) ] );
	assert.deepEqual( r.gone.map( ( e ) => e.width ), [ 1440 ] );
	assert.deepEqual( r.still.map( ( e ) => e.width ), [ 375 ] );
} );

test( 'MUST FAIL: a state is part of the identity, so a hover row is not the resting row', () => {
	const r = cmp( [ row( { state: 'hover' } ) ], [ row() ] );
	assert.equal( r.gone.length, 1 );
	assert.equal( r.new.length, 1 );
} );

test( 'MUST FAIL: the live value nearer the draft is closer, farther is further, a keyword change has no order', () => {
	assert.equal( cmp( [ row() ], [ row( { live: { value: '13px' } } ) ] ).closer.length, 1 );
	assert.equal( cmp( [ row() ], [ row( { live: { value: '5px' } } ) ] ).further.length, 1 );
	const k = cmp( [ row( { property: 'display', draft: 'flex', live: { value: 'block' } } ) ], [ row( { property: 'display', draft: 'flex', live: { value: 'grid' } } ) ] );
	assert.equal( k.moved.length, 1 );
	assert.equal( k.closer.length + k.further.length, 0 );
} );

test( 'MUST FAIL: only the widths both runs read are compared, so a run that read fewer widths fixes nothing', () => {
	const r = compareSurface( 's', ledger( [ row( { widths: [ 375, 1440 ] } ) ] ), ledger( [ row( { widths: [ 1440 ] } ) ], [ 1440 ] ) );
	assert.deepEqual( r.widths, [ 1440 ] );
	assert.equal( r.gone.length, 0 );
	assert.equal( r.still.length, 1 );
} );

test( 'MUST FAIL: a colour is nearer the draft by its largest channel gap', () => {
	const b = row( { property: 'color', draft: 'rgb(20, 20, 20)', live: { value: 'rgb(250, 248, 245)' } } );
	const a = row( { property: 'color', draft: 'rgb(20, 20, 20)', live: { value: 'rgb(30, 30, 30)' } } );
	assert.equal( cmp( [ b ], [ a ] ).closer.length, 1 );
	assert.equal( distance( 'rgb(0, 0, 0)', 'rgba(0, 0, 0, 0.5)' ), 127.5 );
	assert.equal( distance( '14px', '9.5px' ), 4.5 );
	assert.equal( distance( 'flex', 'block' ), null );
} );

test( 'MUST FAIL: counts by stage name the stage of each gone, new and still row', () => {
	const r = cmp( [ row(), row( { property: 'gap', stage: 'unmapped' } ) ], [ row( { stage: 'custom-css' } ), row( { property: 'x', stage: 'content' } ) ] );
	assert.deepEqual( r.byStage.gone, { unmapped: 1 } );
	assert.deepEqual( r.byStage.new, { content: 1 } );
	assert.deepEqual( r.byStage.still, { 'custom-css': 1 } );
	assert.equal( r.stageChanged.length, 1 );
} );

test( 'MUST FAIL: a surface held by one run only is listed, not compared', () => {
	const res = compareRuns( { a: ledger( [ row() ] ), b: ledger( [] ) }, { a: ledger( [ row() ] ), c: ledger( [] ) } );
	assert.deepEqual( Object.keys( res.surfaces ), [ 'a' ] );
	assert.deepEqual( res.onlyBefore, [ 'b' ] );
	assert.deepEqual( res.onlyAfter, [ 'c' ] );
} );

test( 'negative control: the same run twice has nothing gone, new or moved', () => {
	const rows = [ row(), row( { property: 'color', draft: 'rgb(0, 0, 0)', live: { value: 'rgb(9, 9, 9)' } } ), row( { draftKey: null, ref: 'cr-ref-s-4', property: 'element' } ) ];
	const r = cmp( rows, rows );
	assert.deepEqual( [ r.gone.length, r.new.length, r.closer.length, r.further.length, r.moved.length ], [ 0, 0, 0, 0, 0 ] );
	assert.equal( r.still.length, 3 );
} );

test( 'negative control: a renumbered cr-ref changes nothing while the draftKey holds, but a row with no draftKey goes by ref', () => {
	const r = cmp( [ row( { ref: 'cr-ref-s-1' } ) ], [ row( { ref: 'cr-ref-s-9' } ) ] );
	assert.equal( r.gone.length + r.new.length, 0 );
	const n = cmp( [ row( { draftKey: null, ref: 'cr-ref-s-1' } ) ], [ row( { draftKey: null, ref: 'cr-ref-s-9' } ) ] );
	assert.equal( n.gone.length, 1 );
	assert.equal( n.new.length, 1 );
} );

test( 'negative control: a judged-equal row is no fault unless asked for', () => {
	const eq = row( { stage: 'judged-equal' } );
	assert.equal( entriesOf( 's', ledger( [ eq ] ) ).size, 0 );
	assert.equal( entriesOf( 's', ledger( [ eq ] ), { includeEqual: true } ).size, 1 );
	assert.equal( cmp( [ eq ], [] ).gone.length, 0 );
} );

test( 'two rows with one identity both survive', () => {
	assert.equal( entriesOf( 's', ledger( [ row(), row( { live: { value: '8px' } } ) ] ) ).size, 2 );
	assert.equal( rowKey( 's', row(), 1440 ), 's|Root/1#0||font-size||rest|1440' );
} );

test( 'the summary lists gone and new rows', () => {
	const md = summaryMarkdown( compareRuns( { s: ledger( [ row() ] ) }, { s: ledger( [ row( { property: 'gap' } ) ] ) } ) );
	assert.match( md, /Rows gone \(fixed\) 1; new \(regression or new fault\) 1/ );
	assert.match( md, /## New rows/ );
	assert.match( md, /## Rows gone/ );
} );
