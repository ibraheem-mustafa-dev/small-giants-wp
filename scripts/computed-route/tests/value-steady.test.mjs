// The fixed dice of the check before a clone (lib/value-steady.mjs): run it in place of a page's own Math.random.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { missedReading } from '../lib/value-run.mjs';
import { DICE, steadyBrowser, steadyPage } from '../lib/value-steady.mjs';

const rolls = () => vm.runInNewContext( `${ DICE }; Array.from( { length: 200 }, () => Math.random() )` );

test( 'every page rolls the same numbers, spread over 0 to 1', () => {
	const [ a, b ] = [ rolls(), rolls() ].map( ( r ) => [ ...r ] );
	assert.deepEqual( a, b );
	assert.ok( a.every( ( n ) => n >= 0 && n < 1 ) );
	assert.equal( new Set( a ).size, 200 );
	assert.ok( Math.min( ...a ) < 0.1 && Math.max( ...a ) > 0.9 );
} );

test( 'every context of a browser opened after steadyBrowser starts with the dice', async () => {
	const scripts = [];
	const chromium = { launch: async ( o ) => ( { opened: o, newContext: async ( c ) => ( { asked: c, addInitScript: async ( s ) => scripts.push( s ), newPage: async () => ( { evaluate: async () => [] } ) } ) } ) };
	steadyBrowser( chromium );
	const browser = await chromium.launch( { headless: true } );
	assert.deepEqual( browser.opened, { headless: true } );
	assert.deepEqual( ( await browser.newContext( { locale: 'en-GB' } ) ).asked, { locale: 'en-GB' } );
	assert.deepEqual( scripts, [ DICE ] );
} );

test( 'MUST FAIL: a page whose fonts did not arrive is a failed reading, never read in a stand-in font', async () => {
	const asked = [];
	const page = ( missing ) => steadyPage( { evaluate: async ( fn, arg ) => ( asked.push( arg ), 'read' ) }, async ( p, wait ) => ( asked.push( wait ), missing ) );
	const wait = ( ms ) => Promise.race( [ document.fonts.ready.then( () => true ), new Promise( ( r ) => setTimeout( r, ms ) ) ] );
	assert.equal( await page( [] ).evaluate( wait, 1500 ), true );
	assert.deepEqual( asked, [ 30000 ], 'the route\'s short wait is not used' );
	await assert.rejects( page( [ 'Sans 400' ] ).evaluate( wait, 1500 ), /web fonts did not load in 30s.*Sans 400/ );
	assert.equal( await page( [ 'Sans 400' ] ).evaluate( () => 1, 2 ), 'read', 'any other call is the page\'s own' );
} );

test( 'Fill refuses a page without its fonts by the same question the check asks', () => {
	const words = [ 'fill-read', 'page-fonts' ].map( ( f ) => fs.readFileSync( new URL( `../lib/${ f }.mjs`, import.meta.url ), 'utf8' ) );
	assert.match( words[ 0 ], /fontsArrived\( page/ );
	assert.match( words[ 1 ], /missingOn = fontsMissing/ );
	assert.match( words[ 1 ], /web fonts did not load after/ );
} );

test( 'a reading that did not arrive is told from any other failure', () => {
	const told = [ { ok: true, unread: [ 'x' ] }, { ok: false, error: 'web fonts did not load in 30s, so' }, { ok: false, error: 'the draft did not load after 2 tries (x)' }, { ok: true, unread: [] }, { ok: true }, { ok: false, error: 'TypeError' }, null ].map( missedReading );
	assert.deepEqual( told, [ true, true, true, false, false, false, false ] );
} );
