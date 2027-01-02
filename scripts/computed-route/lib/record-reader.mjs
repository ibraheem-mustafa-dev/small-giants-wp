// The code that reads a draft into facts.json or intake.json, as one hash: the record's `sources.reader`, written by intake and
// compared at the start of a clone run (lib/run-versions.mjs). It covers the declarations reached from the reading functions
// (lib/fill-read-reach.mjs::readerCode), the versions of the packages they import and the route's data files their modules
// name, so an edit to code no reading function uses leaves a record current. A data file most of which only the proposer uses
// counts by the entries the reading uses (`parts`; tests/record-reader-parts.test.mjs refuses a use not listed). Not followed: the skeleton proposer (a run
// proposes the rows again) and the page map proposal (compared by content, lib/page-map-fresh.mjs).
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { readerCode } from './fill-read-reach.mjs';

const ROUTE = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
const SELF = [ 'lib/record-reader.mjs', [ 'recordReader' ] ];

export const RECORD_READERS = Object.freeze( {
	'facts.json': { roots: [ [ 'lib/intake-facts-worker.mjs', [ 'main' ] ] ], stops: [ SELF ] },
	'intake.json': {
		roots: [
			[ 'lib/intake-routing.mjs', [ 'readRouting' ] ],
			[ 'lib/intake-breakpoints.mjs', [ 'readBreakpoints' ] ],
			[ 'lib/intake-census.mjs', [ 'runCensus' ] ],
			[ 'lib/intake-inventory.mjs', [ 'inventoryStage' ] ],
			[ 'lib/intake-skeletons.mjs', [ 'surfaceRoots', 'proposeSkeletons' ] ],
			[ 'lib/intake-flags.mjs', [ 'proposeFlags' ] ],
			[ 'lib/intake-run-defects.mjs', [ 'runDefectsStage' ] ],
		],
		stops: [
			SELF,
			[ 'lib/skeleton-propose.mjs', [ 'proposeSkeleton' ] ],
			[ 'lib/skeleton-record.mjs', [ 'recordForIntakeRun' ] ],
			[ 'lib/skeleton-context.mjs', [ 'assertSkeletonPaints', 'calKeysFor' ] ],
			[ 'lib/intake-pagemap.mjs', [ 'proposePageMap' ] ],
		],
		parts: { 'skeleton-decisions.json': [ 'structural.handoffOpenItems', 'rules.revealReach', 'briefOnlyLines' ] },
	},
} );

const NAMED_JSON = /['"`/]([\w-]+\.json)['"`]/g;
const known = new Map();

// The entries of a data file at the dotted `paths`, as [ path, value ] pairs. A renamed entry would drop out of the hash without a word.
function entriesOf( file, paths ) {
	const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	return paths.map( ( p ) => {
		const value = p.split( '.' ).reduce( ( at, k ) => at?.[ k ], data );
		if ( undefined === value ) {
			throw new Error( `lib/record-reader.mjs names ${ path.basename( file ) } ${ p }, which is not there` );
		}
		return [ p, value ];
	} );
}

// The hash of the code behind record `name` in the route folder `route`. Worked out once per process.
export function recordReader( name, { route = ROUTE, readers = RECORD_READERS } = {} ) {
	const at = `${ route } ${ name }`;
	if ( readers === RECORD_READERS && known.has( at ) ) {
		return known.get( at );
	}
	const { roots, stops, parts = {} } = readers[ name ];
	const code = readerCode( roots, { route, stops } );
	const repo = path.resolve( route, '..', '..' );
	// A renamed reading function would drop out of the hash without a word.
	for ( const [ file, names ] of roots ) {
		const reached = code.modules[ path.relative( repo, path.join( route, file ) ).split( path.sep ).join( '/' ) ] ?? [];
		const gone = names.filter( ( n ) => ! reached.includes( n ) );
		if ( gone.length ) {
			throw new Error( `lib/record-reader.mjs names ${ file }::${ gone.join( ', ' ) }, which is not there` );
		}
	}
	const data = new Set();
	for ( const file of Object.keys( code.modules ) ) {
		for ( const m of fs.readFileSync( path.join( repo, file ), 'utf8' ).matchAll( NAMED_JSON ) ) {
			fs.existsSync( path.join( route, 'data', m[ 1 ] ) ) && data.add( m[ 1 ] );
		}
	}
	const texts = [ ...data ].sort().map( ( f ) => {
		const file = path.join( route, 'data', f );
		return [ f, parts[ f ] ? entriesOf( file, parts[ f ] ) : fs.readFileSync( file, 'utf8' ).replace( /\r\n/g, '\n' ) ];
	} );
	const hash = crypto.createHash( 'sha256' ).update( JSON.stringify( [ code.hash, texts ] ) ).digest( 'hex' );
	readers === RECORD_READERS && known.set( at, hash );
	return hash;
}

// The reader hash an intake.json takes from a run: this run's, unless the run kept surfaces it did not read again from a
// record another reader wrote (`saved`), which leaves that record's.
export const readerAfterRun = ( { reader, kept, saved } ) => ( 0 === kept || saved === reader ? reader : saved );
