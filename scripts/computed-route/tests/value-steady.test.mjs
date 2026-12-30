// The fixed dice of the check before a clone (lib/value-steady.mjs): run it in place of a page's own Math.random.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { DICE, steadyBrowser } from '../lib/value-steady.mjs';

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
	const chromium = { launch: async ( o ) => ( { opened: o, newContext: async ( c ) => ( { asked: c, addInitScript: async ( s ) => scripts.push( s ) } ) } ) };
	steadyBrowser( chromium );
	const browser = await chromium.launch( { headless: true } );
	assert.deepEqual( browser.opened, { headless: true } );
	assert.deepEqual( ( await browser.newContext( { locale: 'en-GB' } ) ).asked, { locale: 'en-GB' } );
	assert.deepEqual( scripts, [ DICE ] );
} );
