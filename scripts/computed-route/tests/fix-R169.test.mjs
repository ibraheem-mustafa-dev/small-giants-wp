// R169 (EC-027): site-run has a `toast` stage (after build, before Solve and apply) that reads the draft's add-to-bag message and writes the
// site's toast look and words into the run folder. The read of the message in a page is tested in tests/draft-toast.test.mjs (a planted
// component); here: the stage is a known stage in the place the card names, the plan decides which pages it looks at, the stage finds the first
// page that shows a message and writes the three files with the read's tokens and words, a client with no message gets no files, and the
// run takes the stage between the builds and the Solves.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unknownStages } from '../site-run.mjs';
import { runPasses } from '../lib/site-run-solve.mjs';
import { hasShop, runToastStage, toastOf, toastPlan, writeToastFiles } from '../lib/site-run-toast.mjs';

const source = fs.readFileSync( fileURLToPath( new URL( '../site-run.mjs', import.meta.url ) ), 'utf8' );
const SNAPSHOT = { palette: [ { slug: 'ink', colour: { r: 20, g: 20, b: 20, a: 1 } }, { slug: 'paper', colour: { r: 250, g: 248, b: 245, a: 1 } } ] };
const READ = {
	words: 'Added to bag',
	box: { 'background-color': 'rgb(20, 20, 20)', color: 'rgb(250, 248, 245)', 'padding-top': '14px', 'padding-right': '22px', 'padding-bottom': '14px', 'padding-left': '22px', 'border-top-left-radius': '0px', 'box-shadow': 'none', 'column-gap': '16px' },
	message: { 'font-size': '14px' },
	action: null,
	icon: null,
};
const found = ( read = READ ) => ( { found: true, read } );
const none = { found: false, why: 'no add handler shows a message' };
const tmp = () => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'toast-stage-' ) );
const ROWS = [ { template: 'Product', postType: 'product' } ];
const SURFACES = { home: { draftDir: 'd', draftIndex: 'Home.html' }, product: { draftDir: 'd', draftIndex: 'Product.html' }, 'product.2': { draftDir: 'd', draftIndex: 'Product.html' }, none: {} };

test( 'site-run recognises the toast stage, after build and before Solve and apply', () => {
	assert.deepEqual( unknownStages( [ 'toast' ] ), [], 'site-run --stages toast is refused: unknown stage toast' );
	assert.deepEqual( unknownStages( [ 'toats' ] ), [ 'toats' ], 'a misspelt stage is still refused' );
	const stages = /const ALL_STAGES = \[([^\]]*)\]/.exec( source )[ 1 ].split( ',' ).map( ( s ) => s.trim().replace( /'/g, '' ) );
	assert.ok( stages.indexOf( 'build' ) < stages.indexOf( 'toast' ) && stages.indexOf( 'toast' ) < stages.indexOf( 'solve' ) && stages.indexOf( 'toast' ) < stages.indexOf( 'apply' ) );
	assert.match( source, /usage: site-run\.mjs[^\n]*build,toast,solve/ );
	assert.match( source, /toast: \(\) => toastStage\(\)/, 'the run passes the stage to the passes' );
} );

test( 'the run takes the toast read once every surface is built, before the first Solve', async () => {
	const order = [];
	const step = ( name ) => async ( ctx ) => ( order.push( name ), ctx );
	await runPasses( { ready: [ 'a' ], pool: async ( list, fn ) => Promise.all( list.map( fn ) ), build: step( 'build' ), toast: async () => void order.push( 'toast' ), solve: step( 'solve' ), apply: step( 'apply' ), waves: ( l ) => [ l ], walk: step( 'walk' ) } );
	assert.deepEqual( order, [ 'build', 'toast', 'solve', 'apply', 'walk' ] );
} );

test( 'the plan skips a run that does not name the stage and a client with no shop, and looks at each draft page once', () => {
	assert.deepEqual( toastPlan( { asked: false, rows: ROWS, surfaces: SURFACES, keys: [ 'home' ] } ).none, { reason: 'not in --stages', na: false } );
	assert.equal( toastPlan( { rows: [ { template: 'About', postType: 'page' } ], surfaces: SURFACES, keys: [ 'home' ] } ).none.na, true );
	const plan = toastPlan( { rows: ROWS, surfaces: SURFACES, keys: [ 'home', 'product', 'product.2', 'none' ] } );
	assert.deepEqual( plan.pages.map( ( p ) => p.key ), [ 'home', 'product' ], 'one surface a draft page; a surface with no draft page is left out' );
	assert.equal( toastPlan( { rows: ROWS, surfaces: SURFACES, keys: [ 'none' ] } ).none.na, true );
} );

test( 'MUST FAIL: the stage finds the first page that shows a message, reads it at every width and writes the tokens and the words', async () => {
	const out = tmp();
	const calls = [];
	const readToast = async ( { draft, widths } ) => {
		calls.push( [ draft, widths.join( ',' ) ] );
		return Object.fromEntries( widths.map( ( w ) => [ w, 'p2' === draft ? found() : none ] ) );
	};
	const r = await runToastStage( { pages: [ { key: 'home', url: 'p1' }, { key: 'product', url: 'p2' }, { key: 'other', url: 'p3' } ], readToast, out, snapshot: SNAPSHOT } );
	assert.equal( r.found, true );
	assert.equal( r.key, 'product' );
	assert.deepEqual( calls, [ [ 'p1', '1440' ], [ 'p2', '1440' ], [ 'p2', '1440,768,375' ] ], 'each page is probed at one width; only the page with a message is read at all three; the rest are not opened' );
	assert.deepEqual( r.files, [ 'theme-snapshot.patch.json', 'site-options.json', 'toast-read.json' ] );
	const patch = JSON.parse( fs.readFileSync( path.join( out, 'theme-snapshot.patch.json' ), 'utf8' ) );
	assert.equal( patch.settings.custom.toast.background, 'var(--wp--preset--color--ink)' );
	assert.equal( patch.settings.custom.toast.padding, '14px 22px' );
	const options = JSON.parse( fs.readFileSync( path.join( out, 'site-options.json' ), 'utf8' ) );
	assert.deepEqual( options.value, { addedToBag: 'Added to bag' } );
	assert.equal( options.option, 'sgs_cart_line_summary' );
	assert.deepEqual( Object.keys( JSON.parse( fs.readFileSync( path.join( out, 'toast-read.json' ), 'utf8' ) ).reads ).sort( ( a, b ) => a - b ), [ '375', '768', '1440' ] );
} );

test( 'negative control: no page shows a message, so no file is written and the stage says which pages it looked at', async () => {
	const out = path.join( tmp(), 'nothing' );
	const r = await runToastStage( { pages: [ { key: 'home', url: 'p1' }, { key: 'product', url: 'p2' } ], readToast: async ( { widths } ) => Object.fromEntries( widths.map( ( w ) => [ w, none ] ) ), out } );
	assert.equal( r.found, false );
	assert.match( r.notes[ 0 ], /home, product/ );
	assert.equal( fs.existsSync( out ), false, 'nothing is written for a draft with no message' );
} );

test( 'the first width\'s look is the site\'s, a width that reads differently is noted, and a read with no words writes no options file', () => {
	const other = found( { ...READ, box: { ...READ.box, 'padding-top': '20px' } } );
	const result = toastOf( { reads: { 1440: found(), 768: found(), 375: other }, widths: [ 1440, 768, 375 ], snapshot: SNAPSHOT } );
	assert.equal( result.tokens.padding, '14px 22px' );
	assert.ok( result.notes.some( ( n ) => /at 375px the toast reads differently/.test( n ) ) );
	const out = tmp();
	const files = writeToastFiles( { out, reads: { 1440: found() }, result: { tokens: { colour: 'red' }, words: null, notes: [], unmapped: [] } } );
	assert.deepEqual( files, [ 'theme-snapshot.patch.json', 'toast-read.json' ] );
	assert.equal( fs.existsSync( path.join( out, 'site-options.json' ) ), false );
} );

test( 'a client has a shop when its page map holds a commerce row or a product, and a brochure site has none', () => {
	assert.equal( hasShop( [ { postType: 'product', template: 'single-product' } ] ), true );
	assert.equal( hasShop( [ { postType: 'page', template: 'my-account', slug: 'my-account' } ] ), true, 'the account page counts' );
	assert.equal( hasShop( [ { postType: 'page', template: 'page' }, { postType: 'sgs_header' } ] ), false );
	assert.equal( hasShop( [] ), false );
} );
