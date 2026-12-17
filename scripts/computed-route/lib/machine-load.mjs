// The machine's load right now, and whether it has room for one more worker. A heavy job never waits for a slot: it starts at once,
// and inside it lib/worker-pool.mjs adds workers while hasRoom says the machine can take another.
import fs from 'node:fs';
import os from 'node:os';

const GB = 1024 ** 3;
// The room one more worker needs. A run uses the machine, so these are floors against a crash and not a reserve: the processor
// saturated (busy at or above 95%, where another worker only slows the rest and trips their timeouts), under 2 GB of memory free (a
// browser or Python worker that cannot allocate dies), or under 10 GB free on C: (the disk-space floor).
export const ROOM = { cpuBusy: 0.95, freeMemBytes: 2 * GB, freeCBytes: 10 * GB };

// The machine's load: CPU busy share over `sampleMs`, free memory and free space on C:, in bytes. `cpus` and `freemem` are for tests.
export async function machineLoad( sampleMs = 5000, { cpus = os.cpus, freemem = os.freemem } = {} ) {
	const total = () => cpus().reduce( ( a, c ) => {
		const t = c.times;
		a.idle += t.idle;
		a.all += t.user + t.nice + t.sys + t.idle + t.irq;
		return a;
	}, { idle: 0, all: 0 } );
	const a = total();
	// The sampling window: the load is the difference between two reads this far apart.
	await new Promise( ( r ) => setTimeout( r, sampleMs ) );
	const b = total();
	const all = b.all - a.all;
	let freeC = Infinity;
	try {
		const s = fs.statfsSync( 'C:\\' );
		freeC = s.bavail * s.bsize;
	} catch {
		// not Windows, or C: unreadable: no limit from it
	}
	return { cpuBusy: all > 0 ? 1 - ( b.idle - a.idle ) / all : 0, freeMem: freemem(), freeC };
}

// Whether the machine with `load` (from machineLoad) has room for one more worker.
export function hasRoom( load, room = ROOM ) {
	return load.cpuBusy < room.cpuBusy && load.freeMem >= room.freeMemBytes && load.freeC >= room.freeCBytes;
}
