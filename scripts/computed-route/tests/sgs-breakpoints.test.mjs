// SGS's device switch points are read from the shared breakpoint source (plugins/sgs-blocks/src/utils/breakpoints.js) and never typed again: the
// route's tier list (lib/fill-width-gate.mjs::TIERS) and its sweep's boundary list (lib/fill-values.mjs::SGS_BOUNDARIES) are that read.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSgsBreakpoints, readSgsBreakpoints, SGS_TIERS, BREAKPOINTS_SOURCE } from '../lib/sgs-breakpoints.mjs';
import { TIERS } from '../lib/fill-width-gate.mjs';
import { SGS_BOUNDARIES } from '../lib/fill-values.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const PLANTED = 'export const SGS_BREAKPOINTS = {\n\tTABLET_MAX: 1099,\n\tMOBILE_MAX: 799,\n};\n';

test( 'the shared source gives the switch points the route has always used (negative control: values unchanged)', () => {
	assert.deepEqual( SGS_TIERS, [ 768, 1024 ] );
	assert.deepEqual( TIERS, [ 768, 1024 ] );
	assert.deepEqual( SGS_BOUNDARIES, [ 768, 1024 ] );
	assert.deepEqual( readSgsBreakpoints( BREAKPOINTS_SOURCE ), { mobileMax: 767, tabletMax: 1023, tiers: [ 768, 1024 ] } );
} );

test( 'a tier starts one pixel above the previous tier\'s maximum', () => {
	assert.deepEqual( parseSgsBreakpoints( PLANTED ).tiers, [ 800, 1100 ] );
} );

test( 'MUST FAIL: a source with no tier maximum, or tiers out of order, is refused', () => {
	assert.throws( () => parseSgsBreakpoints( 'export const SGS_BREAKPOINTS = { MOBILE_MAX: 767 };' ), /TABLET_MAX/ );
	assert.throws( () => parseSgsBreakpoints( 'export const SGS_BREAKPOINTS = { TABLET_MAX: 700, MOBILE_MAX: 767 };' ), /not above/ );
} );

test( 'MUST FAIL: the route\'s two lists follow the source: a planted source moves both (a typed list would not)', () => {
	const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'bp-' ) );
	const file = path.join( dir, 'breakpoints.js' );
	fs.writeFileSync( file, PLANTED );
	const r = spawnSync( process.execPath, [ '--input-type=module', '-e', 'import { TIERS } from "./lib/fill-width-gate.mjs"; import { SGS_BOUNDARIES } from "./lib/fill-values.mjs"; console.log( JSON.stringify( [ TIERS, SGS_BOUNDARIES ] ) );' ], { cwd: ROUTE, env: { ...process.env, SGS_BREAKPOINTS_SOURCE: file, SGS_NO_SITE: '1' }, encoding: 'utf8' } );
	fs.rmSync( dir, { recursive: true, force: true } );
	assert.equal( r.status, 0, r.stderr );
	assert.deepEqual( JSON.parse( r.stdout.trim().split( '\n' ).pop() ), [ [ 800, 1100 ], [ 800, 1100 ] ] );
} );
