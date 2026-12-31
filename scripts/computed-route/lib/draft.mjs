// Serves a draft that exists only as local files (Fill step 1, FR-47-4): a static server on 127.0.0.1 at an ephemeral
// port, so the browser reads the draft as a real page with relative assets, directory indexes and correct content types.
// Nothing outside the folder is ever served, and close() leaves no port held.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { draftRuling, ruleDraftText } from '../../parity/lib/text-colour-ruling.mjs';

const SERVE_SCRIPT = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'tools', 'serve-draft.mjs' );

const TEXT = 'charset=utf-8';
const TYPES = {
	'.html': `text/html; ${ TEXT }`, '.htm': `text/html; ${ TEXT }`, '.css': `text/css; ${ TEXT }`,
	'.js': `text/javascript; ${ TEXT }`, '.mjs': `text/javascript; ${ TEXT }`, '.json': `application/json; ${ TEXT }`,
	'.map': `application/json; ${ TEXT }`, '.txt': `text/plain; ${ TEXT }`, '.xml': `application/xml; ${ TEXT }`,
	'.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
	'.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
	'.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
	'.wav': 'audio/wav', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
};

// The Content-Type for a file name; an unknown extension is application/octet-stream.
export const contentType = ( file ) => TYPES[ path.extname( file ).toLowerCase() ] || 'application/octet-stream';

const inside = ( root, file ) => file === root || file.startsWith( root + path.sep );

// Maps a request path to a file under `root` (a real path). Returns { file } for a file or directory entry that exists
// and lies inside root, { redirect } for a directory requested without its trailing slash, or { status } (400 for a bad
// escape, 403 for a path leaving root, 404 for nothing there). `index` names a file a folder without index.html serves.
export function resolveRequest( root, urlPath, index ) {
	let decoded;
	try {
		decoded = decodeURIComponent( urlPath.split( /[?#]/ )[ 0 ] );
	} catch {
		return { status: 400 };
	}
	if ( decoded.includes( '\0' ) ) {
		return { status: 400 };
	}
	const slashed = decoded.replace( /\\/g, '/' );
	const target = path.resolve( root, `.${ slashed.startsWith( '/' ) ? '' : '/' }${ slashed }` );
	if ( ! inside( root, target ) ) {
		return { status: 403 };
	}
	let real;
	try {
		real = fs.realpathSync( target );
	} catch {
		return { status: 404 };
	}
	// A symlink resolving outside the folder is a missing file, not a way out.
	if ( ! inside( root, real ) ) {
		return { status: 404 };
	}
	if ( ! fs.statSync( real ).isDirectory() ) {
		return { file: real };
	}
	if ( ! decoded.endsWith( '/' ) ) {
		return { redirect: `${ decoded }/` };
	}
	for ( const name of [ 'index.html', index ].filter( Boolean ) ) {
		const f = path.join( real, name );
		if ( fs.existsSync( f ) && fs.statSync( f ).isFile() && inside( root, fs.realpathSync( f ) ) ) {
			return { file: fs.realpathSync( f ) };
		}
	}
	return { status: 404 };
}

// One Range header against a file size: { start, end } or null when it cannot be satisfied.
function byteRange( header, size ) {
	const m = /^bytes=(\d*)-(\d*)$/.exec( String( header ).trim() );
	if ( ! m || ( '' === m[ 1 ] && '' === m[ 2 ] ) ) {
		return null;
	}
	const start = '' === m[ 1 ] ? Math.max( 0, size - Number( m[ 2 ] ) ) : Number( m[ 1 ] );
	const end = '' === m[ 1 ] || '' === m[ 2 ] ? size - 1 : Math.min( Number( m[ 2 ] ), size - 1 );
	return start > end || start >= size ? null : { start, end };
}

function respond( root, index, rule, req, res ) {
	if ( ! [ 'GET', 'HEAD' ].includes( req.method ) ) {
		res.writeHead( 405, { Allow: 'GET, HEAD' } ).end();
		return;
	}
	const hit = resolveRequest( root, req.url || '/', index );
	if ( hit.status ) {
		res.writeHead( hit.status ).end();
		return;
	}
	if ( hit.redirect ) {
		// Encoded, so a folder name outside Latin-1 is a valid header rather than a throw.
		res.writeHead( 301, { Location: encodeURI( hit.redirect ) } ).end();
		return;
	}
	// A file the site's text colour ruling changes is served as ruled (parity/lib/text-colour-ruling.mjs).
	const source = rule ? fs.readFileSync( hit.file ) : null;
	const text = source && source.toString( 'utf8' );
	const ruled = source && ruleDraftText( text, hit.file, rule );
	const body = source && ( ruled === text ? source : Buffer.from( ruled ) );
	const size = body ? body.length : fs.statSync( hit.file ).size;
	const headers = { 'Content-Type': contentType( hit.file ), 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
	const range = req.headers.range ? byteRange( req.headers.range, size ) : undefined;
	if ( null === range ) {
		res.writeHead( 416, { 'Content-Range': `bytes */${ size }` } ).end();
		return;
	}
	const [ status, start, end ] = range ? [ 206, range.start, range.end ] : [ 200, 0, size - 1 ];
	res.writeHead( status, { ...headers, 'Content-Length': String( size ? end - start + 1 : 0 ), ...( range ? { 'Content-Range': `bytes ${ start }-${ end }/${ size }` } : {} ) } );
	if ( 'HEAD' === req.method || ! size ) {
		res.end();
		return;
	}
	if ( body ) {
		res.end( body.subarray( start, end + 1 ) );
		return;
	}
	fs.createReadStream( hit.file, { start, end } ).on( 'error', () => res.destroy() ).pipe( res );
}

// The server's request listener: respond() guarded, so one request that throws (a file gone between its lookup and its read, a header
// Node refuses) is answered 500, or cut off when its answer had started, and never ends the process serving every other request.
export const requestHandler = ( root, index, rule = draftRuling( root ) ) => ( req, res ) => {
	try {
		respond( root, index, rule, req, res );
	} catch {
		res.headersSent ? res.destroy() : res.writeHead( 500 ).end();
	}
};

// Why a draft folder serves no page at its root, or null when it does: the root serves index.html, or `index` when one
// is named. A root with no page answers 404, so a reader that opens it matches nothing; the reason names the folder's
// `.dc.html` pages for --draft-index.
export function draftPageProblem( folder, index = null ) {
	const has = ( f ) => fs.existsSync( path.join( folder, f ) );
	if ( index ? has( index ) : has( 'index.html' ) ) {
		return null;
	}
	const pages = fs.existsSync( folder ) ? fs.readdirSync( folder ).filter( ( f ) => /\.dc\.html$/.test( f ) ) : [];
	const missing = index ? `the --draft-index file ${ JSON.stringify( index ) } is not in it` : 'it has no index.html';
	const named = pages.map( ( f ) => JSON.stringify( f ) ).join( ', ' ) || 'no .dc.html page in it';
	return `${ folder } serves no page at its root: ${ missing }; name its page with --draft-index (${ named })`;
}

// The folder, once it serves a page at its root; throws draftPageProblem's reason otherwise.
export function assertDraftPage( folder, index = null ) {
	const problem = draftPageProblem( folder, index );
	if ( problem ) {
		throw new Error( problem );
	}
	return folder;
}

// Serves `folder` on 127.0.0.1 at an ephemeral port (or `port` when given, for an address a person reuses). `index` names the file a folder without an index.html serves at its
// root (a handoff whose page is "Home.dc.html"). Returns { url, port, close }: url ends in a slash; close() ends every
// connection and resolves once the port is free, and may be called again.
export async function serveDraft( folder, { index = null, host = '127.0.0.1', port = 0 } = {} ) {
	const root = fs.existsSync( folder ) && fs.statSync( folder ).isDirectory() ? fs.realpathSync( folder ) : null;
	if ( ! root ) {
		throw new Error( `${ folder } is not a directory` );
	}
	const server = http.createServer( requestHandler( root, index ) );
	await new Promise( ( done, fail ) => server.once( 'error', fail ).listen( port, host, done ) );
	const bound = server.address().port;
	let closing = null;
	const close = () => {
		closing ||= new Promise( ( done ) => {
			server.close( () => done() );
			server.closeAllConnections();
		} );
		return closing;
	};
	return { url: `http://${ host }:${ bound }/`, port: bound, close };
}

// serveDraft in a child process (tools/serve-draft.mjs), with the same { url, port, close } and the child's state: `pid`, `alive()`
// (false once the child exited, whatever stopped it), `exit()` (its exit code or signal, null while it runs) and `exited` (resolves
// with that code or signal). A server in the caller's process answers only while that process's thread is free, and site-run.mjs proposes a surface synchronously (skeleton.mjs::proposeSurface,
// minutes on a large page) while other surfaces' Fills load the draft from it. On 2026-11-28 five of a Mama's run's Fills timed out
// on page.goto that way: the stalled request was the draft page itself, and one Fill run alone passed. close() ends the child and
// resolves once it exited; the child also stops when this process ends, because its stdin closes.
export function serveDraftApart( folder, { index = null, script = SERVE_SCRIPT } = {} ) {
	return new Promise( ( resolve, reject ) => {
		const child = spawn( process.execPath, [ script, folder, ...( index ? [ index ] : [] ) ], { stdio: [ 'pipe', 'pipe', 'pipe' ] } );
		const exited = new Promise( ( done ) => child.once( 'exit', ( code, signal ) => done( code ?? signal ) ) );
		let out = '';
		let err = '';
		child.stderr.on( 'data', ( d ) => ( err += d ) );
		child.stdout.on( 'data', ( d ) => {
			out += d;
			const url = out.match( /^serving (http:\/\/\S+\/)\r?$/m )?.[ 1 ];
			url && resolve( { url, port: Number( new URL( url ).port ), pid: child.pid, exited,
				alive: () => null === child.exitCode && null === child.signalCode,
				exit: () => child.exitCode ?? child.signalCode,
				close: () => {
					child.stdin.end();
					return exited.then( () => undefined );
				} } );
		} );
		exited.then( ( code ) => reject( new Error( `the draft server for ${ folder } stopped (exit ${ code }) before it served: ${ err.match( /^\w*Error: .*$/m )?.[ 0 ] || err.trim().split( /\r?\n/ ).pop() || 'no message' }` ) ) );
	} );
}

// One draft server per id (a run's draft folder and index), each asked for when a stage that reads the draft starts, so no stage relies on
// a process started hours before. `live( id, ...args )` gives it; `start( id, ...args )` starts one (serveDraftApart); a server whose child has exited is replaced, and `log( line )`
// says once which server stopped and when that was noticed. A start that failed keeps its rejection: the draft cannot be served, and
// starting it again would fail again. Callers noticing the same dead server together share one replacement. close() ends every server.
export function draftServerPool( { start, log } ) {
	const held = new Map();
	const live = async ( id, ...args ) => {
		held.has( id ) || held.set( id, start( id, ...args ) );
		const had = held.get( id );
		const server = await had;
		if ( false !== server.alive?.() ) {
			return server;
		}
		if ( held.get( id ) === had ) {
			held.set( id, start( id, ...args ) );
			log( `the draft server for ${ id } at ${ server.url } had stopped (exit ${ server.exit?.() }), noticed at ${ new Date().toISOString() }; a new one serves it` );
		}
		return held.get( id );
	};
	const close = () => Promise.all( [ ...held.values() ].map( ( p ) => p.then( ( s ) => s.close(), () => undefined ) ) );
	return { live, close };
}
