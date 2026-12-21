// Runs the cart badge letter spacing checks so the mutation tool (scripts/computed-route/tools/mutate.mjs) can turn them red:
//   node scripts/computed-route/tools/mutate.mjs plugins/sgs-blocks tests/php/cart-badge-letter-spacing.mutations.json tests/php/cart-badge-letter-spacing.standalone.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );

test( 'MUST FAIL: the cart badge takes a per-device letter spacing, empty by default, offered in the badge text panel', () => {
	const r = spawnSync( process.env.PHP_BIN || 'php', [ 'tests/php/run-cart-badge-letter-spacing-standalone.php' ], { cwd: ROOT, encoding: 'utf8', timeout: 100000 } );
	assert.equal( r.status, 0, `${ r.stdout }\n${ r.stderr }`.slice( -2000 ) );
} );
