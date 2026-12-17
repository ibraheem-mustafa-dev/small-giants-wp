// The walker's Playwright lookup (lib/playwright-path.mjs::playwrightIndex): the plugin's install, else $SGS_NODE_PATH, else the route's own
// install, so a worktree with no plugin node_modules still starts the walker (it failed with "Cannot find module" there, taking
// scripts/computed-route/tests/lint.test.mjs's two walker tests with it). Tests marked MUST FAIL fail without the fallback.
// Mutation list: tests/playwright-path.mutations.json. Run: node --test tests/playwright-path.test.mjs (from scripts/parity)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { playwrightIndex } from '../lib/playwright-path.mjs';

const HERE = path.resolve( '/repo/scripts/parity' );
const at = ( ...dirs ) => new Set( dirs.map( ( d ) => path.join( d, 'playwright/index.mjs' ) ) );
const PLUGIN = path.join( HERE, '../../plugins/sgs-blocks/node_modules' );
const ROUTE = path.join( HERE, '../computed-route/node_modules' );
const OTHER = path.resolve( '/main/plugins/sgs-blocks/node_modules' );
const find = ( held, env = {} ) => playwrightIndex( { here: HERE, env, exists: ( f ) => held.has( f ) } );

test( 'the plugin\'s install is used when it exists, ahead of every other', () => {
	assert.equal( find( at( PLUGIN, ROUTE, OTHER ), { SGS_NODE_PATH: OTHER } ), path.join( PLUGIN, 'playwright/index.mjs' ) );
} );

test( 'MUST FAIL: with no plugin install, the folder SGS_NODE_PATH names is used', () => {
	assert.equal( find( at( ROUTE, OTHER ), { SGS_NODE_PATH: OTHER } ), path.join( OTHER, 'playwright/index.mjs' ) );
} );

test( 'MUST FAIL: with no plugin install and no SGS_NODE_PATH, the route\'s own install is used', () => {
	assert.equal( find( at( ROUTE ) ), path.join( ROUTE, 'playwright/index.mjs' ) );
} );

test( 'negative control: an SGS_NODE_PATH with no playwright in it is skipped, and nothing anywhere is null', () => {
	assert.equal( find( at( ROUTE ), { SGS_NODE_PATH: OTHER } ), path.join( ROUTE, 'playwright/index.mjs' ) );
	assert.equal( find( at() ), null );
} );
