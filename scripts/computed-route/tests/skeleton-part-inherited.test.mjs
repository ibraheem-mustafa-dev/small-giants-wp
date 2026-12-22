// A words part with no resting setting of its own takes its colour and type from the parts round it, so the settings that reach
// it by inheritance (the record's `reaches`) are what make it worth reading (lib/skeleton-part-pairing.mjs), and a proposal that
// stops reading a slot its last skeleton held says so (lib/skeleton-part-census.mjs).
// Run: node tools/run-tests.mjs tests/skeleton-part-inherited.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pairAbsorbed, reachedSlots } from '../lib/skeleton-part-pairing.mjs';
import { savedSlots, lostSlotsLine, pairingWatch } from '../lib/skeleton-part-census.mjs';

const at = ( tag, width ) => ( { 1440: { _tag: tag, _position: 'static', width: `${ width }px`, 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px' } } );
const el = ( key, tag, kids = [], words = '', w = 100 ) => ( { key, tag, kids, words, visible: { 1440: true }, box: { 1440: { w, h: 40 } }, position: { 1440: 'static' }, attrs: {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );

// A row block: a link, its name, and a second link with its own name. The link's size is calibrated at the first link and
// reaches the name inside it; the name has a hover setting only.
const LINK = '.m__item > .m__link';
const elements = { '': at( 'nav', 400 ), '.m__item': at( 'div', 400 ), [ LINK ]: at( 'a', 400 ), [ `${ LINK } > .m__name` ]: at( 'span', 300 ), '.m__head': at( 'div', 400 ), '.m__head > .m__name': at( 'span', 300 ) };
const size = { slot: LINK, slots: [ LINK, '.m__head' ], property: 'font-size', reaches: [ LINK, `${ LINK } > .m__name` ] };
const nudge = { slot: `${ LINK } > .m__name`, property: 'transition-delay', state: 'hover' };
const calibration = ( settings ) => ( { elements, settings, text: {} } );
const draft = ( words ) => {
	const name = el( 'Root/3#0', 'span', [], words, 300 );
	return { name, host: el( 'Root/1#0', 'nav', [ el( 'Root/2#0', 'a', [ name ], '', 400 ) ], '', 400 ) };
};
const run = ( settings, looks = null, words = 'Home' ) => {
	const { name, host } = draft( words );
	return pairAbsorbed( { host, absorbed: [ { element: name, looks } ], kids, calibration: calibration( settings ), finder, taken: { [ LINK ]: { tpl: 'Root/2#0' } } } ).slots;
};

test( 'MUST FAIL: a name no setting of its own paints is read at its slot when a setting reaches it by inheritance', () => {
	assert.deepEqual( run( { size, nudge } ), { [ `${ LINK } > .m__name` ]: { tpl: 'Root/3#0' } } );
	assert.deepEqual( run( { size } ), { [ `${ LINK } > .m__name` ]: { tpl: 'Root/3#0' } }, 'with no setting at the name at all' );
} );

test( 'negative control: nothing reaching it, a state setting reaching it, a part that is no words part or a look inheritance does not give reads nothing', () => {
	assert.deepEqual( run( { size: { ...size, reaches: undefined }, nudge } ), {} );
	assert.deepEqual( run( { size: { ...size, state: 'focus' }, nudge } ), {} );
	assert.deepEqual( run( { size, nudge }, [ 'background' ] ), {} );
	// A link part is a control, which draws its own box: it is not read for the type it inherits.
	const linked = { ...elements, [ `${ LINK } > .m__name` ]: at( 'a', 300 ) };
	const name = el( 'Root/3#0', 'a', [], 'Home', 300 );
	const row = el( 'Root/1#0', 'nav', [ el( 'Root/2#0', 'div', [ name ], '', 400 ) ], '', 400 );
	const read = pairAbsorbed( { host: row, absorbed: [ { element: name, looks: null } ], kids, calibration: { elements: linked, settings: { size }, text: {} }, finder, taken: { [ LINK ]: { tpl: 'Root/2#0' } } } );
	assert.deepEqual( read.slots, {} );
	assert.deepEqual( read.unpainted.map( ( u ) => u.part ), [ `${ LINK } > .m__name` ], 'it is the part, and nothing of its own paints it' );
} );

test( 'MUST FAIL: what a setting reaches is read under each of its slots, only where the look draws a part', () => {
	assert.deepEqual( reachedSlots( size, elements ), [ `${ LINK } > .m__name`, '.m__head > .m__name' ] );
	assert.deepEqual( reachedSlots( { slot: '', reaches: [ '', '.m__item' ] }, elements ), [ '.m__item' ] );
	assert.deepEqual( reachedSlots( nudge, elements ), [] );
	assert.deepEqual( reachedSlots( { ...size, slots: [ LINK, '.m__gone' ] }, elements ), [ `${ LINK } > .m__name` ], 'no part drawn there' );
} );

test( 'MUST FAIL: a proposal that no longer reads a slot names it, and a run says so', async () => {
	assert.equal( lostSlotsLine( { surface: 's', before: [ 'b .a', 'b .a', 'b .c' ], after: [ 'b .a', 'b .d' ] } ), 'slots lost s: the last skeleton read 2 this one does not: b .a; b .c' );
	assert.equal( lostSlotsLine( { surface: 's', before: [ 'b .a' ], after: [ 'b .a', 'b .d' ] } ), null );
	assert.equal( lostSlotsLine( { surface: 's', before: null, after: [] } ), null, 'no earlier skeleton' );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'lost-slots-' ) );
	try {
		const proposal = path.join( dir, 'm.proposal.json' );
		const skeleton = ( slots ) => fs.writeFileSync( path.join( dir, 'm.skeleton.json' ), JSON.stringify( { nodes: [ { name: 'sgs/a', innerBlocks: [ { name: 'sgs/b', draftSlots: slots } ] } ] } ) );
		assert.equal( savedSlots( proposal ), null );
		skeleton( { '.x': {}, '.y': {} } );
		assert.deepEqual( savedSlots( proposal ), [ 'sgs/b .x', 'sgs/b .y' ] );
		const watch = pairingWatch( 'acme' );
		await watch.propose( 'm', proposal, async () => skeleton( { '.x': {} } ) );
		assert.deepEqual( watch.lines( dir ), [ 'slots lost m: the last skeleton read 1 this one does not: sgs/b .y' ] );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
