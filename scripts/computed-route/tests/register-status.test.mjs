// The status of register items in a ledger run (lib/register-status.mjs), and the candidates suggested from an item's values
// (lib/register-candidates.mjs).
// MUST FAIL: an item whose every row is gone is fixed, one with a row left is still (even if its other rows are gone), a map
// row naming a surface the run lacks or a width it did not read is unreadable, an item with no rows is not-in-ledger, a row
// judged equal counts as gone, a fixed item that returns is a regression.
// Negative controls: the run the map was built from marks every item still; a renumbered ref changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statusOf, statusChange, mapRowKeys, statusMarkdown, staleness, runDateOf } from '../lib/register-status.mjs';
import { candidatesFor, scoreEntry, numbersIn } from '../lib/register-candidates.mjs';

const row = ( over = {} ) => ( { ref: 'cr-ref-s-1', draftKey: 'Root/1#0', part: '', property: 'font-size', state: 'rest', stage: 'block-render', draft: '14px', live: { value: '9.5px' }, widths: [ 1440 ], ...over } );
const ledger = ( rows, widths = [ 375, 768, 1440 ] ) => ( { surface: 's', widths, rows } );
const map = ( items ) => ( { items } );
const mr = ( over = {} ) => ( { surface: 's', draftKey: 'Root/1#0', property: 'font-size', widths: [ 1440 ], ...over } );

test( 'MUST FAIL: every row gone is fixed, a row left is still', () => {
	const m = map( { A: { rows: [ mr() ] }, B: { rows: [ mr( { property: 'color' } ), mr( { property: 'gap' } ) ] } } );
	const r = statusOf( m, { s: ledger( [ row( { property: 'gap' } ) ] ) } );
	assert.equal( r.items.A.status, 'fixed' );
	assert.equal( r.items.B.status, 'still' );
	assert.deepEqual( r.items.B.gone, [ 's color@1440' ] );
	assert.deepEqual( r.items.B.present, [ 's gap@1440' ] );
} );

test( 'MUST FAIL: a surface the run lacks, or a width it did not read, is unreadable, not fixed', () => {
	const m = map( { A: { rows: [ mr( { surface: 'gone' } ) ] }, B: { rows: [ mr( { widths: [ 1024 ] } ) ] } } );
	const r = statusOf( m, { s: ledger( [] ) } );
	assert.equal( r.items.A.status, 'unreadable' );
	assert.match( r.items.A.why, /no ledger for surface gone/ );
	assert.equal( r.items.B.status, 'unreadable' );
	assert.match( r.items.B.why, /not read at 1024/ );
} );

test( 'MUST FAIL: a row still present beside an unread one makes the item still', () => {
	const m = map( { A: { rows: [ mr( { widths: [ 1024 ] } ), mr() ] } } );
	assert.equal( statusOf( m, { s: ledger( [ row() ] ) } ).items.A.status, 'still' );
} );

test( 'negative control: an item fixed in both runs is not newly fixed', () => {
	const m = map( { A: { rows: [ mr() ] } } );
	const run = statusOf( m, { s: ledger( [] ) } );
	const c = statusChange( run, run );
	assert.deepEqual( [ c.newlyFixed, c.unchanged ], [ [], [ 'A' ] ] );
} );

test( 'MUST FAIL: an item with no rows is not-in-ledger and keeps its reason', () => {
	const r = statusOf( map( { A: { notInLedger: 'a hover state' } } ), { s: ledger( [] ) } );
	assert.deepEqual( [ r.items.A.status, r.items.A.why ], [ 'not-in-ledger', 'a hover state' ] );
} );

test( 'MUST FAIL: a row the ledger now judges equal counts as gone', () => {
	const r = statusOf( map( { A: { rows: [ mr() ] } } ), { s: ledger( [ row( { stage: 'judged-equal' } ) ] ) } );
	assert.equal( r.items.A.status, 'fixed' );
	assert.equal( statusOf( map( { A: { rows: [ mr() ] } } ), { s: ledger( [ row( { stage: 'judged-equal' } ) ] ) }, { includeEqual: true } ).items.A.status, 'still' );
} );

test( 'MUST FAIL: a map row names its widths, and with none it stands for every width the run read', () => {
	assert.deepEqual( mapRowKeys( mr( { widths: [ 375 ] } ), [ 375, 1440 ] ).map( ( k ) => k.width ), [ 375 ] );
	assert.deepEqual( mapRowKeys( mr( { widths: undefined } ), [ 375, 1440 ] ).map( ( k ) => k.width ), [ 375, 1440 ] );
	const r = statusOf( map( { A: { rows: [ mr( { widths: undefined } ) ] } } ), { s: ledger( [ row( { widths: [ 375 ] } ) ] ) } );
	assert.equal( r.items.A.status, 'still' );
} );

test( 'MUST FAIL: the change between two runs names newly fixed, regression and unreadable items', () => {
	const m = map( { A: { rows: [ mr() ] }, B: { rows: [ mr( { property: 'gap' } ) ] }, C: { rows: [ mr( { property: 'color' } ) ] }, D: { rows: [ mr( { surface: 'x' } ) ] } } );
	const before = statusOf( m, { s: ledger( [ row(), row( { property: 'color' } ) ] ) } );
	const after = statusOf( m, { s: ledger( [ row( { property: 'gap' } ), row( { property: 'color' } ) ] ) } );
	const c = statusChange( before, after );
	assert.deepEqual( c.newlyFixed, [ 'A' ] );
	assert.deepEqual( c.regression, [ 'B' ] );
	assert.deepEqual( c.stillStill, [ 'C' ] );
	assert.deepEqual( c.unreadable, [ 'D' ] );
	assert.deepEqual( statusChange( after, before ).regression, [ 'A' ] );
} );

test( 'negative control: the run the map was built from marks every item still, and a renumbered ref changes nothing', () => {
	const rows = [ row(), row( { property: 'gap', draft: '4px' } ) ];
	const m = map( { A: { rows: [ mr() ] }, B: { rows: [ mr( { property: 'gap' } ) ] } } );
	assert.deepEqual( Object.values( statusOf( m, { s: ledger( rows ) } ).items ).map( ( i ) => i.status ), [ 'still', 'still' ] );
	assert.equal( statusOf( m, { s: ledger( rows.map( ( r ) => ( { ...r, ref: 'cr-ref-s-77' } ) ) ) } ).items.A.status, 'still' );
} );

test( 'a row with no draftKey is found by its ref', () => {
	const m = map( { A: { rows: [ { surface: 's', draftKey: null, ref: 'cr-ref-s-4', property: 'element', widths: [ 1440 ] } ] } } );
	assert.equal( statusOf( m, { s: ledger( [ row( { draftKey: null, ref: 'cr-ref-s-4', property: 'element' } ) ] ) } ).items.A.status, 'still' );
	assert.equal( statusOf( m, { s: ledger( [] ) } ).items.A.status, 'fixed' );
} );

test( 'the status table lists each item', () => {
	const md = statusMarkdown( statusOf( map( { A: { rows: [ mr() ] } } ), { s: ledger( [] ) } ) );
	assert.match( md, /fixed 1, fixed live 0, still 0/ );
	assert.match( md, /\| A \| fixed \|/ );
} );

test( 'candidates: the row whose draft and clone values are the item\'s values scores highest', () => {
	const rows = [ row( { property: 'letter-spacing', draft: '2.3px', live: { value: '1.54px' } } ), row( { property: 'font-size', draft: '11.5px', live: { value: '11px' } } ), row( { property: 'gap', draft: '40px', live: { value: '3px' } } ) ];
	const item = { draft: 'Outfit 11.5px, 2.3px tracking', clone: 'ui-monospace 11px weight 500, 1.54px tracking', widths: [ 1440 ] };
	const c = candidatesFor( { s: ledger( rows ) }, item );
	assert.equal( c[ 0 ].entry.property, 'letter-spacing' );
	assert.ok( c.every( ( x ) => x.entry.property !== 'gap' ) );
	assert.deepEqual( numbersIn( 'x 11.5px, -2' ), [ 11.5, -2 ] );
	assert.ok( scoreEntry( { property: 'gap', draft: '40px', live: '3px', width: 1440, surface: 's' }, item ) < 3 );
} );

const dated = ( rows, fillRun ) => ( { ...ledger( rows ), fillRun } );

test( 'MUST FAIL: a map built on an older run than the one read is stale, and says how many reasons need re-judging', () => {
	const m = { ledger: { run: '2026-12-10' }, items: { A: { notInLedger: 'value-not-measured: no row' }, B: { rows: [ mr() ] } } };
	const s = staleness( m, { s: dated( [], 'E:\\qa\\fill\\s\\2026-12-17T10-33-12' ) } );
	assert.deepEqual( [ s.mapRun, s.run, s.stale, s.notInLedger ], [ '2026-12-10', '2026-12-17', true, 1 ] );
	assert.match( statusMarkdown( { ...statusOf( m, { s: ledger( [] ) } ), staleness: s } ), /built on 2026-12-10; this run is 2026-12-17\. Its 1 not-in-ledger/ );
} );

test( 'negative control: a map built on the run it is read against is not stale, and says nothing', () => {
	const m = { ledger: { run: '2026-12-17' }, items: { A: { notInLedger: 'x' } } };
	const s = staleness( m, { s: dated( [], 'qa/fill/s/2026-12-17T10-33-12' ) } );
	assert.equal( s.stale, false );
	assert.doesNotMatch( statusMarkdown( { ...statusOf( m, { s: ledger( [] ) } ), staleness: s } ), /built on|re-judge/ );
} );

test( 'MUST FAIL: a map that records no run date is stale; the run date is the newest fill folder or inventory', () => {
	assert.equal( staleness( { items: {} }, { s: dated( [], 'x/2026-12-10T00-00-00' ) } ).stale, true );
	assert.equal( runDateOf( { a: dated( [], 'x/2026-12-10T00-00-00' ), b: { ...ledger( [] ), records: { inventory: { written: '2026-12-14T09:00:00Z' } } } } ), '2026-12-14' );
	assert.equal( runDateOf( { a: ledger( [] ) } ), null );
} );

test( 'MUST FAIL: a not-in-ledger item a row now holds both measured values of is listed to re-judge; one value alone, or a fixed recheck, is not', () => {
	const m = { ledger: { run: '2026-12-10' }, items: { A: { notInLedger: 'value-not-measured' }, B: { notInLedger: 'value-not-measured' }, C: { notInLedger: 'value-not-measured' }, D: { rows: [ mr() ] } } };
	const runs = { s: dated( [ row() ], 'x/2026-12-17T00-00-00' ) };
	const recheck = {
		A: { verdict: 'still', draft: 'heading 14px', clone: 'heading 9.5px', widths: [ 1440 ] },
		B: { verdict: 'still', draft: 'heading 14px', clone: 'heading 20px', widths: [ 1440 ] },
		C: { verdict: 'fixed', draft: 'heading 14px', clone: 'heading 9.5px', widths: [ 1440 ] },
		D: { verdict: 'still', draft: 'heading 14px', clone: 'heading 9.5px', widths: [ 1440 ] },
	};
	const s = staleness( m, runs, recheck );
	assert.deepEqual( Object.keys( s.rejudge ), [ 'A' ] );
	assert.match( s.rejudge.A[ 0 ], /^s Root\/1#0 font-size@1440$/ );
	assert.match( statusMarkdown( { ...statusOf( m, runs ), staleness: s } ), /re-judge\): A \(s Root\/1#0 font-size@1440\)/ );
	assert.deepEqual( staleness( m, runs ).rejudge, {} );
	const many = { ...s, rejudge: { A: [ 'r1', 'r2', 'r3', 'r4', 'r5' ] } };
	assert.match( statusMarkdown( { ...statusOf( m, runs ), staleness: many } ), /A \(r1; r2; r3; 2 more\)/ );
} );

test( 'MUST FAIL: an item a live check found fixed counts as fixed live, not not-in-ledger, and as newly fixed against a still baseline', () => {
	const m = map( { A: { notInLedger: 'fixed-live: 2026-12-17, evidence x.json' }, B: { notInLedger: 'value-not-measured: names fixed-live: later' } } );
	const r = statusOf( m, { s: ledger( [] ) } );
	assert.deepEqual( [ r.items.A.status, r.items.B.status ], [ 'fixed-live', 'not-in-ledger' ] );
	assert.deepEqual( [ r.counts[ 'fixed-live' ], r.counts[ 'not-in-ledger' ] ], [ 1, 1 ] );
	assert.match( statusMarkdown( r ), /fixed live 1,/ );
	const before = { items: { A: { status: 'still' } } };
	assert.deepEqual( statusChange( before, r ).newlyFixed, [ 'A' ] );
	assert.deepEqual( statusChange( r, { items: { A: { status: 'still' } } } ).regression, [ 'A' ] );
	assert.equal( staleness( { ledger: { run: '2026-12-10' }, ...m }, { s: dated( [], 'x/2026-12-17T00-00-00' ) } ).notInLedger, 1 );
} );

test( 'MUST FAIL: an item the register closed, merged or ruled not a fault reads closed and keeps what the run measured; an open one keeps its status', () => {
	const m = map( { A: { rows: [ mr() ] }, B: { rows: [ mr() ] }, C: { notInLedger: 'value-not-measured: x' }, D: { rows: [ mr() ] } } );
	const register = { A: { outcome: 'closed' }, B: { outcome: 'open' }, C: { outcome: 'merged' }, D: { outcome: 'closed-not-a-fault' } };
	const r = statusOf( m, { s: ledger( [ row() ] ) }, { register } );
	assert.equal( r.items.A.status, 'closed' );
	assert.equal( r.items.A.measured, 'still' );
	assert.match( r.items.A.why, /register: closed/ );
	assert.equal( r.items.B.status, 'still' );
	assert.equal( r.items.C.status, 'closed' );
	assert.equal( r.items.C.measured, 'not-in-ledger' );
	assert.equal( r.items.D.status, 'closed' );
	assert.equal( r.counts.closed, 3 );
	assert.equal( r.counts.still, 1 );
	assert.equal( r.counts[ 'not-in-ledger' ], 0 );
} );

test( 'MUST FAIL: an open register item of this client that the map lacks is listed as unmapped; another client\'s, or a closed one, is not', () => {
	const m = map( { 'MM-001': { rows: [ mr() ] } } );
	const register = { 'MM-001': { outcome: 'open' }, 'MM-002': { outcome: 'open' }, 'MM-003': { outcome: 'closed' }, 'EC-009': { outcome: 'open' } };
	const r = statusOf( m, { s: ledger( [] ) }, { register } );
	assert.deepEqual( r.unmapped, [ 'MM-002' ] );
	assert.match( statusMarkdown( r ), /closed in the register 0/ );
	assert.match( statusMarkdown( r ), /Open in the register and not in the map \(1\): MM-002/ );
} );

test( 'MUST FAIL: a closed item is not counted among the not-in-ledger reasons to re-judge', () => {
	const m = { ledger: { run: '2026-12-10' }, items: { A: { notInLedger: 'value-not-measured: x' }, B: { notInLedger: 'value-not-measured: y' } } };
	const s = staleness( m, { s: { ...ledger( [] ), fillRun: 'runs/2026-12-17T10' } }, null, { A: { outcome: 'closed' } } );
	assert.equal( s.notInLedger, 1 );
} );

test( 'negative control: with no register every item keeps its measured status and nothing is unmapped', () => {
	const m = map( { A: { rows: [ mr() ] } } );
	const r = statusOf( m, { s: ledger( [ row() ] ) } );
	assert.equal( r.items.A.status, 'still' );
	assert.equal( r.items.A.measured, undefined );
	assert.deepEqual( r.unmapped, [] );
	assert.doesNotMatch( statusMarkdown( r ), /not in the map/ );
} );

test( 'MUST FAIL: only a settling outcome closes an item; one still waiting on a check stays open and, when the map lacks it, is unmapped', () => {
	const m = map( { 'MM-001': { rows: [ mr() ] }, 'MM-002': { rows: [ mr() ] } } );
	const register = { 'MM-001': { outcome: 'check' }, 'MM-002': { outcome: 'moved' }, 'MM-003': { outcome: 'check' } };
	const r = statusOf( m, { s: ledger( [ row() ] ) }, { register } );
	assert.equal( r.items[ 'MM-001' ].status, 'still' );
	assert.equal( r.items[ 'MM-002' ].status, 'closed' );
	assert.deepEqual( r.unmapped, [ 'MM-003' ] );
} );

test( 'MUST FAIL: an item the register closed that the run still measures is listed, so a regression cannot hide behind closed', () => {
	const m = map( { A: { rows: [ mr() ] }, B: { rows: [ mr( { property: 'gap' } ) ] } } );
	const r = statusOf( m, { s: ledger( [ row() ] ) }, { register: { A: { outcome: 'closed' }, B: { outcome: 'closed' } } } );
	assert.deepEqual( r.closedStill, [ 'A' ] );
	assert.match( statusMarkdown( r ), /Closed in the register but still measured \(1\): A/ );
} );

test( 'control: a map run recorded with a time compares with the run by its date', () => {
	const s = staleness( { ledger: { run: '2026-12-17T09:00' }, items: {} }, { s: { ...ledger( [] ), fillRun: 'runs/2026-12-17T10' } } );
	assert.equal( s.stale, false );
	assert.equal( staleness( { ledger: { run: '2026-12-16T23:00' }, items: {} }, { s: { ...ledger( [] ), fillRun: 'runs/2026-12-17T10' } } ).stale, true );
} );

test( 'MUST FAIL: an item the register closed as fixed that no ledger row watches is listed as unguarded, so its regression cannot pass unseen', () => {
	const m = map( { A: { rows: [ mr() ] }, B: { notInLedger: 'a hover the ledger does not read' }, C: { rows: [] }, D: { notInLedger: 'x' } } );
	const register = { A: { outcome: 'closed' }, B: { outcome: 'closed' }, C: { outcome: 'closed' }, D: { outcome: 'merged' }, E: { outcome: 'closed' }, F: { outcome: 'open' }, 'XX-1': { outcome: 'closed' } };
	const mm = map( { ...m.items, 'MM-1': { rows: [ mr() ] } } );
	const r = statusOf( mm, { s: ledger( [] ) }, { register: { ...register, 'MM-2': { outcome: 'closed' } } } );
	assert.deepEqual( r.closedUnguarded, [ 'B', 'C', 'MM-2' ] );
	assert.match( statusMarkdown( r ), /Closed in the register with no ledger row to watch it \(3\): B, C, MM-2/ );
} );

test( 'control: with every closed item watched by a row, no unguarded line is printed', () => {
	const r = statusOf( map( { A: { rows: [ mr() ] } } ), { s: ledger( [] ) }, { register: { A: { outcome: 'closed' } } } );
	assert.deepEqual( r.closedUnguarded, [] );
	assert.doesNotMatch( statusMarkdown( r ), /no ledger row to watch/ );
} );
