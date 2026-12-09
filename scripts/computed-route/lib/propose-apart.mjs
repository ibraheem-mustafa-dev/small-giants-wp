// Proposes a site run's surfaces on a thread of their own. A proposal is synchronous and waits for the look builder when a look
// is missing (lib/setting-record.mjs::siteLook, minutes for a cold look), so on the run's own thread it would stop every other
// surface's browser read until Playwright timed out. One thread takes them one at a time and keeps the looks it has checked,
// so no surface asks the builder again for what the one before it built.
import { Worker } from 'node:worker_threads';

const WORKER = new URL( './propose-worker.mjs', import.meta.url );
const SKELETON = new URL( '../skeleton.mjs', import.meta.url ).href;

// { propose( args, waits ) -> { proposal: { counts }, problems }, close() }. `args` are skeleton.mjs::proposeSurface's, with
// `runLedger` the run ledger's file. `waits.ms` (a stage's, site-run.mjs::surfaceStepper) gets the time spent queuing for the
// thread. The thread starts with the first proposal; one that ends early fails every proposal still waiting on it, and the next
// proposal starts another. `from`: the module whose proposeSurface runs (tests).
export function proposeApart( { from = SKELETON } = {} ) {
	let worker = null;
	let last = 0;
	const waiting = new Map();
	const start = () => {
		const own = new Worker( WORKER, { workerData: { from } } );
		const fail = ( why ) => {
			worker = own === worker ? null : worker;
			for ( const [ id, job ] of waiting ) {
				own === job.worker && waiting.delete( id ) && job.reject( new Error( why ) );
			}
		};
		own.on( 'message', ( m ) => {
			const job = waiting.get( m.id );
			if ( ! job ) {
				return;
			}
			if ( m.started ) {
				job.waits && ( job.waits.ms += m.started - job.asked );
				return;
			}
			waiting.delete( m.id );
			m.error ? job.reject( Object.assign( new Error( m.error.message ), m.error.failureClass ? { failureClass: m.error.failureClass } : {} ) ) : job.resolve( m.result );
		} );
		own.on( 'error', ( e ) => fail( `the proposal thread failed: ${ e.message }` ) );
		own.on( 'exit', ( code ) => fail( `the proposal thread stopped (exit ${ code })` ) );
		return own;
	};
	return {
		propose: ( args, waits = null ) => new Promise( ( resolve, reject ) => {
			worker ||= start();
			waiting.set( ++last, { worker, waits, asked: Date.now(), resolve, reject } );
			worker.postMessage( { id: last, args } );
		} ),
		close: async () => {
			await worker?.terminate();
		},
	};
}
