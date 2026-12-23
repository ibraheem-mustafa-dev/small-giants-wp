// Generous browser ceilings for the route's test processes. `tools/run-tests.mjs` starts every test file with `--import` of this file, which
// gives each Chromium context and page a navigation ceiling of 180 s and an action ceiling of 120 s (Playwright's defaults, 30 s, are what a
// page load, a click or a wait for an element is allowed on an idle machine; a busy machine can take longer and a test then fails on the
// clock, not on what it checks). A call returns the moment its page or element is ready, so the ceiling only costs time when something
// really hangs, and an explicit `{ timeout }` on a call still wins. Covers the route's own Playwright and the plugin's (loaded by
// scripts/wp-build-page.js and the walker); a worker process a test spawns is not covered.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import './temp-cleanup.mjs'; // a test process removes the temporary folders it makes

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

// The preload itself. It loads no Playwright: loading it costs about a second, and most test files open no browser. Instead each
// Playwright install gets the ceilings as the process loads it (`require` or `import`, the route's copy or the plugin's): every way in
// goes through playwright-core's CommonJS entry, whose source gains one closing line that hands its `chromium` to applyCeilings.
const APPLY = Symbol.for( 'sgs.applyCeilings' );
const ENTRY = /\/node_modules\/playwright-core\/index\.js$/;
if ( ! globalThis[ APPLY ] ) {
	globalThis[ APPLY ] = applyCeilings;
	registerHooks( {
		load( url, context, nextLoad ) {
			const loaded = nextLoad( url, context );
			if ( ! ENTRY.test( url ) ) {
				return loaded;
			}
			const source = String( loaded.source ?? readFileSync( fileURLToPath( url ), 'utf8' ) );
			return { ...loaded, source: `${ source }\n;globalThis[ Symbol.for( 'sgs.applyCeilings' ) ]( module.exports.chromium );\n` };
		},
	} );
}
