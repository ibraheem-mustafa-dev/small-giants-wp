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
import { sheetMark } from '../lib/stylesheet-state.mjs';
import { recordReader, readerAfterRun } from '../lib/record-reader.mjs';
import { stageMarks, stageMark, markFill, clearFill, unfinishedFill } from '../lib/stage-mark.mjs';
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
	const readers = { 'intake.json': 'a'.repeat( 64 ), 'facts.json': 'f'.repeat( 64 ) };
	const record = ( name, reader = readers[ name ] ) => write( path.join( client, 'build', 'intake', name ), { sources: { ...sourcesOf( handoff, { commit: null } ), ...( reader ? { reader } : {} ) }, ...( 'intake.json' === name ? { skeletons: {} } : {} ) } );
	record( 'intake.json' );
	record( 'facts.json' );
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
	const settingRecord = { block: 'sgs/card', entries: [ 'title' ], stamp: { inputs: { 'includes/helpers.php': md5( "<?php\nreturn 1;\n" ).slice( 0, 16 ), 'reach:assets/x.css': 'left to the record check' } } };
	write( path.join( plugin, 'scripts', 'data', 'setting-records', 'card.json' ), settingRecord );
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
	db.prepare( 'INSERT INTO setting_record_blocks VALUES (?, ?)' ).run( 'sgs/card', JSON.stringify( settingRecord ) );
	db.close();
	const sql = ( text ) => {
		const open = new DatabaseSync( dbFile );
		open.exec( text );
		open.close();
	};

	const check = ( o = {} ) => checkRunVersions( { repo, client: 'acme', site: 'local-acme', target: { pluginDir: path.join( site, 'wp-content', 'plugins', 'sgs-blocks' ) }, stages: ALL, keys: [ 'home' ], savedSlugs: [ 'story' ], dbFile, themeJson: async () => ( { version: 3 } ), readerOf: ( name ) => readers[ name ], ...o } );
	const old = async ( o ) => ( await check( o ) ).problems.map( ( p ) => p.input ).sort();
	return { repo, site, plugin, client, handoff, git, sql, check, old, exportDraft, build, sync, record, readers };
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

test( 'MUST FAIL: a run that writes links refuses a listed brand with no recorded page, and a catalogue read before the brands', async ( t ) => {
	const f = fixture( t );
	const catalogue = ( more ) => write( path.join( f.client, 'build', 'catalogue.json' ), { products: [ { brand: 'Ash & Co' } ], ...more } );
	const problem = async ( o ) => ( await f.check( o ) ).problems.find( ( p ) => 'brand pages' === p.input );
	catalogue( {} );
	assert.match( ( await problem() ).why, /read before the brands/ );
	catalogue( { brands: [ { name: 'Ash & Co' }, { name: 'Bramble' } ], sites: { 'local-acme': { brands: { 'Ash & Co': { id: 1, link: '/brand/ash-co/' } } } } } );
	const missing = await problem();
	assert.match( missing.why, /no one brand page for Bramble/ );
	assert.match( missing.cure, /site-build\.mjs acme --site local-acme --catalogue --apply/ );
	assert.equal( await problem( { stages: [ 'walk' ] } ), undefined, 'a run that writes no link is not stopped' );
	catalogue( { brands: [ { name: 'Ash & Co' } ], sites: { 'local-acme': { brands: { 'Ash & Co': { id: 1, link: '/brand/ash-co/' } } } } } );
	assert.equal( await problem(), undefined );
} );

test( 'skeleton files and a Fill reused from an earlier export are refused', async ( t ) => {
	const f = fixture( t );
	f.exportDraft( '<main>two</main>\n' );
	assert.ok( ( await f.old( { stages: [ 'fill' ] } ) ).includes( 'skeleton files' ) );
	assert.ok( ( await f.old( { stages: [ 'build', 'apply' ] } ) ).includes( 'reused Fill' ) );
	assert.ok( ! ( await f.old() ).includes( 'reused Fill' ), 'a run that Fills reuses none' );
} );

test( 'MUST FAIL: a page filled while the stylesheet held other values is refused until it is filled again', async ( t ) => {
	const f = fixture( t );
	const sheet = JSON.parse( fs.readFileSync( path.join( f.client, 'theme-snapshot.json' ), 'utf8' ) );
	const filledUnder = ( values ) => write( path.join( f.client, 'build', 'home.origin.json' ), stampOrigin( { 'cr-1': {} }, draftHashOf( JSON.parse( fs.readFileSync( path.join( f.handoff, 'MANIFEST.json' ), 'utf8' ) ) ), sheetMark( values ) ) );
	filledUnder( sheet );
	assert.ok( ! ( await f.old( { stages: [ 'build', 'apply' ] } ) ).includes( 'reused Fill' ), 'filled under today\'s values' );
	filledUnder( { ...sheet, styles: { elements: { heading: { typography: { letterSpacing: '-1.24px' } } } } } );
	const problem = ( await f.check( { stages: [ 'build', 'apply' ] } ) ).problems.find( ( p ) => 'reused Fill' === p.input );
	assert.match( problem.why, /held other values: home/ );
} );

test( 'MUST FAIL: a client with a hand file is refused when its stylesheet was not made from it by this extractor', async ( t ) => {
	const f = fixture( t );
	const hand = path.join( f.client, 'theme-snapshot.hand.json' );
	write( hand, { values: [ { path: 'settings.custom.focus.width', value: '1px', why: 'ruled' } ] } );
	assert.ok( ( await f.old() ).includes( 'theme snapshot' ), 'never stamped' );
	execFileSync( 'python', [ '-c', 'import sys,json,pathlib; sys.path.insert(0, sys.argv[1]); import hand_values as h; r=pathlib.Path(sys.argv[2]); s=r/"sites/acme/theme-snapshot.json"; d=json.loads(s.read_text()); h.stamp(d, r/"sites/acme/theme-snapshot.hand.json", r); s.write_text(json.dumps(d))', path.join( ROUTE, '..', '..', 'plugins', 'sgs-blocks', 'scripts', 'theme-extractor' ), f.repo ] );
	assert.ok( ! ( await f.old() ).includes( 'theme snapshot' ), 'made from today\'s two inputs' );
	write( hand, { values: [ { path: 'settings.custom.focus.width', value: '2px', why: 'ruled' } ] } );
	const problem = ( await f.check() ).problems.find( ( p ) => 'theme snapshot' === p.input );
	assert.match( problem.why, /theme-snapshot\.hand\.json has changed/ );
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

test( 'a record read by other reading code, or naming none, is refused with its cure', async ( t ) => {
	for ( const reader of [ 'b'.repeat( 64 ), null ] ) {
		for ( const [ name, cure ] of [ [ 'intake.json', 'node scripts/computed-route/intake.mjs acme' ], [ 'facts.json', 'node scripts/computed-route/intake.mjs --facts acme' ] ] ) {
			const f = fixture( t );
			f.record( name, reader );
			const { problems } = await f.check();
			assert.deepEqual( problems.map( ( p ) => [ p.input, p.cure ] ), [ [ name, cure ] ], `${ name } ${ reader ? 'from other code' : 'with no reader hash' }` );
		}
	}
} );

test( 'the site run reads an old facts.json again itself, unless something else refuses it', async ( t ) => {
	const f = fixture( t );
	f.record( 'facts.json', null );
	let reads = 0;
	const readFacts = async () => {
		reads++;
		f.record( 'facts.json' );
		return null;
	};
	const r = await f.check( { reread: true, readFacts } );
	assert.deepEqual( r.problems, [] );
	assert.equal( reads, 1 );
	assert.match( r.record.inputs[ 'facts.json' ], /^read again by this run in \d+s \(it was old: records no hash/ );

	f.record( 'facts.json', null );
	assert.deepEqual( await f.old( { readFacts } ), [ 'facts.json' ], 'a check that may not write reads nothing' );
	f.record( 'intake.json', null );
	assert.deepEqual( await f.old( { reread: true, readFacts } ), [ 'facts.json', 'intake.json' ] );
	assert.equal( reads, 1, 'a run that refuses anyway reads nothing' );

	f.record( 'intake.json' );
	const failed = await f.check( { reread: true, readFacts: async () => 'no replay file' } );
	assert.match( failed.problems[ 0 ].why, /reading it again failed: no replay file/ );
	assert.match( fs.readFileSync( path.join( ROUTE, 'site-run.mjs' ), 'utf8' ), /checkRunVersions\( \{[^\n]*reread: true \} \);/ );
} );

test( 'the reader hash follows the reading code and its data files, not the code beside them', ( t ) => {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'record-reader-' ) );
	t.after( () => fs.rmSync( root, { recursive: true, force: true } ) );
	const route = path.join( root, 'scripts', 'computed-route' );
	const code = ( { read = 1, beside = 1, proposed = 1 } = {} ) => {
		write( path.join( route, 'lib', 'reader.mjs' ), `import { propose } from './propose.mjs';\nconst words = 'data/words.json';\nexport function read() { return [ words, propose(), ${ read } ]; }\nexport function beside() { return ${ beside }; }\n` );
		write( path.join( route, 'lib', 'propose.mjs' ), `export function propose() { return ${ proposed }; }\n` );
	};
	const words = ( w ) => write( path.join( route, 'data', 'words.json' ), { w } );
	const readers = { x: { roots: [ [ 'lib/reader.mjs', [ 'read' ] ] ], stops: [ [ 'lib/propose.mjs', [ 'propose' ] ] ] } };
	const hash = () => recordReader( 'x', { route, readers } );
	code();
	words( 1 );
	const first = hash();
	code( { beside: 2, proposed: 2 } );
	assert.equal( hash(), first, 'code the read does not use, and the proposer it stops at' );
	code( { read: 2 } );
	assert.notEqual( hash(), first );
	code();
	words( 2 );
	assert.notEqual( hash(), first );
	assert.throws( () => recordReader( 'x', { route, readers: { x: { roots: [ [ 'lib/reader.mjs', [ 'renamed' ] ] ], stops: [] } } } ), /renamed, which is not there/ );
} );

test( 'every reading function is there, and each writer of a record stamps it', () => {
	assert.match( recordReader( 'facts.json' ), /^[0-9a-f]{64}$/ );
	assert.match( recordReader( 'intake.json' ), /^[0-9a-f]{64}$/ );
	const facts = fs.readFileSync( path.join( ROUTE, 'lib', 'fact-record.mjs' ), 'utf8' );
	assert.match( facts, /sources: \{ \.\.\.taken, reader: recordReader\( 'facts\.json' \) \}/ );
	const intake = fs.readFileSync( path.join( ROUTE, 'lib', 'intake-run.mjs' ), 'utf8' );
	assert.match( intake, /const reader = recordReader\( 'intake\.json' \);/ );
	assert.match( intake, /sources: \{ \.\.\.hashed, \.\.\.\( read \? \{ reader: read \} : \{\} \) \}/ );
	const schema = JSON.parse( fs.readFileSync( path.join( ROUTE, 'data', 'intake.schema.json' ), 'utf8' ) );
	assert.ok( schema.properties.sources.properties.reader );
	assert.equal( readerAfterRun( { reader: 'new', kept: 0, saved: null } ), 'new' );
	assert.equal( readerAfterRun( { reader: 'new', kept: 3, saved: 'new' } ), 'new' );
	assert.equal( readerAfterRun( { reader: 'new', kept: 3, saved: 'old' } ), 'old' );
	assert.equal( readerAfterRun( { reader: 'new', kept: 3, saved: undefined } ), undefined );
} );

test( 'what a failed or stopped stage left is refused unless the run makes it again', async ( t ) => {
	const f = fixture( t );
	const build = path.join( f.client, 'build' );
	const marks = stageMarks( build, 'local-acme' );
	const without = ( ...skip ) => ALL.filter( ( s ) => ! skip.includes( s ) );

	marks.start( 'home', 'build' );
	assert.deepEqual( await f.old( { stages: [ 'solve', 'apply', 'walk' ] } ), [ 'build records' ], 'a build that never ended' );
	assert.ok( ! ( await f.old( { stages: [ 'build', 'solve' ] } ) ).includes( 'build records' ), 'the run builds again' );
	assert.ok( ! ( await f.old( { stages: [ 'inventory', 'propose' ] } ) ).includes( 'build records' ), 'no chosen stage reads it' );
	assert.equal( stageMark( { build, site: 'local-other', surface: 'home', stage: 'build' } ), null, 'another copy is not marked' );
	marks.end( 'home', 'build', true );

	marks.end( 'home', 'solve', false, 'exit 1: the post was not written back' );
	assert.match( refusal( ( await f.check( { stages: [ 'walk' ] } ) ).problems ), /solve records: the last solve did not end well for home \(exit 1/ );
	assert.ok( ! ( await f.old( { stages: [ 'build', 'walk' ] } ) ).includes( 'solve records' ), 'a build writes the post again' );
	marks.end( 'home', 'solve', true );

	const fillRoot = path.join( build, 'qa', 'fill', 'home' );
	const run = ( stamp, { tree = true, marked = false } = {} ) => {
		const dir = path.join( fillRoot, stamp );
		fs.mkdirSync( dir, { recursive: true } );
		tree && write( path.join( dir, 'filled.tree.json' ), {} );
		marked && markFill( dir );
		return dir;
	};
	run( '2026-01-01T00-00-00' );
	assert.equal( unfinishedFill( fillRoot ), null );
	const stopped = run( '2026-01-02T00-00-00', { marked: true } );
	assert.match( unfinishedFill( fillRoot ), /never ended/, 'a half-written tree, and the older Fill is no stand-in' );
	assert.deepEqual( await f.old( { stages: [ 'build', 'walk' ] } ), [ 'fill records' ] );
	assert.ok( ! ( await f.old( { stages: without( 'inventory' ) } ) ).includes( 'fill records' ), 'the run fills again' );
	const panel = { keys: [], hosts: [ 'home' ], stages: [ 'propose', 'fill' ] };
	assert.deepEqual( ( await f.old( panel ) ).filter( ( x ) => 'header Fill' === x ), [ 'header Fill' ] );
	clearFill( stopped );
	assert.equal( unfinishedFill( fillRoot ), null );
	run( '2026-01-03T00-00-00', { tree: false } );
	assert.match( unfinishedFill( fillRoot ), /wrote no tree/ );
} );

test( 'an intake record written by a run that did not finish is refused', async ( t ) => {
	const f = fixture( t );
	const file = path.join( f.client, 'build', 'intake', 'intake.json' );
	const written = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	for ( const gap of [ { construct: 'stage:census', error: 'the page closed', stage: 'census' }, { construct: 'defect-visit', error: 'timed out after 60s', stage: 'draft defects' }, { construct: 'skeleton-refresh', error: 'no database', stage: 'skeletons' } ] ) {
		write( file, { ...written, gaps: [ gap ] } );
		assert.deepEqual( await f.old(), [ 'intake.json' ], gap.construct );
	}
	write( file, { ...written, gaps: [ { construct: 'css-rule', error: 'not modelled', stage: 'census' } ] } );
	assert.deepEqual( await f.old(), [], 'an ordinary gap is what the draft holds, not a failed run' );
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
	// Each stage is marked before it starts and Fill marks its own folder, taken off only after its last check.
	assert.match( run, /surfaceStepper\( \{ stages, note, start: marks\.start \} \)/ );
	const walker = fs.readFileSync( path.join( ROUTE, '..', 'parity', 'draft-live-walk.mjs' ), 'utf8' );
	assert.match( walker, /tab\.draft = guardDraft\( page, / );
	assert.match( walker, /return tab\.draft\.load\( \(\) => \{/ );
	const fill = fs.readFileSync( path.join( ROUTE, 'fill.mjs' ), 'utf8' );
	assert.ok( fill.indexOf( 'markFill( outDir )' ) < fill.indexOf( "put( 'filled.tree.json'" ) && fill.indexOf( 'clearFill( outDir )' ) > fill.indexOf( 'throw new Error( lostMessage(' ) );
	// A failed part-look reading of the draft ends Fill under its mark (lib/fill-part-look-modes.mjs::stopOnUnread, tests/fill-part-look-modes.test.mjs) before the mark is taken off.
	const stop = fill.indexOf( 'stopOnUnread( { surface: o.surface, unread: partModes.unread, mark: ( why ) => markFill( outDir, why ) } )' );
	assert.ok( stop > 0 && stop < fill.indexOf( 'clearFill( outDir )' ) );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'run-record-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	openRunRecord( { dir, client: 'acme', versions: { allowOldCode: false, inputs: { draft: 'export x' } } } ).end();
	assert.equal( JSON.parse( fs.readFileSync( path.join( dir, 'run.json' ), 'utf8' ) ).versions.inputs.draft, 'export x' );
} );
