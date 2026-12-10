#!/usr/bin/env node
// The draft's add-to-bag message into the site's toast tokens and words (Spec 48 FR-48-87, lib/draft-toast.mjs): opens the served draft at
// each width, performs the draft's add-to-bag handler, reads the message that appears, and writes into --out
//   theme-snapshot.patch.json   `settings.custom.toast.*`, the keys the theme extractor lays over the client's snapshot (`--patch`)
//   site-options.json           `sgs_cart_line_summary` { addedToBag }, the file `site-build.mjs --promote-options` promotes
//   toast-read.json             each width's read and the mapper's notes and unmapped rows
// Nothing is written to a site: the files are inputs for the next snapshot extraction and site build.
//   node scripts/computed-route/toast-read.mjs <client> --draft <origin and page> --out <folder> [--widths 1440,768,375]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { addHandlerPatterns, readToastInPage, TOAST_PROPS, toastTokens } from './lib/draft-toast.mjs';
import { loadSnapshot } from './lib/normalise.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );
const flag = ( name, fallback = null ) => {
	const i = process.argv.indexOf( name );
	return i > -1 ? process.argv[ i + 1 ] : fallback;
};

// Reads the toast at each width; the first width's tokens are the site's (a toast has one look), the other widths are checked against it.
export async function readToast( { draft, widths = [ 1440, 768, 375 ], browser = null } ) {
	const own = browser ?? await chromium.launch( { headless: true } );
	const patterns = addHandlerPatterns();
	const reads = {};
	try {
		for ( const width of widths ) {
			const page = await ( await own.newContext( { viewport: { width, height: 900 } } ) ).newPage();
			await page.goto( draft, { waitUntil: 'load' } );
			await page.waitForTimeout( 3000 );
			reads[ width ] = await page.evaluate( readToastInPage, { patterns, props: TOAST_PROPS } );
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
	const first = reads[ widths[ 0 ] ];
	const result = first?.found ? toastTokens( { read: first.read, snapshot } ) : { tokens: {}, words: null, notes: [ `the draft's add-to-bag message could not be read: ${ first?.why }` ], unmapped: [] };
	for ( const w of widths.slice( 1 ) ) {
		const other = reads[ w ]?.found ? toastTokens( { read: reads[ w ].read, snapshot } ) : null;
		const differs = other && JSON.stringify( other.tokens ) !== JSON.stringify( result.tokens );
		differs && result.notes.push( `at ${ w }px the toast reads differently from ${ widths[ 0 ] }px (${ JSON.stringify( other.tokens ) }): the tokens are site-wide, so the first width's are written` );
	}
	fs.mkdirSync( out, { recursive: true } );
	Object.keys( result.tokens ).length && fs.writeFileSync( path.join( out, 'theme-snapshot.patch.json' ), `${ JSON.stringify( { settings: { custom: { toast: result.tokens } } }, null, 2 ) }\n` );
	result.words && fs.writeFileSync( path.join( out, 'site-options.json' ), `${ JSON.stringify( { option: 'sgs_cart_line_summary', records: [ 'draft add-to-bag message' ], value: { addedToBag: result.words } }, null, 2 ) }\n` );
	fs.writeFileSync( path.join( out, 'toast-read.json' ), `${ JSON.stringify( { reads, ...result }, null, 1 ) }\n` );
	console.log( result.notes.join( '\n' ) );
	result.unmapped.forEach( ( u ) => console.log( `UNMAPPED ${ u.property }: ${ u.value } (${ u.reason })` ) );
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	await main();
}
