// The files a draft loads from the internet (its React runtime, font files and stock photos), kept on this computer after the
// first load and served from there, so a read neither waits on the network nor fails with it. Only a 200 answer is kept,
// whole, with the headers the browser needs (the integrity check of the runtime wants its CORS header). The copy is kept in
// scripts/computed-route/.draft-internet/ (gitignored); SGS_DRAFT_INTERNET_DIR names another folder (one that several
// worktrees share, say), and 'off' turns it off. Delete the folder to read the internet afresh. The font stylesheet is kept
// from the browser's own answer: fonts.googleapis.com answers by what the browser sends with the request, which a fetch from
// here does not repeat. lib/draft-boot.mjs::loadDraft serves the copy to every page it loads, so no reader sets it up itself.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { knownFetchUrls } from './handoff.mjs';

// Whole hosts, and from any other host only the exact runtime files data/known-runtimes.json lists.
const runtimeFiles = knownFetchUrls().map( ( u ) => `|${ u.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }(?:#.*)?$` ).join( '' );
export const INTERNET_HOSTS = new RegExp( `^(?:https://(?:unpkg\\.com|fonts\\.gstatic\\.com|images\\.unsplash\\.com|fonts\\.googleapis\\.com)/${ runtimeFiles })` );
const BROWSER_ASKS = /^https:\/\/fonts\.googleapis\.com\//;
// Headers that describe the transfer, not the file.
const DROP = new Set( [ 'content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie', 'alt-svc' ] );

const DEFAULT_DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '.draft-internet' );
const folder = () => ( 'off' === process.env.SGS_DRAFT_INTERNET_DIR ? null : process.env.SGS_DRAFT_INTERNET_DIR || DEFAULT_DIR );

// A font file and a photo may differ with what the browser says it is and accepts, so both are part of the name.
const nameOf = ( request ) => {
	const headers = request.headers();
	return crypto.createHash( 'sha256' ).update( [ request.url(), headers[ 'user-agent' ] ?? '', headers.accept ?? '' ].join( '\n' ) ).digest( 'hex' );
};

// How long a fetch for the kept copy may take before the browser is left to load the file itself.
const FETCH_MS = 10000;

// Keeps one answer under its name. Each half is renamed into place, the headers last, so a reader never takes a half-written copy.
function keep( { dir, file, url, body, headers: sent } ) {
	const headers = Object.fromEntries( Object.entries( sent ).filter( ( [ k ] ) => ! DROP.has( k.toLowerCase() ) ) );
	fs.mkdirSync( dir, { recursive: true } );
	const tmp = `${ file }.${ process.pid }.tmp`;
	fs.writeFileSync( tmp, body );
	fs.renameSync( tmp, file );
	fs.writeFileSync( tmp, JSON.stringify( { url, headers } ) );
	fs.renameSync( tmp, `${ file }.json` );
}

// Answers one request from the kept copy, fetching and keeping it when there is none. One that cannot be fetched for the copy
// (many asked for at once, a slow host) is left to the browser, which loads it its own way, so a network that is really down
// still fails the request and the page's load check sees it (lib/draft-boot.mjs).
export async function answerFromCopy( route, dir = folder() ) {
	const request = route.request();
	if ( ! dir || 'GET' !== request.method() ) {
		return route.continue();
	}
	const file = path.join( dir, nameOf( request ) );
	try {
		const { headers } = JSON.parse( fs.readFileSync( `${ file }.json`, 'utf8' ) );
		return await route.fulfill( { status: 200, headers, body: fs.readFileSync( file ) } );
	} catch {
		// No kept copy (or a part-written one): the network answers below.
	}
	if ( BROWSER_ASKS.test( request.url() ) ) {
		await route.continue();
		const got = await request.response().catch( () => null );
		if ( 200 === got?.status() ) {
			await got.body().then( ( body ) => keep( { dir, file, url: request.url(), body, headers: got.headers() } ) ).catch( () => {} );
		}
		return;
	}
	try {
		const response = await route.fetch( { timeout: FETCH_MS } );
		if ( 200 === response.status() ) {
			keep( { dir, file, url: request.url(), body: await response.body(), headers: response.headers() } );
		}
		return await route.fulfill( { response } );
	} catch {
		return route.continue().catch( () => {} );
	}
}

// The contexts whose internet files are already answered, here or by a reader's own rule (lib/fill-read.mjs::routeDraft, which
// also refuses hosts): a second rule would run first and let a refused file through.
const answered = new WeakSet();
export const routesInternet = ( context ) => answered.add( context );

// Serves a browser context's internet files from the kept copy, once for each context.
export async function serveInternet( context, { hosts = INTERNET_HOSTS, dir } = {} ) {
	if ( ! answered.has( context ) ) {
		answered.add( context );
		await context.route( hosts, ( route ) => answerFromCopy( route, dir ?? folder() ).catch( () => {} ) );
	}
}
