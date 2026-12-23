// The files a draft loads from the internet (its React runtime, font files and stock photos), kept on this computer after the
// first load and served from there, so a read neither waits on the network nor fails with it. Only a 200 answer is kept,
// whole, with the headers the browser needs (the integrity check of the runtime wants its CORS header). The copy is kept in
// scripts/computed-route/.draft-internet/ (gitignored); SGS_DRAFT_INTERNET_DIR names another folder (one that several
// worktrees share, say), and 'off' turns it off. Delete the folder to read the internet afresh. The font stylesheet is never
// kept: fonts.googleapis.com answers by what the browser sends with the request, which a fetch from here does not repeat,
// so the browser always asks for it itself.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const INTERNET_HOSTS = /^https:\/\/(unpkg\.com|fonts\.gstatic\.com|images\.unsplash\.com)\//;
// Headers that describe the transfer, not the file.
const DROP = new Set( [ 'content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie', 'alt-svc' ] );

const DEFAULT_DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '.draft-internet' );
const folder = () => ( 'off' === process.env.SGS_DRAFT_INTERNET_DIR ? null : process.env.SGS_DRAFT_INTERNET_DIR || DEFAULT_DIR );

// A font file and a photo may differ with what the browser says it is and accepts, so both are part of the name.
const nameOf = ( request ) => {
	const headers = request.headers();
	return crypto.createHash( 'sha256' ).update( [ request.url(), headers[ 'user-agent' ] ?? '', headers.accept ?? '' ].join( '\n' ) ).digest( 'hex' );
};

// Answers one request from the kept copy, fetching and keeping it when there is none. A request the network cannot answer is
// failed as it would have been, so the page's load check sees it (lib/draft-boot.mjs).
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
	let response;
	try {
		response = await route.fetch();
	} catch {
		return route.abort( 'failed' ).catch( () => {} );
	}
	if ( 200 === response.status() ) {
		const body = await response.body();
		const headers = Object.fromEntries( Object.entries( response.headers() ).filter( ( [ k ] ) => ! DROP.has( k.toLowerCase() ) ) );
		fs.mkdirSync( dir, { recursive: true } );
		// Each half is renamed into place, the headers last, so a reader never takes a half-written copy.
		const tmp = `${ file }.${ process.pid }.tmp`;
		fs.writeFileSync( tmp, body );
		fs.renameSync( tmp, file );
		fs.writeFileSync( tmp, JSON.stringify( { url: request.url(), headers } ) );
		fs.renameSync( tmp, `${ file }.json` );
	}
	return route.fulfill( { response } );
}

// Serves a browser context's internet files from the kept copy, for a context that routes nothing else.
export const serveInternet = ( context, { hosts = INTERNET_HOSTS, dir } = {} ) => context.route( hosts, ( route ) => answerFromCopy( route, dir ?? folder() ).catch( () => {} ) );
