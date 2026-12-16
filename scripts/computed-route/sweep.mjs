// Sweep command: reads every surface's latest Solve report (`<buildDir>/qa/solve/<surface>/<timestamp>/solve-report.json`)
// and writes `<buildDir>/qa/sweep/<date>/sweep.json`, one row per distinct open issue across the site. Prints one line.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { reportStatus, readWalkerCaveats, aggregate } from './lib/sweep.mjs';
import { latestGapRows, withGapRows } from './lib/part-look-gaps.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );

// sweepStart (epoch ms) is when the SOLVE batch this sweep reports on began, not when the aggregation runs.
// Solve always writes before the sweep reads, so passing the aggregation's own clock would mark every surface
// stale. Omitted, the predates-sweep check is skipped and only incomplete-run is reported, which needs no clock.
// The shop look's gap rows (a look no setting holds, a part with no locator or no draft element, a part the live check did not compare;
// `<buildDir>/qa/part-look-gaps/<part-look surface>/<stamp>/gaps.json`, lib/part-look-gaps.mjs) join the report of the surface part-look
// wrote into as unmapped rows, so a commerce surface is counted like a page. A surface with no Solve report stays unmeasured.
export function sweep( surfacesFile, date, out = null, sweepStart = null ) {
	const buildDir = path.dirname( path.resolve( surfacesFile ) );
	const manifest = JSON.parse( fs.readFileSync( surfacesFile, 'utf8' ) );
	const names = Object.keys( manifest );
	const entries = [];
	const unmeasured = [];
	const gaps = latestGapRows( buildDir );
	for ( const surface of names ) {
		const { file, stale } = reportStatus( path.join( buildDir, 'qa', 'solve' ), surface, sweepStart );
		if ( ! file ) {
			unmeasured.push( surface );
			continue;
		}
		const mine = gaps.filter( ( g ) => g.owner === surface );
		// A gap file older than the Solve batch predates the surface's rebuild: the surface reports an older run, like a stale Solve report.
		const old = null !== sweepStart && mine.find( ( g ) => g.mtimeMs < sweepStart );
		entries.push( { surface, config: manifest[ surface ].walker, reportPath: path.relative( REPO, file ).split( path.sep ).join( '/' ), report: withGapRows( JSON.parse( fs.readFileSync( file, 'utf8' ) ), mine.flatMap( ( g ) => g.rows ) ), stale: stale || ( old ? { reason: 'part-look-predates-sweep', report: path.relative( REPO, old.file ).split( path.sep ).join( '/' ), newestRun: null } : null ), caveats: readWalkerCaveats( file ) } );
	}
	const result = aggregate( entries, unmeasured, date );
	// How many of each surface's issues the shop look added (its rows are named by the part-look surface and part).
	for ( const surface of Object.keys( result.surfaces ) ) {
		const n = result.rows.filter( ( r ) => r.surface === surface && String( r.pair ).startsWith( 'part-look:' ) ).length;
		n && ( result.surfaces[ surface ].partLook = n );
	}
	const file = path.resolve( out || path.join( buildDir, 'qa', 'sweep', date, 'sweep.json' ) );
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, JSON.stringify( result, null, 1 ) );
	return { result, file };
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	const argv = process.argv.slice( 2 );
	const flag = ( n ) => {
		const i = argv.indexOf( n );
		return -1 === i ? null : argv[ i + 1 ];
	};
	const surfacesFile = flag( '--surfaces' );
	if ( ! surfacesFile ) {
		console.error( 'usage: node sweep.mjs --surfaces <path/to/surfaces.json> [--date YYYY-MM-DD] [--out <file>] [--since <ISO datetime the solve batch began>]' );
		process.exit( 2 );
	}
	const date = flag( '--date' ) || new Date().toISOString().slice( 0, 10 );
	let out;
	try {
		const since = flag( '--since' );
		const sweepStart = since ? Date.parse( since ) : null;
		if ( since && ! Number.isFinite( sweepStart ) ) {
			console.error( `[FAIL] sweep: --since "${ since }" is not a date` );
			process.exit( 2 );
		}
		out = sweep( surfacesFile, date, flag( '--out' ), sweepStart );
	} catch ( e ) {
		console.error( `[FAIL] sweep: ${ e.message }` );
		process.exit( 1 );
	}
	const { result, file } = out;
	const c = result.byClass;
	console.log( `sweep ${ date }: ${ result.total } open issues (hardcode ${ c.hardcode }, missing ${ c.missing }, unresolved ${ c.unresolved }, derived ${ c.derived }, unmapped-state ${ c[ 'unmapped-state' ] }, content ${ c.content }) across ${ Object.keys( result.surfaces ).length } surfaces; unmeasured: ${ result.unmeasured.join( ', ' ) || 'none' }; ${ file }` );
	// A stale surface served an older run's numbers as current, and a caveated one was measured by a walker that
	// reported its own read untrustworthy. Neither changes a count, so neither is visible unless it is printed.
	// aggregate returns both of these keyed BY SURFACE, not as arrays. Reading them as arrays makes `.length`
	// undefined and prints "no stale reports" over a sweep where 13 of 17 surfaces were stale - a false negative
	// in the very output written to end false negatives.
	const stale = Object.entries( result.stale || {} );
	const caveated = Object.entries( result.caveated || {} );
	if ( stale.length ) {
		console.log( `  STALE (${ stale.length } of ${ Object.keys( result.surfaces ).length }): ${ stale.map( ( [ surface, s ] ) => `${ surface } (${ s.reason })` ).join( ', ' ) }` );
		console.log( '  ^ these surfaces report numbers from an OLDER run. The totals above are not a current measurement.' );
	}
	if ( caveated.length ) {
		console.log( `  MEASUREMENT CAVEATS (${ caveated.length }): ${ caveated.map( ( [ surface, list ] ) => `${ surface } (${ ( list || [] ).map( ( x ) => x.kind || x ).join( '; ' ) })` ).join( ', ' ) }` );
	}
	if ( ! stale.length && ! caveated.length ) {
		console.log( '  no stale reports and no measurement caveats' );
	}
}
