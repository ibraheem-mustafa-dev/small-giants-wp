// Runs the cart trigger's width tests under PHPUnit so the mutation tool (scripts/computed-route/tools/mutate.mjs) can turn them red:
//   node scripts/computed-route/tools/mutate.mjs plugins/sgs-blocks tests/php/cart-trigger-width.mutations.json tests/php/cart-trigger-width.phpunit.test.mjs
// Needs `composer install` in plugins/sgs-blocks (vendor/phpunit); red without it, never skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );

test( 'MUST FAIL: a cart pill that shows no word at a device takes the saved trigger width there, and a pill that shows its word keeps the height only', () => {
	const r = spawnSync( process.env.PHP_BIN || 'php', [ 'vendor/phpunit/phpunit/phpunit', '--filter', 'CartTriggerSharedSettingsTest', '--do-not-cache-result' ], { cwd: ROOT, encoding: 'utf8', timeout: 100000 } );
	assert.equal( r.status, 0, `${ r.stdout }\n${ r.stderr }`.slice( -2000 ) );
} );
