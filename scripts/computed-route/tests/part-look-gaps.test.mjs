// R246 (Spec 48 FR-48-87, FR-47-3): part-look's gap rows and the values it writes reach the run ledger, the sweep's UNMAPPED rows and the
// sweep, as the main road's rows do. A planted run with one unpaired part and one look no setting holds gives two sweep rows (it gave none:
// the sweep read Solve reports only); every row is in the run ledger's shape; a value written into the post is a `written` row; a run that
// wrote nothing writes none. No browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { gapsOf, ledgerRowsOf, latestGapRows, streamPartLook, sweepRowsOf, withGapRows, writtenOf } from '../lib/part-look-gaps.mjs';
import { findRunLedger, readRunLedger, rowProblems, runLedgerFile } from '../lib/run-ledger.mjs';
import { sweep } from '../sweep.mjs';

const tmp = () => fs.mkdtempSync( path.join( process.env.TMP || os.tmpdir(), 'part-look-gaps-' ) );
const draft = ( v ) => ( { 1440: v, 768: v, 375: null } );
// What runPartLook returns for one surface: a part drawn with no setting for its colour, a part with a locator and no draft element, a
// part with no locator, and one written value.
const result = ( over = {} ) => ( {
	surface: 'checkout', owner: 'checkout', block: 'woocommerce/checkout', postId: 7,
	build: {
		noSetting: [ { block: 'woocommerce/checkout', part: 'step-title', selector: '.wc-block-components-checkout-step__title', property: 'color', draft: draft( 'rgb(10, 20, 30)' ), state: 'rest' } ],
		unpaired: [ { part: 'order-note', settings: 3, tableRow: false } ],
		noLocator: [],
		writes: [ { attr: 'stepTitleSize', part: 'step-title', property: 'font-size', value: 20, draft: draft( '20px' ) } ],
	},
	...over,
} );
const solveReport = ( other = [] ) => ( { classes: { hardcode: [], missing: [], unresolved: [], derived: [], other }, wholePage: { after: other.length } } );
// A client's build folder with a surfaces.json, a Solve report for each named surface and a run ledger file for each.
function plant( surfaces ) {
	const build = tmp();
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( Object.fromEntries( surfaces.map( ( s ) => [ s, {} ] ) ) ) );
	return build;
}
function plantSolve( build, surface ) {
	const dir = path.join( build, 'qa', 'solve', surface, '2026-12-16T10-00-00' );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, 'solve-report.json' ), JSON.stringify( solveReport() ) );
}
const plantLedger = ( build, surface ) => {
	const f = runLedgerFile( build, surface, '2026-12-16T09-00-00' );
	fs.mkdirSync( path.dirname( f ), { recursive: true } );
	fs.writeFileSync( f, '' );
	return f;
};

test( 'MUST FAIL: one unpaired part and one look no setting holds are two sweep rows, filed as unmapped, counted on the owner surface', () => {
	const build = plant( [ 'checkout', 'cart' ] );
	plantSolve( build, 'checkout' );
	streamPartLook( { buildDir: build, results: { checkout: result() }, stamp: '20261216T100000Z', reportFile: 'qa/part-look/x/report.json' } );
	const out = sweep( path.join( build, 'surfaces.json' ), '2026-12-16' ).result;
	assert.equal( out.total, 2 );
	assert.equal( out.byClass[ 'unmapped-state' ], 2 );
	assert.equal( out.surfaces.checkout.issues, 2 );
	assert.equal( out.surfaces.checkout.partLook, 2 );
	assert.deepEqual( out.rows.map( ( r ) => r.property ).sort(), [ 'color', 'element' ] );
	const color = out.rows.find( ( r ) => 'color' === r.property );
	assert.deepEqual( color.widths, [ 768, 1440 ] );
	assert.equal( color.values[ 0 ].draft, 'rgb(10, 20, 30)' );
	assert.deepEqual( out.unmeasured, [ 'cart' ] );
} );

test( 'negative control: a surface with no Solve report stays unmeasured and a surface with no gap file gains no row', () => {
	const build = plant( [ 'checkout', 'cart' ] );
	plantSolve( build, 'cart' );
	streamPartLook( { buildDir: build, results: { checkout: result() }, stamp: '20261216T100000Z' } );
	const out = sweep( path.join( build, 'surfaces.json' ), '2026-12-16' ).result;
	assert.equal( out.total, 0 );
	assert.deepEqual( out.unmeasured, [ 'checkout' ] );
	assert.equal( out.surfaces.cart.partLook, undefined );
} );

test( 'MUST FAIL: the newest gap file of a part-look surface is the one counted, and a gap file older than the Solve batch marks its surface stale', () => {
	const build = plant( [ 'checkout' ] );
	plantSolve( build, 'checkout' );
	streamPartLook( { buildDir: build, results: { checkout: result() }, stamp: '20261216T090000Z' } );
	const newest = streamPartLook( { buildDir: build, results: { checkout: result( { build: { ...result().build, unpaired: [], noSetting: [] } } ) }, stamp: '20261216T100000Z' } );
	assert.equal( latestGapRows( build ).length, 1 );
	assert.equal( sweep( path.join( build, 'surfaces.json' ), '2026-12-16' ).result.total, 0 );
	// The batch began a minute ago: the Solve report is newer than that, the gap file two minutes old.
	const old = new Date( Date.now() - 120000 );
	fs.utimesSync( newest.gaps.checkout, old, old );
	const { result: out } = sweep( path.join( build, 'surfaces.json' ), '2026-12-16', null, Date.now() - 60000 );
	assert.equal( out.stale.checkout.reason, 'part-look-predates-sweep' );
	assert.deepEqual( Object.keys( sweep( path.join( build, 'surfaces.json' ), '2026-12-16' ).result.stale ), [] );
} );

test( 'MUST FAIL: the gaps and the written value are run ledger rows of the owner surface, each in the ledger row shape', () => {
	const build = plant( [ 'checkout' ] );
	const file = plantLedger( build, 'checkout' );
	const noLocator = [ { part: 'coupon', settings: 2, tableRow: true } ];
	const s = result( { build: { ...result().build, noLocator }, verify: { noSetting: result().build.noSetting.map( ( n ) => ( { ...n, live: { 1440: 'rgb(0, 0, 0)' } } ) ), notVerified: { 'order-note': 'the draft has no element for the part (unpaired), so nothing was compared', 'step-title': 'no live selector: none is named' }, takenBack: [] } } );
	const streams = streamPartLook( { buildDir: build, results: { checkout: s }, stamp: '20261216T100000Z', write: true, reportFile: 'r.json' } );
	assert.equal( streams.ledger.checkout.file, findRunLedger( build, 'checkout' ) );
	const rows = readRunLedger( file );
	assert.deepEqual( rows.flatMap( rowProblems ), [] );
	const by = ( kind, property ) => rows.filter( ( r ) => r.outcome.kind === kind && ( ! property || r.property === property ) );
	assert.equal( by( 'dropped', 'color' ).length, 1 );
	assert.deepEqual( by( 'dropped', 'color' )[ 0 ].widths, [ 768, 1440 ] );
	assert.equal( by( 'dropped', 'element' ).length, 2, 'the unpaired part and the part with no locator' );
	assert.equal( by( 'unread' ).length, 2, 'each part the live check did not compare' );
	const written = by( 'written' );
	assert.equal( written.length, 1 );
	assert.equal( written[ 0 ].outcome.setting, 'stepTitleSize' );
	assert.equal( written[ 0 ].outcome.value, 20 );
	assert.ok( rows.every( ( r ) => 'fill' === r.stage && r.draftKey.startsWith( 'part-look|checkout|' ) && 'r.json' === r.record.file ) );
	// After a verify the looks with no setting are the ones the live page still differs on: one it matched is not a row.
	assert.equal( gapsOf( { ...s, verify: { ...s.verify, noSetting: [] } } ).filter( ( g ) => 'no-setting' === g.kind ).length, 0 );
} );

test( 'negative control: a run that wrote nothing has no written row, a value the verify took back is none, and --only limits them', () => {
	const s = result();
	assert.deepEqual( writtenOf( s, { write: false } ), [] );
	assert.deepEqual( writtenOf( s, { write: true, dryRun: true } ), [] );
	assert.equal( writtenOf( s, { write: true } ).length, 1 );
	assert.equal( writtenOf( s, { write: true, only: [ 'other' ] } ).length, 0 );
	assert.equal( writtenOf( { ...s, verify: { takenBack: [ { attr: 'stepTitleSize' } ] } }, { write: true } ).length, 0 );
	assert.equal( ledgerRowsOf( s, { written: [] } ).filter( ( r ) => 'written' === r.outcome.kind ).length, 0 );
} );

test( 'a surface with no run ledger file is a note, never a throw, and its gap file is still written for the sweep', () => {
	const build = plant( [ 'checkout' ] );
	const streams = streamPartLook( { buildDir: build, results: { checkout: result() }, stamp: '20261216T100000Z', write: true } );
	assert.equal( Object.keys( streams.ledger ).length, 0 );
	assert.match( streams.notes[ 0 ], /checkout has no run ledger file/ );
	assert.ok( fs.existsSync( streams.gaps.checkout ) );
	// An explicit file is the one appended to, whatever the owner has.
	const file = path.join( tmp(), 'run.jsonl' );
	assert.equal( streamPartLook( { buildDir: build, results: { checkout: result() }, stamp: '20261216T110000Z', runLedger: file } ).ledger.checkout.rows, 2 );
	assert.equal( readRunLedger( file ).length, 2 );
} );

test( 'a sweep row names the part and keeps one issue for a part that is both unpaired and not compared', () => {
	const s = result( { verify: { noSetting: [], notVerified: { 'order-note': 'the draft has no element for the part (unpaired), so nothing was compared' } } } );
	const rows = sweepRowsOf( s );
	assert.equal( rows.length, 2 );
	assert.ok( rows.every( ( r ) => 'part-look:checkout:order-note' === r.pair && 'style' === r.kind && null === r.ref ) );
	const report = withGapRows( solveReport(), rows );
	assert.equal( report.classes.other.length, 2 );
	assert.equal( solveReport().classes.other.length, 0, 'the input report is not changed' );
} );
