// The site-wide settings a run read reach the clone's site (lib/site-run-settings.mjs): every token patch and option file of
// the run is applied once, and a live or reference site is refused. Planted run folders in a temporary checkout; the site's PHP
// and wp-cli are recorded, never run.
// Run: SGS_NO_SITE=1 node --test tests/site-run-settings.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { applyRunSettings, mergeSettings, paintedAs, runSettings, settlingFolders } from '../lib/site-run-settings.mjs';
import { filledFromDraft } from '../lib/run-versions.mjs';
import { draftHashOf } from '../lib/origin-file.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const SNAPSHOT = { version: 3, settings: { color: { palette: [ { slug: 'acc', color: '#9C8B78' } ] }, custom: { focus: { source: 'draft', width: '2px', ring: 'var(--wp--preset--color--acc)' } } } };
const json = ( file, value ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, `${ JSON.stringify( value, null, 2 ) }\n` );
};

// A checkout with one client and a run of two surfaces and a toast read.
function planted() {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-settings-' ) );
	const site = path.join( repo, 'sites', 'c' );
	json( path.join( site, 'theme-snapshot.json' ), SNAPSHOT );
	const about = path.join( site, 'build', 'qa', 'fill', 'shop-sections', '2026-01-01T00-00-00' );
	const contact = path.join( site, 'build', 'qa', 'fill', 'contact', '2026-01-01T00-00-00' );
	const toast = path.join( site, 'build', 'qa', 'site-run', '2026-01-01T00-00-00', 'toast' );
	// A declared focus value on one surface.
	json( path.join( about, 'theme-snapshot.patch.json' ), { settings: { custom: { focus: { offset: '3px', ring: '#9c8b78' } } } } );
	// A surface whose focus values were computed by the browser.
	json( path.join( contact, 'theme-snapshot.patch.json' ), { settings: { custom: { focus: { width: '1px', ring: '#101010', style: 'auto' } } } } );
	json( path.join( contact, 'fill-report.json' ), { snapshotPatch: { entries: [ 'width', 'ring', 'style' ].map( ( k ) => ( { path: `settings.custom.focus.${ k }`, browser: true } ) ) } } );
	json( path.join( about, 'site-options.json' ), { option: 'sgs_order_numbering', records: [ 'account' ], value: { prefix: 'EC-' } } );
	json( path.join( toast, 'theme-snapshot.patch.json' ), { settings: { custom: { toast: { offsetBottom: '32px', duration: '3.2s' } } } } );
	json( path.join( toast, 'site-options.json' ), { option: 'sgs_cart_line_summary', records: [ 'draft add-to-bag message' ], value: { addedToBag: 'Added to bag' } } );
	const calls = { php: [], wp: [] };
	const run = ( over = {} ) => applyRunSettings( {
		repo, client: 'c', site: 'local-c', targets: { 'local-c': {}, 'shop-c': { protected: 'the live shop' } },
		folders: [ { dir: about, from: 'shop-sections' }, { dir: contact, from: 'contact' }, { dir: toast, from: 'toast' } ],
		runPhp: ( php ) => ( calls.php.push( php ), php.includes( 'get_option' ) ? '{"sgs_order_numbering":null,"sgs_cart_line_summary":{"other":"kept"}}' : '{"post":7}' ),
		wp: ( args ) => calls.wp.push( args ), ...over,
	} );
	return { repo, run, calls, snapshot: () => JSON.parse( fs.readFileSync( path.join( site, 'theme-snapshot.json' ), 'utf8' ) ) };
}

test( 'MUST FAIL: the toast tokens and the run\'s other tokens reach the snapshot and the site\'s styles', () => {
	const p = planted();
	const r = p.run();
	const custom = p.snapshot().settings.custom;
	assert.deepEqual( custom.toast, { offsetBottom: '32px', duration: '3.2s' } );
	assert.equal( custom.focus.offset, '3px' );
	const styles = p.calls.php.find( ( x ) => x.includes( 'get_user_global_styles_post_id' ) );
	const patch = JSON.parse( Buffer.from( /base64_decode\( '([^']+)'/.exec( styles )[ 1 ], 'base64' ).toString() );
	assert.deepEqual( patch.settings.custom.toast, custom.toast );
	assert.equal( patch.settings.custom.focus.ring, 'var(--wp--preset--color--acc)', 'the site takes the snapshot\'s own form' );
	assert.equal( r.tokens.length, 6 );
} );

test( 'a value the browser computed leaves the draft\'s own alone, and a value equal to the held one keeps its form', () => {
	const p = planted();
	const r = p.run();
	const focus = p.snapshot().settings.custom.focus;
	assert.deepEqual( [ focus.width, focus.ring, focus.style ], [ '2px', 'var(--wp--preset--color--acc)', 'auto' ], 'a computed value is taken only where the snapshot holds none' );
	assert.deepEqual( r.held.map( ( h ) => h.path ), [ 'settings.custom.focus.width' ] );
	const bare = mergeSettings( { settings: {} }, [ { path: 'settings.custom.focus.width', value: '1px', browser: true } ] );
	assert.equal( bare.snapshot.settings.custom.focus.width, '1px' );
} );

// Mama's pressed button: the snapshot's `0 0 0 var(--…--text)` was replaced by the same shadow with its colour spelled out.
test( 'MUST FAIL: a shadow that paints as the held one keeps the held form, its palette and role references with it; another shadow is taken', () => {
	const text = 'var(--wp--preset--color--text)';
	const snapshot = { settings: { color: { palette: [ { slug: 'cocoa', color: '#3A2A22' } ] }, custom: { colourRoles: { text: 'cocoa' }, buttonPresets: { primary: { shadow: `4px 4px 0 ${ text }`, two: `1px 1px 0 ${ text }, 0 2px 4px #000`, odd: '1px 1px 0 var(--wp--preset--color--gone)' } } } } };
	const put = ( key, value ) => {
		const r = mergeSettings( snapshot, [ { path: `settings.custom.buttonPresets.primary.${ key }`, value } ] );
		return [ r.changed.length, r.snapshot.settings.custom.buttonPresets.primary[ key ] ];
	};
	assert.deepEqual( put( 'shadow', 'rgb(58, 42, 34) 4px 4px 0px 0px' ), [ 0, `4px 4px 0 ${ text }` ] );
	assert.deepEqual( put( 'two', 'rgb(58, 42, 34) 1px 1px 0px 0px, rgb(0, 0, 0) 0px 2px 4px 0px' )[ 0 ], 0, 'a list, shadow by shadow' );
	for ( const other of [ 'rgb(58, 42, 34) 4px 5px 0px 0px', 'rgb(58, 42, 99) 4px 4px 0px 0px', 'rgb(58, 42, 34) 4px 4px 0px 0px inset', 'rgba(58, 42, 34, 0.5) 4px 4px 0px 0px', 'none' ] ) {
		assert.deepEqual( put( 'shadow', other ), [ 1, other ] );
	}
	assert.equal( put( 'two', 'rgb(58, 42, 34) 1px 1px 0px 0px, rgb(0, 0, 0) 0px 2em 4px 0px' )[ 0 ], 1, 'a list with a shadow that cannot be read equals nothing' );
	assert.equal( put( 'odd', 'rgb(0, 0, 0) 1px 1px 0px 0px' )[ 0 ], 1, 'a reference the snapshot does not hold equals nothing' );
	assert.deepEqual( [ '2px', 'matrix(1, 0, 0, 1, 3, 3)', 'ease' ].map( ( v ) => paintedAs( v, snapshot ) ), [ null, null, null ] );
} );

test( 'MUST FAIL: the run\'s options, the toast\'s words among them, are promoted and written over the stored keys', () => {
	const p = planted();
	const r = p.run();
	assert.deepEqual( r.options.sort(), [ 'sgs_cart_line_summary', 'sgs_order_numbering' ] );
	const words = p.calls.wp.find( ( a ) => 'sgs_cart_line_summary' === a[ 2 ] );
	assert.deepEqual( JSON.parse( words[ 3 ] ), { other: 'kept', addedToBag: 'Added to bag' } );
} );

test( 'the opposite case: a run that wrote no site-wide file touches nothing, on any site', () => {
	const p = planted();
	assert.deepEqual( p.run( { folders: [ { dir: path.join( p.repo, 'sites', 'c', 'build', 'none' ), from: 'x' } ], site: 'shop-c' } ), { none: true } );
	assert.deepEqual( [ p.calls.php, p.calls.wp ], [ [], [] ] );
} );

test( 'a protected site is refused before anything is written', () => {
	const p = planted();
	assert.throws( () => p.run( { site: 'shop-c' } ), /shop-c is protected/ );
	assert.deepEqual( [ p.calls.php, p.calls.wp ], [ [], [] ] );
	assert.equal( p.snapshot().settings.custom.toast, undefined );
	assert.equal( fs.existsSync( path.join( p.repo, 'sites', 'c', 'build', 'site-options.json' ) ), false );
} );

test( 'two surfaces that declare different values keep the first and say so', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-settings-' ) );
	json( path.join( dir, 'a', 'theme-snapshot.patch.json' ), { settings: { custom: { focus: { width: '2px' } } } } );
	json( path.join( dir, 'b', 'theme-snapshot.patch.json' ), { settings: { custom: { focus: { width: '3px' } } } } );
	const r = runSettings( [ 'a', 'b' ].map( ( x ) => ( { dir: path.join( dir, x ), from: x } ) ) );
	assert.deepEqual( [ r.entries[ 0 ].value, r.conflicts.length ], [ '2px', 1 ] );
} );

test( 'MUST FAIL: a run on one surface settles a value two surfaces read differently as the full run does, and writes no other', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-settings-' ) );
	const at = ( x ) => path.join( dir, x );
	json( path.join( at( 'home' ), 'theme-snapshot.patch.json' ), { settings: { custom: { press: { y: '3px', scale: '0.98' } } } } );
	json( path.join( at( 'home' ), 'site-options.json' ), { option: 'sgs_x', records: [ 'home' ], value: {} } );
	json( path.join( at( 'drawer' ), 'theme-snapshot.patch.json' ), { settings: { custom: { press: { y: '2px' }, focus: { width: '1px' } } } } );
	const folders = ( running, sameDraft = () => true ) => settlingFolders( { keys: [ 'home', 'drawer', 'blog' ], running: new Map( running.map( ( k ) => [ k, at( k ) ] ) ), fillDirOf: ( k ) => ( 'blog' === k ? null : at( k ) ), sameDraft } );
	const read = ( list ) => runSettings( list );
	const values = ( r ) => Object.fromEntries( r.entries.map( ( e ) => [ e.path.split( '.' ).slice( 2 ).join( '.' ), e.value ] ) );
	const full = read( folders( [ 'home', 'drawer' ] ) );
	assert.deepEqual( values( full ), { 'press.y': '3px', 'press.scale': '0.98', 'focus.width': '1px' } );
	const alone = read( folders( [ 'drawer' ] ) );
	assert.deepEqual( values( alone ), { 'press.y': '3px', 'focus.width': '1px' }, 'home settles the press it read too; its own scale is not this run\'s to write' );
	assert.deepEqual( [ alone.conflicts.length, alone.options, full.options.length ], [ 1, [], 1 ], 'the disagreement is reported, and a surface outside the run writes no option' );
	assert.deepEqual( values( read( folders( [ 'drawer' ], () => false ) ) ), { 'press.y': '2px', 'focus.width': '1px' }, 'a Fill of another draft has no say' );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a Fill counts as this draft\'s only when its origin carries the draft\'s hash', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-settings-' ) );
	const manifest = { files: [ { path: 'Home.dc.html', sha256: 'aa' } ] };
	json( path.join( repo, 'sites', 'c', 'handoff', 'MANIFEST.json' ), manifest );
	const origin = ( key, draft ) => json( path.join( repo, 'sites', 'c', 'build', `${ key }.origin.json` ), { n1: draft ? { draft } : {} } );
	origin( 'now', draftHashOf( manifest ) );
	origin( 'old', 'feedfeedfeedfeed' );
	origin( 'unmarked', null );
	assert.deepEqual( [ 'now', 'old', 'unmarked', 'never' ].filter( ( key ) => filledFromDraft( { repo, client: 'c', key } ) ), [ 'now' ] );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'MUST FAIL: the site run applies them after the toast read and before any Solve, from every surface it may build', () => {
	const source = fs.readFileSync( path.join( HERE, '..', 'site-run.mjs' ), 'utf8' );
	assert.match( source, /toast: \(\) => toastStage\(\)[\s\S]{0,200}?\.then\( \(\) => settingsStage\(\) \)/ );
	assert.match( source, /siteRuns\.set\( key, out \);/ );
	assert.match( source, /settlingFolders\( \{\s+keys: Object\.keys\( surfaces \), running: siteRuns, sameDraft: \( key \) => filledFromDraft\(/ );
} );

// The guard reads calibration-targets.json's `protected`; the deploy targets name which sites are live or reference.
test( 'every live and reference site is protected from the run', () => {
	const deploy = fs.readFileSync( path.join( REPO, 'plugins', 'sgs-blocks', 'scripts', 'deploy_common.py' ), 'utf8' );
	const targets = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'calibration-targets.json' ), 'utf8' ) );
	const named = [ ...deploy.matchAll( /"([a-z0-9-]+)":\s*\{[^{}]*?"kind":\s*"(live|reference)"/g ) ].map( ( m ) => m[ 1 ] );
	assert.ok( named.length >= 3, `live and reference deploy targets read: ${ named }` );
	assert.deepEqual( named.filter( ( n ) => ! ( targets[ n ] ?? targets.targets?.[ n ] )?.protected ), [] );
} );
