// The site's menus inside the site run (lib/site-run-menus.mjs, Spec 48 FR-48-55 part 3): a run that proposes and builds a header, footer
// or drawer writes the menus those blocks show before anything is proposed. MUST FAIL: a run that left the menus as the first build wrote
// them showed "Shop" for the draft's "Sunglasses" and had no "Size guide" (Eye Care's drawer and help menu, 2026-12-20).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { MENU_KINDS, menusArgs, menusDetail, menusDue } from '../lib/site-run-menus.mjs';
import { SHARED_KINDS } from '../lib/site-run-order.mjs';

const FULL = 'inventory,propose,fill,build,solve,apply,walk'.split( ',' );

test( 'menusDue: a run that proposes and builds a header, footer or drawer writes the menus', () => {
	for ( const kind of MENU_KINDS ) {
		assert.equal( menusDue( { stages: FULL, kinds: [ 'page', kind ] } ), true, kind );
	}
} );

test( 'menusDue: a page alone, a walk alone, a proposal alone and a rebuild alone write nothing', () => {
	assert.equal( menusDue( { stages: FULL, kinds: [ 'page', undefined ] } ), false );
	assert.equal( menusDue( { stages: [ 'walk' ], kinds: [ 'header' ] } ), false );
	assert.equal( menusDue( { stages: [ 'inventory', 'propose', 'fill' ], kinds: [ 'header' ] } ), false );
	assert.equal( menusDue( { stages: [ 'build', 'walk' ], kinds: [ 'header' ] } ), false );
} );

test( 'MENU_KINDS are kinds the site run knows', () => {
	MENU_KINDS.forEach( ( k ) => assert.ok( SHARED_KINDS.includes( k ), k ) );
} );

test( 'the step is the site build\'s own menus step, applied, for this site and checkout', () => {
	assert.deepEqual( menusArgs( { script: 's.mjs', client: 'c', site: 'local-x', repo: 'R' } ), [ 's.mjs', 'c', '--site', 'local-x', '--menus', '--apply', '--repo', 'R' ] );
} );

test( 'menusDetail: the step count, every reason it stopped, or that it said nothing', () => {
	assert.equal( menusDetail( 'site build: c\n3 menu step(s) applied\n\n' ), '3 menu step(s) applied' );
	assert.equal( menusDetail( '0 menu step(s)\n  STOP  post 628 is not marked\nFAILED one\n' ), 'STOP  post 628 is not marked | FAILED one' );
	assert.equal( menusDetail( '' ), 'the menus step printed no result' );
} );

test( 'the site run writes the menus before it proposes', () => {
	const src = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	const at = src.indexOf( 'menusDue( {' );
	assert.ok( at > 0 && at < src.indexOf( 'navCurrentSteps( stages ).read' ) );
} );
