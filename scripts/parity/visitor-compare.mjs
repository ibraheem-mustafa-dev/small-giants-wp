// What a visitor could see differ between a design draft and its clone: every word, field, picture, icon, painted box, sliding
// row and cut-off edge, at each width, on every step of a form. Saves EVERY difference to one JSON file per page, width and step;
// the only slack is the browser's own rounding (lib/visitor-diff.mjs::DRAWN_PX). A page that could not be read is an error row and
// exit 1, never a silent pass. `python scripts/causes.py check` reads the folder: a record cannot call itself complete while a
// saved difference has no place in it.
//
// --was names the folder the clone before this one was saved in. What matched the draft there and no longer does is printed and
// saved to <out>.lost.json (lib/visitor-lost.mjs), and the exit code is 3. The comparison does not start without it: a site with
// no earlier comparison says so, `--was "none: <why>"`. Both read pages at rest: a hover is not in them.
//
// --records names the site's folder (sites/<client> of the checkout that ran the clone). A page showing one record of a shared
// template (a product page) is then also read at every record that draws a view of its own (computed-route/lib/record-views.mjs),
// saved as <page>@<record>; a site with no such page says so, `--records "none: <why>"`.
//
// Usage: node scripts/parity/visitor-compare.mjs --open <module.mjs> --pages home,shop --out <folder> --was <folder>
//        --records <sites/client folder> [--widths 1440,768,375] [--jobs 2] [--no-steps]
//   <module.mjs> exports opener( browser, 'draft'|'clone', page, width ) => an opened Playwright page.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { playwrightIndex } from './lib/playwright-path.mjs';
import { readVisitor } from './lib/visitor-read.mjs';
import { diffReadings, groupRows, DRAWN_PX } from './lib/visitor-diff.mjs';
import { holdPosts, nextStep } from './lib/visitor-steps.mjs';
import { lostSince, savedPages } from './lib/visitor-lost.mjs';
import { loadDraft } from '../computed-route/lib/draft-boot.mjs';
import { onClock } from '../computed-route/lib/page-clock.mjs';
import { recordViews, recordUrls, setRecord } from '../computed-route/lib/record-views.mjs';

const { chromium } = await import( pathToFileURL( playwrightIndex( { here: path.dirname( fileURLToPath( import.meta.url ) ) } ) ) );
const args = process.argv.slice( 2 );
const opt = ( name, or ) => ( args.includes( `--${ name }` ) ? args[ args.indexOf( `--${ name }` ) + 1 ] : or );
const out = opt( 'out' );
if ( ! opt( 'open' ) || ! opt( 'pages' ) || ! out ) {
	console.error( 'visitor-compare: --open <module>, --pages <a,b> and --out <folder> are needed' );
	process.exit( 2 );
}
const was = opt( 'was', '' );
const first = /^none: \S/.test( was );
if ( ! first && ! ( fs.existsSync( was ) && fs.statSync( was ).isDirectory() ) ) {
	console.error( 'visitor-compare: --was <folder of the clone before this one> is needed, or --was "none: <why there is no earlier comparison>"' );
	process.exit( 2 );
}
if ( ! first && path.resolve( was ) === path.resolve( out ) ) {
	console.error( 'visitor-compare: --was and --out are the same folder, so there would be nothing to compare with' );
	process.exit( 2 );
}
const records = opt( 'records', '' );
const noRecords = /^none: \S/.test( records );
if ( ! noRecords && ! fs.existsSync( path.join( records, 'build', 'catalogue.json' ) ) ) {
	console.error( 'visitor-compare: --records <sites/client folder holding build/catalogue.json> is needed, or --records "none: <why no page shows one record of several>"' );
	process.exit( 2 );
}
const site = path.resolve( records );
const { opener } = await import( pathToFileURL( path.resolve( opt( 'open' ) ) ) );
fs.mkdirSync( out, { recursive: true } );

// Opens a page until every font it names has arrived, at most `tries` times: one that failed to load draws the words in another
// font, and every width then differs. Returns { page, missing (the fonts still not there) }.
async function withFonts( open, tries = 3 ) {
	for ( let i = 1; ; i++ ) {
		const page = await open();
		const missing = await page.evaluate( async () => {
			await Promise.all( [ ...document.fonts ].map( ( f ) => f.load().catch( () => {} ) ) );
			return [ ...new Set( [ ...document.fonts ].filter( ( f ) => 'error' === f.status ).map( ( f ) => `${ f.family } ${ f.weight }` ) ) ];
		} );
		if ( ! missing.length || i >= tries ) {
			return { page, missing };
		}
		await page.context().close();
	}
}

async function settle( page ) {
	await page.evaluate( async () => {
		await Promise.all( [ ...document.fonts ].map( ( f ) => f.load().catch( () => {} ) ) );
		for ( let y = 0; y < document.documentElement.scrollHeight; y += 500 ) {
			window.scrollTo( { top: y, behavior: 'instant' } );
			await new Promise( ( r ) => setTimeout( r, 80 ) );
		}
		window.scrollTo( { top: 0, behavior: 'instant' } );
	} );
	await page.mouse.move( 0, 0 );
	await page.waitForTimeout( 700 );
}
// Reads until two readings agree; what still moves after that (a moving strip) is marked, and its place is not compared.
async function read( page ) {
	let was = await page.evaluate( readVisitor );
	for ( let i = 0; ; i++ ) {
		await page.waitForTimeout( 350 );
		const now = await page.evaluate( readVisitor );
		const level = was.items.length === now.items.length;
		const moving = level ? now.items.filter( ( n, k ) => [ 'x', 'y', 'w', 'h' ].some( ( p ) => Math.abs( n[ p ] - was.items[ k ][ p ] ) > DRAWN_PX / 4 ) ) : now.items;
		if ( level && ( ! moving.length || i >= 6 ) || i >= 9 ) {
			if ( level ) {
				moving.forEach( ( n ) => ( n.moving = true ) );
				now.moving = moving.length;
			}
			return now;
		}
		was = now;
	}
}

const jobs = opt( 'pages' ).split( ',' ).flatMap( ( page ) => opt( 'widths', '1440,768,375' ).split( ',' ).map( ( w ) => ( { page, width: +w } ) ) );
// One side of a job: the page the opener gives, moved to the job's record where the job has one.
async function openSide( side, job ) {
	const page = await opener( browser, side, job.of ?? job.page, job.width );
	if ( job.record ) {
		const urls = recordUrls( job.view, job.record, { draftUrl: page.url(), liveUrl: page.url() } );
		const url = 'draft' === side ? urls.draftUrl : urls.liveUrl;
		const load = () => page.goto( url, { waitUntil: 'networkidle', timeout: 90000 } );
		if ( url !== page.url() ) {
			await onClock( page );
			await ( 'draft' === side ? loadDraft( page, load, { what: `${ job.page }@${ job.record } ${ job.width }px` } ) : load() );
		}
		'draft' === side && await setRecord( page, job.view, job.record );
	}
	return page;
}
const browser = await chromium.launch();
let failed = 0;
const save = ( job, step, body ) => fs.writeFileSync( path.join( out, `${ job.page }-${ job.width }${ step > 1 ? `-step${ step }` : '' }.json` ), JSON.stringify( { page: job.page, width: job.width, step, ...body }, null, '\t' ) );
async function one( job ) {
	const pages = [];
	try {
		for ( const side of [ 'draft', 'clone' ] ) {
			const { page, missing } = await withFonts( () => openSide( side, job ) );
			pages.push( page );
			if ( missing.length ) {
				console.log( `${ job.page } ${ job.width }: the ${ side } is drawn without ${ missing.join( ', ' ) }, so every size of its words is suspect` );
			}
			await holdPosts( page );
		}
		// The other records of the template this page shows, each read as a page of its own.
		const view = ! noRecords && ! job.record && recordViews( { repo: path.resolve( site, '..', '..' ), client: path.basename( site ), key: job.page, liveUrl: pages[ 1 ].url() } );
		view && jobs.push( ...view.records.map( ( record ) => ( { page: `${ job.page }@${ record.id }`, of: job.page, width: job.width, view, record } ) ) );
		for ( let step = 1; step <= 8; step++ ) {
			const got = await Promise.all( pages.map( async ( p ) => {
				await settle( p );
				return read( p );
			} ) );
			const { rows, paired } = diffReadings( ...got );
			if ( ! paired ) {
				throw new Error( 'no word is on both sides: the two pages are not the same page' );
			}
			save( job, step, { paired, height: got.map( ( g ) => g.height ), moving: got.map( ( g ) => g.moving ), rows } );
			console.log( `${ job.page } ${ job.width }${ step > 1 ? ` step ${ step }` : '' }: ${ paired } words paired, ${ rows.length } differences in ${ groupRows( rows ).length } kinds` );
			if ( args.includes( '--no-steps' ) ) {
				break;
			}
			const moved = await Promise.all( pages.map( nextStep ) );
			if ( ! moved[ 0 ] && ! moved[ 1 ] ) {
				break;
			}
			if ( moved[ 0 ] !== moved[ 1 ] ) {
				save( job, step + 1, { paired: 0, rows: [ { kind: 'page', region: 'page', name: job.page, at: 0, what: 'next step opens', draft: moved[ 0 ], clone: moved[ 1 ] } ] } );
				console.log( `${ job.page } ${ job.width } step ${ step + 1 }: only the ${ moved[ 0 ] ? 'draft' : 'clone' } moved on` );
				break;
			}
		}
	} catch ( e ) {
		failed++;
		save( job, 1, { error: String( e.message ).slice( 0, 300 ), rows: [] } );
		console.log( `${ job.page } ${ job.width }: NOT READ, ${ String( e.message ).slice( 0, 160 ) }` );
	} finally {
		await Promise.all( pages.map( ( p ) => p.context().close().catch( () => {} ) ) );
	}
}
await Promise.all( Array.from( { length: Math.min( 4, +opt( 'jobs', 2 ) ) }, async () => {
	while ( jobs.length ) {
		await one( jobs.shift() );
	}
} ) );
await browser.close();
let lost = 0;
if ( ! first ) {
	const found = lostSince( savedPages( was ), savedPages( out ) );
	fs.writeFileSync( `${ out.replace( /[\\/]+$/, '' ) }.lost.json`, JSON.stringify( { was, out, ...found }, null, 1 ) );
	lost = found.lost.length + found.further.length;
	const say = ( title, rows ) => groupRows( rows ).sort( ( a, b ) => b.count - a.count ).slice( 0, 20 ).forEach( ( g ) => console.log( `${ title }: ${ g.of[ 0 ].page } ${ g.of[ 0 ].width } "${ String( g.of[ 0 ].name ).slice( 0, 40 ) }" ${ g.key } (${ g.count })` ) );
	say( 'MATCHED BEFORE', found.lost );
	say( 'FURTHER OFF', found.further );
	console.log( `against ${ was }: ${ found.lost.length } details matched before and do not now, ${ found.further.length } are further off, ${ found.unread.length } pages had no earlier reading` );
}
process.exit( failed ? 1 : lost ? 3 : 0 );
