// How draft-live-walk.mjs runs one width's work at once: the draft and the live side together, and each side's states on pages
// of their own. Every wait a state makes stays as it is; the waits of different pages overlap. Both apply only to a headless
// walk of a site on this machine: a hosted site's edge refuses bursts of automated loads, and a headed browser stops
// painting the tabs that are not in front. SGS_WALK_LANES sets the states walked at once on each side (1: one page, in turn);
// unset, the memory free when the walk starts sets it.
import os from 'node:os';
import { isLocalOrigin } from './width-lanes.mjs';

export const DEFAULT_LANES = 4;
// The memory free for each state walked at once on a side: a lane is a page on each side of every width.
export const LANE_BYTES = 2 * 1024 ** 3;

// The states one side walks at once: 1 unless the walk is headless and the live site is on this machine.
export function laneCount( { liveOrigin, headless, env = process.env, freeMem = os.freemem() } ) {
	if ( ! headless || ! isLocalOrigin( liveOrigin ) ) {
		return 1;
	}
	const n = Number( env.SGS_WALK_LANES );
	return Number.isInteger( n ) && n >= 1 ? n : Math.max( 1, Math.min( DEFAULT_LANES, Math.floor( freeMem / LANE_BYTES ) ) );
}

// The states as the groups that each take a page of their own: a state opens a group unless it runs on the previous state's
// page (`from: 'previous'`). With one lane every state is one group, walked in turn on one page.
export function stateChains( states, lanes ) {
	if ( lanes < 2 ) {
		return states.length ? [ [ ...states ] ] : [];
	}
	const chains = [];
	for ( const state of states ) {
		if ( chains.length && 'previous' === state.from ) {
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
