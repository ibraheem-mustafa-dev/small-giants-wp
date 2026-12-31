// The writing half of an applier run: patch the posts, re-read the live page, take back what had no effect. It runs in the site's turn
// (lib/build-turn.mjs), from the first patch to the last restore, so no build, Solve or other applier saves a post of the site meanwhile and no
// re-read sees another surface's unfinished write. The turn is freed however the half ends.
import { restoreOf } from './apply-ops.mjs';
import { withBuildTurn } from './build-turn.mjs';
import { closePending, keepOps, openPending, pendingProblem, recordChecks } from './apply-run-files.mjs';
import { heldForWrite } from './apply-hold.mjs';
import { nameDifferences } from './apply-ledger.mjs';
import path from 'node:path';

// Writes `ops` and resolves their verdicts (`judge( ops, reads )`: [ { op, results, ok, unchecked } ]). `patches`: [ postId, operations ] pairs;
// `patch( postId, operations, dry )` applies them to the site; `reread()` resolves the live reads `judge` takes; `keyOf( op )` is the op's key
// in no-effect.json. A judged op with `rewrite` (the op holding what is left of it once the rules a reading named are out) is written again
// as that op. A kept op with `names` holds a value other than the draft's on purpose, which joins the client's agreed differences. `blocks` the saved blocks from before the write, which a restore goes back to. `hold` and `turn` (options of
// withBuildTurn) are for tests.
export async function writeAndCheck( { site, label, outDir, stamp, ops, patches, blocks, patch, reread, judge, keyOf, hold = heldForWrite, turn = {} } ) {
	await hold();
	return withBuildTurn( { site, label, log: console.log, ...turn }, async () => {
		const pending = pendingProblem( outDir, { inTurn: true } );
		if ( pending ) {
			throw new Error( pending );
		}
		for ( const [ postId, list ] of patches ) {
			patch( postId, list, true );
		}
		openPending( outDir, ops );
		for ( const [ postId, list ] of patches ) {
			patch( postId, list, false );
		}
		let reads;
		// A failed re-read leaves writes nobody judged: every op goes back, then the error stands.
		try {
			reads = await reread();
		} catch ( e ) {
			for ( const op of ops ) {
				patch( op.postId, [ restoreOf( op, blocks, [] ) ], false );
			}
			closePending( outDir );
			throw new Error( `the re-read failed, so every write of this run was restored: ${ e.message }` );
		}
		const judged = judge( ops, reads );
		// A kept op with `drop` (apply.mjs::judge: the attributes of parts the page did not show) keeps its other writes only.
		const writesOf = ( j, drop ) => ( j.op.writes ?? [] ).filter( ( w ) => drop === j.drop.includes( w.attr ) );
		const kept = judged.filter( ( j ) => j.ok ).map( ( j ) => ( j.rewrite ? j.rewrite : j.drop?.length ? { ...j.op, writes: writesOf( j, false ) } : j.op ) );
		const failed = judged.filter( ( j ) => ! j.ok ).map( ( j ) => j.op );
		for ( const op of failed ) {
			patch( op.postId, [ restoreOf( op, blocks, kept ) ], false );
		}
		for ( const j of judged.filter( ( x ) => x.ok && x.drop?.length ) ) {
			patch( j.op.postId, [ restoreOf( { ...j.op, writes: writesOf( j, true ) }, blocks, kept ) ], false );
		}
		for ( const j of judged.filter( ( x ) => x.ok && x.rewrite ) ) {
			patch( j.op.postId, [ restoreOf( j.op, blocks, kept ) ], false );
		}
		nameDifferences( path.join( outDir, '..', 'divergences.json' ), kept.map( ( op ) => op.names ).filter( Boolean ) );
		const fresh = judged.flatMap( ( { op, results } ) => results.map( ( r ) => ( { surface: op.surface, record: op.record ?? null, target: op.ref, state: op.state ?? 'rest', ok: r.ok, measured: r.got ?? null, want: r.want } ) ) ).filter( ( r ) => r.record );
		recordChecks( { outDir, stamp, fresh, undone: failed.map( keyOf ) } );
		keepOps( outDir, judged.filter( ( j ) => j.ok ).map( ( j, i ) => ( { ...kept[ i ], checked: ! j.unchecked } ) ) );
		closePending( outDir );
		return judged;
	} );
}
