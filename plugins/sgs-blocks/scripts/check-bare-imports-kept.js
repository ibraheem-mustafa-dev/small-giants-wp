/**
 * check-bare-imports-kept.js: every script under src/ that another one loads only for what it does on load
 * (`import './x';`) is named in package.json `sideEffects`.
 *
 * webpack treats a module outside that list as doing nothing by itself and leaves a bare import of it out of the
 * bundle, with no warning: sgs/account's address editor and inline form errors were both missing from its built
 * view.js while the block's own tabs, in the same file, worked (2026-12-20). check-block-asset-targets.js sees only the
 * case where the whole file comes out empty.
 *
 *   node scripts/check-bare-imports-kept.js --check       exit 1 on a script the list leaves out
 *   node scripts/check-bare-imports-kept.js --self-test   prove the check fails on a planted one
 */
const fs = require( 'fs' );
const path = require( 'path' );

const PLUGIN = path.resolve( __dirname, '..' );
const BARE = /^[ \t]*import\s+(?:\/\*.*?\*\/\s*)?['"](\.[^'"]+)['"]/gm;
const SCRIPT = /\.(?:js|mjs|jsx|ts|tsx)$/;

/**
 * webpack's reading of one `sideEffects` pattern: without a slash it names a file anywhere, with one a path from the package root.
 * @param pattern
 * @param rel
 */
function covers( pattern, rel ) {
	const bare = pattern.replace( /^\.\//, '' );
	const source = bare
		.split( /(\*\*\/|\*\*|\*)/ )
		.map(
			( part ) =>
				( { '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*' } )[ part ] ??
				part.replace( /[.+?^${}()|[\]\\]/g, '\\$&' )
		)
		.join( '' );
	return new RegExp(
		`^${ bare.includes( '/' ) ? '' : '(?:.*/)?' }${ source }$`
	).test( rel );
}

/**
 * The file an import names: as written, with a script ending, or a folder's index.
 * @param from
 * @param spec
 */
function resolve( from, spec ) {
	const base = path.resolve( path.dirname( from ), spec );
	return (
		[
			base,
			...[ '.js', '.mjs', '.jsx', '.ts', '.tsx' ].map(
				( e ) => base + e
			),
			path.join( base, 'index.js' ),
		].find( ( f ) => fs.existsSync( f ) && fs.statSync( f ).isFile() ) ??
		null
	);
}

/**
 * Every bare import of a script that the list leaves out: [ { script, by } ].
 * @param root
 */
function findings( root ) {
	const list = JSON.parse(
		fs.readFileSync( path.join( root, 'package.json' ), 'utf8' )
	).sideEffects;
	if ( ! Array.isArray( list ) ) {
		return [];
	}
	const out = [];
	const slash = ( f ) =>
		path.relative( root, f ).split( path.sep ).join( '/' );
	for ( const name of fs.readdirSync( path.join( root, 'src' ), {
		recursive: true,
	} ) ) {
		const file = path.join( root, 'src', String( name ) );
		if ( ! SCRIPT.test( file ) || ! fs.statSync( file ).isFile() ) {
			continue;
		}
		for ( const [ , spec ] of fs
			.readFileSync( file, 'utf8' )
			.matchAll( BARE ) ) {
			const script = resolve( file, spec );
			if (
				script &&
				SCRIPT.test( script ) &&
				! list.some( ( pattern ) => covers( pattern, slash( script ) ) )
			) {
				out.push( { script: slash( script ), by: slash( file ) } );
			}
		}
	}
	return out;
}

function selfTest() {
	const root = fs.mkdtempSync(
		path.join( require( 'os' ).tmpdir(), 'bare-imports-' )
	);
	try {
		const put = ( f, text ) => {
			fs.mkdirSync( path.dirname( path.join( root, f ) ), {
				recursive: true,
			} );
			fs.writeFileSync( path.join( root, f ), text );
		};
		put(
			'package.json',
			JSON.stringify( {
				sideEffects: [
					'*.css',
					'./src/shared/store/**',
					'./src/a/kept.js',
				],
			} )
		);
		put(
			'src/a/view.js',
			"import './style.css';\nimport './kept';\nimport './lost';\nimport { x } from './named';\nimport '../shared/store';\nimport '@wordpress/data';\n"
		);
		[
			'src/a/kept.js',
			'src/a/lost.js',
			'src/a/named.js',
			'src/shared/store/index.js',
			'src/a/style.css',
		].forEach( ( f ) => put( f, '' ) );
		const got = JSON.stringify( findings( root ) );
		const want = JSON.stringify( [
			{ script: 'src/a/lost.js', by: 'src/a/view.js' },
		] );
		console.log(
			got === want ? 'self-test OK' : `self-test FAILED: ${ got }`
		);
		return got === want ? 0 : 1;
	} finally {
		fs.rmSync( root, { recursive: true, force: true } );
	}
}

if ( process.argv.includes( '--self-test' ) ) {
	process.exit( selfTest() );
}
const found = findings( PLUGIN );
found.forEach( ( { script, by } ) =>
	console.log(
		`${ script } is loaded only for what it does (by ${ by }) and package.json sideEffects does not name it: webpack leaves it out of the built file. Add "./${ script }".`
	)
);
console.log(
	found.length
		? `FAIL: ${ found.length } script(s) the build would drop`
		: 'OK: every script loaded only for what it does is kept by the build'
);
process.exit( found.length ? 1 : 0 );
