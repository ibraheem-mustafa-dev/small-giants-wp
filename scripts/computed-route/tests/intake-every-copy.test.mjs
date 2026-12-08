// FR-48-17: one review mark on a repeated element settles every copy. Copies that print different words ("1", "2", "3" on
// three step cards) are each saved under their own words, read from the inventory intake saved, because a decision's signature
// is the element's tag and words.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { reviewDecisions } from '../lib/intake-run-finalise.mjs';
import { savedElements } from '../lib/skeleton-saved-inventory.mjs';

const KEYS = [ 'Page/51#0', 'Page/51#1', 'Page/51#2' ];
const WORDS = [ '1', '2', '3' ];
const ROW = { rowId: 'skeleton:steps:Page/51', key: KEYS[ 0 ], keys: KEYS, copies: 3, distinctWords: 3, tag: 'div', words: '1', block: 'sgs/text' };
const intakeOf = ( row = {}, mark = 'block:sgs/label' ) => ( { skeletons: { steps: { rows: [ { ...ROW, ...row } ] } }, review: [ { rowId: ROW.rowId, mark } ] } );
const repoWith = ( inventories ) => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'every-copy-' ) );
	const dir = path.join( repo, 'sites', 'fx', 'build', 'intake', 'inventories' );
	fs.mkdirSync( dir, { recursive: true } );
	Object.entries( inventories ).forEach( ( [ s, elements ] ) => fs.writeFileSync( path.join( dir, `${ s }.json` ), JSON.stringify( { elements } ) ) );
	return repo;
};
const els = ( words ) => KEYS.map( ( key, i ) => ( { key, tag: 'div', words: words[ i ] } ) );
const saved = ( d ) => d.map( ( x ) => [ x.surface, x.element.key, x.element.words ] );

test( 'MUST FAIL: every copy is saved under its own words, on every surface the row stands for', () => {
	const elementOf = savedElements( repoWith( { steps: els( WORDS ), other: els( [ '1', '2', '9' ] ) } ), 'fx' );
	const d = reviewDecisions( intakeOf( { alsoIn: [ { surface: 'other', keys: KEYS } ] } ), '2026-12-08', elementOf );
	assert.deepEqual( saved( d ), [ ...KEYS.map( ( k, i ) => [ 'steps', k, WORDS[ i ] ] ), ...KEYS.map( ( k, i ) => [ 'other', k, [ '1', '2', '9' ][ i ] ] ) ] );
	assert.deepEqual( d.map( ( x ) => x.choice ), d.map( () => ( { block: 'sgs/label' } ) ) );
} );

test( 'negative control: a copy the saved inventory does not hold is never saved under another copy\'s words', () => {
	assert.deepEqual( saved( reviewDecisions( intakeOf(), '2026-12-08' ) ), [ [ 'steps', KEYS[ 0 ], '1' ] ] );
	const two = savedElements( repoWith( { steps: els( WORDS ).slice( 0, 2 ) } ), 'fx' );
	assert.deepEqual( saved( reviewDecisions( intakeOf( { alsoIn: [ { surface: 'unread', keys: KEYS } ] } ), '2026-12-08', two ) ), [ [ 'steps', KEYS[ 0 ], '1' ], [ 'steps', KEYS[ 1 ], '2' ] ] );
} );

test( 'negative control: copies that print one text are saved as the row, and an unmarked row saves nothing', () => {
	const other = savedElements( repoWith( { steps: els( [ 'x', 'x', 'x' ] ) } ), 'fx' );
	assert.deepEqual( saved( reviewDecisions( intakeOf( { distinctWords: undefined } ), '2026-12-08', other ) ).map( ( x ) => x[ 2 ] ), [ '1', '1', '1' ] );
	assert.deepEqual( reviewDecisions( intakeOf( {}, null ), '2026-12-08', other ), [] );
} );

test( 'MUST FAIL: a pick\'s own words stay with the first copy; its display type goes to every copy', () => {
	const pick = { finalisedBy: 'agent', block: 'sgs/business-info', attributes: { displayType: 'attribution', openStatusOpenLabel: 'First' } };
	const d = reviewDecisions( intakeOf( pick, 'accept' ), '2026-12-08', savedElements( repoWith( { steps: els( WORDS ) } ), 'fx' ) );
	assert.deepEqual( d.map( ( x ) => x.choice.attributes ), [ pick.attributes, { displayType: 'attribution' }, { displayType: 'attribution' } ] );
	const words = { finalisedBy: 'agent', block: 'sgs/business-info', attributes: { openStatusOpenLabel: 'First' } };
	assert.deepEqual( reviewDecisions( intakeOf( words, 'accept' ), '2026-12-08', savedElements( repoWith( { steps: els( WORDS ) } ), 'fx' ) ).map( ( x ) => x.choice.attributes ), [ words.attributes, undefined, undefined ] );
} );
