// When a site run and its stages ran, and how long each stage queued. The clock is passed in, so a test needs no real time.
//   exclusiveQueue  the run's one-at-a-time lock: a task runs when every task before it has finished, and the time it queued is added to
//                   the stage's `waits` ({ ms }), which site-run.mjs::stageRecord writes as `waitedSeconds`
//   openRunRecord   run.json beside status.json: what the run was asked to do, when it started and when it ended
//   recordedRun     runs a site run and completes its run.json however it ends
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// A lock: tasks passed to the returned function run one after another, a failed task letting the next one run. `waits` (a stage's
// { ms }) takes the time between asking and starting.
export function exclusiveQueue( now = Date.now ) {
	let tail = Promise.resolve();
	return ( task, waits = null ) => {
		const asked = now();
		const result = tail.then( () => {
			waits && ( waits.ms += now() - asked );
			return task();
		} );
		tail = result.catch( () => {} );
		return result;
	};
}

// The short commit of the checkout at `repo`, or null where git cannot say.
export function commitOf( repo, run = execFileSync ) {
	try {
		return String( run( 'git', [ 'rev-parse', '--short', 'HEAD' ], { cwd: repo, encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'ignore' ] } ) ).trim() || null;
	} catch {
		return null;
	}
}

// Writes <dir>/run.json with `facts` ({ client, site, jobs, stages, widths, surfaces: their count, commit }), startedAt and endedAt null, and
// `versions` (lib/run-versions.mjs: the version of each input the run read), and returns { end }, which writes it again with endedAt. A run whose process was killed keeps endedAt null.
export function openRunRecord( { dir, client, site, jobs, stages, widths, surfaces, commit, versions, now = Date.now } ) {
	const iso = () => new Date( now() ).toISOString();
	const record = { client, site, startedAt: iso(), endedAt: null, jobs, stages, widths, surfaces, commit, ...( versions ? { versions } : {} ) };
	const save = () => fs.writeFileSync( path.join( dir, 'run.json' ), `${ JSON.stringify( record, null, 2 ) }\n` );
	save();
	return { end: () => {
		record.endedAt = iso();
		save();
	} };
}

// Runs `body( open )` and completes the record `body` opened, also when it throws; a run refused before it opened one leaves none.
// `open( facts )` is openRunRecord.
export async function recordedRun( body ) {
	let record = null;
	try {
		return await body( ( facts ) => ( record = openRunRecord( facts ) ) );
	} finally {
		record?.end();
	}
}
