// How many browser pages the reads of one run may hold open at once, shared by every process of the run: a sweep reads several surfaces in
// processes of their own, each with many states and widths to read side by side, and the machine holds only so many pages beside its other work.
//   pageCeiling( machine )   the default: one page for every PAGE_BYTES of memory free now, at most MAX_PAGES and the machine's processors, at least 2
//   pageSlots( { max, dir } ) -> run( work ): runs `work` once a slot is free. With `dir` the slots are folders there, so processes given the same
//   folder share them (a slot whose process has gone is taken back); without it they are counted in this process.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PAGE_BYTES = 1.5 * ( 1024 ** 3 );
export const MAX_PAGES = 8;
export const SLOT_DIR_VAR = 'SGS_PAGE_SLOT_DIR';
const POLL_MS = 100;
// What a slot another process holds, or is just letting go, answers: Windows refuses the open of a file being removed rather than finding it.
const HELD = [ 'EEXIST', 'EPERM', 'EACCES', 'EBUSY' ];
// A removal Windows refuses while another process reads the slot is tried again.
const REMOVE = { force: true, recursive: true, maxRetries: 10 };

export const pageCeiling = ( { cores = os.availableParallelism(), freeMem = os.freemem() } = {} ) => Math.max( 2, Math.min( MAX_PAGES, cores, Math.floor( freeMem / PAGE_BYTES ) ) );

const alive = ( pid ) => {
	try {
		process.kill( pid, 0 );
		return true;
	} catch ( e ) {
		return 'EPERM' === e.code;
	}
};

// Takes slot `slot`, or returns false where a live process holds it. The slot is made with its owner already in it, so no other process
// can find it without one.
function take( slot ) {
	try {
		fs.writeFileSync( slot, String( process.pid ), { flag: 'wx' } );
		return true;
	} catch ( e ) {
		if ( ! HELD.includes( e.code ) ) {
			throw e;
		}
		try {
			const owner = Number( fs.readFileSync( slot, 'utf8' ) );
			owner && ! alive( owner ) && fs.rmSync( slot, REMOVE );
		} catch {}
		return false;
	}
}

export function pageSlots( { max, dir = null } = {} ) {
	const size = Math.max( 1, max || pageCeiling() );
	let held = 0;
	const waiting = [];
	const inProcess = async () => {
		while ( held >= size ) {
			await new Promise( ( r ) => waiting.push( r ) );
		}
		held++;
		return () => {
			held--;
			waiting.shift()?.();
		};
	};
	const shared = async () => {
		fs.mkdirSync( dir, { recursive: true } );
		for ( ;; ) {
			for ( let i = 0; i < size; i++ ) {
				const slot = path.join( dir, `slot-${ i }` );
				if ( take( slot ) ) {
					return () => fs.rmSync( slot, REMOVE );
				}
			}
			await new Promise( ( r ) => setTimeout( r, POLL_MS ) );
		}
	};
	return async ( work ) => {
		const free = await ( dir ? shared() : inProcess() );
		try {
			return await work();
		} finally {
			free();
		}
	};
}
