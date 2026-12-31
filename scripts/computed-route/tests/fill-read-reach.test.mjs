// The code key of a saved browser read (lib/fill-read-reach.mjs::readerCode, Spec 48 FR-48-120) is the declarations the read runs, found from its
// call path, not every module the reader imports (269 of them, Fill's resolve logic among them, which would miss on every rebuild after a Fill or
// Solve change). Each test MUST FAIL when its rule breaks (tests/fill-read-reach.mutations.json).
// The edit tests run on a copy of the route's lib folders in a temporary folder, so no real file is touched.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import inspector from 'node:inspector';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readerCode, READ_ROOTS, declarationAt } from '../lib/fill-read-reach.mjs';
import { applyReadDir } from '../lib/apply-read-cache.mjs';
import { recordReader, RECORD_READERS } from '../lib/record-reader.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { sampleMotion } from '../lib/fill-entrance.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROUTE = path.resolve( HERE, '..' );
const REPO = path.resolve( ROUTE, '..', '..' );
const tmp = ( p ) => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), p ) );
const put = ( root, rel, text ) => {
	fs.mkdirSync( path.dirname( path.join( root, rel ) ), { recursive: true } );
	fs.writeFileSync( path.join( root, rel ), text );
};

// The route's lib folders (and the one plugin file the readers import) copied to a temporary repo; returns its route folder.
function copyRoute() {
	const repo = tmp( 'frr-repo-' );
	fs.cpSync( path.join( ROUTE, 'lib' ), path.join( repo, 'scripts', 'computed-route', 'lib' ), { recursive: true } );
	fs.cpSync( path.join( REPO, 'scripts', 'parity', 'lib' ), path.join( repo, 'scripts', 'parity', 'lib' ), { recursive: true } );
	fs.mkdirSync( path.join( repo, 'plugins', 'sgs-blocks', 'src', 'utils' ), { recursive: true } );
	fs.copyFileSync( path.join( REPO, 'plugins', 'sgs-blocks', 'src', 'utils', 'css-length.js' ), path.join( repo, 'plugins', 'sgs-blocks', 'src', 'utils', 'css-length.js' ) );
	return path.join( repo, 'scripts', 'computed-route' );
}
const hashOf = ( route, kind ) => readerCode( READ_ROOTS[ kind ], { route } ).hash;
const edit = ( route, rel, change ) => {
	const file = path.join( route, rel );
	fs.writeFileSync( file, change( fs.readFileSync( file, 'utf8' ) ) );
};
// A function's source with a comment inside its parameter list (a change to the declaration, none to what it does).
const touch = ( name ) => ( t ) => {
	const out = t.replace( new RegExp( `function ${ name }\\(` ), `function ${ name }( /* edited */` );
	assert.notEqual( out, t, `${ name } is a function of the module` );
	return out;
};
// Edits a module's text and says whether the hash of each kind of read changed.
function changes( rel, change ) {
	const route = copyRoute();
	const before = Object.fromEntries( Object.keys( READ_ROOTS ).map( ( k ) => [ k, hashOf( route, k ) ] ) );
	edit( route, rel, change );
	return Object.fromEntries( Object.keys( READ_ROOTS ).map( ( k ) => [ k, hashOf( route, k ) !== before[ k ] ] ) );
}

// The modules Fill's and Solve's resolve logic lives in: they consume a saved read and run in no browser.
const RESOLVE_ONLY = [ 'fill-resolve-state', 'fill-resolve', 'fill-prop', 'fill-held', 'fill-host-paint', 'fill-part-inherit', 'fill-resolve-element', 'resolve-nearest', 'resolve-side-effects', 'resolve-shorthand', 'resolve-declared', 'part-look-resolve', 'fill-report', 'fill-width-ladder' ];

test( 'MUST FAIL: no read\'s code includes a resolve-only module, and each includes the in-page and orchestration code it runs', () => {
	for ( const [ kind, roots ] of Object.entries( READ_ROOTS ) ) {
		const { modules } = readerCode( roots );
		const files = Object.keys( modules ).map( ( f ) => path.basename( f, '.mjs' ) );
		for ( const name of RESOLVE_ONLY ) {
			assert.ok( ! files.includes( name ), `${ kind }: ${ name } only consumes a saved read, so the key must not hash it` );
		}
	}
	const draft = Object.keys( readerCode( READ_ROOTS[ 'draft read' ] ).modules );
	for ( const must of [ 'lib/fill-read.mjs', 'lib/fill-read-collect.mjs', 'lib/fill-state-read.mjs', 'lib/fill-odd-row.mjs', 'lib/fill-values.mjs', 'lib/fill-open.mjs', 'lib/fill-declared.mjs' ] ) {
		assert.ok( draft.some( ( f ) => f.endsWith( must ) ), `the draft read runs ${ must }` );
	}
	assert.ok( draft.some( ( f ) => f.endsWith( 'scripts/parity/lib/collect.mjs' ) ), 'the in-page collector is part of the read' );
	assert.ok( Object.keys( readerCode( READ_ROOTS[ 'motion sample' ] ).modules ).some( ( f ) => f.endsWith( 'parity/lib/entrances.mjs' ) ), 'the motion sample runs the walker\'s sampler' );
} );

test( 'MUST FAIL: editing a resolve-only module keeps every saved read (a changed body, an added function, a comment)', () => {
	const none = Object.fromEntries( Object.keys( READ_ROOTS ).map( ( k ) => [ k, false ] ) );
	assert.deepEqual( changes( 'lib/fill-resolve-state.mjs', ( t ) => `${ t }\n// a comment\nexport const extra = 1;\n` ), none );
	assert.deepEqual( changes( 'lib/fill-prop.mjs', ( t ) => t.replace( /export function /, 'export function /* edited */ ' ) ), none );
	assert.deepEqual( changes( 'lib/fill-held.mjs', ( t ) => t.replace( /\n/, '\n// edited\n' ) ), none );
} );

test( 'MUST FAIL: editing a declaration a reader does not use, in a module a reader does use, keeps the read (the widths table\'s sweepSteps, fill-skeleton\'s skeleton logic)', () => {
	const none = Object.fromEntries( Object.keys( READ_ROOTS ).map( ( k ) => [ k, false ] ) );
	assert.deepEqual( changes( 'lib/fill-values.mjs', touch( 'sweepSteps' ) ), none );
	assert.deepEqual( changes( 'lib/fill-skeleton.mjs', touch( 'skeletonNodes' ) ), none );
} );

test( 'MUST FAIL: editing an in-page reader forces a fresh draft read', () => {
	const got = changes( 'lib/fill-read-collect.mjs', touch( 'collectMany' ) );
	assert.equal( got[ 'draft read' ], true );
	const odd = changes( 'lib/fill-odd-row.mjs', touch( 'oddRowOf' ) );
	assert.equal( odd[ 'draft read' ], true );
	const collect = changes( '../parity/lib/collect.mjs', touch( 'collectPair' ) );
	assert.equal( collect[ 'draft read' ], true );
	assert.equal( collect[ 'motion sample' ], false, 'the motion sample does not run the property collector' );
} );

test( 'MUST FAIL: editing a widths, sweep or sample constant forces a fresh read of the kind that uses it', () => {
	const sweep = changes( 'lib/fill-values.mjs', ( t ) => t.replace( /export const SWEEP_WIDTHS = [^\n]*\n/, 'export const SWEEP_WIDTHS = [ 320, 336 ];\n' ) );
	assert.equal( sweep[ 'draft read' ], true, 'the sweep widths' );
	const read = changes( 'lib/fill-read.mjs', ( t ) => t.replace( /export const READ_WIDTHS = [^\n]*\n/, 'export const READ_WIDTHS = [ 375, 1440 ];\n' ) );
	assert.equal( read[ 'draft read' ], true, 'the read widths' );
	const sample = changes( 'lib/fill-entrance.mjs', ( t ) => t.replace( /export const SAMPLE_WIDTHS = [^\n]*\n/, 'export const SAMPLE_WIDTHS = [ 375 ];\n' ) );
	assert.equal( sample[ 'motion sample' ], true, 'the sample widths' );
	assert.equal( sample[ 'draft read' ], false, 'a motion constant leaves the draft read' );
} );

test( 'MUST FAIL: editing the read orchestration or a state reader forces a fresh read', () => {
	assert.equal( changes( 'lib/fill-read.mjs', touch( 'readDraft' ) )[ 'draft read' ], true );
	assert.equal( changes( 'lib/fill-state-code.mjs', touch( 'codeLooks' ) )[ 'draft read' ], true );
	assert.equal( changes( 'lib/part-look-run.mjs', touch( 'readParts' ) )[ 'part-look read' ], true );
} );

// A route of three modules: the reader uses one helper of a library module, a table by namespace, a re-export and a dynamic import.
function toy() {
	const route = tmp( 'frr-toy-' );
	put( route, 'lib/reader.mjs', "import { used } from './lib-a.mjs';\nimport * as table from './table.mjs';\nimport { viaBarrel } from './barrel.mjs';\nexport async function readDraft() {\n\tconst more = await import( './later.mjs' );\n\treturn [ used(), table, viaBarrel(), more ];\n}\nexport function consume() {\n\treturn resolveOnly();\n}\n" );
	put( route, 'lib/lib-a.mjs', "import { deep } from './deep.mjs';\nexport const used = () => deep();\nexport const unused = () => 1;\n" );
	put( route, 'lib/deep.mjs', 'export const deep = () => 1;\nexport const other = () => 2;\n' );
	put( route, 'lib/table.mjs', 'export const A = 1;\nexport const B = 2;\n' );
	put( route, 'lib/barrel.mjs', "export { viaBarrel } from './real.mjs';\n" );
	put( route, 'lib/real.mjs', 'export const viaBarrel = () => 1;\nexport const notUsed = () => 2;\n' );
	put( route, 'lib/later.mjs', 'export const later = 1;\n' );
	return route;
}
const TOY = [ [ 'lib/reader.mjs', [ 'readDraft' ] ] ];
const toyHash = ( route ) => readerCode( TOY, { route } ).hash;

test( 'MUST FAIL: the code key follows the call path: an imported helper and what it calls, a re-export, a namespace table whole and a dynamic import; not a declaration nothing reached uses', () => {
	const route = toy();
	const base = toyHash( route );
	const mods = Object.values( readerCode( TOY, { route } ).modules ).flat().sort();
	const at = ( end ) => Object.entries( readerCode( TOY, { route } ).modules ).find( ( [ f ] ) => f.endsWith( end ) )?.[ 1 ];
	assert.deepEqual( at( 'lib-a.mjs' ), [ 'used' ] );
	assert.ok( mods.includes( 'deep' ) && mods.includes( 'viaBarrel' ) && mods.includes( 'later' ) && mods.includes( 'A' ) && mods.includes( 'B' ) );
	assert.ok( ! mods.includes( 'unused' ) && ! mods.includes( 'other' ) && ! mods.includes( 'notUsed' ) && ! mods.includes( 'consume' ) );
	// Edits one file of the route, says whether the hash changed, puts the file back.
	const changed = ( rel, change ) => {
		const file = path.join( route, rel );
		const was = fs.readFileSync( file, 'utf8' );
		fs.writeFileSync( file, change( was ) );
		const differs = toyHash( route ) !== base;
		fs.writeFileSync( file, was );
		return differs;
	};
	assert.equal( changed( 'lib/deep.mjs', ( t ) => t.replace( 'deep = () => 1', 'deep = () => 99' ) ), true, 'what a helper calls' );
	assert.equal( changed( 'lib/real.mjs', ( t ) => t.replace( 'viaBarrel = () => 1', 'viaBarrel = () => 99' ) ), true, 'through a re-export' );
	assert.equal( changed( 'lib/table.mjs', ( t ) => t.replace( 'B = 2', 'B = 3' ) ), true, 'a namespace import is followed whole' );
	assert.equal( changed( 'lib/later.mjs', ( t ) => t.replace( 'later = 1', 'later = 2' ) ), true, 'a dynamic import' );
	assert.equal( changed( 'lib/deep.mjs', ( t ) => t.replace( 'other = () => 2', 'other = () => 99' ) ), false, 'a declaration nothing reached uses' );
	assert.equal( changed( 'lib/lib-a.mjs', ( t ) => t.replace( 'unused = () => 1', 'unused = () => 99' ) ), false );
	assert.equal( changed( 'lib/reader.mjs', ( t ) => t.replace( 'return resolveOnly();', 'return 5;' ) ), false, 'a function of the reading module no read calls' );
	assert.equal( changed( 'lib/reader.mjs', ( t ) => t.replace( 'return [ used()', 'return [ 7, used()' ) ), true );
} );

test( 'MUST FAIL: a statement outside every declaration of a file the reading runs changes the key of every kind of reading, of the readings Apply saves and of the draft records; a comment, or one in a file that only decides, changes none', () => {
	const route = copyRoute();
	fs.cpSync( path.join( ROUTE, 'data' ), path.join( route, 'data' ), { recursive: true } );
	const kinds = Object.keys( READ_ROOTS );
	const readers = { ...RECORD_READERS };
	const keys = () => Object.fromEntries( [
		...kinds.map( ( k ) => [ k, hashOf( route, k ) ] ),
		[ 'apply', applyReadDir( { base: 'x', handoff: 'no such folder', route } ) ],
		...Object.keys( readers ).map( ( k ) => [ k, recordReader( k, { route, readers } ) ] ),
	] );
	const base = keys();
	const files = [ ...new Set( [ ...kinds.map( ( k ) => READ_ROOTS[ k ][ 0 ][ 0 ] ), 'lib/apply-read.mjs', ...Object.values( readers ).map( ( v ) => v.roots[ 0 ][ 0 ] ) ] ) ];
	const plant = ( list, text ) => list.forEach( ( f ) => edit( route, f, ( t ) => t + text ) );
	plant( files, '\n// A comment between two functions.\n' );
	assert.deepEqual( keys(), base, 'a comment is no code' );
	plant( [ 'lib/fill-prop.mjs' ], '\n[ 1, 2, 3 ].splice( 2, 1 );\n' );
	const decided = keys();
	kinds.forEach( ( k ) => assert.equal( decided[ k ], base[ k ], `${ k }: a file that only decides` ) );
	plant( files, '\n[ 1, 2, 3 ].splice( 2, 1 );\n' );
	const now = keys();
	assert.deepEqual( Object.keys( base ).filter( ( k ) => now[ k ] === base[ k ] ), [] );
} );

test( 'line endings do not change the key (the same checkout on another machine)', () => {
	const route = toy();
	put( route, 'lib/deep.mjs', 'export const deep = () => {\n\treturn 1;\n};\nexport const other = () => 2;\n' );
	const base = toyHash( route );
	put( route, 'lib/deep.mjs', 'export const deep = () => {\r\n\treturn 1;\r\n};\r\nexport const other = () => 2;\r\n' );
	assert.equal( toyHash( route ), base );
} );

// The guard: the functions a real read executes are all inside what the key hashes. The draft here has no network and no site; the same code paths
// the production read walks run on it (the width reads, the sweep, the states, the declared reads, the motion sample).
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0 } main { padding: 24px } h1 { color: rgb(200, 0, 0); font-size: calc(10px + 1vw); transition: color .2s } h1:hover { color: rgb(0, 0, 200) }
nav a { color: blue } nav a:hover { color: red } .card { padding: 10px } @media (min-width: 768px) { .card { padding: 30px } }
</style></head><body><nav><a class="more" href="/x/">Nav</a></nav><main><h1>Hello there</h1><div class="card"><span class="t">Card</span></div></main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/heading', draftRef: { text: '^Hello there$', tag: 'h1', within: 'main' }, attributes: {} },
	{ name: 'sgs/container', draftRef: '.card', draftSlots: { '.sgs-container__t': '.t' }, attributes: {}, innerBlocks: [] },
] } ];

let served;
let executed;
before( async () => {
	const dir = tmp( 'frr-draft-' );
	put( dir, 'index.html', HTML );
	served = await serveDraft( dir );
	const nodes = skeletonNodes( TREE );
	const states = statesVocabulary( openDb() ).rows;
	const post = ( session, method, params ) => new Promise( ( res, rej ) => session.post( method, params, ( e, r ) => ( e ? rej( e ) : res( r ) ) ) );
	const session = new inspector.Session();
	session.connect();
	await post( session, 'Profiler.enable' );
	await post( session, 'Profiler.startPreciseCoverage', { callCount: true, detailed: false } );
	await post( session, 'Profiler.takePreciseCoverage' );
	const jobs = nodes.flatMap( ( n ) => n.targets.map( ( t ) => ( { id: t.id, finder: t.finder } ) ) );
	await readDraft( { url: served.url, nodes, headless: true, states } );
	await sampleMotion( { url: served.url, jobs, headless: true } );
	const { result } = await post( session, 'Profiler.takePreciseCoverage' );
	session.disconnect();
	executed = result;
} );
after( () => served?.close() );

// The functions a run executed in the route's reader folders that no kind's key covers: [ 'lib/x.mjs::name' ].
const SERVING = [ 'scripts/computed-route/lib/draft.mjs' ];
function uncovered( result, covered ) {
	const out = [];
	for ( const script of result ) {
		if ( ! script.url.startsWith( 'file:' ) ) {
			continue;
		}
		const file = fileURLToPath( script.url );
		const rel = path.relative( REPO, file ).replace( /\\/g, '/' );
		if ( ! /^(scripts\/(computed-route|parity)\/lib\/|plugins\/sgs-blocks\/src\/utils\/)/.test( rel ) || SERVING.includes( rel ) ) {
			continue;
		}
		for ( const fn of script.functions ) {
			const range = fn.ranges[ 0 ];
			if ( ! range.count || ( 0 === range.startOffset && '' === fn.functionName ) ) {
				continue;
			}
			const name = declarationAt( file, range.startOffset );
			if ( ! ( covered[ rel ] || [] ).includes( name ) ) {
				out.push( `${ rel }::${ name ?? fn.functionName }` );
			}
		}
	}
	return [ ...new Set( out ) ].sort();
}
const coveredBy = ( kinds ) => {
	const out = {};
	for ( const k of kinds ) {
		for ( const [ f, names ] of Object.entries( readerCode( READ_ROOTS[ k ] ).modules ) ) {
			out[ f ] = [ ...new Set( [ ...( out[ f ] || [] ), ...names ] ) ];
		}
	}
	return out;
};

test( 'MUST FAIL: every function a real read executes in the route\'s lib folders is one the key hashes (a reader module left out of the key fails here)', () => {
	assert.ok( executed.some( ( s ) => s.url.endsWith( 'lib/fill-read.mjs' ) && s.functions.some( ( f ) => 'readDraft' === f.functionName && f.ranges[ 0 ].count > 0 ) ), 'the run executed readDraft, so the coverage is of the read' );
	assert.ok( executed.some( ( s ) => s.url.endsWith( 'lib/fill-state-read.mjs' ) && s.functions.some( ( f ) => f.ranges[ 0 ].count > 0 && 'readStates' === f.functionName ) ), 'and the state reader' );
	assert.deepEqual( uncovered( executed, coveredBy( [ 'draft read', 'motion sample' ] ) ), [] );
} );

test( 'MUST FAIL: the guard names a reader the key leaves out (negative control: the state reader and the odd-row reader removed from the key)', () => {
	const covered = coveredBy( [ 'draft read', 'motion sample' ] );
	for ( const f of Object.keys( covered ) ) {
		if ( /fill-state-read\.mjs$|fill-odd-row\.mjs$/.test( f ) ) {
			delete covered[ f ];
		}
	}
	const left = uncovered( executed, covered );
	assert.ok( left.some( ( x ) => x.endsWith( 'fill-state-read.mjs::readStates' ) ), left.join( ', ' ) );
	assert.ok( left.some( ( x ) => x.endsWith( 'fill-odd-row.mjs::settleOddRows' ) ), left.join( ', ' ) );
} );

test( 'a file URL of a reached module maps to the declaration holding an offset', () => {
	const file = path.join( ROUTE, 'lib', 'fill-read-collect.mjs' );
	const text = fs.readFileSync( file, 'utf8' );
	assert.equal( declarationAt( file, text.indexOf( 'export async function collectMany' ) + 30 ), 'collectMany' );
	assert.equal( pathToFileURL( file ).href.startsWith( 'file:///' ), true );
} );

test( 'MUST FAIL: editing what the type form reader reads forces a fresh read of the form fields (the spacing and the part finder)', () => {
	assert.equal( changes( 'lib/fill-type-form.mjs', touch( 'fieldSpacing' ) )[ 'type form fields' ], true );
	assert.equal( changes( 'lib/fill-part-look-page.mjs', touch( 'findPartsInPage' ) )[ 'type form fields' ], true );
	assert.equal( changes( 'lib/fill-type-form.mjs', touch( 'readChoices' ) )[ 'type form view' ], true );
} );
