// `intake.mjs <client> --surfaces <slugs>` reads only those surfaces again and keeps every other surface's saved skeleton
// (lib/intake-run.mjs::keptSurfaces, ::withKeptSkeletons). The skeletons stage builds its entries from the named surfaces alone,
// so a run that wrote them as they came dropped the rest of intake.json's skeletons: Eye Care's intake kept 1 of 27 after reading
// the lens configurator again (14 December 2026; Mama's had lost 30 of 31 on 1 November, a fix a later revert took out). A site run
// that reads one stale saved inventory again (lib/saved-inventory-reread.mjs) would otherwise fail every other surface with "no intake
// surface".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { keptSurfaces, withKeptSkeletons } from '../lib/intake-run.mjs';

const SAVED = { a: { id: 'S-1', inventory: { elements: 1 } }, b: { id: 'S-2', inventory: { elements: 2 } }, c: { id: 'S-3', gap: 'no root' }, d: { id: 'S-4', inventory: { elements: 4 } } };
const NOW = { files: { 'x.dc.html': 'h1' }, route: { commit: 'c1' } };

function client( { inventories = [ 'a', 'b', 'd' ], recorded = NOW, intake = true } = {} ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-keep-' ) );
	const at = { intake: path.join( dir, 'intake.json' ), inventories: path.join( dir, 'inventories' ), folder: path.join( dir, 'handoff' ) };
	fs.mkdirSync( at.inventories );
	fs.mkdirSync( at.folder );
	intake && fs.writeFileSync( at.intake, JSON.stringify( { skeletons: SAVED } ) );
	inventories.forEach( ( s ) => fs.writeFileSync( path.join( at.inventories, `${ s }.json` ), JSON.stringify( { sources: recorded, elements: [] } ) ) );
	return at;
}

test( 'MUST FAIL: the surfaces the run does not read again are kept, by slug or surfaces.json id', () => {
	const at = client();
	const bySlug = keptSurfaces( at, [ 'b' ], NOW );
	assert.deepEqual( Object.keys( bySlug.kept ), [ 'a', 'c', 'd' ] );
	assert.deepEqual( Object.keys( bySlug.saved ), [ 'a', 'b', 'c', 'd' ] );
	assert.deepEqual( Object.keys( keptSurfaces( at, [ 'S-1', 'S-4' ], NOW ).kept ), [ 'b', 'c' ] );
	// A first run has no saved record: nothing to keep.
	assert.deepEqual( keptSurfaces( client( { intake: false } ), [ 'b' ], NOW ), { saved: {}, kept: {} } );
} );

test( 'MUST FAIL: the record holds every surface in its saved order, the read ones from this run', () => {
	const read = { b: { id: 'S-2', inventory: { elements: 20 } } };
	const merged = withKeptSkeletons( read, keptSurfaces( client(), [ 'b' ], NOW ) );
	assert.deepEqual( Object.keys( merged ), [ 'a', 'b', 'c', 'd' ] );
	assert.equal( merged.b.inventory.elements, 20 );
	assert.equal( merged.a.inventory.elements, 1 );
	// A surface the saved record lacked comes last; one the run was asked to read and gave no entry for is not kept as it was.
	assert.deepEqual( Object.keys( withKeptSkeletons( { z: { id: 'S-9' } }, keptSurfaces( client(), [ 'z' ], NOW ) ) ), [ 'a', 'b', 'c', 'd', 'z' ] );
	assert.equal( 'b' in withKeptSkeletons( {}, keptSurfaces( client(), [ 'b' ], NOW ) ), false );
} );

test( 'MUST FAIL: a kept surface whose saved inventory is missing, or read from another version of the draft, refuses the run', () => {
	assert.throws( () => keptSurfaces( client( { inventories: [ 'a', 'b' ] } ), [ 'b' ], NOW ), /1 other surface\(s\) are missing or stale.*d \(no saved inventory\)/ );
	assert.throws( () => keptSurfaces( client( { recorded: { files: { 'x.dc.html': 'old' } } } ), [ 'b' ], NOW ), /2 other surface\(s\) are missing or stale.*a \(inventory a is stale: .*x\.dc\.html changed/ );
	// A surface that is a gap row, or the one being read again, needs no saved inventory.
	assert.doesNotThrow( () => keptSurfaces( client( { inventories: [ 'a', 'd' ] } ), [ 'b' ], NOW ) );
} );

test( 'runIntake keeps them: the check runs before the worker and the merge before the skeleton rows are proposed again', () => {
	const src = fs.readFileSync( fileURLToPath( new URL( '../lib/intake-run.mjs', import.meta.url ) ), 'utf8' );
	const at = ( s ) => src.indexOf( s );
	assert.ok( at( 'keep = keptSurfaces( at, o.surfaces, hashed )' ) > 0 && at( 'keep = keptSurfaces( at, o.surfaces, hashed )' ) < at( 'await runIsolated( WORKER' ) );
	// Only the surfaces this run read are proposed again: the others keep their rows and the marks on them (15 minutes and 72 marks on Eye Care).
	assert.match( src, /only: o\.surfaces \? readAgain : null, allowMissingPaint: o\.allowMissingPaint \} \)/ );
	assert.ok( at( 'withKeptSkeletons( record.skeletons, keep )' ) > at( 'let { record } = built' ) && at( 'withKeptSkeletons( record.skeletons, keep )' ) < at( 'refreshIntakeSkeletons( {' ) );
} );
