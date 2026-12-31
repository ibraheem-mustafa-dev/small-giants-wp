// Which stages of a clone run crashed, were refused or never ran: read from the run's own records, apart from any difference on the page.
// A stage counts as done only by a record of the runs asked about, and a walk's report only when that walk wrote it: a report left on
// disk by an earlier run, or one whose date nothing proves, answers for nothing.
import fs from 'fs';
import path from 'path';

const PAGE_STAGES = [ 'inventory', 'propose', 'fill', 'build', 'solve', 'apply', 'walk' ];
// What a full clone always runs: a run of these over at least half the surfaces is where a finished clone started from.
const WHOLE = [ 'fill', 'build', 'apply', 'walk' ];
const LEFTOVERS = 'complete';
const SAID_NO = /\brefus|\bheld\b|not at rest|must be set|skeleton lint|is stale|carries style value|needs a person/i;
const NOT_REFUSED = new Set( [ 'browser-timeout', 'missing-input', 'live-element-absent', 'other' ] );
const readJson = ( f ) => {
	try {
		return JSON.parse( fs.readFileSync( f, 'utf8' ) );
	} catch ( e ) {
		return null;
	}
};

// The runs a finished clone stands on, oldest first: the run named, or the newest whole run of the site and every run after it. `going`:
// the run named has not ended yet, this check being one of its stages.
export function runsOf( buildDir, { run = null, site = null, going = false } = {} ) {
	const root = path.join( buildDir, 'qa', 'site-run' );
	const all = ( fs.existsSync( root ) ? fs.readdirSync( root ) : [] ).filter( ( n ) => /^\d{4}-\d\d-\d\dT/.test( n ) ).sort()
		.map( ( stamp ) => ( { stamp, run: readJson( path.join( root, stamp, 'run.json' ) ), status: readJson( path.join( root, stamp, 'status.json' ) ) } ) ).filter( ( r ) => r.run );
	if ( run ) {
		return all.filter( ( r ) => r.stamp === run ).map( ( r ) => ( { ...r, going } ) );
	}
	const here = all.filter( ( r ) => ! site || r.run.site === site );
	const wide = ( r ) => ( Array.isArray( r.run.surfaces ) ? r.run.surfaces.length : Number( r.run.surfaces ) || 0 );
	const most = Math.max( 0, ...here.map( wide ) );
	const from = here.findLastIndex( ( r ) => WHOLE.every( ( s ) => ( r.run.stages ?? [] ).includes( s ) ) && wide( r ) * 2 >= most );
	return here.slice( Math.max( 0, from ) );
}

const kindOf = ( rec ) => ( ( rec.failureClass && ! NOT_REFUSED.has( rec.failureClass ) ) || SAID_NO.test( rec.detail ?? '' ) ? 'refused' : 'crashed' );
const short = ( v ) => String( v ?? 'no reason was recorded' ).replace( /\s+/g, ' ' ).slice( 0, 400 );

// The state of every stage of every surface those runs took on. `walkReport( surface )`: that surface's walk report, or null.
// Returns { runs, rows: [ { run, surface, stage, kind, why } ], leftovers, walks: { surface: report }, done }.
export function runHealth( runs, walkReport ) {
	const last = new Map();
	const rows = [];
	const asked = new Map();
	for ( const { stamp, run, status, going } of runs ) {
		! run.endedAt && ! going && rows.push( { run: stamp, surface: 'the whole run', stage: 'run', kind: 'crashed', why: 'the run has no end time: it stopped before its last stage, so what follows its last record never ran' } );
		! status && rows.push( { run: stamp, surface: 'the whole run', stage: 'run', kind: 'crashed', why: 'the run wrote no status file' } );
		const keys = new Set( [ ...( Array.isArray( run.surfaces ) ? run.surfaces : [] ), ...Object.keys( status ?? {} ) ] );
		for ( const key of keys ) {
			const recs = status?.[ key ] ?? {};
			for ( const stage of new Set( [ ...Object.keys( recs ), ...( 'run' === key ? [] : PAGE_STAGES.filter( ( s ) => ( run.stages ?? [] ).includes( s ) ) ) ] ) ) {
				const rec = recs[ stage ];
				if ( rec?.skipped && ! rec.notApplicable && /not in --stages/.test( rec.skipped ) ) {
					continue;
				}
				const k = `${ key }|${ stage }`;
				asked.set( k, true );
				last.set( k, { run: stamp, key, stage, rec: rec ?? null, before: recs } );
			}
		}
	}
	const leftovers = [];
	const absent = [];
	const walks = {};
	for ( const { run, key, stage, rec, before } of last.values() ) {
		const row = ( kind, why ) => rows.push( { run, surface: 'run' === key ? 'the whole run' : key, stage, kind, why: short( why ) } );
		if ( ! rec ) {
			const cause = PAGE_STAGES.slice( 0, PAGE_STAGES.indexOf( stage ) ).findLast( ( s ) => before[ s ] && ! before[ s ].ok );
			const later = PAGE_STAGES.slice( PAGE_STAGES.indexOf( stage ) + 1 ).some( ( s ) => before[ s ] );
			const why = cause ? `its ${ cause } stage failed first: ${ before[ cause ].detail }` : later ? 'no record of it, and the run went on to a later stage without it: a page the draft does not draw, built from the shared templates' : 'the run was asked for it and holds no record of it';
			absent.push( { run, key, stage, why: short( why ), kind: later && ! cause ? 'no such stage' : 'never ran' } );
			continue;
		}
		if ( LEFTOVERS === stage ) {
			! rec.ok && ( /^\d+ leftover/.test( rec.detail ?? '' ) ? leftovers.push( { run, surface: key, detail: short( rec.detail ) } ) : row( /not comparable/.test( rec.detail ?? '' ) ? 'refused' : 'crashed', rec.detail ) );
			continue;
		}
		if ( rec.skipped ) {
			rec.notApplicable || row( 'never ran', rec.skipped );
			continue;
		}
		if ( ! rec.ok ) {
			row( kindOf( rec ), rec.detail );
			const went = PAGE_STAGES.slice( PAGE_STAGES.indexOf( stage ) + 1 ).filter( ( s ) => before[ s ]?.ok && ! before[ s ].skipped );
			PAGE_STAGES.includes( stage ) && went.length && ( rows.at( -1 ).why += ` (the run went on all the same: ${ went.join( ', ' ) } ran after it, on the page as the failed stage left it)` );
		}
		if ( 'walk' === stage ) {
			const report = walkReport( key );
			const [ from, when ] = [ rec.startedAt, report?.when ].map( ( v ) => Date.parse( v ?? '' ) );
			if ( ! report ) {
				rec.ok && row( 'never ran', 'the stage was recorded as done and left no report' );
			} else if ( ! Number.isFinite( from ) || ! Number.isFinite( when ) ) {
				row( 'not known', `${ [ Number.isFinite( from ) ? '' : 'the run recorded no start time for this walk', Number.isFinite( when ) ? '' : 'the report on disk carries no date' ].filter( Boolean ).join( ' and ' ) }, so nothing shows that this walk wrote the report: none of its values were used` );
			} else if ( when < from ) {
				row( 'never ran', `the report on disk was written at ${ report.when }, before this walk started (${ rec.startedAt }): it is an older run's, and none of its values were used` );
			} else if ( ! report.runs?.length ) {
				row( 'not known', 'the walk\'s report holds no readings, so nothing was measured on this page' );
			} else {
				walks[ key ] = report;
				const no = report.runs.filter( ( r ) => r.refused );
				no.length && row( 'refused', `the walk measured nothing in ${ no.length } of its ${ report.runs.length } readings: ${ no.slice( 0, 6 ).map( ( r ) => `${ r.state } at ${ r.width }` ).join( ', ' ) } (${ JSON.stringify( no[ 0 ].refused ).slice( 0, 160 ) })` );
			}
		}
	}
	// One row for the stages missing for the same reason, naming their surfaces.
	const missed = new Map();
	for ( const a of absent ) {
		const stagesOf = absent.filter( ( x ) => x.key === a.key && x.why === a.why && x.run === a.run ).map( ( x ) => x.stage ).join( ', ' );
		const k = [ a.run, a.kind, stagesOf, a.why ].join( '|' );
		const m = missed.get( k ) ?? missed.set( k, { run: a.run, surfaces: [], stage: stagesOf, kind: a.kind, why: a.why } ).get( k );
		m.surfaces.includes( a.key ) || m.surfaces.push( a.key );
	}
	rows.push( ...[ ...missed.values() ].map( ( { surfaces, ...m } ) => ( { ...m, surface: surfaces.join( ', ' ) } ) ) );
	const done = ( stage ) => [ ...last.values() ].filter( ( l ) => l.stage === stage && l.rec?.ok && ! l.rec.skipped ).length;
	const filled = [ ...last.values() ].filter( ( l ) => 'fill' === l.stage ).map( ( l ) => l.key );
	const taken = [ ...new Set( [ ...last.values() ].filter( ( l ) => 'run' !== l.key ).map( ( l ) => l.key ) ) ];
	const unread = taken.filter( ( k ) => ! asked.has( `${ k }|${ LEFTOVERS }` ) );
	unread.length && rows.push( { run: runs.at( -1 )?.stamp, surface: unread.length === taken.length ? 'every surface' : unread.join( ', ' ), stage: 'completeness', kind: 'never ran', why: filled.length ? 'its Filled tree was not available to these runs, so what Fill left unwritten was not counted' : 'these runs did not run Fill, and completeness is only checked against a Fill of the same run' } );
	return { runs: runs.map( ( r ) => ( { stamp: r.stamp, stages: r.run.stages, surfaces: Array.isArray( r.run.surfaces ) ? r.run.surfaces.length : r.run.surfaces, startedAt: r.run.startedAt, endedAt: r.run.endedAt ?? null, commit: r.run.commit } ) ), rows, leftovers, walks, done: Object.fromEntries( PAGE_STAGES.map( ( s ) => [ s, done( s ) ] ) ) };
}
