// The reader hash counts data/skeleton-decisions.json by the entries a draft reading uses (lib/record-reader.mjs `parts`, Spec 48
// FR-48-132): a rule only the proposer uses leaves a saved reading current, one the reading uses does not, and a use that is not
// listed fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { recordReader, RECORD_READERS } from '../lib/record-reader.mjs';
import { readerCode } from '../lib/fill-read-reach.mjs';

const ROUTE = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
const REPO = path.resolve( ROUTE, '..', '..' );
const DECISIONS = 'skeleton-decisions.json';

test( 'an entry the reading does not use leaves the hash, a used one changes it', ( t ) => {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'reader-parts-' ) );
	t.after( () => fs.rmSync( root, { recursive: true, force: true } ) );
	const route = path.join( root, 'scripts', 'computed-route' );
	const write = ( rel, text ) => {
		fs.mkdirSync( path.dirname( path.join( route, rel ) ), { recursive: true } );
		fs.writeFileSync( path.join( route, rel ), text );
	};
	write( 'lib/reader.mjs', "export function read() { return 'data/rules.json'; }\n" );
	const readers = { x: { roots: [ [ 'lib/reader.mjs', [ 'read' ] ] ], stops: [], parts: { 'rules.json': [ 'rules.used' ] } } };
	const hash = ( rules, r = readers ) => {
		write( 'data/rules.json', JSON.stringify( { rules } ) );
		return recordReader( 'x', { route, readers: r } );
	};
	const first = hash( { used: { kinds: [ 'a' ] }, beside: 1 } );
	assert.equal( hash( { beside: 2, more: 3, used: { kinds: [ 'a' ] } } ), first );
	assert.notEqual( hash( { used: { kinds: [ 'b' ] }, beside: 1 } ), first );
	assert.throws( () => hash( { renamed: 1 } ), /rules\.json rules\.used, which is not there/ );
	const whole = { x: { ...readers.x, parts: undefined } };
	assert.notEqual( hash( { used: 1, beside: 1 }, whole ), hash( { used: 1, beside: 2 }, whole ), 'a file with no parts counts whole' );
} );

test( 'every use of the decisions file in the code that reads a draft is listed', () => {
	const { roots, stops, parts } = RECORD_READERS[ 'intake.json' ];
	assert.deepEqual( Object.keys( parts ), [ DECISIONS ] );
	const { modules } = readerCode( roots, { route: ROUTE, stops } );
	const parse = createRequire( import.meta.url )( '@babel/parser' ).parse;
	const used = new Set();
	const other = [];
	for ( const [ file, names ] of Object.entries( modules ) ) {
		const text = fs.readFileSync( path.join( REPO, file ), 'utf8' );
		for ( const d of parse( text, { sourceType: 'module', plugins: [ 'importAttributes' ] } ).program.body ) {
			const node = d.declaration || d;
			const ids = node.id ? [ node.id.name ] : ( node.declarations || [] ).map( ( v ) => v.id.name );
			if ( ! ids.some( ( n ) => names.includes( n ) ) ) {
				continue;
			}
			const at = `${ path.basename( file ) }::${ ids[ 0 ] }`;
			const source = text.slice( d.start, d.end ).replace( /\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '$1' );
			// The check of the file itself: it refuses a run, and its answer is in no record.
			if ( 'skeleton-facts.mjs::decisionsProblems' === at ) {
				continue;
			}
			for ( const m of source.matchAll( /\bdecisions\b((?:\??\.\w+)*)|skeleton-decisions\.json[^\n]*?\)\s*((?:\??\.\w+)+)/g ) ) {
				const keys = ( m[ 1 ] || m[ 2 ] || '' ).replace( /\?/g, '' ).replace( /^\./, '' );
				if ( [ '', 'json' ].includes( keys ) || /^\s*=/.test( source.slice( m.index + m[ 0 ].length ) ) ) {
					other.push( at );
				} else {
					used.add( keys );
				}
			}
			other.push( ...[ ...source.matchAll( /\bdecisions\s*\[|\{[^{}]*\bdecisions\b[^{}]*\}\s*=/g ) ].map( () => `${ at } (not a plain path)` ) );
		}
	}
	assert.deepEqual( [ ...used ].sort(), [ ...parts[ DECISIONS ] ].sort() );
	// loadFacts reads the file and hands it on for the proposer, factsFor names the client's own decisions.json, DECISIONS_FILE the path.
	assert.deepEqual( [ ...new Set( other ) ].sort(), [ 'intake-skeletons.mjs::factsFor', 'skeleton-facts.mjs::DECISIONS_FILE', 'skeleton-facts.mjs::loadFacts' ] );
} );
