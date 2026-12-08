// The count of parts a proposal did not pair (lib/skeleton-part-census.mjs): each part with settings of its own is paired, absent from
// the draft, or unpaired with the elements it could be, and the run's summary says the count and its rise or fall without stopping.
// Run: node tools/run-tests.mjs tests/skeleton-part-census.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { partCensus, surfacePairing, pairingLine, savedPairing, pairingWatch } from '../lib/skeleton-part-census.mjs';

const at = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: 'auto', display: 'block', ...extra } } );
const el = ( key, tag, kids = [], words = '', visible = true ) => ( { key, tag, kids, words, attrs: {}, visible: { 1440: visible } } );
const PARTS = { '': at( 'div' ), '.x__head': at( 'div' ), '.x__head > .x__a': at( 'span' ), '.x__head > .x__b': at( 'span' ), '.x__photo': at( 'img' ), '.x__plain': at( 'span' ), '.x__foot': at( 'p' ), '.x__foot::after': { 1440: { width: '4px' } } };
const CAL = { elements: PARTS, settings: { r: { slot: '', property: 'color' }, h: { slot: '.x__head', property: 'gap' }, a: { slot: '.x__head > .x__a', property: 'color' }, b: { slot: '.x__head > .x__b', property: 'color' }, p: { slot: '.x__photo', property: 'width' }, f: { slot: '.x__foot', property: 'color' }, after: { slot: '.x__foot::after', property: 'color' }, hover: { slot: '.x__plain', property: 'color', state: 'hover' } } };
const host = ( extra = [] ) => el( 'Root/1#0', 'div', [ el( 'Root/2#0', 'div', [ el( 'Root/3#0', 'span', [], 'One' ), el( 'Root/4#0', 'span', [], 'Two' ) ] ), ...extra ] );
const census = ( h, slots, x = {} ) => partCensus( { host: h, kids: ( e ) => e.kids, calibration: CAL, slots, ...x } );

test( 'MUST FAIL: a part the draft draws and the pairing could not tell is unpaired and names the elements it could be; one the draft draws nothing for is absent', () => {
	const r = census( host(), { '.x__head': { tpl: 'Root/2#0' } } );
	assert.equal( r.paired, 1 );
	assert.deepEqual( r.unpaired, [ { part: '.x__head > .x__a', elements: [ 'Root/3#0', 'Root/4#0' ] }, { part: '.x__head > .x__b', elements: [ 'Root/3#0', 'Root/4#0' ] } ] );
	assert.equal( r.absent, 2, 'the photo, and the foot: the free words lie inside the head\'s element, so they are no foot' );
} );

test( 'MUST FAIL: an element a slot reads, a hidden one, another node\'s and one this block does not draw could be no unpaired part', () => {
	const slots = { '.x__head': { tpl: 'Root/2#0' }, '.x__head > .x__a': { tpl: 'Root/3#0' } };
	assert.deepEqual( census( host(), slots ).unpaired.map( ( u ) => [ u.part, u.elements ] ), [ [ '.x__head > .x__b', [ 'Root/4#0' ] ] ] );
	const foot = el( 'Root/9#0', 'p', [], 'Note' );
	const feet = ( h, x ) => census( h, slots, x ).unpaired.some( ( u ) => '.x__foot' === u.part );
	assert.equal( feet( host( [ foot ] ) ), true, 'a free paragraph could be the foot' );
	assert.equal( feet( host( [ el( 'Root/9#0', 'p', [], 'Note', false ) ] ) ), false, 'hidden at every width' );
	assert.equal( feet( host( [ el( 'Root/9#0', 'img' ) ] ) ), false, 'a picture is no words part' );
	assert.equal( feet( host( [ foot ] ), { isNode: ( e ) => 'Root/9#0' === e.key } ), false, 'another node reads it' );
	assert.equal( feet( host( [ foot ] ), { own: ( k ) => 'Root/9#0' !== k } ), false, 'removed, unwrapped or another block\'s' );
} );

test( 'a loop\'s copies are one element, and a block with no look counts nothing', () => {
	const copies = el( 'Root/1#0', 'div', [ 0, 1, 2 ].map( ( i ) => el( `Root/5#${ i }`, 'p', [], 'A note' ) ) );
	assert.equal( census( copies, {} ).unpaired.find( ( u ) => '.x__foot' === u.part ).elements.length, 1 );
	const rooted = { elements: { '': at( 'div', { width: '400px' } ), '.x__inner': at( 'div', { width: '400px' } ), '.x__inner > .x__a': at( 'span' ) }, settings: { i: { slot: '.x__inner', property: 'gap' } } };
	assert.deepEqual( partCensus( { host: host(), kids: ( e ) => e.kids, calibration: rooted } ), { paired: 0, absent: 0, unpaired: [] }, 'the box drawn as the block's root is read at the node's own element' );
	assert.deepEqual( partCensus( { host: host(), kids: ( e ) => e.kids, calibration: null } ), { paired: 0, absent: 0, unpaired: [] } );
	assert.deepEqual( surfacePairing( [ { node: 'n', block: 'b', census: { paired: 2, absent: 1, unpaired: [ { part: 'p', elements: [ 'e' ] } ] } }, { node: 'm', block: 'c', census: { paired: 1, absent: 0, unpaired: [] } } ] ), { paired: 3, absent: 1, unpaired: [ { node: 'n', block: 'b', part: 'p', elements: [ 'e' ] } ] } );
} );

const rec = ( n, paired = 5, block = 'sgs/x' ) => ( { paired, absent: 0, unpaired: Array.from( { length: n }, () => ( { block } ) ) } );

test( 'MUST FAIL: the line says the count and its rise or fall, over the surfaces counted both times', () => {
	assert.match( pairingLine( { client: 'acme', now: { a: rec( 3 ), b: rec( 1 ) }, before: { a: rec( 5 ), b: rec( 1 ) } } ), /^parts not paired acme: 4 on 2 surfaces \(10 paired\), 2 fewer than the previous run; most in sgs\/x 4$/ );
	assert.match( pairingLine( { client: 'acme', now: { a: rec( 3 ) }, before: { a: rec( 1 ) } } ), /3 on 1 surface \(.*2 more than the previous run/ );
	assert.match( pairingLine( { client: 'acme', now: { a: rec( 1 ) }, before: { a: rec( 1 ) } } ), /the same as the previous run/ );
	assert.match( pairingLine( { client: 'acme', now: { a: rec( 1 ), b: rec( 9 ) }, before: { a: rec( 2 ), b: null } } ), /1 fewer than the previous run on the 1 surfaces it counted/, 'a surface with no earlier count is no rise' );
	assert.match( pairingLine( { client: 'acme', now: { a: rec( 1 ) }, before: {} } ), /no earlier count to compare/ );
	assert.equal( pairingLine( { client: 'acme', now: {} } ), null );
} );

test( 'MUST FAIL: a run compares each proposal with the one it replaces, and adds the whole client\'s count; an unreadable one is no count', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'part-census-' ) );
	try {
		const file = ( s ) => path.join( dir, `${ s }.proposal.json` );
		const save = ( s, r ) => fs.writeFileSync( file( s ), JSON.stringify( { partPairing: r } ) );
		save( 'home', rec( 4 ) );
		save( 'shop', rec( 6 ) );
		fs.writeFileSync( file( 'broken' ), '{' );
		const watch = pairingWatch( 'acme' );
		const r = await watch.propose( 'home', file( 'home' ), async () => {
			await null;
			save( 'home', rec( 1 ) );
			return { proposal: { counts: {} }, kept: true };
		} );
		assert.equal( r.kept, true );
		const lines = watch.lines( dir );
		assert.match( lines[ 0 ], /1 on 1 surface .*3 fewer than the previous run/ );
		assert.match( lines[ 1 ], /every surface proposed so far: 7 on 2 surfaces/ );
		assert.equal( savedPairing( file( 'broken' ) ), null );
		assert.equal( savedPairing( file( 'none' ) ), null );
		assert.deepEqual( pairingWatch( 'acme' ).lines( dir ), [], 'a run that proposed nothing says nothing' );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
