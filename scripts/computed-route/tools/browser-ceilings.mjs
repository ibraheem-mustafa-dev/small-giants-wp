// Generous browser ceilings for the route's test processes. `tools/run-tests.mjs` starts every test file with `--import` of this file, which
// gives each Chromium context and page a navigation ceiling of 180 s and an action ceiling of 120 s (Playwright's defaults, 30 s, are what a
// page load, a click or a wait for an element is allowed on an idle machine; a busy machine can take longer and a test then fails on the
// clock, not on what it checks). A call returns the moment its page or element is ready, so the ceiling only costs time when something
// really hangs, and an explicit `{ timeout }` on a call still wins. Covers the route's own Playwright and the plugin's (loaded by
// scripts/wp-build-page.js and the walker); a worker process a test spawns is not covered.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NAVIGATION_MS = 180000;
export const ACTION_MS = 120000;
const MARK = Symbol.for( 'sgs.browserCeilings' );

// Sets the ceilings on one context or page.
const ceil = ( target, ms ) => {
	target.setDefaultNavigationTimeout( ms.navigationMs );
	target.setDefaultTimeout( ms.actionMs );
	return target;
};

// Wraps the ways a browser type hands out browsers and contexts so each context and page it makes carries the ceilings. Wraps once; a
// second call only changes the ceilings the wrappers use.
export function applyCeilings( browserType, limits = { navigationMs: NAVIGATION_MS, actionMs: ACTION_MS } ) {
	const wrapped = !! browserType[ MARK ];
	browserType[ MARK ] = limits;
	if ( wrapped ) {
		return browserType;
	}
	const ms = { get navigationMs() { return browserType[ MARK ].navigationMs; }, get actionMs() { return browserType[ MARK ].actionMs; } };
	const wrapBrowser = ( browser ) => {
		const newContext = browser.newContext.bind( browser );
		const newPage = browser.newPage.bind( browser );
		browser.newContext = async ( ...a ) => ceil( await newContext( ...a ), ms );
		browser.newPage = async ( ...a ) => ceil( await newPage( ...a ), ms );
		return browser;
	};
	const launch = browserType.launch.bind( browserType );
	browserType.launch = async ( ...a ) => wrapBrowser( await launch( ...a ) );
	for ( const name of [ 'connect', 'connectOverCDP' ] ) {
		if ( 'function' === typeof browserType[ name ] ) {
			const original = browserType[ name ].bind( browserType );
			browserType[ name ] = async ( ...a ) => wrapBrowser( await original( ...a ) );
		}
	}
	const persistent = browserType.launchPersistentContext.bind( browserType );
	browserType.launchPersistentContext = async ( ...a ) => ceil( await persistent( ...a ), ms );
	return browserType;
}

// The preload itself: patch every Playwright this checkout has installed.
const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
for ( const folder of [ ROUTE, path.resolve( ROUTE, '..', '..', 'plugins', 'sgs-blocks' ) ] ) {
	try {
		applyCeilings( createRequire( path.join( folder, 'package.json' ) )( 'playwright' ).chromium );
	} catch {
		// Not installed here: a test that needs it fails with its own message (tools/run-tests.mjs::driverProblems names it first).
	}
}
