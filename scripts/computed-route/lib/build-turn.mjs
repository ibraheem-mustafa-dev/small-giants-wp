// One build or applier write at a time on a site, across processes. Solve (solve.mjs) runs on several surfaces at once, each in its own process, and each
// rebuilds its own post between walks. Two saves at the same moment are not safe: the plugin's save_post handler adds one to a shared
// option (class-sgs-css-registry.php::sgs_css_bump_epoch), so two at once can count as one and leave a page on a stale stylesheet. Every
// build a site run or Solve makes, every applier's writes with the re-read that checks them (lib/apply-write.mjs), and every marker a site run
// writes after a Solve or an apply takes the site's turn first. The turn is a folder in the
// route's cache (lib/process-lock.mjs::tryTake: made atomically, freed when its process is gone).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tryTake } from './process-lock.mjs';

const CACHE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'cache' );
const WAITED = /^build turn: waited (\d+)ms$/gm;

// Runs `task` in the site's turn and returns what it returns, freeing the turn however it ends. The wait is added to `waits` ({ ms }) and
// given to `log` as a line turnWaitIn reads. `dir`, `wait` and `now` are for tests.
export async function withBuildTurn( { site, label, waits = null, log = () => {}, dir = CACHE, pollMs = 500, maxWaitMs = 2 * 60 * 60 * 1000, now = Date.now, wait = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) ) }, task ) {
	const asked = now();
	let turn;
	while ( ! ( turn = tryTake( dir, `.build-turn-${ site }`, { label, pid: process.pid } ) ) ) {
		if ( now() - asked >= maxWaitMs ) {
			throw new Error( `no build turn on ${ site } after ${ Math.round( maxWaitMs / 60000 ) } minutes` );
		}
		await wait( pollMs );
	}
	try {
		const ms = now() - asked;
		waits && ( waits.ms += ms );
		log( `build turn: waited ${ ms }ms` );
		return await task();
	} finally {
		// Another process polling the turn may hold its owner file open for a moment, which Windows answers with a busy folder.
		fs.rmSync( turn, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 } );
	}
}

// The milliseconds a Solve queued for its builds, summed from its log.
export const turnWaitIn = ( log ) => [ ...String( log ).matchAll( WAITED ) ].reduce( ( ms, m ) => ms + Number( m[ 1 ] ), 0 );
