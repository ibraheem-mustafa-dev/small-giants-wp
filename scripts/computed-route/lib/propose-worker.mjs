// The thread lib/propose-apart.mjs starts: one job per message, in the order they arrive. A job proposes one surface and answers
// with only what the run's stage line reads (the skeleton and the proposal are on disk), or builds the run's looks in one batch
// (`looks`), which this thread's proposals then take as checked (lib/setting-record.mjs::prepareLooks).
import { parentPort, workerData } from 'node:worker_threads';
import { openRunLedger } from './run-ledger.mjs';
import { prepareLooks } from './setting-record.mjs';

const { proposeSurface, buildLooks = prepareLooks } = await import( workerData.from );
function propose( args ) {
	const r = proposeSurface( { ...args, runLedger: openRunLedger( args.runLedger ) } );
	return { proposal: { counts: r.proposal.counts }, problems: r.problems };
}
parentPort.on( 'message', ( { id, args, looks } ) => {
	parentPort.postMessage( { id, started: Date.now() } );
	try {
		parentPort.postMessage( { id, result: looks ? buildLooks( looks.blocks, looks.client, { jobs: looks.jobs } ) : propose( args ) } );
	} catch ( e ) {
		parentPort.postMessage( { id, error: { message: String( e?.message || e ), failureClass: e?.failureClass ?? null } } );
	}
} );
