// A call Playwright never times out ends the walk loudly instead of holding it for ever (lib/stall.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { within, limitPage } from '../lib/stall.mjs';

const hung = () => new Promise( () => {} );

test( 'MUST FAIL: a call with no answer is named and ends the walk', async () => {
	const said = [];
	within( hung, 'home 1440px live: evaluate(collectPair)', { ms: 30, fail: ( why ) => said.push( why ) } );
	await delay( 80 );
	assert.equal( said.length, 1 );
	assert.match( said[ 0 ], /home 1440px live: evaluate\(collectPair\) gave no answer/ );
} );

test( 'a call that answers in time is left alone', async () => {
	const said = [];
	assert.equal( await within( async () => 7, 'x', { ms: 30, fail: ( why ) => said.push( why ) } ), 7 );
	await delay( 60 );
	assert.deepEqual( said, [] );
} );

test( 'MUST FAIL: a page\'s evaluate and mouse calls carry the limit, and a crashed page ends the walk', async () => {
	const said = [];
	const on = {};
	const page = { evaluate: hung, mouse: { move: hung }, keyboard: {}, on: ( name, fn ) => ( on[ name ] = fn ) };
	limitPage( page, 'about 375px draft', { ms: 30, fail: ( why ) => said.push( why ) } );
	page.evaluate( function collectRunning() {} );
	page.mouse.move( 1, 1 );
	await delay( 80 );
	on.crash();
	assert.equal( said.length, 3 );
	assert.match( said.join( '\n' ), /about 375px draft: evaluate\(collectRunning\)/ );
	assert.match( said.join( '\n' ), /mouse\.move/ );
	assert.match( said.join( '\n' ), /the page crashed/ );
} );
