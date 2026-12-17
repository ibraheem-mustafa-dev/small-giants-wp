// Proves R-47-11 (live-site safety) and the tree operations Solve relies on: refs, deep writes, stripping.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { addRefs, stripRefs, nodeByRef, setAttr, assertWritable, assertQuiet, refOf, FORBIDDEN_POSTS } from '../lib/tree.mjs';
import { frameworkDbPath } from '../lib/framework-db.mjs';

const tree = () => [ { name: 'sgs/container', attributes: { className: 'keep' }, innerBlocks: [ { name: 'sgs/heading', attributes: { padding: { desktop: { top: '8px' }, mobile: { top: '4px' } } } } ] } ];
const manifests = { calibrationTargets: { 'eye-care-test': { postId: 900 } }, surfaces: { footer: { target: { postId: 182 } }, product: { target: { template: 'single-product' } } } };

test( 'addRefs numbers nodes depth-first, keeps existing classes, and is idempotent', () => {
	const t = tree();
	assert.equal( addRefs( t, 'footer' ), 2 );
	assert.equal( t[ 0 ].attributes.className, 'keep cr-ref-footer-0' );
	assert.equal( refOf( t[ 0 ].innerBlocks[ 0 ] ), 'cr-ref-footer-1' );
	assert.equal( addRefs( t, 'footer' ), 0 );
	assert.equal( nodeByRef( t, 'cr-ref-footer-1' ).name, 'sgs/heading' );
	stripRefs( t );
	assert.equal( t[ 0 ].attributes.className, 'keep' );
	assert.equal( t[ 0 ].innerBlocks[ 0 ].attributes.className, undefined );
} );

test( 'addRefs gives a node added to a numbered tree a fresh number, never one already in use', () => {
	// A tree numbered once (0, 1, 2), then a new node inserted before the last one: its depth-first index (2)
	// is already taken by the node it pushed down, so the index cannot be its number.
	const t = [ { name: 'sgs/container', attributes: { className: 'cr-ref-dm-0' }, innerBlocks: [
		{ name: 'sgs/heading', attributes: { className: 'cr-ref-dm-1' } },
		{ name: 'sgs/google-rating-badge', attributes: {} },
		{ name: 'sgs/button', attributes: { className: 'cr-ref-dm-2 extra' } },
	] } ];
	assert.equal( addRefs( t, 'dm' ), 1 );
	assert.equal( refOf( t[ 0 ].innerBlocks[ 1 ] ), 'cr-ref-dm-3' );
	const refs = [];
	walkRefs( t, refs );
	assert.equal( new Set( refs ).size, refs.length, 'every ref is unique' );
} );

function walkRefs( nodes, out ) {
	for ( const n of nodes ) {
		out.push( refOf( n ) );
		walkRefs( n.innerBlocks || [], out );
	}
}

test( 'setAttr deep-merges one side of one tier and keeps the rest', () => {
	const n = tree()[ 0 ].innerBlocks[ 0 ];
	const r = setAttr( n, { attr: 'padding', value: { desktop: { bottom: '0px' } }, merge: 'deep' } );
	assert.deepEqual( r.after, { desktop: { top: '8px', bottom: '0px' }, mobile: { top: '4px' } } );
} );

test( 'listed targets pass', () => {
	assert.ok( assertWritable( { postId: 182 }, manifests ) );
	assert.ok( assertWritable( { template: 'single-product' }, manifests ) );
} );

test( 'MUST FAIL: the canary homepage, a motion fixture or an unlisted post is refused, even when listed', () => {
	const listed = { ...manifests, surfaces: { ...manifests.surfaces, bad: { target: { postId: 2742 } } } };
	assert.throws( () => assertWritable( { postId: 2742 }, listed ), /R-47-11/ );
	assert.throws( () => assertWritable( { postId: 2603 }, manifests ), /R-47-11/ );
	assert.throws( () => assertWritable( { postId: 199 }, manifests ), /neither/ );
	assert.throws( () => assertWritable( { templatePart: 'header' }, manifests ), /neither/ );
} );

// The local process list is stubbed (a reseed or deploy another session runs here would fail the run); ssh stays real.
// `list` is one command line, served as lib/tree.mjs::localProcesses reads this platform's list (PowerShell's JSON, or ps).
function withLocalList( list, fn ) {
	const real = childProcess.execFileSync;
	const served = 'win32' === process.platform
		? JSON.stringify( list ? [ { ProcessId: 2, ParentProcessId: 1, CommandLine: list } ] : [] )
		: ( list ? `    2     1 ${ list }
` : '' );
	childProcess.execFileSync = ( cmd, ...rest ) => ( /ssh(\.exe)?$/i.test( cmd ) ? real( cmd, ...rest ) : served );
	syncBuiltinESMExports();
	try {
		return fn();
	} finally {
		childProcess.execFileSync = real;
		syncBuiltinESMExports();
	}
}

test( 'MUST FAIL: a local mirror (sshArgs null) skips the host check; an unreachable host still fails the run', () => {
	withLocalList( '', () => {
		assert.throws( () => assertQuiet( [ '-o', 'ConnectTimeout=2', '-o', 'BatchMode=yes', '-p', '1', 'nobody@127.0.0.1' ] ) );
		assert.equal( assertQuiet( null ), true );
	} );
	// Negative control: a reseed of this run's own database still fails the run. It names that database, because a
	// reseed naming none writes the shared one, which a run on a private copy (SGS_FRAMEWORK_DB) rightly ignores.
	withLocalList( `python sgs-update-v2.py --db "${ frameworkDbPath() }"`, () => assert.throws( () => assertQuiet( null ), /R-47-11: a deploy or reseed is running on this machine/ ) );
} );

// MUST FAIL: the project CLAUDE.md names the canary homepage, posts page and motion-QA fixture pages; a page it names that the list lacks could be written.
test( 'every canary page the project CLAUDE.md protects is a forbidden post, and assertWritable refuses it', () => {
	const md = fs.readFileSync( new URL( '../../../CLAUDE.md', import.meta.url ), 'utf8' );
	const home = md.match( /Homepage = \*\*page (\d+)\*\*.*?posts page = \*\*(\d+)\*\*/ );
	const fixtures = md.match( /Canary pages ([\d, ]+) are motion-QA fixtures/ );
	assert.ok( home && fixtures, 'the project CLAUDE.md lines naming the canary pages were not found' );
	const ids = [ home[ 1 ], home[ 2 ], ...fixtures[ 1 ].split( /,\s*/ ) ].map( Number );
	assert.ok( ids.length >= 12 );
	const missing = ids.filter( ( id ) => ! FORBIDDEN_POSTS.includes( id ) );
	assert.deepEqual( missing, [], `FORBIDDEN_POSTS lacks ${ missing.join( ', ' ) }` );
	const all = { calibrationTargets: Object.fromEntries( ids.map( ( id ) => [ `t${ id }`, { postId: id } ] ) ), surfaces: {} };
	ids.forEach( ( id ) => assert.throws( () => assertWritable( { postId: id }, all ), /R-47-11/ ) );
} );
