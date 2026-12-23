#!/usr/bin/env node
// The draft's add-to-bag message into the site's toast tokens and words (Spec 48 FR-48-87, lib/draft-toast.mjs): opens the served draft at
// each width, presses the draft's own add-to-bag button (lib/draft-add-press.mjs), reads the message that appears, and writes into --out
//   theme-snapshot.patch.json   `settings.custom.toast.*`, the keys the theme extractor lays over the client's snapshot (`--patch`)
//   site-options.json           `sgs_cart_line_summary` { addedToBag }, the file `site-build.mjs --promote-options` promotes
//   toast-read.json             each width's read and the mapper's notes and unmapped rows
// Nothing is written to a site: the files are inputs for the next snapshot extraction and site build. site-run.mjs's toast stage
// (lib/site-run-toast.mjs) runs the same read and write on the run's draft pages.
//   node scripts/computed-route/toast-read.mjs <client> --draft <origin and page> --out <folder> [--widths 1440,768,375]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const chromium = { launch: async ( ...a ) => { const { chromium: real } = await import( 'playwright' ); return real.launch( ...a ); } }; // loaded when a browser is first opened
import { TOAST_PROPS } from './lib/draft-toast.mjs';
import { observeAdd } from './lib/draft-add-press.mjs';
import { applyStateRoute } from './lib/state-route.mjs';
import { toastOf, writeToastFiles } from './lib/site-run-toast.mjs';
import { loadSnapshot } from './lib/normalise.mjs';
import { LINE_SOURCES } from './lib/fill-declared.mjs';
import { gotoRetrying } from './lib/goto-retry.mjs';
import { loadDraft } from './lib/draft-boot.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );
const flag = ( name, fallback = null ) => {
	const i = process.argv.indexOf( name );
	return i > -1 ? process.argv[ i + 1 ] : fallback;
};

// Reads the toast at each width; the first width's tokens are the site's (a toast has one look), the other widths are checked against it.
export async function readToast( { draft, widths = [ 1440, 768, 375 ], browser = null } ) {
	const own = browser ?? await chromium.launch( { headless: true } );
	const reads = {};
	try {
		for ( const width of widths ) {
			const page = await ( await own.newContext( { viewport: { width, height: 900 } } ) ).newPage();
			await loadDraft( page, async () => { await gotoRetrying( page, draft, { waitUntil: 'load' } ); }, { what: `toast read ${ width }px`, log: console.log } );
			await applyStateRoute( page );
			await page.waitForTimeout( 3000 );
			const seen = await observeAdd( page, { props: TOAST_PROPS, lines: false, lineSources: LINE_SOURCES } );
			reads[ width ] = seen.found && seen.read ? { found: true, called: seen.pressed, read: seen.read } : { found: false, why: seen.why || `pressing "${ seen.pressed }" showed no message` };
			await page.context().close();
		}
	} finally {
		browser || await own.close();
	}
	return reads;
}

async function main() {
	const client = process.argv[ 2 ];
	const draft = flag( '--draft' );
	const out = flag( '--out' );
	if ( ! client || client.startsWith( '--' ) || ! draft || ! out ) {
		console.error( 'usage: node scripts/computed-route/toast-read.mjs <client> --draft <url of the served draft page> --out <folder> [--widths 1440,768,375]' );
		process.exit( 2 );
	}
	const widths = flag( '--widths', '1440,768,375' ).split( ',' ).map( Number );
	const reads = await readToast( { draft, widths } );
	const snapFile = path.join( REPO, 'sites', client, 'theme-snapshot.json' );
	const snapshot = fs.existsSync( snapFile ) ? loadSnapshot( snapFile ) : null;
	const result = toastOf( { reads, widths, snapshot } );
	writeToastFiles( { out, reads, result } );
	console.log( result.notes.join( '\n' ) );
	result.unmapped.forEach( ( u ) => console.log( `UNMAPPED ${ u.property }: ${ u.value } (${ u.reason })` ) );
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	await main();
}
