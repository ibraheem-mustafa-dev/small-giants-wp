// lib/site-run-build-check.mjs: a surface is built once, and dry-run first only when parts are saved ahead of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkBeforeParts } from '../lib/site-run-build-check.mjs';

const asked = async ( parts ) => {
	const calls = [];
	await checkBeforeParts( { parts, builder: [ 'b.js', '--tree', 't.json' ], exec: async ( ...a ) => calls.push( a ) } );
	return calls;
};

test( 'a surface with no template part runs no dry run', async () => {
	assert.deepEqual( await asked( [] ), [] );
} );

test( 'a surface with parts has its tree checked before any part is saved, and a refusal stops the build', async () => {
	assert.deepEqual( await asked( [ { slug: 'bar' } ] ), [ [ 'dry', 'node', [ 'b.js', '--tree', 't.json', '--dry-run' ] ] ] );
	await assert.rejects( checkBeforeParts( { parts: [ {} ], builder: [], exec: async () => {
		throw new Error( 'exit 4: [FAIL] tree rejected' );
	} } ), /exit 4: \[FAIL\] tree rejected/ );
} );

test( 'site-run.mjs checks before it saves parts and builds nothing else with --dry-run', () => {
	const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.equal( source.includes( "'--dry-run'" ), false );
	assert.ok( source.indexOf( 'checkBeforeParts( { parts, builder, exec } )' ) < source.indexOf( 'for ( const part of parts )' ) );
} );
