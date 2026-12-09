// How many workers a run takes, set by the machine and not by a fixed number, so a run on its own uses most of the processor and
// several runs side by side share it.
//   workerCeiling   the most workers one run takes on this machine
//   siteCeiling     the same for a run on a site: a hosted site refuses bursts of automated loads, so only a local copy takes more than MIN_WORKERS
//   jobsFlag        a --jobs value: a whole number of workers, or null when the flag is absent (the machine decides)
//   workerPool      runs a list, starting with MIN_WORKERS and adding one worker at a time while the machine has room
import os from 'node:os';
import { hasRoom, machineLoad, ROOM } from './machine-load.mjs';

const GB = 1024 ** 3;
export const MIN_WORKERS = 3;

// Three workers for every eight logical processors (a worker drives a browser, a Node process and the site's PHP), and no more than one for
// every 2 GB of memory free now; never fewer than MIN_WORKERS.
export const workerCeiling = ( { cores = os.availableParallelism(), freeMem = os.freemem() } = {} ) => Math.max( MIN_WORKERS, Math.min( Math.floor( cores * 3 / 8 ), Math.floor( freeMem / ( 2 * GB ) ) ) );

export const siteCeiling = ( site, machine ) => ( /^local-/.test( String( site ) ) ? workerCeiling( machine ) : MIN_WORKERS );

export function jobsFlag( value ) {
	if ( undefined === value || null === value ) {
		return null;
	}
	const n = Number( value );
	if ( ! Number.isInteger( n ) || n < 1 ) {
		throw new Error( `--jobs takes a whole number of workers, 1 or more, not ${ JSON.stringify( value ) }` );
	}
	return n;
}

// Runs fn over `list` and resolves the results in the order they finish; an item that throws goes to `failed( item, error )` and the rest go on.
// With `jobs` set, exactly that many workers run. Without it, MIN_WORKERS start and one more is added after each load sample that shows
// room (machine-load.mjs::hasRoom), up to `ceiling`; the sample takes seconds, so each new worker's load shows before the next is added. While
// free memory is below the room limit, a worker beyond MIN_WORKERS ends after its item. `grew( n )` is told each time a worker is added.
// `load` is for tests.
export async function workerPool( list, fn, { jobs = null, ceiling = workerCeiling(), failed = () => {}, grew = () => {}, load = machineLoad } = {} ) {
	const pending = [ ...list ];
	const results = [];
	const lanes = new Set();
	let running = 0;
	let short = false;
	const lane = async () => {
		while ( pending.length && ! ( short && running > MIN_WORKERS ) ) {
			const item = pending.shift();
			try {
				results.push( await fn( item ) );
			} catch ( e ) {
				failed( item, e );
			}
		}
		running--;
	};
	const start = () => {
		running++;
		const l = lane().finally( () => lanes.delete( l ) );
		lanes.add( l );
	};
	for ( let i = Math.min( jobs ?? MIN_WORKERS, pending.length ); i > 0; i-- ) {
		start();
	}
	const grow = async () => {
		while ( pending.length && lanes.size ) {
			const now = await load();
			short = now.freeMem < ROOM.freeMemBytes;
			if ( pending.length && running < ceiling && hasRoom( now ) ) {
				start();
				grew( running );
			}
		}
	};
	await ( null === jobs ? grow() : null );
	while ( lanes.size ) {
		await Promise.all( lanes );
	}
	return results;
}
