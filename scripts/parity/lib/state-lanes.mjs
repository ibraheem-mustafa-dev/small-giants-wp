// How draft-live-walk.mjs runs one width's work at once: the draft and the live side together, and each side's states on pages
// of their own. Every wait a state makes stays as it is; the waits of different pages overlap. Both apply only to a headless
// walk of a site on this machine: a hosted site's edge refuses bursts of automated loads, and a headed browser stops
// painting the tabs that are not in front. SGS_WALK_LANES sets the states walked at once on each side (1: one page, in turn);
// unset, a walk with no other walker running takes as many as the free memory holds, and one beside others takes 1: several
// walkers with several pages each load third-party embeds so slowly that a page runs out of load time and the walk is lost.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isLocalOrigin } from './width-lanes.mjs';

export const DEFAULT_LANES = 4;
// The memory free for each state walked at once on a side: a lane is a page on each side of every width.
export const LANE_BYTES = 2 * 1024 ** 3;

// Where each running walker leaves a file named by its process id.
const RUNNING = path.join( os.tmpdir(), 'sgs-walkers' );

// Marks this walker as running, until its process ends.
export function enterWalk( { dir = RUNNING, pid = process.pid } = {} ) {
	const mine = path.join( dir, String( pid ) );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( mine, '' );
	process.on( 'exit', () => fs.rmSync( mine, { force: true } ) );
}

// How many other walkers are running. A file left by a walker that was stopped is removed.
export function otherWalkers( { dir = RUNNING, pid = process.pid } = {} ) {
	return ( fs.existsSync( dir ) ? fs.readdirSync( dir ) : [] ).filter( ( name ) => {
		if ( Number( name ) === pid ) {
			return false;
		}
		try {
			process.kill( Number( name ), 0 );
			return true;
		} catch ( error ) {
			// EPERM: the process is there and belongs to someone else.
			if ( 'EPERM' === error.code ) {
				return true;
			}
			fs.rmSync( path.join( dir, name ), { force: true } );
			return false;
		}
	} ).length;
}

// The states one side walks at once: 1 unless the walk is headless and the live site is on this machine.
export function laneCount( { liveOrigin, headless, env = process.env, freeMem = os.freemem(), others = 0 } ) {
	if ( ! headless || ! isLocalOrigin( liveOrigin ) ) {
		return 1;
	}
	const n = Number( env.SGS_WALK_LANES );
	if ( Number.isInteger( n ) && n >= 1 ) {
		return n;
	}
	return others ? 1 : Math.max( 1, Math.min( DEFAULT_LANES, Math.floor( freeMem / LANE_BYTES ) ) );
}

// The states as the groups that each take a page of their own: only a `from: 'rest'` state, which always loads the page
// afresh, opens one. Any other state reuses the page of the state before while it is at rest (lib/state-rest.mjs), and what
// that page has been through shows in its read (the automatic scrolled state after the hover passes), so it stays on it.
// With one lane every state is one group, walked in turn on one page.
export function stateChains( states, lanes ) {
	if ( lanes < 2 ) {
		return states.length ? [ [ ...states ] ] : [];
	}
	const chains = [];
	for ( const state of states ) {
		if ( chains.length && 'rest' !== state.from ) {
			chains.at( -1 ).push( state );
		} else {
			chains.push( [ state ] );
		}
	}
	return chains;
}

// What one side of a width has read of each state, for the other side to wait on. get( name ) resolves to the state's record
// once set( name, record ) is called, or to undefined when the side ends without one; end( error ) refuses every wait.
export function stateBoard() {
	const cells = new Map();
	let ended = null;
	const settle = ( cell ) => ( ended.error ? cell.reject( ended.error ) : cell.resolve( undefined ) );
	const cellOf = ( name ) => {
		let cell = cells.get( name );
		if ( ! cell ) {
			cell = {};
			cell.promise = new Promise( ( resolve, reject ) => Object.assign( cell, { resolve, reject } ) );
			// A refusal nothing waited for is not an unhandled rejection: the side that failed already reports it.
			cell.promise.catch( () => {} );
			cells.set( name, cell );
			ended && settle( cell );
		}
		return cell;
	};
	return {
		set: ( name, record ) => cellOf( name ).resolve( record ),
		get: ( name ) => cellOf( name ).promise,
		end: ( error = null ) => {
			ended = { error };
			cells.forEach( settle );
		},
	};
}

// Runs fn( item, index ) over `items`, at most `lanes` at once, started in order; resolves the results in item order. A
// failure starts no further item and is thrown once every started one has ended, so no page is closed under a running read.
export async function inLanes( items, lanes, fn ) {
	const out = new Array( items.length );
	let next = 0;
	let failure = null;
	const lane = async () => {
		while ( ! failure && next < items.length ) {
			const i = next++;
			try {
				out[ i ] = await fn( items[ i ], i );
			} catch ( error ) {
				failure ??= { error };
			}
		}
	};
	await Promise.all( Array.from( { length: Math.min( Math.max( 1, lanes ), items.length ) }, lane ) );
	if ( failure ) {
		throw failure.error;
	}
	return out;
}
