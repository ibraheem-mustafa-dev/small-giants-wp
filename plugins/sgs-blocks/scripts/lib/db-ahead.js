'use strict';
/**
 * db-ahead.js: the Node twin of db_ahead.py, for a Node gate to ask whether the framework DB is ahead of this branch.
 *
 * db_ahead.py decides, and names the blocks the branch changed; this file only runs `python db_ahead.py --json` and wraps
 * the answer. A gate that cannot get an answer counts every finding, as it did before.
 *
 *   const { branchScope } = require( '../lib/db-ahead' );
 *   const scope = branchScope();
 *   const counted = findings.filter( ( f ) => scope.covers( f.block ) );
 *   if ( scope.dbAhead ) console.log( scope.line( 'gate-name', findings.length - counted.length, 'finding(s)' ) );
 */
const path = require( 'path' );
const { spawnSync } = require( 'child_process' );

const SCRIPT = path.join( __dirname, 'db_ahead.py' );

function wrap( raw ) {
	const touched = new Set( raw.touched || [] );
	const globalPaths = raw.globalPaths || [];
	const dbAhead = raw.mode === 'db-ahead';
	return {
		mode: raw.mode,
		behind: raw.behind || 0,
		dbAhead,
		touched,
		globalPaths,
		// A finding's block is a slug (`sgs/accordion`), a folder name (`accordion`) or null (not about one block).
		covers( block ) {
			if ( ! dbAhead || globalPaths.length || ! block ) return true;
			return touched.has( block ) || touched.has( String( block ).split( '/' ).pop() );
		},
		line( gate, aside, what ) {
			return `[${ gate }] the framework DB is ahead of this branch (${ this.behind } commit(s) of origin/main are not in it): ${ aside } ${ what } on blocks this branch has not changed set aside. Rebase onto origin/main to compare everything.`;
		},
	};
}

function branchScope() {
	const result = spawnSync( 'python', [ SCRIPT, '--json' ], { encoding: 'utf8', timeout: 60000 } );
	if ( result.status !== 0 || ! result.stdout ) {
		return wrap( { mode: 'unknown' } );
	}
	try {
		return wrap( JSON.parse( result.stdout ) );
	} catch ( e ) {
		return wrap( { mode: 'unknown' } );
	}
}

module.exports = { branchScope, wrap };
