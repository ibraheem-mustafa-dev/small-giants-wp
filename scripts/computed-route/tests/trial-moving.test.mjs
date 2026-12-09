// Try before write (Spec 48 route-accuracy R6): a trial tells an element the page moves by itself from a page it did not give back.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { turnTrial } from '../lib/trial.mjs';

// A page: `boxes( clock, applied )` gives { pair: x }; every read moves the clock on by one, every wait by ten.
const fake = ( boxes, { undoes = () => true } = {} ) => {
	const p = { clock: 0, applied: false, turns: 0 };
	return Object.assign( p, {
		read: async () => ( { blockX: 0, pairs: Object.fromEntries( Object.entries( boxes( ++p.clock, p.applied, p.turns ) ).map( ( [ n, x ] ) => [ n, { box: { x } } ] ) ) } ),
		apply: async () => ( p.applied = true, p.turns++ ), undo: async () => undoes( p.turns ) && ( p.applied = false ), wait: async () => ( p.clock += 10 ), rules: async () => String( p.applied ),
	} );
};

test( 'MUST FAIL (2026-12-09): a ring a script drifts for ever is left out, the other pairs are judged and the page counts as given back', async () => {
	const t = await turnTrial( fake( ( c, on ) => ( { ring: 26 + c / 100, words: on ? 30 : 20 } ) ) );
	assert.equal( t.restored, true );
	assert.deepEqual( t.moving, [ 'ring' ] );
	assert.deepEqual( [ t.before.pairs, t.after.pairs ], [ { words: { box: { x: 20 } } }, { words: { box: { x: 30 } } } ] );
} );

test( 'MUST FAIL: a page the undo does not give back is not restored', async () => {
	const p = fake( ( c, on ) => ( { words: on ? 30 : 20 } ), { undoes: () => false } );
	const t = await turnTrial( p );
	assert.deepEqual( [ t.restored, p.turns ], [ false, 1 ], 'a second trial would start on the changed page and see no change' );
	const hidden = await turnTrial( fake( () => ( { words: 20 } ), { undoes: () => false } ) );
	assert.equal( hidden.restored, false, 'a colour left behind moves no box' );
	const stuck = await turnTrial( fake( ( c, on, turns ) => ( { words: 20 + turns * 5 } ) ) );
	assert.deepEqual( [ stuck.restored, stuck.moving ], [ false, [] ] );
} );

test( 'MUST FAIL: a picture that lands during the trial settles, so the trial is made again on the settled page', async () => {
	const p = fake( ( c, on ) => ( { words: ( c > 2 ? 50 : 20 ) + ( on ? 1 : 0 ) } ) );
	const t = await turnTrial( p );
	assert.deepEqual( [ t.restored, p.turns ], [ true, 2 ] );
	assert.deepEqual( [ t.before.pairs.words.box.x, t.after.pairs.words.box.x ], [ 50, 51 ] );
} );

test( 'positive control: a still page is tried once and read three times', async () => {
	const p = fake( ( c, on ) => ( { words: on ? 30 : 20 } ) );
	const t = await turnTrial( p );
	assert.deepEqual( [ t.restored, t.moving, p.turns, p.clock ], [ true, [], 1, 3 ] );
} );

test( 'MUST FAIL: the trial run judges what the turn gives it', () => {
	const src = fs.readFileSync( new URL( '../lib/trial-run.mjs', import.meta.url ), 'utf8' );
	assert.match( src, /const t = await turnTrial\( \{/ );
	assert.match( src, /restored = restored && t\.restored;/ );
} );
