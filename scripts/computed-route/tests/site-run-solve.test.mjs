// The solve stage of a site run (lib/site-run-solve.mjs): Solve starts once every surface is built and ends before any apply, so what the
// applier patches into a post is still there at the end; what the build recorded is written again from the Solved tree; a
// failed Solve leaves the surface as its build left it; a surface with nothing to compare is not applicable. The site is an object in
// memory and Solve is its real loop (lib/solve-loop.mjs) with fake walks. Nothing runs a site.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SOLVE, runPasses, solveNone, solveStagesProblem, solveSurface, solveWaves, wholeTree } from '../lib/site-run-solve.mjs';
import { writeSolveTree } from '../lib/site-run-solve-tree.mjs';
import { solveLoop } from '../lib/solve-loop.mjs';
import { journalFile, readJournal, writeJournal } from '../lib/solve-journal.mjs';
import { contentUnder } from '../lib/template-copies.mjs';
import { workerPool } from '../lib/worker-pool.mjs';

const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
const made = [];
after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );
const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const pool = ( list, fn ) => Promise.all( list.map( fn ) );
const tick = () => new Promise( ( r ) => setImmediate( r ) );

// A site of `keys`: each post holds { filled, solved, applied }. The build writes the post from the Filled tree and keeps the tree where
// Solve reads it, as site-run.mjs::buildStage does; Solve writes `solved` into its tree and rebuilds the post from it; the applier
// patches the post and no tree.
function world( keys, { failSolve = [], failRebuild = [] } = {} ) {
	const buildDir = fs.mkdtempSync( path.join( os.tmpdir(), 'site-run-solve-' ) );
	made.push( buildDir );
	const posts = {};
	const events = [];
	const recorded = {};
	const errors = {};
	const ready = keys.map( ( key ) => ( { key, entry: { tree: `trees/page/${ key }.json` } } ) );
	const buildFrom = ( key, file ) => ( posts[ key ] = { ...readJson( file )[ 0 ].attributes } );
	const passes = {
		ready, pool, waves: ( list ) => [ list ],
		build: async ( ctx ) => {
			events.push( `build ${ ctx.key }` );
			await tick();
			const builtFile = path.join( buildDir, `${ ctx.key }.filled.json` );
			fs.writeFileSync( builtFile, JSON.stringify( [ { name: 'sgs/container', attributes: { filled: ctx.key } } ] ) );
			buildFrom( ctx.key, builtFile );
			writeSolveTree( { buildDir, entry: ctx.entry, builtFile } );
			events.push( `built ${ ctx.key }` );
			return ctx;
		},
		solve: async ( ctx ) => {
			const { key, entry } = ctx;
			events.push( `solve ${ key }` );
			const file = path.join( buildDir, entry.tree );
			const tree = readJson( file );
			const launch = async () => {
				const out = await solveLoop( {
					maxRounds: 1, log: () => {}, guard: () => [],
					build: () => ( buildFrom( key, file ), { ok: true } ),
					walk: async ( round ) => {
						if ( failSolve.includes( key ) && 2 === round ) {
							throw new Error( 'the walker wrote no report' );
						}
						return { runs: [] };
					},
					write: () => ( tree[ 0 ].attributes.solved = true, { writes: [ { group: 'g' } ], gaps: {} } ),
					save: () => fs.writeFileSync( file, JSON.stringify( tree ) ),
					journal: ( writes, o ) => writeJournal( journalFile( buildDir, key ), { surface: key, round: o.round, writes, stopped: o.stopped } ),
				} ).catch( ( e ) => e );
				return out instanceof Error ? { code: 1, tail: out.message, logFile: null } : { code: 0, tail: `a | solve ${ key }: 1 writes`, logFile: null };
			};
			try {
				ctx.said = await solveSurface( { buildDir, key, entry, launch, record: async ( f ) => ( recorded[ key ] = readJson( f ) ), rebuild: async ( f ) => {
					if ( failRebuild.includes( key ) ) {
						throw new Error( 'editor did not load' );
					}
					buildFrom( key, f );
				} } );
			} catch ( e ) {
				errors[ key ] = e;
			}
			events.push( `solved ${ key }` );
			return errors[ key ]?.postLost ? null : ctx;
		},
		apply: async ( ctx ) => ( events.push( `apply ${ ctx.key }` ), posts[ ctx.key ].applied = true, ctx ),
		closeSession: async () => events.push( 'session closed' ),
		walk: async ( ctx ) => events.push( `walk ${ ctx.key }` ),
	};
	return { buildDir, posts, events, recorded, errors, passes };
}

test( 'MUST FAIL: what the applier wrote into a post is still there at the end of a full run, beside what Solve wrote', async () => {
	const w = world( [ 'home', 'header' ] );
	await runPasses( w.passes );
	assert.deepEqual( w.posts.home, { filled: 'home', solved: true, applied: true } );
	assert.deepEqual( w.posts.header, { filled: 'header', solved: true, applied: true } );
	// negative control: the same stages with Solve after the applier lose what the applier wrote, which is what the order is for
	const late = world( [ 'home' ] );
	const { build, solve, apply, ready } = late.passes;
	const ctx = await apply( await build( ready[ 0 ] ) );
	await solve( ctx );
	assert.deepEqual( late.posts.home, { filled: 'home', solved: true } );
} );

test( 'MUST FAIL: no Solve starts before every surface is built, no apply before every Solve ended, and the walks come last', async () => {
	const w = world( [ 'header', 'home', 'about' ] );
	await runPasses( w.passes );
	const at = ( re ) => w.events.map( ( e, i ) => ( re.test( e ) ? i : -1 ) ).filter( ( i ) => i >= 0 );
	const before = ( a, b ) => assert.ok( Math.max( ...at( a ) ) < Math.min( ...at( b ) ), `${ a } before ${ b }: ${ w.events.join( ', ' ) }` );
	assert.equal( at( /^solved / ).length, 3 );
	before( /^built / , /^solve / );
	before( /^solved /, /^apply / );
	before( /^apply /, /^session closed/ );
	before( /^session closed/, /^walk / );
} );

test( 'MUST FAIL: a run without Solve applies after every build too, and its later passes are the same', async () => {
	const w = world( [ 'a', 'b' ] );
	const one = async ( list, fn ) => {
		const out = [];
		for ( const x of list ) {
			out.push( await fn( x ) );
		}
		return out;
	};
	await runPasses( { ...w.passes, pool: one, solve: async ( ctx ) => ctx, verify: async ( ctx ) => ( w.events.push( `verify ${ ctx.key }` ), ctx ) } );
	assert.deepEqual( w.events, [ 'build a', 'built a', 'build b', 'built b', 'apply a', 'apply b', 'verify a', 'verify b', 'session closed', 'walk a', 'walk b' ] );
} );

test( 'a surface whose build or apply stopped goes no further', async () => {
	const w = world( [ 'a', 'b' ] );
	const { build, apply } = w.passes;
	await runPasses( { ...w.passes, build: async ( c ) => ( 'a' === c.key ? undefined : build( c ) ), apply: async ( c ) => void await apply( c ) } );
	assert.ok( ! w.events.some( ( e ) => / a$/.test( e ) || /^walk/.test( e ) ) );
	const off = world( [ 'a' ] );
	await runPasses( { ...off.passes, build: async () => undefined } );
	assert.deepEqual( off.events, [ 'session closed' ] );
} );

test( 'MUST FAIL: after Solve the records are written from the tree Solve left, which is what the post holds', async () => {
	const w = world( [ 'home' ] );
	await runPasses( w.passes );
	assert.deepEqual( w.recorded.home[ 0 ].attributes, { filled: 'home', solved: true } );
	assert.equal( w.passes.ready[ 0 ].said, 'solve home: 1 writes', 'the stage says Solve\'s own last line' );
} );

test( 'MUST FAIL: a Solve that fails mid-round leaves the post, the tree file and the records as the build left them, and the surface goes on', async () => {
	const w = world( [ 'home' ], { failSolve: [ 'home' ] } );
	await runPasses( w.passes );
	assert.deepEqual( w.posts.home, { filled: 'home', applied: true }, 'the unjudged write is gone and the later stages ran' );
	assert.deepEqual( readJson( path.join( w.buildDir, 'trees/page/home.json' ) )[ 0 ].attributes, { filled: 'home' } );
	assert.deepEqual( w.recorded.home[ 0 ].attributes, { filled: 'home' } );
	assert.equal( readJournal( journalFile( w.buildDir, 'home' ) ), null, 'no crash journal names writes the tree no longer holds' );
	assert.match( w.errors.home.message, /^solve exited 1: the walker wrote no report; the post was built again as its build left it$/ );
	assert.ok( w.events.includes( 'walk home' ) );
} );

test( 'MUST FAIL: a surface whose post could not be built again after a failed Solve stops there; the others go on', async () => {
	const w = world( [ 'home', 'about' ], { failSolve: [ 'home' ], failRebuild: [ 'home' ] } );
	await runPasses( w.passes );
	assert.equal( w.errors.home.postLost, true );
	assert.match( w.errors.home.message, /could not be built again .*editor did not load/ );
	assert.ok( ! w.events.includes( 'apply home' ) && ! w.events.includes( 'walk home' ) );
	assert.ok( w.events.includes( 'walk about' ) );
} );

// One surface with the launch in the test's hands.
const one = async ( { code, log = '', journal = false, fresh = true, tree = [ { name: 'x' } ] } ) => {
	const w = world( [ 'home' ] );
	const file = path.join( w.buildDir, 'trees/page/home.json' );
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	tree && fs.writeFileSync( file, JSON.stringify( tree ) );
	const jFile = journalFile( w.buildDir, 'home' );
	journal && writeJournal( jFile, { surface: 'home', round: 1, writes: [ { attr: 'old' } ] } );
	const logFile = path.join( w.buildDir, 'home.solve.log' );
	fs.writeFileSync( logFile, log );
	const calls = [];
	const waits = { ms: 0 };
	let seen;
	const said = await solveSurface( { buildDir: w.buildDir, key: 'home', entry: { tree: 'trees/page/home.json' }, fresh, waits, launch: async () => ( seen = readJournal( jFile ), { code, tail: 'said', logFile } ), rebuild: async () => calls.push( 'rebuild' ), record: async () => calls.push( 'record' ) } ).catch( ( e ) => e );
	return { said, calls, waits, seen, logFile };
};

test( 'MUST FAIL: a Solve that refused the surface (exit 2) built nothing, so nothing is rebuilt; any other failure rebuilds and names the log', async () => {
	const refused = await one( { code: 2 } );
	assert.deepEqual( refused.calls, [] );
	assert.match( refused.said.message, /it refused before it built anything/ );
	assert.equal( refused.said.postLost, undefined );
	const failed = await one( { code: 1 } );
	assert.deepEqual( failed.calls, [ 'rebuild', 'record' ] );
	assert.ok( failed.said.message.includes( `(log ${ failed.logFile })` ) );
} );

test( 'MUST FAIL: a crash journal from an earlier run is dropped when this run built the tree, and kept for Solve when it did not', async () => {
	assert.equal( ( await one( { code: 0, journal: true } ) ).seen, null );
	assert.equal( ( await one( { code: 0, journal: true, fresh: false } ) ).seen.writes[ 0 ].attr, 'old' );
} );

test( 'MUST FAIL: the time Solve queued for its builds is added to the stage\'s wait', async () => {
	assert.equal( ( await one( { code: 0, log: 'build turn: waited 1500ms\nround 1\nbuild turn: waited 500ms\nsaid' } ) ).waits.ms, 2000 );
} );

test( 'a surface with no built tree fails before Solve starts', async () => {
	const r = await one( { code: 0, tree: null } );
	assert.match( r.said.message, /no built tree at trees\/page\/home\.json/ );
	assert.equal( r.seen, undefined );
} );

test( 'MUST FAIL: a surface with nothing to compare has its reason, and an ordinary one has none', () => {
	const entry = { walkerFull: 'qa/parity/a.fill.mjs', states: { opening: null }, tree: 'trees/page/a.json', target: { postId: 1 } };
	const none = ( o, address = '/' ) => solveNone( { entry: { ...entry, ...o }, address } );
	assert.equal( none( {} ), null );
	assert.equal( none( { walkerFull: null, walker: 'qa/parity/a.mjs' } ), null, 'the base config is enough' );
	assert.match( none( { walkerFull: null } ), /names no walker config/ );
	assert.match( none( { states: undefined } ), /names no states map/ );
	assert.match( none( { tree: '' } ), /names no tree/ );
	assert.equal( none( { copy: { from: 'pages', surfaces: [ 'a', 'b' ] }, target: { template: 'page' } } ), 'walked with its pages (a, b)' );
	assert.equal( none( { copy: { from: 'page' }, target: { template: '404' } } ), 'no draft surface plays it' );
	assert.match( none( { copy: { from: 'fill' }, target: { template: 'order-confirmation' } }, null ), /shows only at a WooCommerce endpoint/ );
	assert.equal( none( { copy: { from: 'fill' }, target: { template: 'single' } } ), null, 'a copy Filled on its own is Solved' );
} );

test( 'MUST FAIL: the shared parts are Solved first, then the template copies, then the pages', () => {
	const list = [ { k: 'single', r: 0 }, { k: 'home', r: 2 }, { k: 'header', r: 1 }, { k: 'form', r: 1 } ];
	assert.deepEqual( solveWaves( list, ( c ) => c.r ).map( ( w ) => w.map( ( c ) => c.k ) ), [ [ 'header', 'form' ], [ 'single' ], [ 'home' ] ] );
	assert.deepEqual( solveWaves( [ list[ 1 ] ], ( c ) => c.r ).length, 1, 'an empty list is no wave' );
} );

// The items of a run, with a Solve each test ends by hand. `needs`: { key: [ keys it waits for ] }.
const pause = () => new Promise( ( r ) => setTimeout( r, 10 ) );
function held( t, needs, { fail = [] } = {} ) {
	const items = Object.keys( needs ).map( ( key ) => ( { key } ) );
	const gates = Object.fromEntries( items.map( ( i ) => [ i.key, Promise.withResolvers() ] ) );
	const started = [];
	const out = { solved: null };
	const run = runPasses( {
		ready: items, pool: ( list, fn ) => workerPool( list, fn, { jobs: 9 } ), waves: ( list ) => [ list ], build: async ( c ) => c, walk: async () => {},
		solve: async ( c ) => {
			started.push( c.key );
			await gates[ c.key ].promise;
			if ( fail.includes( c.key ) ) {
				throw new Error( 'Solve failed' );
			}
			return c;
		},
		afterSolves: async ( solved ) => ( out.solved = solved.map( ( c ) => c.key ) ), apply: async ( c, readsDone ) => ( await readsDone(), c ),
		solveNeeds: ( item, all ) => all.filter( ( o ) => needs[ item.key ].includes( o.key ) ),
	} );
	// A failed assertion leaves no Solve open and no rejection unheard.
	run.catch( () => {} );
	t.after( () => Object.values( gates ).forEach( ( g ) => g.resolve() ) );
	const end = async ( key ) => ( gates[ key ].resolve(), await pause(), started.splice( 0 ) );
	return { run, end, started, out };
}

test( 'MUST FAIL: a surface is Solved as soon as the parts its page shows are, and never before', { timeout: 5000 }, async ( t ) => {
	const h = held( t, { home: [ 'header' ], product: [ 'header' ], header: [], offer: [ 'header', 'product' ] } );
	await pause();
	assert.deepEqual( h.started.splice( 0 ), [ 'header' ] );
	assert.deepEqual( ( await h.end( 'header' ) ).sort(), [ 'home', 'product' ], 'the home page does not wait for the product page' );
	assert.deepEqual( await h.end( 'home' ), [] );
	assert.deepEqual( await h.end( 'product' ), [ 'offer' ] );
	await h.end( 'offer' );
	await h.run;
	assert.deepEqual( h.out.solved, [ 'home', 'product', 'header', 'offer' ], 'handed on in the run\'s order, not in the order they ended' );
} );

test( 'MUST FAIL: a failed Solve holds nobody back, and surfaces that wait for each other stop the run by name', { timeout: 5000 }, async ( t ) => {
	const h = held( t, { header: [], home: [ 'header' ] }, { fail: [ 'header' ] } );
	assert.deepEqual( await h.end( 'header' ), [ 'header', 'home' ] );
	await h.end( 'home' );
	await h.run;
	assert.deepEqual( h.out.solved, [ 'home' ] );
	await assert.rejects( held( t, { a: [ 'b' ], b: [ 'a' ] } ).run, /wait for each other's Solve, so none can start: a, b/ );
} );

test( 'MUST FAIL: Solve without the stages that patch the post after it is refused, naming them', () => {
	assert.match( solveStagesProblem( [ 'build', 'solve', 'walk' ] ), /solve without apply.*add apply/ );
	assert.equal( solveStagesProblem( [ 'solve', 'apply' ] ), '' );
	assert.equal( solveStagesProblem( [ 'build' ] ), '', 'negative control: a list without solve' );
	assert.match( source, /if \( solveStagesProblem\( stages \) \) \{\n\t\tthrow new Error/ );
} );

test( 'MUST FAIL: the gate chain\'s tree is the page\'s shell around the Solved content', () => {
	const chain = [ { name: 'sgs/container', attributes: { tagName: 'main' } }, { name: 'sgs/container', attributes: { className: 'inner' } } ];
	const content = [ { name: 'sgs/heading' }, { name: 'sgs/text' } ];
	assert.deepEqual( contentUnder( wholeTree( chain, content ), chain ), content );
	assert.deepEqual( wholeTree( [], content ), content );
} );

test( 'MUST FAIL: site-run.mjs wires the stage: its place, the passes, the records Solve makes stale, and a failed Solve whose rebuild failed too', () => {
	assert.match( source, /'build', 'toast', 'solve', 'apply', 'walk', 'check', SITE_CHECK \];/ );
	assert.match( source, /await runPasses\( \{\n[^\n]*, pool, waves: \( list \) => solveWaves\( list, rank \),\n\t+build: buildStage, solve: solveStage, apply: applyPass, verify: verifyPass,/ );
	const body = source.slice( source.indexOf( 'function recordSolved(' ), source.indexOf( 'async function applyPass(' ) );
	assert.match( body, /writeCopy\( build, slug, tree, null \);\n\t+recordTemplate\( slug, treeHash\( tree \) \);/, 'a template: its copy and its record' );
	assert.match( body, /markPost\( \{ postId: entry\.target\.postId/, 'the content marker' );
	assert.match( body, /hash && markTree\( \{ postId: entry\.target\.postId, hash/, 'the built-tree hash' );
	assert.equal( body.match( /builtTrees\.set\( key,/g ).length, 2, 'the gate chain\'s tree, for a template and for a post' );
	assert.match( source, /return lostPosts\.has\( key \) \? null : ctx;/, 'a Solve whose rebuild failed too stops the surface' );
	assert.match( source, /note\( key, SOLVE, true, 0, null, none, true \);/, 'nothing to compare is not applicable' );
	assert.match( source, /solveNeeds: cssInline \? \( item, items \) => solveNeeds\( \{ item, items, rank, config: configText \} \) : null,/ );
	assert.match( source, /launchSolve\( \{ repo: REPO, client, site, key, allowMissingPaint,/ );
	assert.equal( SOLVE, 'solve' );
} );

test( 'MUST FAIL: a run that neither Fills nor builds leaves the template copies on disk, which hold what Solve wrote', () => {
	const at = source.indexOf( "if ( ! [ 'fill', 'build' ].some( ( s ) => stages.includes( s ) ) ) {\n\t\t\t\tcontinue;" );
	assert.ok( at > 0 && at < source.indexOf( 'writeCopy( build, slug, c.tree, c.shell );' ) );
} );
