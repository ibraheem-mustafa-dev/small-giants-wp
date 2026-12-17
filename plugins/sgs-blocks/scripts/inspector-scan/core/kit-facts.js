'use strict';

/**
 * The built-in button kit's and the carousel dots kit's attribute wiring, for the rules that ask "does a control reach
 * this attribute?" and "does the render side read it?".
 *
 * A kit builds a block's attribute names from a prefix (`ctaColourBackground` is the kit's `ColourBackground` under
 * prefix `cta`): the shared panel (`BuiltinButtonPanel`, `CarouselDotsPanel`) writes it and the shared printer
 * (`sgs_button_kit_css`, `sgs_carousel_dots_css`) reads it, so neither the block's `edit.js` nor its `render.php` names it.
 * `scripts/wiring-fingerprint/kit_wiring.py` answers by the wiring gate's own rules (wf_button_kit): an attribute is
 * controlled (L2) when the block's editor mounts the kit's panel for its prefix, and rendered (L4, L5) when the block's
 * render path calls the kit's printer with that prefix. An attribute of a prefix the block never mounts or never prints
 * gets no credit.
 */

const path = require( 'path' );
const { execFileSync, execFile } = require( 'child_process' );

const PLUGIN_DIR = path.resolve( __dirname, '..', '..', '..' );
const SCRIPT = path.join( PLUGIN_DIR, 'scripts', 'wiring-fingerprint', 'kit_wiring.py' );
const cache = new Map();

/**
 * @param {string} blocksDir The `src/blocks` folder being scanned.
 * @return {Object} `{ '<block name>': { '<attribute>': [ 'L2', 'L4', ... ] } }`.
 */
/** @return {string[]} The Python commands to try, in order: $PYTHON, then the names Windows, Linux and the launcher use. */
function pythonCandidates() {
	return [ ...new Set( [ process.env.PYTHON, 'python', 'python3', 'py' ].filter( Boolean ) ) ];
}

/** @return {string[]} The arguments `kit_wiring.py` takes for the plugin that owns `blocksDir` (none for this plugin). */
function scriptArgs( blocksDir ) {
	const plugin = path.resolve( path.resolve( blocksDir ), '..', '..' );
	return plugin === PLUGIN_DIR ? [ SCRIPT ] : [ SCRIPT, plugin ];
}

function kitFacts( blocksDir ) {
	const key = path.resolve( blocksDir );
	if ( ! cache.has( key ) ) {
		const args = scriptArgs( key );
		let out = null;
		for ( const python of pythonCandidates() ) {
			try {
				out = execFileSync( python, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: [ 'ignore', 'pipe', 'pipe' ] } );
				break;
			} catch ( e ) {
				if ( 'ENOENT' === e.code ) {
					continue; // no such command on this machine: the next name
				}
				throw new Error( `kit_wiring.py failed under ${ python }: ${ String( e.stderr || e.message ).trim().slice( -400 ) }` );
			}
		}
		if ( null === out ) {
			throw new Error( `kit_wiring.py needs Python: none of ${ pythonCandidates().join( ', ' ) } is on the PATH (set PYTHON)` );
		}
		cache.set( key, JSON.parse( out ) );
	}
	return cache.get( key );
}

/**
 * Starts `kit_wiring.py` now, without waiting, so the scan can run another slow child process beside it (rule 34's dump,
 * `prefetchDumpRows`); `run.js` awaits both before the rules run. On success the facts are cached exactly as `kitFacts` caches them.
 * On any failure nothing is cached: `kitFacts` then runs the script itself and raises the failure as it always did.
 *
 * @param {string} blocksDir The `src/blocks` folder being scanned.
 * @return {Promise<void>} Resolves when the script has finished, never rejects.
 */
function prefetchKitFacts( blocksDir ) {
	const key = path.resolve( blocksDir );
	if ( cache.has( key ) ) {
		return Promise.resolve();
	}
	const args = scriptArgs( key );
	const attempt = ( names ) => new Promise( ( resolve ) => {
		if ( 0 === names.length ) {
			resolve();
			return;
		}
		execFile( names[ 0 ], args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, ( error, stdout ) => {
			if ( error && 'ENOENT' === error.code ) {
				resolve( attempt( names.slice( 1 ) ) ); // no such command on this machine: the next name
				return;
			}
			if ( ! error && ! cache.has( key ) ) {
				try {
					cache.set( key, JSON.parse( stdout ) );
				} catch ( e ) {
					// left to kitFacts, which runs the script again and raises the same failure itself
				}
			}
			resolve();
		} );
	} );
	return attempt( pythonCandidates() );
}

/** @return {string[]} The kit's links for one attribute, [] when no kit wires it. */
function kitLinks( blocksDir, blockName, attr ) {
	return kitFacts( blocksDir )[ blockName ]?.[ attr ] || [];
}

/** Whether a kit's panel offers a control for the attribute (L2). */
function kitControls( blocksDir, blockName, attr ) {
	return kitLinks( blocksDir, blockName, attr ).includes( 'L2' );
}

/** Whether a kit's printer reads the attribute on the render side (L4). */
function kitRenders( blocksDir, blockName, attr ) {
	return kitLinks( blocksDir, blockName, attr ).includes( 'L4' );
}

module.exports = { kitFacts, prefetchKitFacts, kitControls, kitRenders, pythonCandidates };
