// The machine's load and whether it has room for one more worker (lib/machine-load.mjs). Reads this machine's counters for a moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, hasRoom, machineLoad } from '../lib/machine-load.mjs';

const room = { cpuBusy: 0.1, freeMem: ROOM.freeMemBytes * 2, freeC: ROOM.freeCBytes * 2 };

test( 'MUST FAIL: the machine has room only while the processor, memory and C: each have some to spare', () => {
	assert.equal( hasRoom( room ), true );
	assert.equal( hasRoom( { ...room, cpuBusy: ROOM.cpuBusy } ), false, 'a busy processor' );
	assert.equal( hasRoom( { ...room, freeMem: ROOM.freeMemBytes - 1 } ), false, 'too little memory free' );
	assert.equal( hasRoom( { ...room, freeMem: ROOM.freeMemBytes } ), true, 'exactly the memory needed' );
	assert.equal( hasRoom( { ...room, freeC: ROOM.freeCBytes - 1 } ), false, 'too little space on C:' );
	assert.equal( hasRoom( room, { ...ROOM, freeMemBytes: room.freeMem + 1 } ), false, 'a caller\'s own limit is used' );
} );

test( 'MUST FAIL: the floors are crash floors, not a reserve: 2 GB of memory, a processor under 95% busy, 10 GB on C:', () => {
	const GB = 1024 ** 3;
	assert.deepEqual( ROOM, { cpuBusy: 0.95, freeMemBytes: 2 * GB, freeCBytes: 10 * GB } );
	assert.equal( hasRoom( { cpuBusy: 0.9, freeMem: 3 * GB, freeC: 10 * GB } ), true, 'a busy machine with 3 GB free still has room' );
} );

test( 'MUST FAIL: a load sample gives the share of processor time not idle between two readings, and the free memory', async () => {
	const GB = 1024 ** 3;
	const reading = ( idle, busy ) => [ { times: { user: busy, nice: 0, sys: 0, idle, irq: 0 } }, { times: { user: busy, nice: 0, sys: 0, idle, irq: 0 } } ];
	const readings = [ reading( 1000, 1000 ), reading( 1100, 1300 ) ];
	const load = await machineLoad( 1, { cpus: () => readings.shift(), freemem: () => 20 * GB } );
	assert.equal( load.cpuBusy, 0.75, 'two processors, each 100 idle and 300 busy between the readings' );
	assert.equal( load.freeMem, 20 * GB );
	assert.ok( load.freeC > 0 );
	const still = await machineLoad( 1, { cpus: () => reading( 5, 5 ), freemem: () => 1 } );
	assert.equal( still.cpuBusy, 0, 'no time passed between the readings' );
} );
