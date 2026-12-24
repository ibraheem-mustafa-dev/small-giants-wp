// The Solve stage of a site run and its place among the passes. Solve (solve.mjs) rebuilds the post from the tree file surfaces.json names, and
// the applier patches the saved post without writing that file, so Solve runs after every build and before any apply:
// anything patched earlier would be erased. The decisions are here, so a test can prove each without a site.
//   runPasses           the run after Fill: builds, the toast read, Solves, applies, walks
//   solveStagesProblem  why a --stages list cannot hold Solve, or ''
//   solveNone           why a surface has nothing for Solve to compare, or null
//   solveWaves          the order surfaces are Solved and applied in
//   solveSurface        one surface: Solve, then what the build recorded made true again, or the built post put back after a failed Solve
//   wholeTree           a page's Solved content inside its template's shell, for the gate chain
import fs from 'node:fs';
import path from 'node:path';
import { applyWave } from './apply-lanes.mjs';
import { turnWaitIn } from './build-turn.mjs';
import { liveList } from './worker-pool.mjs';
import { clearJournal, journalFile } from './solve-journal.mjs';
import { walkNone } from './site-run-walk.mjs';

export const SOLVE = 'solve';
// solve.mjs's exit code when it refuses a surface before it builds anything.
const REFUSED = 2;

// The run after Fill. `pool( list, fn )` runs fn over the list, --jobs at a time, and resolves the results; `build`, `solve`, `apply` and `verify`
// take a surface and resolve it, or nothing when the surface stopped. No Solve starts before every surface is built (a page is measured with its
// header, footer, forms and template in place) and no apply before every Solve ended; without Solve in the run, `solve` hands each surface
// on. Applies go wave by wave (`waves`), a wave reading side by side and writing in order (lib/apply-lanes.mjs); Solves do too, or, with
// `solveNeeds( item, items )` (lib/site-run-walk-order.mjs), each starts once the Solves its page shows have ended. The verify
// stage reads the pages once nothing is left to apply, and the walks then measure the result. With `walkNeeds( item, items )`
// (lib/site-run-walk-order.mjs) a surface is verified and walked as soon as the applies its page reads have ended instead.
export async function runPasses( { ready, pool, build, toast = async () => {}, navCurrent = async () => {}, solve, afterSolves = async () => {}, apply, verify = async ( ctx ) => ctx, waves, closeSession = async () => {}, walk, walkNeeds = null, solveNeeds = null } ) {
	const kept = async ( list, fn ) => ( await pool( list, fn ) ).filter( Boolean );
	const built = await kept( ready, build );
	await toast();
	// The pages and products are built: each one's own menu item is written before Solve measures the header (lib/site-run-nav-current.mjs).
	await navCurrent();
	const solved = [];
	if ( solveNeeds ) {
		solved.push( ...await solveInOrder( { items: waves( built ).flat(), pool, solve, needs: solveNeeds } ) );
	} else {
		for ( const wave of waves( built ) ) {
			solved.push( ...await kept( wave, solve ) );
		}
	}
	// What the Solves asked of a part every page shares is written once, before any page is walked (lib/site-trail-site.mjs::takeAsks).
	await afterSolves( solved );
	const early = walkNeeds && walkEarly( { items: solved, pool, verify, walk, walkNeeds } );
	const applied = [];
	try {
		for ( const wave of waves( solved ) ) {
			applied.push( ...await applyWave( wave, { pool, apply: early ? early.watch( apply ) : apply } ) );
		}
		if ( early ) {
			await closeSession();
			return;
		}
	} finally {
		await early?.done();
	}
	const finished = await kept( applied, verify );
	await closeSession();
	await pool( finished, walk );
}

// Every item Solved, each once the items it needs have ended (passed or not); resolves what the Solves handed on, in the order of `items`.
async function solveInOrder( { items, pool, solve, needs } ) {
	const waiting = new Map( items.map( ( item ) => [ item, new Set( needs( item, items ) ) ] ) );
	const handed = new Map();
	const due = liveList();
	let going = 0;
	const release = () => {
		for ( const [ item, on ] of waiting ) {
			if ( ! on.size ) {
				waiting.delete( item );
				going++;
				due.push( item );
			}
		}
		going || due.close();
	};
	release();
	await pool( due, async ( item ) => {
		try {
			handed.set( item, await solve( item ) );
		} finally {
			going--;
			waiting.forEach( ( on ) => on.delete( item ) );
			release();
		}
	} );
	if ( waiting.size ) {
		throw new Error( `these surfaces wait for each other's Solve, so none can start: ${ [ ...waiting.keys() ].map( ( i ) => i.key ).join( ', ' ) }` );
	}
	return items.map( ( item ) => handed.get( item ) ).filter( Boolean );
}

// The walks of runPasses, each started when the applies it needs have ended (passed or not) and its own has passed. `watch( apply )`
// is the apply that reports its end; `done()`, called once no apply is left, resolves when every walk has ended.
function walkEarly( { items, pool, verify, walk, walkNeeds } ) {
	const needs = new Map( items.map( ( item ) => [ item, walkNeeds( item, items ) ] ) );
	const ended = new Map();
	const held = new Set( items );
	const walks = liveList();
	// `pool( list, fn )` records a throw under the item, so the walk's own surface is named: the live list holds the surfaces.
	const walking = pool( walks, async ( item ) => {
		const verified = await verify( item );
		verified && await walk( verified );
	} );
	const end = ( item, result ) => {
		ended.set( item, result );
		for ( const h of held ) {
			if ( ended.has( h ) && needs.get( h ).every( ( n ) => ended.has( n ) ) ) {
				held.delete( h );
				ended.get( h ) && walks.push( ended.get( h ) );
			}
		}
	};
	return {
		watch: ( apply ) => async ( item, readsDone ) => {
			let result = null;
			try {
				result = await apply( item, readsDone );
				return result;
			} finally {
				end( item, result );
			}
		},
		done: async () => {
			walks.close();
			await walking;
		},
	};
}

// Why `stages` cannot hold Solve: it rebuilds each post, so the stages that patch the post afterwards must run in the same run.
export function solveStagesProblem( stages ) {
	const missing = [ 'apply' ].filter( ( s ) => ! stages.includes( s ) );
	return stages.includes( SOLVE ) && missing.length ? `--stages names solve without ${ missing.join( ' and ' ) }: Solve rebuilds each post from its tree, which erases what ${ missing.join( ' and ' ) } wrote into it; add ${ missing.join( ',' ) } after solve` : '';
}

// Why Solve has nothing to compare for the surface, or null: what the walk has no page for (lib/site-run-walk.mjs::walkNone), and an entry
// that names no walker config, states map or tree.
export function solveNone( { entry, address } ) {
	const unnamed = ! ( entry.walkerFull || entry.walker ) ? 'walker config' : ! entry.states || 'object' !== typeof entry.states ? 'states map' : ! entry.tree ? 'tree' : null;
	return walkNone( { entry, address } ) ?? ( unnamed ? `surfaces.json names no ${ unnamed } for it, so there is nothing to compare` : null );
}

// The surfaces in the order they are applied (and Solved, where a run gives no `solveNeeds`), as lists that each finish before the next starts: the header, footer, menus, forms, modals and flows,
// then the template copies that show them, then the pages. `rank` is lib/site-run-order.mjs::buildRank. A surface is then never
// measured while a part of its page is being changed, and the guard never blames its writes for another surface's.
export const solveWaves = ( list, rank ) => [ 1, 0, 2 ].map( ( r ) => list.filter( ( c ) => r === rank( c ) ) ).filter( ( wave ) => wave.length );

// Solves one surface and resolves the stage's detail line. `launch()` runs Solve and resolves { code, tail, logFile }; `fresh` says this run built
// the tree, so a crash journal left by an earlier Solve is about another tree and is dropped; `waits` ({ ms }) takes the time Solve queued
// for its builds.
// After a Solve that passed, the tree file is what the post holds, and `record( treeFile )` makes the build's records true of it.
// A failed Solve can leave the post at any round, with writes no walk judged. The tree file then goes back to what it was before Solve,
// `rebuild( treeFile )` builds the post from it and `record` runs again, so the later stages work on the surface as its build left it. A Solve
// that refused the surface (exit 2, before any build) changed no post and needs no rebuild. The error names the log; it carries `postLost` when the rebuild
// failed too, and only then is there no finished post for a later stage.
export async function solveSurface( { buildDir, key, entry, launch, rebuild, record, fresh = true, waits = { ms: 0 } } ) {
	const file = path.resolve( buildDir, entry.tree );
	if ( ! fs.existsSync( file ) ) {
		throw new Error( `no built tree at ${ entry.tree }: run the build stage with it` );
	}
	const before = fs.readFileSync( file, 'utf8' );
	const journal = journalFile( buildDir, key );
	fresh && clearJournal( journal );
	const r = await launch().catch( ( e ) => ( { code: 1, tail: String( e.message || e ), logFile: null } ) );
	waits.ms += turnWaitIn( r.logFile && fs.existsSync( r.logFile ) ? fs.readFileSync( r.logFile, 'utf8' ) : '' );
	const said = String( r.tail ).split( ' | ' ).pop();
	if ( 0 === r.code ) {
		await record( file );
		return said;
	}
	const failed = `solve exited ${ r.code }${ r.logFile ? ` (log ${ r.logFile })` : '' }: ${ said.slice( 0, 300 ) }`;
	fs.writeFileSync( file, before );
	if ( REFUSED === r.code ) {
		throw new Error( `${ failed }; it refused before it built anything, so the post is as its build left it` );
	}
	clearJournal( journal );
	try {
		await rebuild( file );
	} catch ( e ) {
		throw Object.assign( new Error( `${ failed }; the post could not be built again from the tree it had before Solve (${ String( e.message || e ).slice( 0, 150 ) })` ), { postLost: true } );
	}
	await record( file );
	throw new Error( `${ failed }; the post was built again as its build left it` );
}

// `content` (a page's tree below its template's shell) inside the shell's wrappers `chain`: the whole page, whose refs the walk's rows name.
export const wholeTree = ( chain, content ) => chain.reduceRight( ( kids, node ) => [ { ...node, innerBlocks: kids } ], content );
