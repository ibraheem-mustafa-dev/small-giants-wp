// How many workers a run takes, set by the machine and not by a fixed number, so a run on its own uses the machine and
// several runs side by side share it.
//   workerCeiling   the most workers one run takes on this machine
//   siteCeiling     the same for a run on a site: a hosted site refuses bursts of automated loads, so only a local copy takes more than MIN_WORKERS
//   jobsFlag        a --jobs value: a whole number of workers, or null when the flag is absent (the machine decides)
//   workerPool      runs a list, starting with MIN_WORKERS and doubling the workers after each load sample that shows room
//   liveList        a list a caller adds to while the pool runs it
import os from 'node:os';
import { hasRoom, machineLoad, ROOM } from './machine-load.mjs';

const GB = 1024 ** 3;
export const MIN_WORKERS = 3;
// What one worker holds at most (a browser, a Node process and the site's PHP): its share of the memory in the ceiling and in each growth step.
export const WORKER_BYTES = GB;

// One worker for every logical processor, and no more than one for every GB of memory free now (WORKER_BYTES); never fewer than MIN_WORKERS.
export const workerCeiling = ( { cores = os.availableParallelism(), freeMem = os.freemem() } = {} ) => Math.max( MIN_WORKERS, Math.min( cores, Math.floor( freeMem / WORKER_BYTES ) ) );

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
// With `jobs` set, exactly that many workers run. Without it, MIN_WORKERS start and, after each load sample that shows room
// (machine-load.mjs::hasRoom), the number of workers doubles, up to `ceiling` and never by more workers than the memory free beyond the
// floor holds; the sample takes seconds, so the load of the workers added shows before more are. While free memory is below the floor, a
// worker beyond MIN_WORKERS ends after its item. `grew( n )` is told the new number of workers each time workers are added.
// `load` is for tests. A liveList is run as items are added to it, until it is closed: a worker with nothing to take waits.
export function liveList() {
	const items = [];
	let waiting = [];
	const wake = () => waiting.splice( 0 ).forEach( ( r ) => r() );
	return {
		open: true,
		get length() {
			return items.length;
		},
		shift: () => items.shift(),
		push( item ) {
			items.push( item );
			wake();
		},
		close() {
			this.open = false;
			wake();
		},
		wait: () => new Promise( ( r ) => waiting.push( r ) ),
	};
}

export async function workerPool( list, fn, { jobs = null, ceiling = workerCeiling(), failed = () => {}, grew = () => {}, load = machineLoad } = {} ) {
	const pending = 'function' === typeof list.wait ? list : [ ...list ];
	const results = [];
	const lanes = new Set();
	let running = 0;
	let short = false;
	const lane = async () => {
		while ( ( pending.length || pending.open ) && ! ( short && running > MIN_WORKERS ) ) {
			if ( ! pending.length ) {
				await pending.wait();
				continue;
			}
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
	for ( let i = pending.open ? jobs ?? MIN_WORKERS : Math.min( jobs ?? MIN_WORKERS, pending.length ); i > 0; i-- ) {
		start();
	}
	const grow = async () => {
		while ( ( pending.length || pending.open ) && lanes.size ) {
			const now = await load();
			short = now.freeMem < ROOM.freeMemBytes;
			const step = Math.min( running, ceiling - running, pending.length, Math.floor( ( now.freeMem - ROOM.freeMemBytes ) / WORKER_BYTES ) );
			if ( pending.length && step > 0 && hasRoom( now ) ) {
				for ( let i = 0; i < step; i++ ) {
					start();
				}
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
