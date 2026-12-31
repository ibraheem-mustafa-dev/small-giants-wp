// The start-of-run version check of a site run (Spec 48 FR-48-132): every saved file the chosen stages read is proved to be
// this checkout's and this draft's, or the run refuses before any stage and any write, listing every problem with its cure.
//   handoff     the draft folder against its MANIFEST.json
//   code        the route, parity, plugin and theme files against origin/main (refused only when upstream changed them and
//               the working tree does not hold the change; --allow-old-code passes it and is recorded)
//   intake      intake.json and facts.json against the draft and against the code that reads them (lib/record-reader.mjs); the
//               site run reads facts.json again itself when only that code changed
//   inventories saved inventories and skeleton files a run reuses, against the draft
//   fill        a Fill a run reuses, against the draft and theme-snapshot.json (its origin stamp)
//   snapshot    theme-snapshot.json against the export, the extractor and theme-snapshot.hand.json
//   page map    against today's reader (lib/page-map-fresh.mjs)
//   brand pages catalogue.json records the page of every brand it lists (the catalogue step), for the stages that write links
//   database    each block's settings and setting record against the framework database the run reads
//   records     each setting record against the files its renders read
//   build       the plugin's build/ against the sources it was built from (the stamp webpack.config.js writes)
//   site        the local site's plugin, theme and theme.json against this checkout
// Content is compared, never dates. Saved browser reads (Fill, apply, the walk) need no check here: each is keyed by the
// draft's files and the reading code.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { walkFolder, sha256 } from './handoff.mjs';
import { changedSources, sourcesOf } from './freshness.mjs';
import { draftHashOf, originVerdict } from './origin-file.mjs';
import { assertSnapshotFresh } from './snapshot-freshness.mjs';
import { filledUnderAnother, savedSheetMark, stylesheetStale } from './stylesheet-state.mjs';
import { pageMapStaleProblem, pageMapCommand, PAGE_MAP_STAGES } from './page-map-fresh.mjs';
import { factsFile } from './fact-record.mjs';
import { runtimeParts } from './foundation-ports.mjs';
import { md5, lfText, TEXT_FILE, normaliseBundle } from './deploy-hash.mjs';
import { recordReader } from './record-reader.mjs';
import { stageMark, unfinishedFill } from './stage-mark.mjs';
import { isTimeout } from './intake-defects-store.mjs';
import { sharedFrameworkDbPath } from './framework-db.mjs';
import { brandPage } from './draft-link.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const exec = promisify( execFile );
const PY = 'win32' === process.platform ? 'python' : 'python3';

const after = ( ...names ) => ( stages ) => names.some( ( s ) => stages.includes( s ) );
const READS = {
	intake: after( 'propose', 'fill', 'solve', 'apply' ),
	pageMap: after( ...PAGE_MAP_STAGES ),
	database: after( 'propose', 'fill', 'build', 'solve', 'apply', 'verify' ),
	records: after( 'propose', 'fill', 'solve', 'apply' ),
	site: after( 'fill', 'build', 'solve', 'apply', 'walk', 'verify' ),
	reusedFill: ( stages ) => ! stages.includes( 'fill' ) && after( 'build', 'solve', 'apply', 'walk', 'verify' )( stages ),
	links: after( 'propose', 'fill', 'apply' ),
};
// What a run executes or renders from: the files a checkout behind origin/main can be old in.
const CODE_PATHS = [ 'scripts/computed-route', 'scripts/parity', 'scripts/local-wp', 'scripts/wp-build-page.js', 'plugins', 'theme' ];
const NOT_RUN = /(^|\/)tests\/|\.md$/;

const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const slashed = ( p ) => p.split( path.sep ).join( '/' );
const some = ( list, n = 3 ) => `${ list.slice( 0, n ).join( ', ' ) }${ list.length > n ? ` and ${ list.length - n } more` : '' }`;
const ok = ( input, version ) => ( { input, version } );
const old = ( input, why, cure, version = 'OLD' ) => ( { input, version, problem: { why, cure } } );

// ---------------------------------------------------------------- the draft and what was read from it
export function handoffCheck( { repo, client } ) {
	const root = path.join( repo, 'sites', client, 'handoff' );
	const manifestFile = path.join( root, 'MANIFEST.json' );
	if ( ! fs.existsSync( manifestFile ) ) {
		return ok( 'draft', 'not checked: the handoff folder has no MANIFEST.json' );
	}
	const manifest = readJson( manifestFile );
	const listed = new Map( ( manifest.files || [] ).map( ( f ) => [ f.path, f.sha256 ] ) );
	const present = walkFolder( root ).files.filter( ( f ) => 'MANIFEST.json' !== f );
	const wrong = [
		...[ ...listed ].filter( ( [ rel, hash ] ) => ! fs.existsSync( path.join( root, rel ) ) || sha256( fs.readFileSync( path.join( root, rel ) ) ) !== hash ).map( ( [ rel ] ) => rel ),
		...present.filter( ( rel ) => ! listed.has( rel ) ),
	];
	return wrong.length
		? old( 'draft', `sites/${ client }/handoff is not the export its MANIFEST.json lists: ${ some( wrong ) }`, `restore it (git status sites/${ client }/handoff) or take a fresh handoff export from Claude Design` )
		: ok( 'draft', `export ${ draftHashOf( manifest ) }, ${ listed.size } files as MANIFEST.json lists them` );
}

// A record read from the draft holds the hashes of what it was read from (lib/freshness.mjs): the names that differ now.
const draftDrift = ( file, root, current ) => {
	const record = readJson( file );
	return record?.sources ? changedSources( record.sources, root, current ) : null;
};

// intake.json and facts.json: the draft they were read from, and the code that read them (`sources.reader`, lib/record-reader.mjs).
// `heal`: the run can read the record again itself (facts.json, offline from the export's replay file).
function intakeChecks( { repo, client, readerOf } ) {
	const root = path.join( repo, 'sites', client, 'handoff' );
	const files = [ [ 'intake.json', path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' ), `node scripts/computed-route/intake.mjs ${ client }` ], [ 'facts.json', factsFile( repo, client ), `node scripts/computed-route/intake.mjs --facts ${ client }` ] ];
	const current = fs.existsSync( root ) ? sourcesOf( root, { commit: null } ) : null;
	return files.filter( ( [ , file ] ) => current && fs.existsSync( file ) ).map( ( [ name, file, cure ] ) => {
		const drift = draftDrift( file, root, current );
		if ( drift?.length ) {
			return old( name, `read from another version of the draft (${ some( drift ) })`, cure );
		}
		const { sources, gaps = [] } = readJson( file );
		const held = sources?.reader;
		const now = readerOf( name );
		if ( held === now ) {
			// What the run that wrote it could not finish: a failed stage, or a forced visit of the draft that timed out.
			const failed = gaps.filter( ( g ) => String( g.construct ).startsWith( 'stage:' ) || 'skeleton-refresh' === g.construct || isTimeout( g ) );
			if ( failed.length ) {
				return old( name, `the run that wrote it did not finish ${ some( [ ...new Set( failed.map( ( g ) => g.stage ?? g.construct ) ) ] ) } (${ String( failed[ 0 ].error ).split( '\n' )[ 0 ].slice( 0, 160 ) })`, cure, 'FAILED' );
			}
			return ok( name, `${ drift ? 'this draft' : 'records no draft hashes' }, read by today's reading code (${ now.slice( 0, 12 ) })` );
		}
		const why = held ? `read by other reading code (${ held.slice( 0, 12 ) }) than this checkout runs (${ now.slice( 0, 12 ) })` : 'records no hash of the code that read it, so nothing proves today\'s code would read the same';
		return { ...old( name, why, cure ), ...( 'facts.json' === name ? { heal: 'facts' } : {} ) };
	} );
}

// facts.json read again by `intake.mjs --facts`. Returns why it could not be, or null.
async function readFactsAgain( { repo, client } ) {
	const { runFacts } = await import( './intake-facts-run.mjs' );
	const said = [];
	const code = await runFacts( { repo, client }, { log: ( line ) => said.push( line ) } );
	return code ? said.pop() ?? `intake --facts exited ${ code }` : null;
}

// Saved inventories the inventory stage will take, and the skeleton files a run reuses in place of the stage that writes them.
function inventoryChecks( { repo, client, stages, keys, savedSlugs } ) {
	const root = path.join( repo, 'sites', client, 'handoff' );
	const build = path.join( repo, 'sites', client, 'build' );
	const groups = [];
	if ( stages.includes( 'inventory' ) && savedSlugs.length ) {
		groups.push( [ 'saved inventories', [ ...new Set( savedSlugs ) ].map( ( s ) => [ s, path.join( build, 'intake', 'inventories', `${ s }.json` ) ] ), ( bad ) => `node scripts/computed-route/intake.mjs ${ client } --surfaces ${ bad.join( ',' ) }` ] );
	}
	const reused = [ ...( ! stages.includes( 'inventory' ) && after( 'propose', 'fill' )( stages ) ? [ 'inventory' ] : [] ), ...( ! stages.includes( 'propose' ) && stages.includes( 'fill' ) ? [ 'proposal' ] : [] ) ];
	if ( reused.length ) {
		groups.push( [ 'skeleton files', keys.flatMap( ( k ) => reused.map( ( kind ) => [ k, path.join( build, 'skeleton', `${ k }.${ kind }.json` ) ] ) ), () => 'add inventory,propose to --stages' ] );
	}
	if ( ! fs.existsSync( root ) || ! groups.length ) {
		return [];
	}
	const current = sourcesOf( root, { commit: null } );
	return groups.map( ( [ name, files, cure ] ) => {
		const held = files.filter( ( [ , f ] ) => fs.existsSync( f ) );
		const bad = held.filter( ( [ , f ] ) => draftDrift( f, root, current )?.length ).map( ( [ k ] ) => k );
		const unproved = held.filter( ( [ , f ] ) => null === draftDrift( f, root, current ) ).length;
		return bad.length
			? old( name, `read from another version of the draft: ${ some( [ ...new Set( bad ) ] ) }`, cure( [ ...new Set( bad ) ] ) )
			: ok( name, `${ held.length } read from this draft${ unproved ? `, of which ${ unproved } record no draft hashes` : '' }` );
	} );
}

// The hash of the client's draft in this checkout, null when its MANIFEST.json lists no template.
function draftHash( { repo, client } ) {
	const manifestFile = path.join( repo, 'sites', client, 'handoff', 'MANIFEST.json' );
	return fs.existsSync( manifestFile ) ? draftHashOf( readJson( manifestFile ) ) : null;
}

// Whether surface `key`'s last Fill is proved to be of this checkout's draft (its origin file carries the draft's hash).
export function filledFromDraft( { repo, client, key } ) {
	const file = path.join( repo, 'sites', client, 'build', `${ key }.origin.json` );
	const verdict = fs.existsSync( file ) ? originVerdict( readJson( file ), draftHash( { repo, client } ) ) : null;
	return Boolean( verdict?.ok && verdict.stamped );
}

function reusedFillCheck( { repo, client, keys } ) {
	const hash = draftHash( { repo, client } );
	const held = keys.map( ( k ) => [ k, path.join( repo, 'sites', client, 'build', `${ k }.origin.json` ) ] ).filter( ( [ , f ] ) => fs.existsSync( f ) );
	const bad = held.filter( ( [ , f ] ) => hash && ! originVerdict( readJson( f ), hash ).ok ).map( ( [ k ] ) => k );
	if ( bad.length ) {
		return old( 'reused Fill', `filled from another export of the draft: ${ some( bad ) }`, 'add fill to --stages' );
	}
	const mark = savedSheetMark( repo, client );
	const other = held.filter( ( [ , f ] ) => filledUnderAnother( readJson( f ), mark ) ).map( ( [ k ] ) => k );
	return other.length
		? old( 'reused Fill', `filled while theme-snapshot.json held other values: ${ some( other ) }`, 'add fill to --stages' )
		: ok( 'reused Fill', `${ held.length } surface(s) filled from export ${ hash }` );
}

function snapshotCheck( { repo, client } ) {
	const file = path.join( repo, 'sites', client, 'theme-snapshot.json' );
	if ( ! fs.existsSync( file ) ) {
		return ok( 'theme snapshot', 'none' );
	}
	try {
		assertSnapshotFresh( file );
	} catch ( e ) {
		return old( 'theme snapshot', e.message, `python plugins/sgs-blocks/scripts/theme-extractor/extract.py (for ${ client })` );
	}
	const stale = stylesheetStale( repo, client );
	if ( stale ) {
		return old( 'theme snapshot', stale, `from a worktree, python plugins/sgs-blocks/scripts/theme-extractor/extract.py (for ${ client }), then commit sites/${ client }/theme-snapshot.json` );
	}
	return ok( 'theme snapshot', `${ md5( lfText( fs.readFileSync( file ) ) ).slice( 0, 12 ) }, extracted from this export` );
}

function pageMapCheck( { repo, client } ) {
	const why = pageMapStaleProblem( { repo, client } );
	return why ? old( 'page map', why, `${ pageMapCommand( client ) }, then commit sites/${ client }/build/page-map.json` ) : ok( 'page map', 'what today\'s reader proposes' );
}

// ---------------------------------------------------------------- the brands' own pages
// A draft link that filters by one brand goes to that brand's page only when catalogue.json records the page's link, which
// the catalogue step writes (lib/draft-link.mjs::brandPage); without it the link is silently a shop filter address.
function brandLinkCheck( { repo, client, site } ) {
	const file = path.join( repo, 'sites', client, 'build', 'catalogue.json' );
	const catalogue = fs.existsSync( file ) ? readJson( file ) : null;
	const branded = ( catalogue?.products || [] ).some( ( p ) => p.brand );
	if ( branded && ! catalogue.brands ) {
		return old( 'brand pages', 'catalogue.json was read before the brands were listed, so every brand link would be written as a shop filter', `node scripts/computed-route/intake.mjs --catalogue ${ client }, then node scripts/computed-route/site-build.mjs ${ client } --site ${ site } --catalogue --apply` );
	}
	const brands = catalogue?.brands || [];
	const missing = brands.filter( ( b ) => ! brandPage( catalogue, b.name ) ).map( ( b ) => b.name );
	return missing.length
		? old( 'brand pages', `catalogue.json records no one brand page for ${ some( missing ) }, so a link to ${ 1 === missing.length ? 'it' : 'them' } would be written as a shop filter`, `node scripts/computed-route/site-build.mjs ${ client } --site ${ site } --catalogue --apply` )
		: ok( 'brand pages', brands.length ? `${ brands.length } brand(s), each with its own page recorded` : 'the catalogue lists no brands' );
}

// ---------------------------------------------------------------- records a failed or stopped stage left (lib/stage-mark.mjs)
// stage: what reads what it left, and the stages that make it again.
const HANDOVERS = {
	inventory: { readers: [ 'propose', 'fill' ] },
	propose: { readers: [ 'fill' ] },
	fill: { readers: [ 'build', 'solve', 'apply', 'walk', 'verify' ] },
	build: { readers: [ 'solve', 'apply', 'walk', 'verify' ] },
	solve: { readers: [ 'apply', 'walk', 'verify' ], redoneBy: [ 'build' ] },
	apply: { readers: [ 'walk', 'verify' ], redoneBy: [ 'build' ] },
};

// One problem per stage that did not end well, is read by a chosen stage and is not made again by one. `hosts`: the headers,
// outside the run, whose Fill a chosen mega panel reads.
function handoverChecks( { repo, client, site, stages, keys, hosts = [] } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const chosen = ( list ) => list.some( ( s ) => stages.includes( s ) );
	const why = ( surface, stage ) => ( 'fill' === stage ? unfinishedFill( path.join( build, 'qa', 'fill', surface ) ) : stageMark( { build, site, surface, stage } ) );
	const bad = Object.entries( HANDOVERS ).flatMap( ( [ stage, h ] ) => {
		if ( chosen( [ stage, ...( h.redoneBy ?? [] ) ] ) || ! chosen( h.readers ) ) {
			return [];
		}
		const held = keys.map( ( k ) => [ k, why( k, stage ) ] ).filter( ( [ , w ] ) => w );
		return held.length ? [ { stage, held } ] : [];
	} );
	const problems = bad.map( ( { stage, held } ) => old( `${ stage } records`, `the last ${ stage } did not end well for ${ some( held.map( ( [ k, w ] ) => `${ k } (${ w.split( '\n' )[ 0 ].slice( 0, 160 ) })` ) ) }`, `add ${ stage } to --stages, or leave ${ 1 === held.length ? 'that surface' : 'those surfaces' } out with --only`, 'FAILED' ) );
	const failedHosts = stages.includes( 'fill' ) ? hosts.filter( ( k ) => why( k, 'fill' ) ) : [];
	if ( failedHosts.length ) {
		problems.push( old( 'header Fill', `a mega panel of this run reads the Fill of ${ some( failedHosts ) }, which did not end well`, `add ${ failedHosts.join( ',' ) } to --only`, 'FAILED' ) );
	}
	return problems.length ? problems : ok( 'earlier stages', 'none this run reads past ended badly' );
}

// ---------------------------------------------------------------- the code
export async function codeCheck( { allowOldCode = false, git, repo } ) {
	const run = ( rel ) => ! NOT_RUN.test( rel );
	const hashes = async ( files ) => {
		const there = files.filter( ( f ) => fs.existsSync( path.join( repo, f ) ) );
		const out = there.length ? ( await git( [ 'hash-object', '--stdin-paths' ], `${ there.join( '\n' ) }\n` ) ).split( '\n' ) : [];
		return new Map( files.map( ( f ) => [ f, there.includes( f ) ? out[ there.indexOf( f ) ] : 'gone' ] ) );
	};
	const [ head, index, status, origin ] = await Promise.all( [
		git( [ 'rev-parse', '--short', 'HEAD' ] ),
		git( [ 'ls-files', '-s', '--', ...CODE_PATHS ] ),
		git( [ 'status', '--porcelain', '-z', '--no-renames', '-uall', '--', ...CODE_PATHS ] ),
		git( [ 'log', '-1', '--format=%h %cs', 'origin/main' ] ).catch( () => '' ),
	] );
	const dirty = status.split( '\0' ).filter( Boolean ).map( ( l ) => l.slice( 3 ) ).filter( run ).sort();
	const now = await hashes( dirty );
	const codeHash = sha256( Buffer.from( `${ index }\n${ dirty.map( ( f ) => `${ f } ${ now.get( f ) }` ).join( '\n' ) }` ) ).slice( 0, 16 );
	let behind = [];
	if ( origin ) {
		const base = await git( [ 'merge-base', 'HEAD', 'origin/main' ] );
		const upstream = ( await git( [ 'diff', '--name-only', '--no-renames', base, 'origin/main', '--', ...CODE_PATHS ] ) ).split( '\n' ).filter( ( f ) => f && run( f ) );
		if ( upstream.length ) {
			const blobs = new Map( ( await git( [ 'ls-tree', '-r', 'origin/main', '--', ...CODE_PATHS ] ) ).split( '\n' ).map( ( l ) => [ l.slice( l.indexOf( '\t' ) + 1 ), l.split( /\s+/ )[ 2 ] ] ) );
			const here = await hashes( upstream );
			behind = upstream.filter( ( f ) => here.get( f ) !== ( blobs.get( f ) ?? 'gone' ) );
		}
	}
	const [ originCommit, originDate ] = origin.split( ' ' );
	const version = `${ head } + ${ dirty.length } uncommitted file(s), code hash ${ codeHash }; origin/main ${ origin ? `${ originCommit } (${ originDate })` : 'unknown' }${ behind.length ? `, ${ behind.length } newer file(s) not held here${ allowOldCode ? ', allowed by --allow-old-code' : '' }` : '' }`;
	const facts = { commit: head, originMain: originCommit ?? null, codeHash, dirty: dirty.length, behind };
	return behind.length && ! allowOldCode
		? { ...old( 'code', `origin/main has newer versions of ${ behind.length } file(s) this checkout runs: ${ some( behind ) }`, 'git merge origin/main (or rebase), or pass --allow-old-code', version ), facts }
		: { ...ok( 'code', version ), facts };
}

// ---------------------------------------------------------------- the database, the records and the build
async function databaseCheck( { repo, dbFile } ) {
	const cure = 'reseed from this checkout (python plugins/sgs-blocks/scripts/sgs-update-v2.py), or point SGS_FRAMEWORK_DB at a database seeded from it';
	let r;
	try {
		const { stdout } = await exec( PY, [ path.join( HERE, 'run-versions-db.py' ), '--db', dbFile, '--plugin', path.join( repo, 'plugins', 'sgs-blocks' ) ], { maxBuffer: 1 << 26 } );
		r = JSON.parse( stdout );
	} catch ( e ) {
		return old( 'database', `it could not be read: ${ String( e.stderr || e.message ).trim().split( '\n' ).pop() }`, cure );
	}
	const why = [
		r.missing.length && `it lacks ${ r.missing.length } setting(s) this checkout declares (${ some( r.missing ) })`,
		r.extra.length && `it holds ${ r.extra.length } setting(s) this checkout does not declare (${ some( r.extra ) })`,
		r.records.length && `its setting records differ from the checkout's for ${ r.records.length } block(s) (${ some( r.records ) })`,
	].filter( Boolean );
	return why.length ? old( 'database', why.join( '; ' ), cure ) : ok( 'database', `seeded at ${ r.seeded || 'an unrecorded commit' }: all ${ r.settings } settings of ${ r.blocks } blocks and their records` );
}

// The stamp keys that are a plain file: a derived key (reach:, shipped:, fixture:) is setting-record/stamp.py's to recompute.
const plainInput = ( key ) => ! key.includes( ':' ) && ! key.startsWith( 'fixture-' ) && ! /\.(js|jsx|mjs|cjs|ts|tsx|md)$/.test( key );

export function recordsCheck( { repo } ) {
	const plugin = path.join( repo, 'plugins', 'sgs-blocks' );
	const dir = path.join( plugin, 'scripts', 'data', 'setting-records' );
	if ( ! fs.existsSync( dir ) ) {
		return ok( 'setting records', 'none' );
	}
	const seen = new Map();
	const hashNow = ( rel ) => {
		if ( ! seen.has( rel ) ) {
			const f = path.join( plugin, rel );
			seen.set( rel, fs.existsSync( f ) ? crypto.createHash( 'md5' ).update( fs.readFileSync( f ).toString( 'latin1' ).replace( /\r\n/g, '\n' ), 'latin1' ).digest( 'hex' ).slice( 0, 16 ) : '' );
		}
		return seen.get( rel );
	};
	const files = fs.readdirSync( dir ).filter( ( f ) => f.endsWith( '.json' ) );
	const stale = [];
	const why = new Set();
	for ( const f of files ) {
		const record = readJson( path.join( dir, f ) );
		const moved = Object.entries( record.stamp?.inputs ?? {} ).filter( ( [ k, h ] ) => plainInput( k ) && hashNow( k ) !== h ).map( ( [ k ] ) => k );
		if ( moved.length ) {
			stale.push( record.block );
			moved.forEach( ( k ) => why.add( k ) );
		}
	}
	return stale.length
		? old( 'setting records', `${ stale.length } of ${ files.length } were made from older versions of ${ why.size } file(s) (${ some( [ ...why ] ) }): ${ some( stale ) }`, 'python plugins/sgs-blocks/scripts/setting-record/check.py --changed --restamp, then reseed the database' )
		: ok( 'setting records', `${ files.length }, each made from the files as they are` );
}

// Every file under `dir` as slash paths, sorted.
const listed = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir, { recursive: true, withFileTypes: true } ).filter( ( e ) => e.isFile() ).map( ( e ) => slashed( path.relative( dir, path.join( e.parentPath, e.name ) ) ) ).sort() : [] );

export function buildCheck( { repo } ) {
	const plugin = path.join( repo, 'plugins', 'sgs-blocks' );
	const build = path.join( plugin, 'build' );
	const cure = 'from PowerShell: cd plugins/sgs-blocks; npm run build';
	if ( ! fs.existsSync( path.join( build, '.postbuild-done' ) ) ) {
		return old( 'build', 'plugins/sgs-blocks/build is missing or its last build did not finish', cure );
	}
	const stamps = fs.readdirSync( build ).filter( ( f ) => /^\.source-stamp.*\.json$/.test( f ) ).map( ( f ) => readJson( path.join( build, f ) ) );
	if ( ! stamps.length ) {
		return old( 'build', 'plugins/sgs-blocks/build records no source hashes, so nothing proves it was built from this source', cure );
	}
	const files = Object.assign( {}, ...stamps.map( ( s ) => s.files ) );
	const moved = Object.entries( files ).filter( ( [ rel, hash ] ) => {
		const f = path.resolve( plugin, rel );
		return ! fs.existsSync( f ) || md5( lfText( fs.readFileSync( f ) ) ) !== hash;
	} ).map( ( [ rel ] ) => rel );
	const src = new Set( stamps[ 0 ].src );
	const now = listed( path.join( plugin, 'src' ) );
	const added = now.filter( ( f ) => ! src.has( f ) ).map( ( f ) => `src/${ f }` );
	const changed = [ ...moved, ...added ];
	return changed.length
		? old( 'build', `${ changed.length } source file(s) changed since plugins/sgs-blocks/build was made: ${ some( changed ) }`, cure )
		: ok( 'build', `built from these sources (${ Object.keys( files ).length } files)` );
}

// ---------------------------------------------------------------- the local site
const WSL_DIR = /^\/\/wsl\.localhost\/([^/]+)(\/.+?)\/wp-content\/plugins\/sgs-blocks\/?$/;
// Folders no site runs from (`vendor` is composer's, installed not written), and the build's own markers.
const NOT_COPIED = /(^|\/)(node_modules|vendor|tests|\.phpunit\.cache)\/|(^|\/)build\/\.(postbuild-done|source-stamp)/;
// Files are read this many at a time: a file's first read on Windows waits on the virus scanner.
const READS_AT_ONCE = 32;

// Map <key> -> md5 of each file in `files` (Map <key> -> path).
async function hashAll( files ) {
	const queue = [ ...files ];
	const out = new Map();
	await Promise.all( Array.from( { length: READS_AT_ONCE }, async () => {
		for ( let next = queue.pop(); next; next = queue.pop() ) {
			out.set( next[ 0 ], md5( await fs.promises.readFile( next[ 1 ] ) ) );
		}
	} ) );
	return out;
}
const LIST_SCRIPT = 'cd "$1/wp-content" || exit 1; echo "source=$(cat ../.scratch-source 2>/dev/null)"; echo "target=$(cat ../.scratch-target 2>/dev/null)"; find plugins/sgs-*/ themes/sgs-theme mu-plugins \\( -name node_modules -o -name vendor -o -name tests \\) -prune -o -type f -print0 2>/dev/null | xargs -0 -r md5sum';

// { files: Map <path under wp-content> -> md5, source, target, root } of a local site's copy. A WSL site is hashed inside
// WSL (reading it over the file bridge takes minutes); any other folder is read here.
export async function siteFiles( pluginDir ) {
	const wsl = WSL_DIR.exec( slashed( pluginDir ) );
	const root = path.resolve( pluginDir, '..', '..', '..' );
	if ( wsl ) {
		const { stdout } = await exec( 'wsl', [ '-d', wsl[ 1 ], '-u', 'root', '-e', 'sh', '-c', LIST_SCRIPT, 'sh', wsl[ 2 ] ], { maxBuffer: 1 << 26, timeout: 120000 } );
		const lines = stdout.split( '\n' ).filter( Boolean );
		return { files: new Map( lines.slice( 2 ).map( ( l ) => [ l.slice( 34 ).replace( /^\*/, '' ).replace( /\/{2,}/g, '/' ), l.slice( 0, 32 ) ] ) ), source: lines[ 0 ].slice( 7 ), target: lines[ 1 ].slice( 7 ), root };
	}
	const content = path.join( root, 'wp-content' );
	const marker = ( name ) => ( fs.existsSync( path.join( root, name ) ) ? fs.readFileSync( path.join( root, name ), 'utf8' ).trim() : '' );
	return { files: new Map( listed( content ).map( ( rel ) => [ rel, md5( fs.readFileSync( path.join( content, rel ) ) ) ] ) ), source: marker( '.scratch-source' ), target: marker( '.scratch-target' ), root };
}

// The checkout's file for each path under wp-content that a sync copies and a page runs (lib/foundation-ports.mjs::runtimeParts),
// with every other sgs-* plugin the site holds and the mirror-only must-use plugins.
function checkoutFiles( repo, plugins ) {
	const out = new Map();
	const add = ( dest, from ) => {
		if ( ! fs.existsSync( from ) || NOT_COPIED.test( `${ dest }/` ) ) {
			return;
		}
		if ( fs.statSync( from ).isDirectory() ) {
			fs.readdirSync( from ).forEach( ( name ) => add( `${ dest }/${ name }`, path.join( from, name ) ) );
		} else {
			out.set( dest, from );
		}
	};
	for ( const [ name, from ] of runtimeParts( repo ) ) {
		add( name.startsWith( 'theme/' ) ? `themes/sgs-theme/${ name.slice( 6 ) }` : `plugins/sgs-blocks/${ name.replace( /^build\//, 'build/' ) }`, from );
	}
	plugins.filter( ( p ) => 'sgs-blocks' !== p ).forEach( ( p ) => add( `plugins/${ p }`, path.join( repo, 'plugins', p ) ) );
	const mu = path.join( repo, 'scripts', 'local-wp', 'mu-plugins' );
	fs.existsSync( mu ) && fs.readdirSync( mu ).filter( ( f ) => f.endsWith( '.php' ) ).forEach( ( f ) => out.set( `mu-plugins/${ f }`, path.join( mu, f ) ) );
	return out;
}

// Whether two files that differ byte for byte run the same: line endings, and webpack's module numbers, which follow the
// build folder (lib/deploy-hash.mjs).
const sameContent = ( rel, a, b ) => {
	if ( ! TEXT_FILE.test( rel ) ) {
		return false;
	}
	const read = ( f ) => ( /\/build\/.*(\.js|\.asset\.php)$/.test( rel ) ? normaliseBundle( rel, lfText( fs.readFileSync( f ) ) ) : lfText( fs.readFileSync( f ) ) );
	return read( a ) === read( b );
};

const theme = async ( { repo, site, held } ) => {
	const out = path.join( os.tmpdir(), `sgs-run-theme-${ process.pid }.json` );
	const args = held.target ? [ '--target', held.target ] : [ held.source || site ];
	await exec( PY, [ path.join( repo, 'scripts', 'local-wp', 'mirror_theme_json.py' ), ...args, out ] );
	const wanted = readJson( out );
	fs.rmSync( out, { force: true } );
	return wanted;
};

const sorted = ( v ) => ( Array.isArray( v ) ? v.map( sorted ) : v && 'object' === typeof v ? Object.fromEntries( Object.keys( v ).sort().map( ( k ) => [ k, sorted( v[ k ] ) ] ) ) : v );

export async function siteChecks( { repo, site, target, themeJson = theme } ) {
	if ( ! target?.pluginDir ) {
		return [ ok( 'site copy', `not checked: ${ site } is not a local site (a deploy verifies its own upload)` ) ];
	}
	const cure = `wsl -d Ubuntu -u root -- bash "$(wsl -d Ubuntu -e wslpath -a '${ slashed( path.join( repo, 'scripts', 'local-wp', 'sync-build.sh' ) ) }')" ${ site }`;
	let held;
	try {
		held = await siteFiles( target.pluginDir );
	} catch ( e ) {
		return [ old( 'site copy', `${ site }'s plugin and theme could not be read: ${ String( e.stderr || e.message ).trim().split( '\n' )[ 0 ] }`, `check the site is there, then ${ cure }` ) ];
	}
	const plugins = [ ...new Set( [ ...held.files.keys() ].filter( ( f ) => f.startsWith( 'plugins/' ) ).map( ( f ) => f.split( '/' )[ 1 ] ) ) ];
	const mine = checkoutFiles( repo, plugins );
	const content = path.join( held.root, 'wp-content' );
	const here = await hashAll( mine );
	const differ = [];
	for ( const [ rel, from ] of mine ) {
		const there = held.files.get( rel );
		if ( ! there || ( there !== here.get( rel ) && ! sameContent( rel, from, path.join( content, rel ) ) ) ) {
			differ.push( rel );
			if ( differ.length >= 20 ) {
				break;
			}
		}
	}
	// A file the site runs that the checkout no longer has.
	const runs = /^(plugins\/sgs-blocks\/(build|includes|assets|templates|schemas)\/|themes\/sgs-theme\/(?!theme\.json$|styles\/)).*\.(php|js|css|json)$/;
	const gone = [ ...held.files.keys() ].filter( ( rel ) => runs.test( rel ) && ! NOT_COPIED.test( rel ) && ! mine.has( rel ) && ! fs.existsSync( path.join( repo, rel.replace( /^themes\//, 'theme/' ) ) ) );
	const wrong = [ ...differ, ...gone ];
	const files = wrong.length
		? old( 'site copy', `${ site } does not run this checkout's plugin and theme (${ differ.length >= 20 ? 'at least ' : '' }${ wrong.length } file(s): ${ some( wrong ) })`, cure )
		: ok( 'site copy', `runs this checkout's plugin and theme (${ mine.size } files)` );
	const onSite = path.join( content, 'themes', 'sgs-theme', 'theme.json' );
	if ( ! held.files.has( 'themes/sgs-theme/theme.json' ) ) {
		return [ files ];
	}
	let wanted;
	try {
		wanted = await themeJson( { repo, site, held } );
	} catch ( e ) {
		return [ files, ok( 'site theme.json', `not checked: ${ String( e.stderr || e.message ).trim().split( '\n' ).pop() }` ) ];
	}
	const same = JSON.stringify( sorted( wanted ) ) === JSON.stringify( sorted( readJson( onSite ) ) );
	return [ files, same ? ok( 'site theme.json', 'what this checkout\'s snapshot gives' ) : old( 'site theme.json', `${ site } runs a theme.json this checkout's theme snapshot no longer gives`, cure ) ];
}

// ---------------------------------------------------------------- the run's one call
const gitIn = ( repo ) => ( args, input = null ) => new Promise( ( resolve, reject ) => {
	// No optional index lock: several sessions share a checkout.
	const child = execFile( 'git', [ '-c', 'core.quotepath=off', ...args ], { cwd: repo, maxBuffer: 1 << 26, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }, ( e, out ) => ( e ? reject( e ) : resolve( out.replace( /\n$/, '' ) ) ) );
	null !== input && child.stdin.end( input );
} );

// { lines, problems, record }. `keys`: the run's surfaces; `savedSlugs`: the intake surfaces whose saved inventory the
// inventory stage takes. `dbFile` and `themeJson` are for tests.
export async function checkRunVersions( { repo, client, site, target, stages, keys, savedSlugs = [], hosts = [], allowOldCode = false, reread = false, dbFile = process.env.SGS_FRAMEWORK_DB || sharedFrameworkDbPath(), themeJson, readerOf = recordReader, readFacts = readFactsAgain } ) {
	const started = Date.now();
	const git = gitIn( repo );
	const at = { repo, client, site, target, stages, keys, savedSlugs, hosts, git, readerOf };
	const guard = ( input, check ) => Promise.resolve().then( check ).catch( ( e ) => old( input, `it could not be checked: ${ e.message.split( '\n' )[ 0 ] }`, 'fix the named file, then run again' ) );
	const inputs = ( await Promise.all( [
		guard( 'code', () => codeCheck( { repo, git, allowOldCode } ) ),
		guard( 'draft', () => handoffCheck( at ) ),
		...( READS.intake( stages ) ? [ guard( 'intake records', () => intakeChecks( at ) ) ] : [] ),
		guard( 'inventories', () => inventoryChecks( at ) ),
		guard( 'earlier stages', () => handoverChecks( at ) ),
		...( READS.reusedFill( stages ) ? [ guard( 'reused Fill', () => reusedFillCheck( at ) ) ] : [] ),
		...( READS.intake( stages ) ? [ guard( 'theme snapshot', () => snapshotCheck( at ) ) ] : [] ),
		...( READS.pageMap( stages ) ? [ guard( 'page map', () => pageMapCheck( at ) ) ] : [] ),
		...( READS.links( stages ) ? [ guard( 'brand pages', () => brandLinkCheck( at ) ) ] : [] ),
		...( READS.database( stages ) ? [ guard( 'database', () => databaseCheck( { repo, dbFile } ) ) ] : [] ),
		...( READS.records( stages ) ? [ guard( 'setting records', () => recordsCheck( at ) ) ] : [] ),
		...( READS.site( stages ) ? [ guard( 'build', () => buildCheck( at ) ), guard( 'site copy', () => siteChecks( { repo, site, target, ...( themeJson ? { themeJson } : {} ) } ) ) ] : [] ),
	] ) ).flat();
	// A record the run can read again itself is read again, when nothing else refuses the run.
	if ( reread && inputs.every( ( i ) => ! i.problem || i.heal ) ) {
		for ( const i of inputs.filter( ( x ) => x.heal ) ) {
			const t = Date.now();
			const failed = await readFacts( at );
			const again = failed ? null : intakeChecks( at ).find( ( x ) => x.input === i.input );
			if ( again && ! again.problem ) {
				inputs[ inputs.indexOf( i ) ] = ok( i.input, `read again by this run in ${ Math.round( ( Date.now() - t ) / 1000 ) }s (it was old: ${ i.problem.why }); ${ again.version }` );
			} else {
				i.problem.why += `; reading it again failed: ${ failed ?? again?.problem.why ?? 'no record was written' }`;
			}
		}
	}
	const problems = inputs.filter( ( i ) => i.problem ).map( ( i ) => ( { input: i.input, ...i.problem } ) );
	const code = inputs.find( ( i ) => 'code' === i.input )?.facts ?? null;
	return {
		lines: inputs.map( ( i ) => `site-run: version ${ i.problem ? 'OLD ' : 'ok  ' } ${ i.input }: ${ i.problem && 'FAILED' === i.version ? i.problem.why : i.version }` ),
		problems,
		record: { checkedInMs: Date.now() - started, allowOldCode, code, inputs: Object.fromEntries( inputs.map( ( i ) => [ i.input, i.version ] ) ) },
	};
}

// The inputs one command brings current together (regenerate-generated-files.py --current).
const TOGETHER = [ 'database', 'setting records', 'build', 'site copy', 'site theme.json' ];
export const refusal = ( problems, site = '' ) => {
	const at = site.startsWith( 'local-' ) && problems.some( ( p ) => TOGETHER.includes( p.input ) ) ? `\nThe setting records, database, build and site copy together: python plugins/sgs-blocks/scripts/regenerate-generated-files.py --current ${ site }` : '';
	return `refused before any stage: ${ problems.length } input(s) are an old version or a failed stage's\n${ problems.map( ( p ) => `- ${ p.input }: ${ p.why }\n  cure: ${ p.cure }` ).join( '\n' ) }${ at }`;
};
