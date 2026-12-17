// close-browser-on-exit: once a script has awaited `browser.close()` it disarms the exit scan, which on Windows starts
// PowerShell (9 to 12 s on a busy machine) to look for a browser that is already gone. A disarmed clean-up spawns
// nothing; an armed one still scans, so a crashed run still has its browser killed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import cp from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const require = createRequire( import.meta.url );

// Load the module with a counting stand-in for spawnSync (it takes spawnSync at load time).
function load() {
	const real = cp.spawnSync;
	let spawned = 0;
	cp.spawnSync = () => {
		spawned++;
		return { stdout: '', status: 0 };
	};
	const file = require.resolve( '../../lib/close-browser-on-exit.js' );
	delete require.cache[ file ];
	let mod;
	try {
		mod = require( file );
	} finally {
		cp.spawnSync = real;
	}
	return { mod, spawned: () => spawned, reset: () => { spawned = 0; } };
}

test( 'an armed clean-up scans for the tagged browser on exit', () => {
	const { mod, spawned, reset } = load();
	const kill = mod.closeBrowserOnExit();
	reset();
	kill();
	assert.ok( spawned() >= 1, 'the exit clean-up looks for the browser' );
} );

test( 'a disarmed clean-up spawns nothing', () => {
	const { mod, spawned, reset } = load();
	const kill = mod.closeBrowserOnExit();
	reset();
	kill.disarm();
	kill();
	assert.equal( spawned(), 0 );
} );

test( 'the walker disarms the clean-up right after awaiting the browser close', () => {
	const src = fs.readFileSync( path.join( HERE, '..', 'draft-live-walk.mjs' ), 'utf8' );
	assert.match( src, /const closeBrowser = closeOnExit\.closeBrowserOnExit\(\);/ );
	assert.match( src, /await browser\.close\(\);\s*closeBrowser\.disarm\(\);/ );
} );
