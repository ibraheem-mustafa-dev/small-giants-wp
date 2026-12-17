// A stand-in for skeleton.mjs: a proposal that blocks its thread, throws, or ends the thread, by surface name.
import { workerData } from 'node:worker_threads';

let busy = 0;
let built = null;
// The look batch: kept, so a proposal after it can say it came second.
export function buildLooks( blocks, client, { jobs } ) {
	built = `${ client } ${ blocks.length } ${ jobs }`;
	return blocks.slice( 1 );
}
export function proposeSurface( { surface, runLedger, flag } ) {
	if ( 'waits-for-main' === surface ) {
		// Blocks this thread until the run's own thread sets the shared flag: on the run's thread the flag could never be set, so the
		// wait would end only by its 30 s limit (a result of 'timed-out'), at any machine speed.
		return { proposal: { counts: { skeletonNodes: 1, low: 0 }, tree: () => null }, problems: [ Atomics.wait( new Int32Array( flag ), 0, 0, 30000 ) ] };
	}
	if ( 'throws' === surface ) {
		throw Object.assign( new Error( 'no look' ), { failureClass: 'paint' } );
	}
	if ( 'dies' === surface ) {
		process.exit( 3 );
	}
	busy++;
	const alone = 1 === busy;
	Atomics.wait( new Int32Array( new SharedArrayBuffer( 4 ) ), 0, 0, 400 );
	busy--;
	return { proposal: { counts: { skeletonNodes: 5, low: 1 }, tree: () => null }, problems: [ surface, String( alone ), String( runLedger.file ), String( !! workerData ), ...( built ? [ built ] : [] ) ] };
}
