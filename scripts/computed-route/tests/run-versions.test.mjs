// The start-of-run version check (lib/run-versions.mjs): one planted old version per input on a small invented checkout,
// local site and framework database, and the all-current case that passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { checkRunVersions, refusal } from '../lib/run-versions.mjs';
import { applyReadDir, keepable } from '../lib/apply-read-cache.mjs';
import { openRunRecord } from '../lib/site-run-timing.mjs';
import { sourcesOf } from '../lib/freshness.mjs';
import { draftHashOf, stampOrigin } from '../lib/origin-file.mjs';
import { walkFolder, sha256 } from '../lib/handoff.mjs';
import { md5 } from '../lib/deploy-hash.mjs';

const ROUTE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const { stampOf } = createRequire( import.meta.url )( '../../../plugins/sgs-blocks/scripts/lib/source-stamp.js' );
const ALL = [ 'inventory', 'propose', 'fill', 'build', 'toast', 'solve', 'apply', 'walk' ];

const write = ( file, content ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, 'string' === typeof content ? content : `${ JSON.stringify( content, null, 2 ) }\n` );
};

// A checkout of one client, its plugin built, a local site synced from it and a database seeded from it, all current.
function fixture( t ) {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'run-versions-' ) );
	t.after( () => fs.rmSync( root, { recursive: true, force: true } ) );
	const repo = path.join( root, 'repo' );
	const site = path.join( root, 'site' );
	const at = ( ...p ) => path.join( repo, ...p );
	const git = ( ...args ) => execFileSync( 'git', [ '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args ], { cwd: repo, encoding: 'utf8' } ).trim();
	const client = at( 'sites', 'acme' );
	const handoff = path.join( client, 'handoff' );
	const plugin = at( 'plugins', 'sgs-blocks' );

	const exportDraft = ( text ) => {
		write( path.join( handoff, 'Home.dc.html' ), text );
		const files = walkFolder( handoff ).files.filter( ( f ) => 'MANIFEST.json' !== f ).map( ( f ) => ( { path: f, sha256: sha256( fs.readFileSync( path.join( handoff, f ) ) ) } ) );
		write( path.join( handoff, 'MANIFEST.json' ), { files } );
	};
	exportDraft( '<main>one</main>\n' );
	const manifest = JSON.parse( fs.readFileSync( path.join( handoff, 'MANIFEST.json' ), 'utf8' ) );
	const sources = sourcesOf( handoff, { commit: null } );
	write( path.join( client, 'build', 'intake', 'intake.json' ), { sources, skeletons: {} } );
	write( path.join( client, 'build', 'intake', 'facts.json' ), { sources } );
	write( path.join( client, 'build', 'intake', 'inventories', 'story.json' ), { sources } );
	write( path.join( client, 'build', 'skeleton', 'home.inventory.json' ), { sources } );
	write( path.join( client, 'build', 'skeleton', 'home.proposal.json' ), { sources } );
	write( path.join( client, 'build', 'home.origin.json' ), stampOrigin( { 'cr-1': {} }, draftHashOf( manifest ) ) );
	write( path.join( client, 'theme-snapshot.json' ), { _sgsExtractor: { manifest_sha256: Object.fromEntries( manifest.files.map( ( f ) => [ f.path, f.sha256 ] ) ) } } );

	write( path.join( plugin, 'src', 'blocks', 'card', 'block.json' ), { name: 'sgs/card', attributes: { title: { type: 'string' } } } );
	write( path.join( plugin, 'src', 'blocks', 'card', 'index.js' ), 'export default 1;\n' );
	write( path.join( plugin, 'src', 'blocks', 'extensions', 'extension-roster.json' ), { extensions: [ { rule: { mode: 'universal' }, attributes: { sgsHide: { type: 'boolean' } } } ] } );
	write( path.join( plugin, 'includes', 'helpers.php' ), "<?php\nreturn 1;\n" );
	write( path.join( plugin, 'sgs-blocks.php' ), '<?php\n' );
	write( path.join( plugin, 'package-lock.json' ), {} );
	write( at( 'theme', 'sgs-theme', 'style.css' ), 'body{}\n' );
	const record = { block: 'sgs/card', entries: [ 'title' ], stamp: { inputs: { 'includes/helpers.php': md5( "<?php\nreturn 1;\n" ).slice( 0, 16 ), 'reach:assets/x.css': 'left to the record check' } } };
	write( path.join( plugin, 'scripts', 'data', 'setting-records', 'card.json' ), record );
	write( at( '.gitignore' ), 'plugins/sgs-blocks/build/\n' );

	const build = () => {
		fs.rmSync( path.join( plugin, 'build' ), { recursive: true, force: true } );
		write( path.join( plugin, 'build', 'blocks', 'card', 'view.js' ), 'var a={12(){}};\n' );
		write( path.join( plugin, 'build', '.postbuild-done' ), 'now\n' );
		write( path.join( plugin, 'build', '.source-stamp-script.json' ), stampOf( plugin, [ path.join( plugin, 'src', 'blocks', 'card', 'index.js' ), path.join( plugin, 'src', 'blocks', 'card', 'block.json' ) ] ) );
	};
	build();
	const sync = () => {
		const content = path.join( site, 'wp-content' );
		fs.rmSync( content, { recursive: true, force: true } );
		for ( const part of [ 'build', 'includes' ] ) {
			fs.cpSync( path.join( plugin, part ), path.join( content, 'plugins', 'sgs-blocks', part ), { recursive: true } );
		}
		fs.copyFileSync( path.join( plugin, 'sgs-blocks.php' ), path.join( content, 'plugins', 'sgs-blocks', 'sgs-blocks.php' ) );
		fs.cpSync( at( 'theme', 'sgs-theme' ), path.join( content, 'themes', 'sgs-theme' ), { recursive: true } );
		write( path.join( content, 'themes', 'sgs-theme', 'theme.json' ), { version: 3 } );
	};
	sync();
	git( 'init', '-q' );
	git( 'add', '.' );
	git( 'commit', '-qm', 'one' );
	git( 'update-ref', 'refs/remotes/origin/main', 'HEAD' );

	const dbFile = path.join( root, 'fw.db' );
	const db = new DatabaseSync( dbFile );
	db.exec( 'CREATE TABLE block_attributes (block_slug, attr_name, source); CREATE TABLE setting_record_blocks (block_slug, record_json); CREATE TABLE schema_metadata (key, value)' );
	const attr = db.prepare( 'INSERT INTO block_attributes VALUES (?, ?, ?)' );
	attr.run( 'sgs/card', 'title', 'sgs' );
	attr.run( 'sgs/card', 'sgsHide', 'sgs-ext' );
	db.prepare( 'INSERT INTO setting_record_blocks VALUES (?, ?)' ).run( 'sgs/card', JSON.stringify( record ) );
	db.close();
	const sql = ( text ) => {
		const open = new DatabaseSync( dbFile );
		open.exec( text );
		open.close();
	};

	const check = ( o = {} ) => checkRunVersions( { repo, client: 'acme', site: 'local-acme', target: { pluginDir: path.join( site, 'wp-content', 'plugins', 'sgs-blocks' ) }, stages: ALL, keys: [ 'home' ], savedSlugs: [ 'story' ], dbFile, themeJson: async () => ( { version: 3 } ), ...o } );
	const old = async ( o ) => ( await check( o ) ).problems.map( ( p ) => p.input ).sort();
	return { repo, site, plugin, client, handoff, git, sql, check, old, exportDraft, build, sync };
}

test( 'a current checkout, site and database pass, with a line for each input', async ( t ) => {
	const f = fixture( t );
	const r = await f.check();
	assert.deepEqual( r.problems, [] );
	for ( const input of [ 'code', 'draft', 'intake.json', 'facts.json', 'saved inventories', 'theme snapshot', 'page map', 'database', 'setting records', 'build', 'site copy', 'site theme.json' ] ) {
		assert.ok( r.record.inputs[ input ], `${ input } is recorded` );
	}
	assert.equal( r.lines.length, Object.keys( r.record.inputs ).length );
} );

test( 'a draft edited past its MANIFEST is refused', async ( t ) => {
	const f = fixture( t );
	write( path.join( f.handoff, 'Home.dc.html' ), '<main>edited</main>\n' );
	assert.ok( ( await f.old() ).includes( 'draft' ) );
} );

test( 'records read from an earlier export are all refused at once, each with its cure', async ( t ) => {
	const f = fixture( t );
	f.exportDraft( '<main>two</main>\n' );
	const { problems } = await f.check();
	assert.deepEqual( problems.map( ( p ) => p.input ).sort(), [ 'facts.json', 'intake.json', 'saved inventories', 'theme snapshot' ] );
	assert.ok( problems.every( ( p ) => p.cure ) );
	assert.match( refusal( problems ), /4 input\(s\)[\s\S]*intake\.mjs acme --surfaces story/ );
} );

test( 'skeleton files and a Fill reused from an earlier export are refused', async ( t ) => {
	const f = fixture( t );
	f.exportDraft( '<main>two</main>\n' );
	assert.ok( ( await f.old( { stages: [ 'fill' ] } ) ).includes( 'skeleton files' ) );
	assert.ok( ( await f.old( { stages: [ 'build', 'apply' ] } ) ).includes( 'reused Fill' ) );
	assert.ok( ! ( await f.old() ).includes( 'reused Fill' ), 'a run that Fills reuses none' );
} );

test( 'a checkout behind origin/main is refused unless the change is here or --allow-old-code is given', async ( t ) => {
	const f = fixture( t );
	const helpers = path.join( f.plugin, 'includes', 'helpers.php' );
	const first = f.git( 'rev-parse', 'HEAD' );
	write( helpers, '<?php\nreturn 2;\n' );
	f.git( 'commit', '-qam', 'two' );
	f.git( 'update-ref', 'refs/remotes/origin/main', 'HEAD' );
	f.git( 'reset', '-q', '--hard', first );
	assert.ok( ( await f.old() ).includes( 'code' ) );
	const allowed = await f.check( { allowOldCode: true } );
	assert.deepEqual( allowed.problems, [] );
	assert.equal( allowed.record.allowOldCode, true );
	assert.deepEqual( allowed.record.code.behind, [ 'plugins/sgs-blocks/includes/helpers.php' ] );
	// The newer file copied over the old commit: the code that runs is origin/main's, and the record says the tree is dirty.
	write( helpers, '<?php\nreturn 2;\n' );
	const copied = await f.check();
	assert.deepEqual( copied.record.code.behind, [] );
	assert.equal( copied.record.code.dirty, 1 );
	assert.notEqual( copied.record.code.codeHash, allowed.record.code.codeHash );
} );

test( 'a database that lacks a setting, holds another or holds an older record is refused', async ( t ) => {
	for ( const sql of [ "DELETE FROM block_attributes WHERE attr_name = 'sgsHide'", "INSERT INTO block_attributes VALUES ('sgs/card', 'anchor', 'sgs')", "UPDATE setting_record_blocks SET record_json = '{\"block\":\"sgs/card\",\"entries\":[]}'" ] ) {
		const f = fixture( t );
		f.sql( sql );
		assert.deepEqual( await f.old(), [ 'database' ], sql );
		assert.deepEqual( await f.old( { stages: [ 'inventory' ] } ), [], 'a run that reads no database does not check it' );
	}
} );

test( 'a setting record made from an older file is refused', async ( t ) => {
	const f = fixture( t );
	write( path.join( f.plugin, 'includes', 'helpers.php' ), '<?php\nreturn 3;\n' );
	f.sync();
	assert.deepEqual( await f.old(), [ 'setting records' ] );
} );

test( 'a build from other sources, or one that proves nothing, is refused', async ( t ) => {
	const plants = {
		'a changed source': ( f ) => write( path.join( f.plugin, 'src', 'blocks', 'card', 'index.js' ), 'export default 2;\n' ),
		'a new source': ( f ) => write( path.join( f.plugin, 'src', 'blocks', 'card', 'extra.php' ), '<?php\n' ),
		'no stamp': ( f ) => fs.rmSync( path.join( f.plugin, 'build', '.source-stamp-script.json' ) ),
		'an unfinished build': ( f ) => fs.rmSync( path.join( f.plugin, 'build', '.postbuild-done' ) ),
	};
	for ( const [ name, plant ] of Object.entries( plants ) ) {
		const f = fixture( t );
		plant( f );
		assert.deepEqual( await f.old(), [ 'build' ], name );
	}
} );

test( 'a site running other files is refused; line endings and webpack module numbers are not a difference', async ( t ) => {
	const f = fixture( t );
	const copy = ( ...p ) => path.join( f.site, 'wp-content', 'plugins', 'sgs-blocks', ...p );
	write( copy( 'includes', 'helpers.php' ), '<?php\r\nreturn 1;\r\n' );
	write( copy( 'build', 'blocks', 'card', 'view.js' ), 'var a={97(){}};\n' );
	assert.deepEqual( await f.old(), [] );
	write( copy( 'includes', 'helpers.php' ), '<?php\nreturn 0;\n' );
	assert.deepEqual( await f.old(), [ 'site copy' ] );
	f.sync();
	write( copy( 'includes', 'removed-since.php' ), '<?php\n' );
	assert.deepEqual( await f.old(), [ 'site copy' ] );
	f.sync();
	fs.rmSync( copy( 'includes', 'helpers.php' ) );
	assert.deepEqual( await f.old(), [ 'site copy' ] );
	f.sync();
	assert.deepEqual( await f.old( { themeJson: async () => ( { version: 3, settings: {} } ) } ), [ 'site theme.json' ] );
} );

test( 'a page map the reader cannot stand behind is refused', async ( t ) => {
	const f = fixture( t );
	write( path.join( f.client, 'build', 'page-map.json' ), { rows: [ { slug: 'gone', route: 'gone' } ] } );
	assert.ok( ( await f.old() ).includes( 'page map' ) );
} );

test( 'apply keeps its draft reads by the draft\'s files and the reading code, and keeps no empty read', ( t ) => {
	const f = fixture( t );
	const route = path.join( f.repo, 'route' );
	const reader = path.join( route, 'lib', 'apply-read.mjs' );
	write( reader, 'export function readSurface() { return 1; }\n' );
	const dir = () => applyReadDir( { base: 'base', handoff: f.handoff, route } );
	const first = dir();
	f.exportDraft( '<main>two</main>\n' );
	const redrafted = dir();
	write( reader, 'export function readSurface() { return 2; }\n' );
	assert.equal( new Set( [ first, redrafted, dir() ] ).size, 3 );
	assert.equal( keepable( { facts: { a: null } } ), false );
	assert.equal( keepable( { facts: { a: null, b: {} } } ), true );
	const apply = fs.readFileSync( path.join( ROUTE, 'apply.mjs' ), 'utf8' );
	assert.match( apply, /const tmp = applyReadDir\(/ );
	assert.match( apply, /keepable\( read \) && fs\.writeFileSync/ );
} );

test( 'the site run checks before any write and keeps the versions in run.json', ( t ) => {
	const run = fs.readFileSync( path.join( ROUTE, 'site-run.mjs' ), 'utf8' );
	const at = ( text ) => run.indexOf( text );
	assert.ok( at( 'await checkRunVersions(' ) > 0 && at( 'await checkRunVersions(' ) < at( 'recordAddresses( {' ) && at( 'recordAddresses( {' ) < at( 'openRecord( {' ) );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'run-record-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	openRunRecord( { dir, client: 'acme', versions: { allowOldCode: false, inputs: { draft: 'export x' } } } ).end();
	assert.equal( JSON.parse( fs.readFileSync( path.join( dir, 'run.json' ), 'utf8' ) ).versions.inputs.draft, 'export x' );
} );
