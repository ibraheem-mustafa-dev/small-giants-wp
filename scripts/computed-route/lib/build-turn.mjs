// Turns at writing a site, across processes (site runs, Solves and appliers started by hand alike). A turn is a folder in the route's
// cache (lib/process-lock.mjs::tryTake: made atomically, freed when its process is gone).
//   A post's turn (`post`, from postKey): a task that saves that one post and nothing else (Solve's rebuild). Different posts are saved
//   side by side, BUILDS_AT_ONCE at most; one post is saved by one process at a time.
//   The site's turn (no `post`): every other writer (a site run's builds and markers, the applier's writes with the re-read that checks
//   them, lib/apply-write.mjs). It is held alone: no other turn of the site is held with it.
// Two posts saved at the same moment can count the plugin's CSS epoch once (class-sgs-css-registry.php::sgs_css_bump_epoch). The epoch
// only prefixes file names that are hashes of their CSS, so no page is served another save's stylesheet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isStale, tryTake } from './process-lock.mjs';

const CACHE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'cache' );
const WAITED = /^build turn: waited (\d+)ms$/gm;
export const BUILDS_AT_ONCE = 2;

// The name of the one post a build of surfaces.json's `target` saves.
export const postKey = ( target ) => ( target.postId ? `${ target.postId }` : target.templatePart ? `part-${ target.templatePart }` : `template-${ target.template }` );

// The site's post turns held now (every `.post.` and `.slot.` folder whose process is running).
const postTurns = ( dir, site ) => fs.readdirSync( dir ).filter( ( f ) => [ 'post', 'slot' ].some( ( k ) => f.startsWith( `.build-turn-${ site }.${ k }.` ) ) && ! f.endsWith( '.reclaim' ) && ! isStale( path.join( dir, f ) ) );

// Frees turn folders. Another process polling one may hold its owner file open for a moment, which Windows answers with a busy folder.
const free = ( turns ) => turns.forEach( ( turn ) => fs.rmSync( turn, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 } ) );

// One try at a post's turn: its folder and one of the BUILDS_AT_ONCE places, or nothing while either is taken or the site's turn is held.
// Each side makes its own folder before it looks for the other's, so two askers never both go ahead.
function takePost( dir, site, post, owner, atOnce ) {
	const own = tryTake( dir, `.build-turn-${ site }.post.${ post }`, owner );
	if ( ! own ) {
		return null;
	}
	let place = null;
	for ( let n = 0; ! place && n < atOnce; n++ ) {
		place = tryTake( dir, `.build-turn-${ site }.slot.${ n }`, owner );
	}
	const whole = path.join( dir, `.build-turn-${ site }` );
	if ( place && ( ! fs.existsSync( whole ) || isStale( whole ) ) ) {
		return [ own, place ];
	}
	free( place ? [ own, place ] : [ own ] );
	return null;
}

// Runs `task` in a turn (the post's when `post` is given, else the site's) and returns what it returns, freeing the turn however it
// ends. The wait is added to `waits` ({ ms }) and given to `log` as a line turnWaitIn reads. `dir`, `atOnce`, `wait` and `now` are for tests.
export async function withBuildTurn( { site, label, post = null, waits = null, log = () => {}, dir = CACHE, atOnce = BUILDS_AT_ONCE, pollMs = 500, maxWaitMs = 2 * 60 * 60 * 1000, now = Date.now, wait = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) ) }, task ) {
	const asked = now();
	const owner = { label, pid: process.pid };
	const pause = async () => {
		if ( now() - asked >= maxWaitMs ) {
			throw new Error( `no build turn on ${ site } after ${ Math.round( maxWaitMs / 60000 ) } minutes` );
		}
		await wait( pollMs );
	};
	let turns = null;
	try {
		while ( ! turns ) {
			if ( null === post ) {
				const whole = tryTake( dir, `.build-turn-${ site }`, owner );
				turns = whole ? [ whole ] : null;
			} else {
				turns = takePost( dir, site, post, owner, atOnce );
			}
			turns || await pause();
		}
		// The site's turn is taken first and then waits out the post turns already held: no new one is given while it is held.
		while ( null === post && postTurns( dir, site ).length ) {
			await pause();
		}
		const ms = now() - asked;
		waits && ( waits.ms += ms );
		log( `build turn: waited ${ ms }ms` );
		return await task();
	} finally {
		turns && free( turns );
	}
}

// The milliseconds a Solve queued for its builds, summed from its log.
export const turnWaitIn = ( log ) => [ ...String( log ).matchAll( WAITED ) ].reduce( ( ms, m ) => ms + Number( m[ 1 ] ), 0 );
