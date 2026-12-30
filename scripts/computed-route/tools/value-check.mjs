#!/usr/bin/env node
// The check before a clone: every value a change to the route alters in what Fill writes, on every page and site part of every client whose records are
// frozen, against what the change says it is for. Offline: no site, no write outside the store (lib/value-run.mjs). Comparison: lib/fill-diff.mjs;
// verdict: lib/value-judge.mjs; what the comparison cannot see and the check that settles it: lib/value-needs.mjs.
//   node tools/value-check.mjs [--before <commit>|clones] [--after <commit>] [--intent <file>,...] [--pages <file>] [--reread] [--db-after <file>] [--only <client>/<surface>,...] [--out <dir>] [--jobs N] [--fresh] [--lines N]
//   node tools/value-check.mjs --freeze <client>:<checkout that ran its clone> ...
//   node tools/value-check.mjs --kept [--only <client>/<surface>,...]    run once after a freeze: each surface Filled here at its clone's own commit, against what the clone's own
//                                                                        Fill wrote. A difference is something this offline Fill lacks (exit 1), so nothing a change does there can be seen.
// --before: the commit the change starts from (default: HEAD when the working folder is the after side, else the parent of --after). `clones`: each client from the commit its frozen clone ran on, so several joined changes are judged together.
// --after: the commit the change ends at; left out, the working folder with its uncommitted files.
// --intent: { "changes": [ { "why", "fault", "surfaces", "settings", "nodes" | "values" | "lines", ... } ] } (lib/fill-diff.mjs::readIntent). A changed value is explained by its after value
//           among `values`, or by being what the draft renders. Left out, every change is unexplained.
// --pages: the pages step's answer for this very change ({ format, before, after, stages, surfaces }), which settles the later stages' code.
// --reread: each side reads every draft again with its own intake. --db-after: the framework database the after side reads, seeded from the changed code.
// --fresh: Fills every surface of both sides again, saved results or not. --out: where result.json, changes.txt, changes.json and SUMMARY.txt go (default <store>/last).
// Exit 0: every change is inside the intent, or nothing changed. 1: a change is unexplained or goes away from the draft, an intent names something that did not
// change, or a surface could not be compared. 4: NOT JUDGED, the change touches something this comparison cannot see (never a pass). 2: usage. 3: the check itself crashed; no answer is left.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTempOffC } from '../lib/temp-guard.mjs';
import { machineLoad } from '../lib/machine-load.mjs';
import { readIntent, checkFaults, readerFaults, changeLine, compareFills, formatResult } from '../lib/fill-diff.mjs';
import { judge, verdictOf, touchedOf, resultOf, VERDICTS } from '../lib/value-judge.mjs';
import { agreedChanges, entriesOf } from '../lib/value-agreed.mjs';
import { stageCode, stagesTouched, namedIn, changedRecords, registerAt, needsOf } from '../lib/value-needs.mjs';
import { frameworkDbPath } from '../lib/framework-db.mjs';
import { REPO, storeDir, freezeRecords, recordsOf, surfacesOf, makeSide, pruneSides, rereadSide, prepareSideLooks, fillSides, lastCounts, keptSide, readAfresh } from '../lib/value-run.mjs';

const USAGE = 'usage: value-check.mjs [--before <commit>|clones] [--after <commit>] [--intent <file>,...] [--pages <file>] [--reread] [--db-after <file>] [--only <client>/<surface>,...] [--out <dir>] [--jobs N] [--fresh] [--lines N]  |  --kept [--only ...]  |  --freeze <client>:<checkout>...';
const readJson = ( file, fallback = null ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : fallback );

export function parseArgs( argv ) {
	const value = [ '--before', '--after', '--intent', '--pages', '--db-after', '--only', '--out', '--jobs', '--lines', '--repo' ];
	const o = { freeze: [], fresh: false, reread: false, kept: false };
	for ( let i = 0; i < argv.length; i++ ) {
		const a = argv[ i ];
		if ( '--freeze' === a ) {
			while ( argv[ i + 1 ] && ! argv[ i + 1 ].startsWith( '--' ) ) {
				o.freeze.push( argv[ ++i ] );
			}
			if ( ! o.freeze.length ) {
				return { error: USAGE };
			}
		} else if ( [ '--fresh', '--reread', '--kept' ].includes( a ) ) {
			o[ a.slice( 2 ) ] = true;
		} else if ( value.includes( a ) && argv[ i + 1 ] && ! argv[ i + 1 ].startsWith( '--' ) ) {
			o[ a.slice( 2 ) ] = argv[ ++i ];
		} else {
			return { error: `${ a }: not known, or its value is missing\n${ USAGE }` };
		}
	}
	for ( const n of [ 'jobs', 'lines' ] ) {
		if ( undefined !== o[ n ] && ! ( Number.isInteger( o[ n ] = Number( o[ n ] ) ) && o[ n ] > 0 ) ) {
			return { error: `--${ n } is a whole number above 0\n${ USAGE }` };
		}
	}
	return o;
}

export function writeResult( out, { result, judged, text } ) {
	fs.mkdirSync( out, { recursive: true } );
	fs.writeFileSync( path.join( out, 'result.json' ), `${ JSON.stringify( result, null, '\t' ) }\n` );
	fs.writeFileSync( path.join( out, 'changes.json' ), `${ JSON.stringify( judged, null, 1 ) }\n` );
	const lines = Object.entries( judged.surfaces ).flatMap( ( [ key, s ] ) => s.changes.map( ( c ) => `${ c.intent ? 'intended   ' : 'UNEXPLAINED' } | ${ changeLine( key, c ) }` ) );
	fs.writeFileSync( path.join( out, 'changes.txt' ), `${ lines.join( '\n' ) }\n` );
	fs.writeFileSync( path.join( out, 'SUMMARY.txt' ), text );
}

// Every cause record's fault ids: { '<record name>': [ ids ] }.
function causeFaults( repo ) {
	const dir = path.join( repo, '.claude', 'causes' );
	return Object.fromEntries( ( fs.existsSync( dir ) ? fs.readdirSync( dir ) : [] ).filter( ( f ) => f.endsWith( '.json' ) ).map( ( f ) => [ f.replace( '.json', '' ), ( readJson( path.join( dir, f ) ).faults ?? [] ).map( ( x ) => x.id ) ] ) );
}

// The saved differences each client's changed agreed differences now excuse, or no longer do: { byKey: { '<client>/<surface>': changes }, entries: [ { client, ... } ] }.
function agreedOf( { store, repo, pairs, afterRef, results } ) {
	const byKey = {};
	const entries = [];
	for ( const { client, before } of pairs ) {
		const frozen = readJson( path.join( store, 'records', client, 'build', 'qa', 'divergences.json' ), [] );
		const side = ( ref, records ) => entriesOf( { committed: registerAt( { repo, ref, client } ), frozen, client, records } );
		const origins = {};
		const tplOf = ( surface, ref ) => ( origins[ surface ] ??= readJson( path.join( store, 'records', client, 'build', `${ surface }.origin.json` ), {} ) )[ ref ]?.tpl ?? ref;
		const r = agreedChanges( { rows: readJson( path.join( store, 'rows', `${ client }.json` ), [] ), before: side( before.sha, results.before ), after: side( afterRef, results.after ), tplOf } );
		Object.entries( r.changes ).forEach( ( [ surface, list ] ) => ( byKey[ `${ client }/${ surface }` ] = list ) );
		entries.push( ...r.entries.map( ( e ) => ( { client, ...e } ) ) );
	}
	return { byKey, entries };
}

const entryLines = ( entries ) => ( entries.length ? [ '', `Agreed differences this change adds, alters or removes: ${ entries.length }, judged against every difference the last clone saved`, ...entries.sort( ( a, b ) => b.rows - a.rows ).slice( 0, 20 ).map( ( e ) => `  ${ e.client } ${ e.id } ${ e.what }: ${ e.covers }. Accepts ${ e.rows } saved difference(s)${ e.pages.length ? ` on ${ e.pages.join( ', ' ) }: ${ e.examples.join( '; ' ) }` : '' }` ), ...( entries.length > 20 ? [ `  and ${ entries.length - 20 } more (changes.json)` ] : [] ) ] : [] );

// The exit code of --kept: 0 only when at least one surface was compared and none differs.
export const keptCode = ( surfaces ) => ( Object.values( surfaces ).length && ! Object.values( surfaces ).some( ( s ) => s.changes.length ) ? 0 : 1 );

// Whether the offline Fill writes what the clone's own Fill wrote, surface by surface; the lines of every difference go to kept.txt.
async function keptCheck( { o, repo, store, frozen, items, log } ) {
	const kept = Object.fromEntries( Object.keys( frozen ).map( ( c ) => [ c, readJson( path.join( store, 'kept', `${ c }.json` ), {} ) ] ) );
	const db = path.resolve( frameworkDbPath() );
	const pairs = Object.keys( frozen ).filter( ( c ) => items[ c ].length ).map( ( client ) => ( { client, side: keptSide( { store, side: makeSide( { repo, store, ref: frozen[ client ].commit, db, log } ), runOf: ( c, key ) => kept[ c ][ key ]?.run } ) } ) );
	for ( const { client, side } of pairs ) {
		await prepareSideLooks( { store, side, clients: [ client ], log } );
	}
	const { results } = await fillSides( { store, sides: pairs.map( ( { client, side } ) => ( { name: 'made', side, clients: [ client ] } ) ), items, jobs: o.jobs ?? null, fresh: o.fresh, log } );
	const surfaces = {};
	const none = [];
	const afresh = [];
	for ( const { client } of pairs ) {
		for ( const key of items[ client ] ) {
			const made = results.made[ `${ client }/${ key }` ];
			if ( ! kept[ client ][ key ] || ! made.values ) {
				none.push( `${ client }/${ key } (${ kept[ client ][ key ] ? made.error ?? made.refused : 'the clone kept no Fill' })` );
				continue;
			}
			readAfresh( made ).length && afresh.push( `${ client }/${ key } (${ readAfresh( made ).join( ', ' ) })` );
			const values = { ...made.values, problems: made.values.problems.filter( ( [ of ] ) => 'propose' !== of ) };
			surfaces[ `${ client }/${ key }` ] = { ...compareFills( kept[ client ][ key ].values, values ), values: Object.keys( values.values ).length };
		}
	}
	pairs.forEach( ( { side } ) => fs.rmSync( side.reads, { recursive: true, force: true } ) );
	const text = formatResult( { surfaces, filled: Object.keys( surfaces ).length, unseen: [ ...( none.length ? [ { what: none.join( ', ' ), why: 'nothing to compare' } ] : [] ), ...( afresh.length ? [ { what: afresh.join( ', ' ), why: 'the reading its clone used is gone or was taken by other code, so it was read afresh here: timed motion and what the draft draws at random can differ for that alone' } ] : [] ) ] }, { lines: o.lines ?? 25 } );
	const file = path.join( store, 'kept', 'kept.txt' );
	fs.writeFileSync( file, `${ Object.entries( surfaces ).flatMap( ( [ key, s ] ) => s.changes.map( ( c ) => changeLine( key, c ) ) ).join( '\n' ) }\n` );
	const differ = Object.values( surfaces ).filter( ( s ) => s.changes.length ).length;
	log( `\nThe clone's own Fill -> the Fill this check runs at the same commit\n${ text }\n${ Object.keys( surfaces ).length ? `${ differ } of ${ Object.keys( surfaces ).length } surface(s) differ` : 'NOTHING COMPARED: no surface has both a Fill the clone kept and one made here' }. Every difference: ${ file }` );
	return keptCode( surfaces );
}

async function run( o ) {
	const t0 = Date.now();
	const store = storeDir();
	const log = ( m ) => console.log( m );
	if ( o.freeze.length ) {
		for ( const spec of o.freeze ) {
			const [ client, from ] = spec.split( /:(?![\\/])/ );
			const r = freezeRecords( { store, client, from: path.resolve( from ) } );
			log( `froze ${ client }: ${ r.files } files (${ r.hash.slice( 0, 12 ) }), ${ r.rows } saved difference(s), its clone ran on ${ r.commit.slice( 0, 9 ) }` );
		}
		return 0;
	}
	const frozen = recordsOf( store );
	const clients = Object.keys( frozen );
	if ( ! clients.length ) {
		throw new Error( `${ store } holds no frozen records: run --freeze <client>:<checkout that ran its clone> first` );
	}
	const repo = path.resolve( o.repo ?? REPO );
	const intents = ( o.intent?.split( ',' ) ?? [] ).flatMap( ( f ) => readIntent( JSON.parse( fs.readFileSync( f, 'utf8' ) ) ) );
	checkFaults( intents, causeFaults( repo ) );
	const answer = o.pages ? JSON.parse( fs.readFileSync( o.pages, 'utf8' ) ) : null;
	const readers = readerFaults();

	const surfaces = Object.fromEntries( clients.map( ( c ) => [ c, surfacesOf( store, c ) ] ) );
	const only = o.only?.split( ',' );
	const items = Object.fromEntries( clients.map( ( c ) => [ c, surfaces[ c ].keys.filter( ( k ) => ! only || only.includes( `${ c }/${ k }` ) || only.includes( `${ c }/*` ) ) ] ) );
	const count = Object.values( items ).flat().length;
	if ( ! count ) {
		throw new Error( `--only ${ o.only } names no surface with a draft reading` );
	}
	if ( o.kept ) {
		return keptCheck( { o, repo, store, frozen, items, log } );
	}

	// ---- the sides
	const cumulative = 'clones' === o.before;
	const refBefore = cumulative ? 'clones' : o.before ?? ( o.after ? `${ o.after }^` : 'HEAD' );
	const db = path.resolve( frameworkDbPath() );
	const dbAfter = path.resolve( o[ 'db-after' ] ?? db );
	const out = path.resolve( o.out ?? path.join( store, 'last' ) );
	// A run that crashes leaves no answer of an earlier one behind.
	fs.rmSync( path.join( out, 'result.json' ), { force: true } );
	fs.mkdirSync( path.join( store, 'sides' ), { recursive: true } );
	const made = new Map();
	const sideAt = ( ref, base ) => {
		made.has( ref ) || made.set( ref, makeSide( { repo, store, ref, db: base, reread: o.reread, log } ) );
		return made.get( ref );
	};
	const pairs = clients.map( ( client ) => ( { client, before: sideAt( cumulative ? frozen[ client ].commit : refBefore, db ) } ) );
	const after = makeSide( { repo, store, ref: o.after ?? null, db: dbAfter, reread: o.reread, log } );
	const befores = [ ...new Set( pairs.map( ( p ) => p.before ) ) ];
	pruneSides( store );

	// ---- what Fill writes on each side
	const same = ! o.fresh && ! o.reread && db === dbAfter && befores.every( ( b ) => b.code.hash === after.code.hash );
	let filling = '';
	let results = { before: {}, after: {} };
	const unseen = [];
	const lookless = new Set();
	const reread = [];
	if ( ! same ) {
		for ( const side of new Set( [ ...befores, after ] ) ) {
			const wanted = clients.filter( ( c ) => items[ c ].length && ( side === after || pairs.some( ( p ) => p.client === c && p.before === side ) ) );
			o.reread && reread.push( ...await rereadSide( { store, side, clients: wanted, log } ) );
			const missed = await prepareSideLooks( { store, side, clients: wanted, log } );
			missed.forEach( ( m ) => lookless.add( m ) );
		}
		lookless.size && unseen.push( { what: `the default look of ${ [ ...lookless ].join( ', ' ) }`, why: 'none could be built, so a value that rests on it is not told apart from a default' } );
		const load = await machineLoad();
		const t1 = Date.now();
		const sides = befores.map( ( side ) => ( { name: 'before', side, clients: pairs.filter( ( p ) => p.before === side ).map( ( p ) => p.client ) } ) );
		const filled = await fillSides( { store, sides: [ ...sides, { name: 'after', side: after } ], items, jobs: o.jobs ?? null, fresh: o.fresh, log } );
		results = filled.results;
		const freshReads = Object.values( results.after ).filter( ( r ) => r.reads?.some( ( l ) => /read fresh/.test( l ) ) ).length;
		filling = `${ filled.stats.filled } Fill(s) run and ${ filled.stats.reused } reused in ${ Math.round( ( Date.now() - t1 ) / 1000 ) }s, at most ${ filled.stats.most || o.jobs || 'three' } at once (processor ${ Math.round( load.cpuBusy * 100 ) }% busy at the start); ${ freshReads } surface(s) read their draft afresh. `;
	}

	// ---- the comparison, and what it cannot see
	const agreed = agreedOf( { store, repo, pairs, afterRef: o.after ? after.sha : null, results } );
	const { last, older } = lastCounts( { store, repo, frozen, pairs } );
	const judged = judge( { ...results, intents, agreed: agreed.byKey, readers, last } );
	const uncounted = Object.keys( judged.surfaces ).filter( ( k ) => judged.surfaces[ k ].values && ! last[ k ] );
	uncounted.length && unseen.push( { what: `whether both sides lose the same values on ${ uncounted.join( ', ' ) }`, why: `there is no count of the clone's own Fill to hold them against${ older.length ? ` (the change starts from code older than the clone of ${ older.join( ', ' ) })` : '' }` } );
	const changed = [ ...new Set( befores.flatMap( ( b ) => Object.keys( { ...b.files, ...after.files } ).filter( ( f ) => b.files[ f ] !== after.files[ f ] ) ) ) ].sort();
	const touched = {};
	for ( const b of changed.length ? befores : [] ) {
		const mine = changed.filter( ( f ) => /(^|\/)scripts\//.test( f ) && b.files[ f ] !== after.files[ f ] );
		const namers = ( f ) => [ ...new Set( [ b, after ].flatMap( ( s ) => namedIn( s, f ) ) ) ];
		for ( const [ f, stages ] of Object.entries( mine.length ? stagesTouched( mine, stageCode( b ), stageCode( after ), namers ) : {} ) ) {
			touched[ f ] = [ ...new Set( [ ...( touched[ f ] ?? [] ), ...stages ] ) ];
		}
	}
	const records = [ ...new Set( pairs.flatMap( ( p ) => changedRecords( { repo, before: p.before.sha, after: o.after ? after.sha : null, clients: [ p.client ] } ).records ) ) ];
	const ids = { before: befores.map( ( b ) => b.id ).join( '+' ), after: after.id };
	const { needs, stages, idle } = needsOf( { changed, touched, records, settled: { pages: answer, reread: o.reread, database: Boolean( o[ 'db-after' ] ) }, ...ids, surfaces: touchedOf( judged.surfaces ).map( ( x ) => `${ x.client }/${ x.surface }` ) } );
	const left = clients.flatMap( ( c ) => surfaces[ c ].keys.filter( ( k ) => ! items[ c ].includes( k ) ).map( ( k ) => `${ c }/${ k }` ) );
	left.length && needs.push( { kind: 'records', what: 'the surfaces --only leaves out', files: left, check: 'this check again without --only' } );
	judged.unread.length && needs.push( { kind: 'reread', what: 'surfaces Filled without a part reading of the draft (refused twice), so the values that rest on it are missing', files: judged.unread, check: 'this check again with --only on these surfaces, on a quieter machine' } );
	const apart = same ? [] : [ ...new Set( befores.flatMap( ( b ) => Object.keys( after.code.kinds ).filter( ( k ) => b.code.kinds[ k ] !== after.code.kinds[ k ] ) ) ) ];
	apart.length && unseen.push( { what: `whether a value that rests on a draft reading (${ apart.join( ', ' ) }) changed by the change or by the moment it was read`, why: `the change alters the code that takes these readings, so each side took its own, and a busy machine plays an entrance late or reads a layout before it settles. To tell, empty ${ path.join( store, 'steady-reads', after.code.reads ) } and run the surface again with --only and --fresh` } );
	reread.length && needs.push( { kind: 'reread', what: 'surfaces whose draft reading could not be taken again, so both sides used the frozen one', files: [ ...new Set( reread.map( ( k ) => k.key ) ) ], check: 'read them by a run of site-run.mjs on a copy site' } );
	// The records are one moment's: what later commits changed of them is on neither side.
	const frozenAt = pairs.map( ( p ) => ( { ...p, at: frozen[ p.client ] } ) ).map( ( { client, before, at } ) => ( { client, at, files: changedRecords( { repo, before: at.commit, after: before.sha, clients: [ client ] } ).records } ) );
	frozenAt.filter( ( f ) => f.files.length ).forEach( ( f ) => unseen.push( { what: `${ f.files.length } record file(s) of ${ f.client } that the commits between its frozen clone (${ f.at.commit.slice( 0, 9 ) }) and the before side changed: ${ f.files.slice( 0, 6 ).join( ', ' ) }${ f.files.length > 6 ? ', ...' : '' }`, why: 'both sides Fill the frozen ones; --freeze from a checkout that holds the newer ones' } ) );
	idle.length && unseen.push( { what: `changed file(s) in which no stage runs anything that changed: ${ idle.join( ', ' ) }`, why: 'only comments, spacing or a declaration nothing calls changed, or no stage reaches the file by import or by name' } );
	const unread = clients.flatMap( ( c ) => surfaces[ c ].unread );
	unread.length && unseen.push( { what: `${ unread.length } surface(s) with nothing to Fill: ${ unread.map( ( u ) => u.key ).join( ', ' ) }`, why: [ ...new Set( unread.map( ( u ) => u.why ) ) ].join( '; ' ) } );

	// ---- the answer
	const verdict = verdictOf( judged, needs );
	const side = ( ref, list ) => ( { ref, sha: list.map( ( s ) => s.sha ).join( '+' ), id: list.map( ( s ) => s.id ).join( '+' ) } );
	const result = { ...resultOf( { verdict, before: side( refBefore, befores ), after: { ...side( o.after ?? 'the working folder', [ after ] ), working: after.overlay }, judged, stages, needs } ), ...( cumulative ? { clones: Object.fromEntries( pairs.map( ( p ) => [ p.client, p.before.sha ] ) ) } : {} ) };
	const filled = Object.values( judged.surfaces ).filter( ( s ) => s.values ).length;
	const words = [
		`${ refBefore } -> ${ result.after.ref }${ after.overlay.length ? ` (${ after.overlay.length } uncommitted file(s))` : '' }: ${ changed.length } code file(s) differ`,
		`Records Filled: ${ frozenAt.map( ( { client, at } ) => `${ client } as its clone at ${ at.commit.slice( 0, 9 ) } left them, frozen ${ at.on.slice( 0, 10 ) }` ).join( '; ' ) }`,
		...( same ? [ 'NOTHING CHANGED in what Fill writes: no code or data that a propose or a Fill can run differs, so no Fill was run' ] : [] ),
		formatResult( { ...judged, needs, unseen, filled }, { lines: o.lines ?? 12 } ).trimEnd(),
		...entryLines( agreed.entries ),
		...( judged.untold ? [ '', `${ judged.untold } intended value(s) have no draft reading to say whether they went nearer: read them in changes.txt` ] : [] ),
		...( answer && ! needs.some( ( n ) => 'pages' === n.kind ) ? [ '', `The pages step compared ${ answer.surfaces.length } page(s) after this change: ${ answer.surfaces.map( ( s ) => `${ s.client }/${ s.surface } ${ s.differences } difference(s)` ).join( ', ' ) }` ] : [] ),
		'', `${ verdict.toUpperCase() }${ 'not judged' === verdict ? ', which is never a pass: do not clone on it. Every value compared is explained, and the checks named above are still to run' : '' }. ${ filling }Whole check ${ Math.round( ( Date.now() - t0 ) / 1000 ) }s.`,
		`Every change: ${ path.join( out, 'changes.txt' ) }`, '',
	].join( '\n' );
	writeResult( out, { result, judged: { ...judged, entries: agreed.entries }, text: words } );
	process.stdout.write( `\n${ words }` );
	return VERDICTS[ verdict ];
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	const o = parseArgs( process.argv.slice( 2 ) );
	if ( o.error ) {
		process.stderr.write( `${ o.error }\n` );
		process.exit( 2 );
	}
	assertTempOffC( 'value-check' );
	try {
		process.exitCode = await run( o );
	} catch ( e ) {
		console.error( e.stack || e );
		process.exit( 3 );
	}
}
