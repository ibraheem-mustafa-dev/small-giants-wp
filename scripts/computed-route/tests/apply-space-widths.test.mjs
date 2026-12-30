// The last pass's measuring (lib/apply-space.mjs::measureSurfaces, ::spaceStep): the widths are read side by side, and what they found is joined
// in the order of the widths, whichever ends first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSurfaces, spaceStep } from '../lib/apply-space.mjs';

const pause = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) );
const home = { name: 'home', postId: 1 };
const shop = { name: 'shop', postId: 2 };
const browser = () => {
	const b = { open: 0, launched: 0, async launch() {
		b.open++;
		b.launched++;
		return { close: async () => b.open-- };
	} };
	return b;
};
// The widest width ends last, as it does when it holds the most.
const one = async ( { surface, width } ) => {
	await pause( width / 20 );
	return { rules: [ `${ surface.name } ${ width } a`, `${ surface.name } ${ width } b` ], off: { [ `${ surface.name } ${ width }` ]: 1 }, words: { head: [ width ], [ width ]: [ 1 ] }, said: [ `${ surface.name } ${ width }` ] };
};

test( 'MUST FAIL: rules, words and log lines keep the order of the widths, though the last width ends first', async () => {
	const b = browser();
	const said = [];
	const found = await measureSurfaces( { surfaces: [ home, shop ], blocks: {}, launch: b.launch, site: 'local-x', log: ( l ) => said.push( l ), one } );
	assert.deepEqual( found.home.rules, [ 1440, 768, 375 ].flatMap( ( w ) => [ `home ${ w } a`, `home ${ w } b` ] ) );
	assert.deepEqual( found.home.words.head, [ 375 ], 'the last width of the list has the last word' );
	assert.deepEqual( Object.keys( found.shop.off ), [ 'shop 1440', 'shop 768', 'shop 375' ] );
	assert.deepEqual( said, [ 'home 1440', 'home 768', 'home 375', 'shop 1440', 'shop 768', 'shop 375' ] );
	assert.deepEqual( [ b.launched, b.open ], [ 1, 0 ] );
} );

test( 'MUST FAIL: the widths of a surface are measured side by side, each told the saved blocks and how to measure', async () => {
	const got = [];
	let busy = 0;
	let most = 0;
	await measureSurfaces( { surfaces: [ home ], blocks: { 1: { blocks: { x: 1 } } }, launch: browser().launch, site: 'local-x', measure: true, links: 'l', one: async ( asked ) => {
		most = Math.max( most, ++busy );
		got.push( [ asked.width, asked.saved, asked.measure, asked.links ] );
		await pause( 30 );
		busy--;
		return one( asked );
	} } );
	assert.equal( most, 3 );
	assert.deepEqual( got, [ 1440, 768, 375 ].map( ( w ) => [ w, { x: 1 }, true, 'l' ] ) );
} );

test( 'MUST FAIL: a width that could not be measured stops the step with the first error in the list\'s order, and the browser is closed', async () => {
	const b = browser();
	await assert.rejects( measureSurfaces( { surfaces: [ home ], blocks: {}, launch: b.launch, site: 'local-x', one: async ( { width } ) => {
		await pause( width / 20 );
		throw new Error( `${ width } did not load` );
	} } ), /1440 did not load/ );
	assert.equal( b.open, 0 );
} );

test( 'MUST FAIL: the step gives its place to write back before it measures; a run that writes nothing holds none', async () => {
	const events = [];
	const stopped = async () => {
		events.push( 'launch' );
		throw new Error( 'enough' );
	};
	const step = ( write ) => assert.rejects( spaceStep( { surfaces: [ home ], blocks: {}, launch: stopped, site: 'local-x', write, giveBack: async () => events.push( 'place back' ) } ), /enough/ );
	await step( true );
	await step( false );
	assert.deepEqual( events, [ 'place back', 'launch', 'launch' ] );
} );
