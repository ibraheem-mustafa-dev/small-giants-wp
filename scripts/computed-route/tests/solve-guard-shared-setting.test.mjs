// A value proved wrong is never put back (lib/guard.mjs::guardRound). One setting can be blamed for two regressed nodes at once (a
// banner's gap, for its picture and for its text), each holding its own trial of it. When undoing it cured one node and the other
// stayed off for another reason, the second trial restored the value the first had just proved wrong (Indus brand banners: gap 0px).
// Mutation list: tests/solve-guard-shared-setting.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guardRound } from '../lib/guard.mjs';

const node = ( ref, attributes = {}, innerBlocks = [] ) => ( { name: 'sgs/container', attributes: { className: ref, ...attributes }, innerBlocks } );
const [ BANNER, PICTURE, TEXT ] = [ 'cr-ref-g-1', 'cr-ref-g-2', 'cr-ref-g-3' ];
const row = ( ref ) => ( { kind: 'style', key: 'justify-content', draft: 'center', live: 'normal', ref, path: '' } );
const run = ( ...refs ) => ( { runs: [ { state: 'opening', width: 1440, pairs: { row: { diffs: refs.map( row ) } } } ] } );
const cal = () => ( { settings: {}, discovered: {} } );
const start = () => {
	const tree = [ node( BANNER, { gap: { desktop: '0px' } }, [ node( PICTURE ), node( TEXT ) ] ) ];
	const writes = [ { round: 1, group: 'g-gap', ref: BANNER, block: 'sgs/container', attr: 'gap', prop: 'column-gap', before: { desktop: '72px' }, after: { desktop: '0px' } } ];
	const trials = new Map();
	const round = ( ...bad ) => guardRound( run(), run( ...bad ), tree, writes, new Map(), cal, trials );
	return { round, writes, trials, gap: () => tree[ 0 ].attributes.gap.desktop };
};

for ( const [ cured, off, name ] of [ [ PICTURE, TEXT, 'the first' ], [ TEXT, PICTURE, 'the second' ] ] ) {
	test( `MUST FAIL: undoing the gap cured ${ name } of two nodes it was blamed for: the gap stays as it was before the write`, () => {
		const g = start();
		g.round( PICTURE, TEXT );
		assert.equal( g.gap(), '72px', 'the write is on trial' );
		assert.deepEqual( [ ...g.trials.keys() ], [ PICTURE, TEXT ], 'both nodes blame it' );
		g.round( off );
		assert.equal( g.gap(), '72px', `cured: ${ cured }` );
		assert.equal( g.writes[ 0 ].reverted, true );
		assert.notEqual( g.writes[ 0 ].restored, true );
		g.round( off );
		assert.equal( g.gap(), '72px', 'and a later round leaves it alone' );
	} );
}

test( 'control: undoing the gap cured neither node, so the write is innocent and goes back', () => {
	const g = start();
	g.round( PICTURE, TEXT );
	g.round( PICTURE, TEXT );
	assert.equal( g.gap(), '0px' );
	assert.equal( g.writes[ 0 ].restored, true );
} );

// A picture opened past its size (its own shape row and its height) pushes the part after it down and makes its box taller; the box's
// own write, made in the same round, is innocent.
const grown = ( ref, key, draft, live, kind = 'style' ) => ( { kind, key, draft, live, ref, path: '' } );
const opened = () => {
	const tree = [ node( BANNER, { textWrap: 'pretty' }, [ node( PICTURE, { maxWidth: { desktop: '100%' } } ), node( TEXT ) ] ) ];
	const of = ( ref, attr, prop, before, after ) => ( { round: 1, group: `g-${ attr }`, ref, block: 'sgs/container', attr, prop, before, after } );
	const writes = [ of( PICTURE, 'maxWidth', 'max-width', { desktop: '140px' }, { desktop: '100%' } ), of( BANNER, 'textWrap', 'text-wrap', null, 'pretty' ) ];
	const all = [ grown( BANNER, 'h', 200, 500, 'box' ), grown( PICTURE, 'aspect-ratio', '1', '2' ), grown( PICTURE, 'h', 140, 440, 'box' ), grown( TEXT, 'y-after-row', 20, 320, 'box' ) ];
	const report = ( rows ) => ( { runs: [ { state: 'opening', width: 1440, pairs: { row: { diffs: rows } } } ] } );
	const trials = new Map();
	return { round: ( rows ) => guardRound( report( [] ), report( rows ), tree, writes, new Map(), cal, trials ).map( ( w ) => w.attr ), all, writes, tree };
};

test( 'MUST FAIL: a box that grew is not tried while the part inside it that got worse holds an untried write; undoing that write cures both and the box keeps its own', () => {
	const g = opened();
	assert.deepEqual( g.round( g.all ), [ 'maxWidth' ] );
	assert.deepEqual( g.round( [] ), [ 'maxWidth' ] );
	assert.deepEqual( g.writes.map( ( w ) => !! w.reverted ), [ true, false ] );
	assert.equal( g.tree[ 0 ].attributes.textWrap, 'pretty' );
} );

test( 'control: the part inside is innocent, so its write goes back and the box is tried next', () => {
	const g = opened();
	g.round( g.all );
	assert.deepEqual( g.round( g.all ), [ 'maxWidth', 'textWrap' ] );
	assert.equal( g.writes[ 0 ].restored, true );
	assert.equal( g.writes[ 1 ].trial, true );
} );
