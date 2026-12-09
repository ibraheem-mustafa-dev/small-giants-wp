// The thread lib/propose-apart.mjs starts: proposes one surface per message, in the order they arrive. The answer carries only
// what the run's stage line reads (lib/propose-apart.mjs); the skeleton and the proposal are on disk.
import { parentPort, workerData } from 'node:worker_threads';
import { openRunLedger } from './run-ledger.mjs';

const { proposeSurface } = await import( workerData.from );
parentPort.on( 'message', ( { id, args } ) => {
	parentPort.postMessage( { id, started: Date.now() } );
	try {
		const r = proposeSurface( { ...args, runLedger: openRunLedger( args.runLedger ) } );
		parentPort.postMessage( { id, result: { proposal: { counts: r.proposal.counts }, problems: r.problems } } );
	} catch ( e ) {
		parentPort.postMessage( { id, error: { message: String( e?.message || e ), failureClass: e?.failureClass ?? null } } );
	}
} );
