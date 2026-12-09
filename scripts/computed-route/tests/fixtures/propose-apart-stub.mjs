// A stand-in for skeleton.mjs: a proposal that blocks its thread, throws, or ends the thread, by surface name.
import { workerData } from 'node:worker_threads';

let busy = 0;
let built = null;
// The look batch: kept, so a proposal after it can say it came second.
export function buildLooks( blocks, client, { jobs } ) {
	built = `${ client } ${ blocks.length } ${ jobs }`;
	return blocks.slice( 1 );
}
export function proposeSurface( { surface, runLedger } ) {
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
