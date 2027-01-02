// Layout trees: read, write, ref classes, setting writes, and the live-site safety guard (R-47-11).
// A tree is wp-build-page.js's input: an array of { name, attributes, innerBlocks } nodes.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { assertSiteContact } from './site-contact.mjs';
import { deepMerge } from './deep-merge.mjs';
import { frameworkDbPath, sharedFrameworkDbPath } from './framework-db.mjs';

export const REF_PREFIX = 'cr-ref-';

// R-47-11: never written, whatever a manifest says. Canary homepage and posts page, and the motion-QA fixtures.
export const FORBIDDEN_POSTS = [ 2742, 2741, 2103, 2109, 2113, 2603, 2740, 3037, 5223, 5226, 5229, 5395 ];

export function readTree( file ) {
	const t = JSON.parse( fs.readFileSync( path.resolve( file ), 'utf8' ) );
	if ( ! Array.isArray( t ) ) {
		throw new Error( `${ file }: a tree is an array of blocks` );
	}
	return t;
}

export function writeTree( file, tree ) {
	fs.writeFileSync( path.resolve( file ), JSON.stringify( tree, null, 2 ) + '\n' );
}

// Depth-first walk: fn( node, index, parent ). The index is the node's depth-first position, the ref number.
export function walk( tree, fn ) {
	let i = 0;
	const go = ( nodes, parent ) => nodes.forEach( ( n ) => {
		fn( n, i++, parent );
		go( n.innerBlocks || [], n );
	} );
	go( tree, null );
}

const classes = ( n ) => String( n.attributes?.className || '' ).split( /\s+/ ).filter( Boolean );
export const refOf = ( n ) => classes( n ).find( ( c ) => c.startsWith( REF_PREFIX ) ) || null;

// Adds cr-ref-<surface>-<n> to every node that lacks a ref, appended to its className. n continues past the
// highest number the surface already uses, so a node added to a numbered tree never takes a number in use (its
// depth-first index can belong to the node it pushed down); on an unnumbered tree that is the depth-first index.
// Returns how many nodes it marked.
export function addRefs( tree, surface ) {
	const prefix = `${ REF_PREFIX }${ surface }-`;
	let next = 0;
	walk( tree, ( n ) => {
		const ref = refOf( n );
		const k = ref && ref.startsWith( prefix ) ? Number( ref.slice( prefix.length ) ) : NaN;
		if ( Number.isInteger( k ) && k >= next ) {
			next = k + 1;
		}
	} );
	let added = 0;
	walk( tree, ( n ) => {
		if ( refOf( n ) ) {
			return;
		}
		n.attributes = n.attributes || {};
		n.attributes.className = [ ...classes( n ), `${ prefix }${ next++ }` ].join( ' ' );
		added++;
	} );
	return added;
}

// Removes every ref class (a site's final build); a className left empty is dropped.
export function stripRefs( tree ) {
	walk( tree, ( n ) => {
		if ( ! n.attributes || undefined === n.attributes.className ) {
			return;
		}
		const rest = classes( n ).filter( ( c ) => ! c.startsWith( REF_PREFIX ) );
		if ( rest.length ) {
			n.attributes.className = rest.join( ' ' );
		} else {
			delete n.attributes.className;
		}
	} );
	return tree;
}

export function nodeByRef( tree, ref ) {
	let hit = null;
	walk( tree, ( n ) => {
		if ( ! hit && refOf( n ) === ref ) {
			hit = n;
		}
	} );
	return hit;
}

const isObj = ( v ) => v && typeof v === 'object' && ! Array.isArray( v );

// Applies one resolver write to a node: 'deep' merges into what is there (other tiers and sides are kept), 'replace'
// sets the value. Returns { before, after } for the report.
export function setAttr( node, write ) {
	node.attributes = node.attributes || {};
	const before = node.attributes[ write.attr ];
	const after = 'deep' === write.merge && isObj( write.value ) ? deepMerge( before, write.value ) : write.value;
	node.attributes[ write.attr ] = after;
	return { before: undefined === before ? null : before, after };
}

// The manifests that name writable targets. calibration-targets.json: { site: { envFile, envKey, postId, posts? } };
// surfaces.json: { surface: { envFile, target: { postId } | { templatePart } | { template } } }.
export function writableTargets( { calibrationTargets = {}, surfaces = {} } ) {
	const posts = new Set();
	const templates = new Set();
	for ( const c of Object.values( calibrationTargets ) ) {
		[ c.postId, ...Object.values( c.posts || {} ) ].filter( Boolean ).forEach( ( p ) => posts.add( Number( p ) ) );
	}
	for ( const s of Object.values( surfaces ) ) {
		if ( s.target?.postId ) {
			posts.add( Number( s.target.postId ) );
		}
		const slug = s.target?.templatePart || s.target?.template;
		if ( slug ) {
			templates.add( slug );
		}
	}
	return { posts, templates };
}

// R-47-11: throws unless the target is in a manifest and never a forbidden post. target: { postId } | { templatePart } | { template }.
export function assertWritable( target, manifests ) {
	const { posts, templates } = writableTargets( manifests );
	if ( target.postId ) {
		const id = Number( target.postId );
		if ( FORBIDDEN_POSTS.includes( id ) ) {
			throw new Error( `R-47-11: post ${ id } is the canary homepage, posts page or a motion-QA fixture; never written` );
		}
		if ( ! posts.has( id ) ) {
			throw new Error( `R-47-11: post ${ id } is in neither calibration-targets.json nor surfaces.json` );
		}
		return true;
	}
	const slug = target.templatePart || target.template;
	if ( slug && templates.has( slug ) ) {
		return true;
	}
	throw new Error( `R-47-11: target ${ JSON.stringify( target ) } is in neither manifest` );
}

// The command lines among `lines` that run a deploy or a framework reseed: a Python process whose script (the first
// argument after the interpreter) is build-deploy.py, sgs-update*.py or a seed-/seed_ script. A word in another script's
// arguments (render-check.py's `--seed-step`) is no reseed. A `build-deploy.py --gate-only` run is not a deploy: it builds
// and gates in its own worktree and stops, uploading nothing and contacting no target, so it holds nothing here unless it
// also carries `--editor-check`, which overwrites a local mirror's plugin and theme.
const PYTHON_SCRIPT = /^"?[^"\s]*python[^"\s]*"?\s+"?([^"\s]+)/i;
const scriptOf = ( l ) => String( PYTHON_SCRIPT.exec( l )?.[ 1 ] || '' ).split( /[\\/]/ ).pop().toLowerCase();
// The option with which build-deploy.py opens a local copy in the block editor.
const EDITOR_CHECK = /\s--editor-check(?=[\s=]|$)/;
export function busyCommands( lines ) {
	return String( lines || '' ).split( /\r?\n/ ).map( ( l ) => l.trim() ).filter( ( l ) => {
		const name = scriptOf( l );
		if ( 'build-deploy.py' === name && /\s--gate-only(?=\s|$)/.test( l ) && ! EDITOR_CHECK.test( l ) ) {
			return false;
		}
		return /^(?:build-deploy\.py|sgs-update[\w-]*\.py|seed[-_][\w-]*\.py)$/.test( name );
	} );
}

// The database a reseed process writes, read from the nearest of itself and its ancestors that names one, else the shared
// database. `sgs-update-v2.py --db <copy>` hands the copy to the seeders it starts through $SGS_FRAMEWORK_DB, which no
// process list shows, so a seeder is judged by its parent's line. Only a reseed process's own `--db` counts: a shell's
// command line is a whole script, and a `--db` there may belong to another command in it. A shell counts only for a
// shell-wide setting (`export SGS_FRAMEWORK_DB=`, PowerShell's `$env:SGS_FRAMEWORK_DB =`), which every later command
// inherits; a one-command prefix (`SGS_FRAMEWORK_DB=x npm run build`) may cover another command, so it is not read and the
// reseed counts as writing the shared database. procs: { pid, ppid, cmd }; byPid maps pid to proc.
const DB_FLAG = /\s--db(?:\s+|=)("[^"]+"|'[^']+'|[^\s"';&|]+)/i;
const DB_ENV = /(?:\bexport\s+|\$env:)SGS_FRAMEWORK_DB\s*=\s*("[^"]+"|'[^']+'|[^\s"';&|]+)/i;
export function reseedTarget( proc, byPid, sharedDb ) {
	const seen = new Set();
	for ( let p = proc; p && ! seen.has( p.pid ); p = byPid.get( p.ppid ) ) {
		seen.add( p.pid );
		const m = ( busyCommands( p.cmd ).length ? DB_FLAG.exec( p.cmd ) : null ) || DB_ENV.exec( p.cmd || '' );
		if ( m ) {
			return m[ 1 ].replace( /^["']|["']$/g, '' );
		}
	}
	return sharedDb;
}

// Case and slashes ignored, so a false "same" only ever holds a run back.
const samePath = ( a, b ) => {
	const n = ( p ) => path.resolve( String( p ) ).replace( /\\/g, '/' ).toLowerCase();
	return n( a ) === n( b );
};

// R-47-11: the command lines among `procs` ({ pid, ppid, cmd }) that can change what this process reads: every deploy
// busyCommands names, and a reseed whose database (reseedTarget) is ownDb. A reseed of another database copy (a builder
// proving a fix on its own copy) changes nothing this process reads, so it holds nothing. build-deploy.py writes hosted sites,
// so where the site read is a local copy (hosted false) it holds nothing, unless it also opens a local copy in the editor.
export function busyProcesses( procs, ownDb, sharedDb, { hosted = true } = {} ) {
	const byPid = new Map( procs.map( ( p ) => [ p.pid, p ] ) );
	return procs.filter( ( p ) => busyCommands( p.cmd ).length
		&& ( 'build-deploy.py' === scriptOf( p.cmd.trim() ) ? hosted || EDITOR_CHECK.test( p.cmd ) : samePath( reseedTarget( p, byPid, sharedDb ), ownDb ) ) )
		.map( ( p ) => p.cmd.trim() );
}

// Windows PowerShell's `ConvertTo-Json -Compress` output of Win32_Process rows as { pid, ppid, cmd }. It leaves some
// control characters in a command line raw (a \x1a in another session's script stopped a Solve on 2026-12-09), which
// JSON.parse refuses, so every control character is escaped first; compressed output has none outside its strings.
export function parseWinProcesses( out ) {
	const json = String( out || '' ).trim().replace( /[\u0000-\u001f]/g, ( c ) => `\\u${ c.charCodeAt( 0 ).toString( 16 ).padStart( 4, '0' ) }` );
	return [].concat( JSON.parse( json || '[]' ) ).map( ( r ) => ( { pid: r.ProcessId, ppid: r.ParentProcessId, cmd: r.CommandLine || '' } ) );
}

// Every process on this machine as { pid, ppid, cmd }.
function localProcesses() {
	if ( 'win32' === process.platform ) {
		// Full path: a Git Bash parent leaves PowerShell off PATH.
		return parseWinProcesses( execFileSync( path.join( process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe' ), [ '-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress' ], { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024 } ) );
	}
	return execFileSync( 'ps', [ '-eo', 'pid=,ppid=,args=' ], { encoding: 'utf8' } ).split( /\r?\n/ ).map( ( l ) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec( l ) ).filter( Boolean )
		.map( ( m ) => ( { pid: Number( m[ 1 ] ), ppid: Number( m[ 2 ] ), cmd: m[ 3 ] } ) );
}

// R-47-11: no deploy or reseed running on the host. build-deploy.py keeps no lock file, so this reads the host's
// process list for its tar/rsync/wp steps and the local one for a running build-deploy.py (when the site read is a hosted
// one) or a reseed of this process's framework database (busyProcesses).
export function assertQuiet( sshArgs = [ '-i', path.join( process.env.HOME || process.env.USERPROFILE, '.ssh', 'id_ed25519' ), '-p', '65002', '-o', 'ConnectTimeout=20', 'u945238940@141.136.39.73' ], run = execFileSync ) {
	// sshArgs null: a local mirror, no remote host to check.
	null !== sshArgs && assertSiteContact( { readOnly: true } );
	const remote = null === sshArgs ? '' : run( 'ssh', [ ...sshArgs, "ps -eo args | grep -E '^(tar|rsync) ' | grep -v grep || true" ], { encoding: 'utf8', timeout: 60000 } ).trim();
	if ( remote ) {
		throw new Error( `R-47-11: the host is busy (a deploy is unpacking):\n${ remote }` );
	}
	const local = busyProcesses( localProcesses(), frameworkDbPath(), sharedFrameworkDbPath(), { hosted: null !== sshArgs } ).join( '\n' );
	if ( local ) {
		throw new Error( `R-47-11: a deploy or reseed is running on this machine:\n${ local }` );
	}
	return true;
}


// Every ref with the refs of its ancestors (not itself), nearest last: the regression guard explains a row by a
// pinned write on an ancestor before blaming the row's own node.
export function refAncestors( tree ) {
	const out = new Map();
	const go = ( nodes, chain ) => nodes.forEach( ( n ) => {
		const r = refOf( n );
		if ( r ) {
			out.set( r, chain );
		}
		go( n.innerBlocks || [], r ? [ ...chain, r ] : chain );
	} );
	go( tree, [] );
	return out;
}
