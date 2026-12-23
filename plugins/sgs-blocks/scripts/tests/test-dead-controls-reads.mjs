// node --test plugins/sgs-blocks/scripts/tests/test-dead-controls-reads.mjs
// check-dead-controls.js scans each block corpus once for composed names, however many attributes ask about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );

// Loaded before the check: counts the full scans that start with the media-atom name helpers' pattern.
const COUNTER = `
let scans = 0;
const exec = RegExp.prototype.exec;
RegExp.prototype.exec = function ( text ) {
	if ( this.lastIndex === 0 && this.source.startsWith( '(?:sgs_media_element_attr' ) ) scans++;
	return exec.call( this, text );
};
process.on( 'exit', () => process.stderr.write( 'scans=' + scans + '\\n' ) );
`;

test( 'one composed-name scan per distinct corpus', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'dead-controls-' ) );
	const counter = path.join( dir, 'count.cjs' );
	fs.writeFileSync( counter, COUNTER );
	const run = spawnSync( process.execPath, [ '-r', counter, path.join( SCRIPTS, 'check-dead-controls.js' ), '--json' ], {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024,
	} );
	const scans = Number( /scans=(\d+)/.exec( run.stderr )[ 1 ] );
	const blocks = fs.readdirSync( path.join( SCRIPTS, '..', 'src', 'blocks' ), { withFileTypes: true } ).filter( ( d ) => d.isDirectory() ).length;
	// A block's corpus is asked about with the shared includes and, in one check, without them.
	assert.ok( scans > 0 && scans <= 2 * blocks + 2, `${ scans } scans for ${ blocks } blocks` );
	fs.rmSync( dir, { recursive: true } );
} );
