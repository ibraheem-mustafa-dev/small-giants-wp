// node --test plugins/sgs-blocks/scripts/inspector-scan/tests/prefetch.test.mjs
// run.js starts the two slow child processes of a scan (rule 21's kit_wiring.py through core/kit-facts.js, rule 34's
// `check-dead-controls.js --dump-json`) before the rules run, so they overlap each other and the source parsing. A started
// child must leave the same cache the synchronous path leaves, and a failed one must leave nothing cached so the rule's own
// run still raises the failure. Each test loads fresh copies of the modules around a stubbed child_process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import childProcess from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire( import.meta.url );
const HERE = path.dirname( new URL( import.meta.url ).pathname.replace( /^\/([A-Z]:)/, '$1' ) );
const BLOCKS = path.resolve( HERE, '..', '..', '..', 'src', 'blocks' );
const KIT_FACTS = require.resolve( '../core/kit-facts.js' );
const RULE_34 = require.resolve( '../rules/34-declared-attr-unrendered.js' );
const MEDIA_FACTS = require.resolve( '../core/media-facts.js' );

/** Fresh copies of the modules, loaded while `child_process` holds the given stubs. */
function loadWith( stubs ) {
	const saved = { execFileSync: childProcess.execFileSync, execFile: childProcess.execFile };
	Object.assign( childProcess, stubs );
	delete require.cache[ KIT_FACTS ];
	delete require.cache[ RULE_34 ];
	delete require.cache[ MEDIA_FACTS ]; // it destructures child_process too, so it must not keep an earlier test's stub
	try {
		return { kit: require( '../core/kit-facts.js' ), rule34: require( '../rules/34-declared-attr-unrendered.js' ) };
	} finally {
		Object.assign( childProcess, saved );
	}
}

const dumpRows = [ { block: 'sgs/x', attr: 'a', renderConsumed: true, exempt: false, exemptReason: null } ];
const ctx34 = {
	blocksDir: BLOCKS,
	json: () => ( { ok: true, data: { name: 'sgs/x', attributes: { a: { type: 'string' } } } } ),
};
const block34 = { slug: 'sgs/x', tail: 'x' };
const isDump = ( args ) => args.includes( '--dump-json' );
const realSync = childProcess.execFileSync;
/** A stand-in for execFileSync that refuses the one script a test says must not run synchronously and runs everything else. */
const noKitWiring = ( cmd, args, ...rest ) => {
	if ( args.some( ( a ) => String( a ).endsWith( 'kit_wiring.py' ) ) ) throw new Error( 'ran synchronously' );
	return realSync( cmd, args, ...rest );
};

test( 'kit facts started early are cached, so the rule never runs kit_wiring.py itself', async () => {
	const { kit } = loadWith( { execFileSync: noKitWiring } );
	await kit.prefetchKitFacts( BLOCKS );
	const facts = kit.kitFacts( BLOCKS );
	assert.ok( facts[ 'sgs/buybox' ]?.addToCartColourBackground?.includes( 'L2' ), 'the kit facts come back from the early start' );
} );

test( 'MUST FAIL without the early start: the same stub makes kitFacts run the script itself', () => {
	const { kit } = loadWith( { execFileSync: noKitWiring } );
	assert.throws( () => kit.kitFacts( BLOCKS ), /ran synchronously/ );
} );

test( 'a kit_wiring.py that fails early caches nothing, so kitFacts raises the failure itself', async () => {
	const { kit } = loadWith( {} );
	const before = process.env.PYTHON;
	process.env.PYTHON = process.execPath; // node cannot run a Python script: the command exists and fails, as a broken install would
	try {
		await kit.prefetchKitFacts( BLOCKS ); // resolves, never rejects
		assert.throws( () => kit.kitFacts( BLOCKS ), /kit_wiring\.py failed/ );
	} finally {
		if ( undefined === before ) {
			delete process.env.PYTHON;
		} else {
			process.env.PYTHON = before;
		}
	}
} );

test( 'the dead-controls dump started early is cached, so rule 34 never runs it itself', async () => {
	const real = realSync;
	const { rule34 } = loadWith( {
		execFile: ( cmd, args, opts, cb ) => cb( null, JSON.stringify( dumpRows ), '' ),
		execFileSync: ( cmd, args, ...rest ) => {
			if ( isDump( args ) ) throw new Error( 'ran synchronously' );
			return real( cmd, args, ...rest );
		},
	} );
	await rule34.prefetch( ctx34 );
	const findings = rule34.run( ctx34, block34 );
	assert.equal( findings.filter( ( f ) => 'producer-failure' === f.kind ).length, 0, JSON.stringify( findings ) );
} );

test( 'MUST FAIL without the early start: rule 34 then runs the stubbed dump and reports its failure', () => {
	const real = realSync;
	const { rule34 } = loadWith( {
		execFileSync: ( cmd, args, ...rest ) => {
			if ( isDump( args ) ) throw new Error( 'ran synchronously' );
			return real( cmd, args, ...rest );
		},
	} );
	const findings = rule34.run( ctx34, block34 );
	assert.equal( findings.filter( ( f ) => 'producer-failure' === f.kind ).length, 1 );
} );

test( 'a dump that fails or is empty early caches nothing, so rule 34 still reports the failure', async () => {
	const real = realSync;
	for ( const answer of [ [ new Error( 'boom' ), '' ], [ null, '[]' ], [ null, 'not json' ] ] ) {
		const { rule34 } = loadWith( {
			execFile: ( cmd, args, opts, cb ) => cb( answer[ 0 ], answer[ 1 ], '' ),
			execFileSync: ( cmd, args, ...rest ) => {
				if ( isDump( args ) ) return answer[ 1 ];
				return real( cmd, args, ...rest );
			},
		} );
		await rule34.prefetch( ctx34 );
		const findings = rule34.run( ctx34, block34 );
		assert.equal( findings.filter( ( f ) => 'producer-failure' === f.kind ).length, 1, `${ answer[ 1 ] }: ${ JSON.stringify( findings ) }` );
	}
} );
