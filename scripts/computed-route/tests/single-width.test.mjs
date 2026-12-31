// A new decision taken at one width alone is refused: each file's count of single-width reads may only fall.
// Use lib/per-width.mjs (shownWidth, widestRead) instead. After removing a read, lower its number here.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const LIB = path.join( HERE, '..', 'lib' );
const SINGLE = /(\[\s*['"]?(1440|WIDEST|WIDTH|AT)['"]?\s*\]|\b(at|typeAt|stated|pillAt|drawsLabel)\(\s*1440\s*\))/g;

// An object built under a width key (`{ [ WIDEST ]: v }`) reads nothing.
const BUILT = /(^\s*|[{,]\s*)\[\s*['"]?(1440|WIDEST|WIDTH|AT)['"]?\s*\]\s*:/g;

export const singleWidthReads = ( source ) => source.split( '\n' ).filter( ( l ) => ! /^\s*(\/\/|\*|\/\*)/.test( l ) )
	.reduce( ( n, l ) => n + ( l.replace( BUILT, '$1' ).match( SINGLE ) || [] ).length, 0 );

const counts = () => Object.fromEntries( fs.readdirSync( LIB ).filter( ( f ) => f.endsWith( '.mjs' ) && 'per-width.mjs' !== f ).sort()
	.map( ( f ) => [ f, singleWidthReads( fs.readFileSync( path.join( LIB, f ), 'utf8' ) ) ] ).filter( ( [ , n ] ) => n ) );

const BASELINE = path.join( HERE, 'single-width.baseline.json' );
const REASONS = path.join( HERE, 'single-width.reasons.json' );

test( 'no file takes a new decision at one width alone', () => {
	const baseline = JSON.parse( fs.readFileSync( BASELINE, 'utf8' ) );
	const risen = Object.entries( counts() ).filter( ( [ f, n ] ) => n > ( baseline[ f ] ?? 0 ) ).map( ( [ f, n ] ) => `${ f }: ${ baseline[ f ] ?? 0 } -> ${ n }` );
	assert.deepStrictEqual( risen, [], `read the element where it is shown (lib/per-width.mjs): ${ risen.join( '; ' ) }` );
} );

test( 'every file that still reads one width says why', () => {
	const reasons = JSON.parse( fs.readFileSync( REASONS, 'utf8' ) );
	assert.deepStrictEqual( Object.keys( reasons ).sort(), Object.keys( JSON.parse( fs.readFileSync( BASELINE, 'utf8' ) ) ).sort() );
} );

test( 'the count sees a single-width read and leaves a per-width one alone', () => {
	assert.strictEqual( singleWidthReads( "const a = e.box?.[ 1440 ];\nconst b = x[ WIDEST ];\n// c[ 1440 ]" ), 2 );
	assert.strictEqual( singleWidthReads( 'return { [ WIDEST ]: v };\nconst d = { a, [ 1440 ]: run( tags ) };\n\t[ WIDTH ]: facts,' ), 0 );
	assert.strictEqual( singleWidthReads( 'const x = ok ? e.box[ 1440 ] : null;\nconst y = { [ name ]: e.box[ 1440 ] };' ), 2 );
	assert.strictEqual( singleWidthReads( 'const w = shownWidth( e ); const v = e.box?.[ w ];\nfor ( const w of [ 1440, 768, 375 ] ) {}' ), 0 );
} );
