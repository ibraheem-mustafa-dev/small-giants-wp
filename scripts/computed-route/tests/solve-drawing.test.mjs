// Solve on the drawing (lib/solve-drawing.mjs): guard suspects undone alone on drawings, each save checked against its
// drawing, and the way back to the saved-site trial and guard. Mutation list: tests/solve-drawing.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guardOnDrawings, drawingSession, openDrawing, holds, judgeTogether } from '../lib/solve-drawing.mjs';
import { guardRound } from '../lib/guard.mjs';
import { solveLoop } from '../lib/solve-loop.mjs';

const node = ( ref, attributes = {}, innerBlocks = [] ) => ( { name: 'sgs/container', attributes: { className: ref, ...attributes }, innerBlocks } );
const row = ( ref ) => ( { kind: 'style', key: 'justify-content', draft: 'center', live: 'normal', ref, path: '' } );
const run = ( ...refs ) => ( { runs: [ { state: 'opening', width: 1440, pairs: { row: { diffs: refs.map( row ) } } } ] } );
const cal = () => ( { settings: {}, discovered: {} } );
const write = ( ref, attr ) => ( { round: 1, group: `g-${ ref }-${ attr }`, ref, block: 'sgs/container', attr, prop: 'column-gap', before: null, after: 'x' } );

// Two blocks, each with two writes; on each, one setting (the culprit) breaks its own row.
const setup = () => {
	const built = [ node( 'cr-ref-a', { gap: 'x', width: 'x' } ), node( 'cr-ref-b', { gap: 'x', width: 'x' } ) ];
	const tree = structuredClone( built );
	const lastWrites = [ write( 'cr-ref-a', 'gap' ), write( 'cr-ref-a', 'width' ), write( 'cr-ref-b', 'gap' ), write( 'cr-ref-b', 'width' ) ];
	const culprits = { 'cr-ref-a': 'width', 'cr-ref-b': 'gap' };
	const drawnWith = [];
	const walkDrawn = async ( writes ) => {
		drawnWith.push( writes );
		return run( ...Object.entries( culprits ).filter( ( [ ref, attr ] ) => ! writes.some( ( w ) => w.ref === ref && w.attr === attr && null === w.value ) ).map( ( [ ref ] ) => ref ) );
	};
	return { built, tree, lastWrites, walkDrawn, drawnWith, trials: new Map(), blocked: new Map() };
};

test( 'MUST FAIL: every suspect is tried alone on its own drawing, and only the culprits are undone', async () => {
	const g = setup();
	const changed = await guardOnDrawings( { base: run(), report: run( 'cr-ref-a', 'cr-ref-b' ), tree: g.tree, built: g.built, lastWrites: g.lastWrites, blocked: g.blocked, calFor: cal, trials: g.trials, drawing: { post: 1 }, walkDrawn: g.walkDrawn, round: 2, log: () => {} } );
	assert.ok( g.drawnWith.length >= 2 );
	assert.ok( g.drawnWith.every( ( writes ) => 1 === writes.length ), 'one setting undone per drawing' );
	assert.deepEqual( changed.map( ( w ) => `${ w.ref } ${ w.attr }` ).sort(), [ 'cr-ref-a width', 'cr-ref-b gap' ] );
	assert.ok( changed.every( ( w ) => w.reverted && /proven on a drawing: undone alone/.test( w.revertReason ) ) );
	assert.equal( g.tree[ 0 ].attributes.width, undefined );
	assert.equal( g.tree[ 0 ].attributes.gap, 'x' );
	assert.equal( g.tree[ 1 ].attributes.gap, undefined );
	assert.equal( g.blocked.get( 'g-cr-ref-b-gap' ).gap, 'breaks-layout' );
	assert.equal( g.blocked.has( 'g-cr-ref-a-gap' ), false );
	assert.ok( [ ...g.trials.values() ].every( ( t ) => ! t.setting ), 'nothing left under trial' );
} );

test( 'MUST FAIL: a saved-site walk that undid two settings never calls either proven', () => {
	const g = setup();
	const writes = g.lastWrites;
	const trials = new Map();
	guardRound( run(), run( 'cr-ref-a', 'cr-ref-b' ), g.tree, writes, g.blocked, cal, trials );
	guardRound( run(), run(), g.tree, writes, g.blocked, cal, trials );
	const reverted = writes.filter( ( w ) => w.reverted );
	assert.equal( reverted.length, 2 );
	assert.ok( reverted.every( ( w ) => /not proven: cleared with 1 other/.test( w.revertReason ) ) );
} );

// A drawing that records what it was asked, its saved page differing from the drawn one when `differ` says so.
const fake = ( { differ = [] } = {} ) => {
	const calls = [];
	return { calls, drawing: { post: 1, trial: async () => ( calls.push( 'trial' ), [] ), page: async ( w ) => ( calls.push( `draw ${ w.map( ( x ) => x.attr ).join() }` ), { lines: [] } ), savedDiffers: async () => ( calls.push( 'compare' ), differ ), close: () => calls.push( 'close' ) } };
};
const session = async ( opts ) => {
	const f = fake( opts );
	const tree = [ { name: 'sgs/text', attributes: { className: 'cr-ref-a' } } ];
	const blocked = new Map();
	const s = drawingSession( { enabled: true, open: async () => f.drawing, tree, blocked, walkDrawn: null, log: () => {} } );
	await s.build( async () => ( { ok: true } ) );
	await s.trial( [], {}, [] );
	return { ...f, s, tree, blocked };
};

test( 'every save is drawn first and checked against its drawing', async () => {
	const g = await session();
	g.tree[ 0 ].attributes.margin = '2px';
	await g.s.build( async () => ( g.calls.push( 'save' ), { ok: true } ) );
	assert.deepEqual( g.calls, [ 'trial', 'draw margin', 'save', 'compare' ] );
	assert.match( g.s.note(), /1 save\(s\) drew the same page/ );
} );

test( 'MUST FAIL: a saved page that differs from its drawing ends the drawing and frees what it left out', async () => {
	const g = await session( { differ: [ 'a line' ] } );
	g.blocked.set( 'g-left', {} ).set( 'g-guard', {} );
	g.s.left( [ { group: 'g-left' } ] );
	g.tree[ 0 ].attributes.margin = '2px';
	await g.s.build( async () => ( { ok: true } ) );
	assert.equal( g.blocked.has( 'g-left' ), false );
	assert.equal( g.blocked.has( 'g-guard' ), true );
	assert.equal( await g.s.trial( [], {}, [] ), null );
	assert.equal( await g.s.guard( {} ), null );
	assert.match( g.s.note(), /differed from its drawing/ );
	const gaps = { 'g-left': 1 };
	g.s.settleGaps( gaps, [ { group: 'g-left' } ] );
	assert.deepEqual( gaps, {} );
} );

test( 'a drawing that is off is never asked: --no-drawing, and a site that is not on this computer', async () => {
	const s = drawingSession( { enabled: false, open: async () => assert.fail( 'opened' ), tree: [], blocked: new Map(), walkDrawn: null, log: () => {} } );
	await s.build( async () => ( { ok: true } ) );
	assert.equal( await s.trial( [], {}, [] ), null );
	assert.match( s.note(), /--no-drawing/ );
	assert.deepEqual( await openDrawing( { walkerCfg: { live: { url: 'https://example.com/' }, pairs: [] }, target: { postId: 1 } } ), { off: 'the site is not on this computer' } );
} );

test( 'the loop waits for a guard that draws before it goes on', async () => {
	const seen = [];
	let guards = 0;
	await solveLoop( {
		maxRounds: 1,
		build: () => ( seen.push( 'build' ), { ok: true } ),
		walk: async () => ( {} ),
		guard: async () => ( 1 === ++guards ? [ { group: 'g', reverted: true } ] : [] ),
		write: () => ( { writes: [ { group: 'g' } ], gaps: {} } ),
		save: () => {},
		log: () => {},
	} );
	assert.equal( guards, 2 );
	assert.equal( seen.length, 3 );
} );

test( 'a ref is matched whole', () => {
	assert.equal( holds( 'class="cr-ref-home-12"', 'cr-ref-home-1' ), false );
	assert.equal( holds( 'class="a cr-ref-home-1 b"', 'cr-ref-home-1' ), true );
} );

// Settings as the trial leaves them: each passed by a CSS swap. `boxes` are the pair measurements each verdict holds.
const passed = ( attr, delta, moves, seen = 'restyled' ) => [ { ref: 'cr-ref-a', attr }, { verdict: moves ? 'keep' : 'no-box-change', delta, seen, pairs: [ { before: 5, after: moves ? 5 + delta : 5 } ] } ];
const trialOf = ( ...list ) => ( { cands: list.map( ( [ c ] ) => c ), resultOf: new Map( list.map( ( [ c, r ] ) => [ `${ c.ref }|${ c.attr }`, r ] ) ) } );
const dropped = ( { resultOf } ) => [ ...resultOf ].filter( ( [ , r ] ) => 'reject' === r.verdict ).map( ( [ name ] ) => name );
const judgedBy = ( bad ) => ( list ) => ( { verdict: bad( list.map( ( c ) => c.attr ) ) ? 'reject' : 'keep', seen: 'loaded' } );

test( 'MUST FAIL: a setting a swap passed and a loaded page moves is dropped alone, never its partner', async () => {
	const t = trialOf( passed( 'gap', -3, true ), passed( 'lineHeight', -20, true ), passed( 'width', -5, true ) );
	await judgeTogether( t.cands, t.resultOf, judgedBy( ( set ) => set.includes( 'lineHeight' ) ), () => {} );
	assert.deepEqual( dropped( t ), [ 'cr-ref-a|lineHeight' ] );
	assert.equal( t.resultOf.get( 'cr-ref-a|gap' ).why, undefined );
} );

test( 'MUST FAIL: settings that each pass and fail only together are all kept, and say so', async () => {
	const t = trialOf( passed( 'colour', 0, false ), passed( 'configColGap', -48, true ), passed( 'gap', -3, true ) );
	await judgeTogether( t.cands, t.resultOf, judgedBy( ( set ) => set.includes( 'colour' ) && set.includes( 'configColGap' ) ), () => {} );
	assert.deepEqual( dropped( t ), [] );
	assert.match( t.resultOf.get( 'cr-ref-a|configColGap' ).why, /together.*left to the real save and the guard/ );
} );
