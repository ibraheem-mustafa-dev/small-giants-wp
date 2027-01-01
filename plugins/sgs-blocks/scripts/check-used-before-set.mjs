#!/usr/bin/env node
// A `const`, `let` or class read in the same function above the line that sets it throws the moment that line runs, and an editor
// component that throws takes its whole block out of the editor. ESLint's `no-use-before-define` finds each one; this gate runs that
// one rule over every source file, so a finding is always a crash and never a matter of style.
//   node scripts/check-used-before-set.mjs --check       exit 1 and one line per finding
//   node scripts/check-used-before-set.mjs --self-test   proves the rule sees the crash and leaves the safe forms alone
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const require = createRequire( path.join( PLUGIN, 'package.json' ) );
const { ESLint } = require( 'eslint' );

// `functions: false`: a function declaration is set before its scope runs. `variables: false`: a name read inside an inner function is
// read when that function is called, so only a read in the same scope counts. A callback that runs at once (`list.map( () => a )`) is
// not told apart from one that runs later, so an early read inside one is not found.
const linter = new ESLint( {
	cwd: PLUGIN,
	useEslintrc: false,
	allowInlineConfig: false,
	overrideConfig: {
		root: true,
		parser: require.resolve( '@babel/eslint-parser' ),
		parserOptions: { requireConfigFile: false, ecmaVersion: 2022, sourceType: 'module', babelOptions: { babelrc: false, configFile: false, presets: [ require.resolve( '@babel/preset-react' ) ] } },
		rules: { 'no-use-before-define': [ 'error', { functions: false, classes: true, variables: false } ] },
	},
} );

if ( process.argv.includes( '--self-test' ) ) {
	const count = async ( code ) => ( await linter.lintText( code, { filePath: path.join( PLUGIN, 'src', 'self-test.js' ) } ) )[ 0 ].messages.length;
	const cases = [
		[ 'function f( on ) {\n\tif ( on ) {\n\t\tg( a );\n\t}\n\tconst a = 1;\n}', 1, 'a const read above the line that sets it' ],
		[ 'function f() {\n\tconst a = 1;\n\tg( a );\n}', 0, 'a const read below it' ],
		[ 'const f = () => a;\nconst a = 1;\nf();', 0, 'a const read inside a function called later' ],
		[ 'f();\nfunction f() {}', 0, 'a function called above its declaration' ],
	];
	let failed = 0;
	for ( const [ code, want, name ] of cases ) {
		const got = await count( code );
		failed += got === want ? 0 : 1;
		console.log( `${ got === want ? 'ok' : 'FAIL' } ${ name }: ${ got } finding(s), ${ want } expected` );
	}
	process.exit( failed ? 1 : 0 );
}

const results = await linter.lintFiles( [ 'src/**/*.js', 'assets/**/*.js' ] );
const findings = results.flatMap( ( r ) => r.messages.map( ( m ) => `${ path.relative( PLUGIN, r.filePath ).split( path.sep ).join( '/' ) }:${ m.line } ${ m.message }` ) );
findings.forEach( ( f ) => console.error( f ) );
console.log( `used before set: ${ findings.length } in ${ results.length } files` );
process.exit( findings.length ? 1 : 0 );
