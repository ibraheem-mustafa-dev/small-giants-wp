// solve.mjs::build: one wp-build-page.js run per rebuild, the saving one, and a refusal's message is handed back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from '../solve.mjs';

const surface = { envFile: '.claude/secrets/x.env', envKey: 'X', target: { postId: 7 } };

test( 'a rebuild runs wp-build-page.js once, without --dry-run', () => {
	const calls = [];
	const out = build( surface, 'trees/a.json', ( cmd, args ) => ( calls.push( args ), { status: 0, stdout: '', stderr: '' } ) );
	assert.deepEqual( out, { ok: true } );
	assert.equal( calls.length, 1 );
	assert.equal( calls[ 0 ].includes( '--dry-run' ), false );
	assert.deepEqual( calls[ 0 ].slice( -2 ), [ '--post-id', '7' ] );
} );

test( 'a refused tree fails the rebuild with the builder\'s own message', () => {
	const out = build( surface, 'trees/a.json', () => ( { status: 4, stdout: '', stderr: '[FAIL] tree rejected' } ) );
	assert.deepEqual( out, { ok: false, err: '[FAIL] tree rejected' } );
} );
