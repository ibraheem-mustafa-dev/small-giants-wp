// The known noisy keys of the ledger (lib/ledger-noise.mjs), as ledger-compare and register-status use them.
// MUST FAIL: one hover row read under `hover` in one run and `gucci hover` in the other is set aside (neither gone nor new); a register
// item mapped to it is `noisy`, not fixed. Negative controls: a hover row whose value differs, a row of another element or property,
// a row that is not a hover row, and a row present under its own label are all counted as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hoverLabel, hoverRelabelKey, splitNoise, isFractionalTrackRow, NOISE_RULES } from '../lib/ledger-noise.mjs';
import { compareSurface, compareRuns, summaryMarkdown } from '../lib/ledger-compare.mjs';
import { statusOf, statusChange, statusMarkdown } from '../lib/register-status.mjs';

const row = ( over = {} ) => ( { draftKey: 'Root/1#0', part: '', property: 'transform', state: 'hover', widths: [ 1440 ], stage: 'fill', draft: 'none', live: 'matrix(1, 0, 0, 1, 0, -3)', ...over } );
const ledger = ( rows ) => ( { widths: [ 375, 768, 1440 ], rows } );

test( 'hoverLabel: hover and any surface state followed by hover are hover rows; other states are not', () => {
	assert.equal( hoverLabel( 'hover' ), 'hover' );
	assert.equal( hoverLabel( 'gucci hover' ), 'hover' );
	assert.equal( hoverLabel( 'accordion-open hover' ), 'hover' );
	assert.equal( hoverLabel( 'open' ), null );
	assert.equal( hoverLabel( 'hovered' ), null );
	assert.equal( hoverLabel( undefined ), null );
	assert.ok( NOISE_RULES[ 'hover-relabel' ].why && NOISE_RULES[ 'hover-relabel' ].seen );
} );

test( 'MUST FAIL: compare sets aside a hover row that flips its label, so it is neither gone nor new', () => {
	const r = compareSurface( 's', ledger( [ row( { state: 'hover' } ) ] ), ledger( [ row( { state: 'gucci hover' } ) ] ) );
	assert.equal( r.gone.length, 0 );
	assert.equal( r.new.length, 0 );
	assert.equal( r.noisy.length, 1 );
	assert.deepEqual( [ r.noisy[ 0 ].rule, r.noisy[ 0 ].before.state, r.noisy[ 0 ].after.state ], [ 'hover-relabel', 'hover', 'gucci hover' ] );
	// With noise kept the same flip is one gone and one new (what the compare showed before).
	const raw = compareSurface( 's', ledger( [ row( { state: 'hover' } ) ] ), ledger( [ row( { state: 'gucci hover' } ) ] ), { noise: false } );
	assert.deepEqual( [ raw.gone.length, raw.new.length, raw.noisy.length ], [ 1, 1, 0 ] );
} );

test( 'negative controls: a changed value, another element or property, a non-hover row and a repeated label are real', () => {
	const flip = ( over ) => compareSurface( 's', ledger( [ row() ] ), ledger( [ row( { state: 'gucci hover', ...over } ) ] ) );
	assert.deepEqual( [ flip( { live: 'none' } ).gone.length, flip( { live: 'none' } ).new.length ], [ 1, 1 ], 'the value moved: a real change' );
	assert.deepEqual( [ flip( { draft: 'x' } ).gone.length, flip( { draft: 'x' } ).new.length ], [ 1, 1 ] );
	assert.deepEqual( [ flip( { draftKey: 'Root/2#0' } ).gone.length, flip( { draftKey: 'Root/2#0' } ).new.length ], [ 1, 1 ], 'another element' );
	assert.deepEqual( [ flip( { property: 'color' } ).gone.length, flip( { property: 'color' } ).new.length ], [ 1, 1 ], 'another property' );
	assert.deepEqual( [ flip( { part: '.x' } ).gone.length, flip( { part: '.x' } ).new.length ], [ 1, 1 ], 'another part' );
	const open = compareSurface( 's', ledger( [ row( { state: 'open' } ) ] ), ledger( [ row( { state: 'scrolled' } ) ] ) );
	assert.deepEqual( [ open.gone.length, open.new.length, open.noisy.length ], [ 1, 1, 0 ], 'states that are not hover are never paired' );
	const same = compareSurface( 's', ledger( [ row() ] ), ledger( [ row() ] ) );
	assert.deepEqual( [ same.gone.length, same.new.length, same.noisy.length, same.still.length ], [ 0, 0, 0, 1 ] );
} );

test( 'splitNoise pairs each row once: two gone hover rows and one new leave one gone', () => {
	const e = ( state, extra = {} ) => ( { surface: 's', draftKey: 'Root/1#0', ref: null, part: '', property: 'transform', pseudo: '', state, width: 1440, draft: 'none', live: 'm', ...extra } );
	const r = splitNoise( [ e( 'hover' ), e( 'gucci hover', { part: '' } ) ], [ e( 'x hover' ) ] );
	assert.equal( r.noisy.length, 1 );
	assert.equal( r.gone.length, 1 );
	assert.equal( r.new.length, 0 );
	assert.equal( hoverRelabelKey( e( 'open' ) ), null );
	assert.equal( hoverRelabelKey( e( 'hover' ) ), hoverRelabelKey( e( 'gucci hover' ) ) );
	assert.notEqual( hoverRelabelKey( e( 'hover' ) ), hoverRelabelKey( e( 'hover', { width: 375 } ) ) );
} );

test( 'compare reports the noisy rows in its totals and Markdown', () => {
	const res = compareRuns( { s: ledger( [ row() ] ) }, { s: ledger( [ row( { state: 'gucci hover' } ) ] ) } );
	assert.equal( res.total.noisy, 1 );
	assert.equal( res.total.gone + res.total.new, 0 );
	assert.match( summaryMarkdown( res ), /Set aside as noisy .*hover-relabel 1/ );
	assert.doesNotMatch( summaryMarkdown( compareRuns( { s: ledger( [ row() ] ) }, { s: ledger( [ row() ] ) } ) ), /noisy/ );
} );

const map = ( state ) => ( { items: { A: { rows: [ { surface: 's', draftKey: 'Root/1#0', property: 'transform', state, widths: [ 1440 ] } ] } } } );

test( 'MUST FAIL: a register item whose hover row is held under another label is noisy, not fixed and not still', () => {
	const r = statusOf( map( 'hover' ), { s: ledger( [ row( { state: 'gucci hover' } ) ] ) } );
	assert.equal( r.items.A.status, 'noisy' );
	assert.equal( r.counts.noisy, 1 );
	assert.equal( r.counts.fixed, 0 );
	assert.match( statusMarkdown( r ), /noisy 1/ );
	assert.match( statusMarkdown( r ), /known noisy row/ );
	assert.equal( statusOf( map( 'gucci hover' ), { s: ledger( [ row( { state: 'hover' } ) ] ) } ).items.A.status, 'noisy' );
} );

test( 'negative controls: the row under its own label is still, a row of another property or none is fixed, and a non-hover row is never noisy', () => {
	assert.equal( statusOf( map( 'hover' ), { s: ledger( [ row() ] ) } ).items.A.status, 'still' );
	assert.equal( statusOf( map( 'hover' ), { s: ledger( [ row( { property: 'color', state: 'gucci hover' } ) ] ) } ).items.A.status, 'fixed' );
	assert.equal( statusOf( map( 'hover' ), { s: ledger( [] ) } ).items.A.status, 'fixed' );
	assert.equal( statusOf( map( 'open' ), { s: ledger( [ row( { state: 'scrolled' } ) ] ) } ).items.A.status, 'fixed' );
	assert.equal( statusOf( map( 'hover' ), { s: ledger( [ row( { widths: [ 375 ] , state: 'gucci hover' } ) ] ) } ).items.A.status, 'fixed', 'another width is another row' );
} );

test( 'statusChange lists the noisy items on their own', () => {
	const before = statusOf( map( 'hover' ), { s: ledger( [ row() ] ) } );
	const after = statusOf( map( 'hover' ), { s: ledger( [ row( { state: 'gucci hover' } ) ] ) } );
	const c = statusChange( before, after );
	assert.deepEqual( [ c.noisy, c.newlyFixed ], [ [ 'A' ], [] ] );
} );

test( 'a register item with one row present and another held under a hover label is still', () => {
	const m = { items: { A: { rows: [ { surface: 's', draftKey: 'Root/1#0', property: 'color', state: 'rest', widths: [ 1440 ] }, { surface: 's', draftKey: 'Root/1#0', property: 'transform', state: 'hover', widths: [ 1440 ] } ] } } };
	const r = statusOf( m, { s: ledger( [ row( { property: 'color', state: 'rest' } ), row( { state: 'gucci hover' } ) ] ) } );
	assert.equal( r.items.A.status, 'still' );
	assert.deepEqual( r.items.A.noisy, [ 's transform@1440' ] );
} );

const grid = ( over = {} ) => ( { draftKey: 'Root/43#0', part: '', property: 'grid-template-columns', state: 'desktop', widths: [ 375 ], stage: 'render', draft: '165.891px 81.1094px', live: '145.906px 101.094px', ...over } );

test( 'MUST FAIL: a fractional track list read in one run only is set aside, not gone or new', () => {
	const gone = compareSurface( 's', ledger( [ grid() ] ), ledger( [] ) );
	assert.deepEqual( [ gone.gone.length, gone.new.length, gone.noisy.length ], [ 0, 0, 1 ] );
	assert.equal( gone.noisy[ 0 ].rule, 'grid-tracks-fractional' );
	const nw = compareSurface( 's', ledger( [] ), ledger( [ grid() ] ) );
	assert.deepEqual( [ nw.gone.length, nw.new.length, nw.noisy.length ], [ 0, 0, 1 ] );
	assert.equal( compareSurface( 's', ledger( [ grid() ] ), ledger( [] ), { noise: false } ).gone.length, 1 );
} );

test( 'negative controls: whole-px tracks, another property and a track list present in both runs are counted as before', () => {
	assert.equal( isFractionalTrackRow( grid() ), true );
	assert.equal( isFractionalTrackRow( grid( { draft: '100px 50px', live: '120px 30px' } ) ), false );
	assert.equal( isFractionalTrackRow( grid( { property: 'width' } ) ), false );
	assert.equal( compareSurface( 's', ledger( [ grid( { draft: '100px 50px', live: '120px 30px' } ) ] ), ledger( [] ) ).gone.length, 1 );
	assert.equal( compareSurface( 's', ledger( [ grid( { property: 'width' } ) ] ), ledger( [] ) ).gone.length, 1 );
	const both = compareSurface( 's', ledger( [ grid() ] ), ledger( [ grid() ] ) );
	assert.deepEqual( [ both.still.length, both.noisy.length ], [ 1, 0 ] );
} );

test( 'a register item mapped to a track list the run lacks is noisy; one whose track list is present is still', () => {
	const m = { items: { A: { rows: [ { surface: 's', draftKey: 'Root/43#0', property: 'grid-template-columns', state: 'desktop', widths: [ 375 ] } ] } } };
	assert.equal( statusOf( m, { s: ledger( [] ) } ).items.A.status, 'noisy' );
	assert.equal( statusOf( m, { s: ledger( [ grid() ] ) } ).items.A.status, 'still' );
	const w = { items: { A: { rows: [ { surface: 's', draftKey: 'Root/43#0', property: 'width', state: 'desktop', widths: [ 375 ] } ] } } };
	assert.equal( statusOf( w, { s: ledger( [] ) } ).items.A.status, 'fixed' );
} );
