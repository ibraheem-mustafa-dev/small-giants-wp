// A root row refused for a setting on another part, where a part of the block shares the root's draft element and no setting of that part
// paints the property, is raised again at that part (lib/fill-twin-reaim.mjs), so the Custom CSS pass writes it on the part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { twinReaim } from '../lib/fill-twin-reaim.mjs';

const FINDER = { tpl: 'btn' };
const rec = () => ( { index: 0, name: 'sgs/cart', targets: [
	{ id: 'r', slot: '', finder: FINDER },
	{ id: 't', slot: '.c__trigger', finder: FINDER },
	{ id: 'b', slot: '.c__trigger > .c__badge', finder: { tpl: 'chip' } },
] } );
const cal = ( extra = {} ) => ( { settings: { badgeSize: { slots: [ '.c__trigger > .c__badge' ], properties: [ 'line-height' ] }, triggerPad: { slots: [ '.c__trigger' ], properties: [ 'padding' ] }, ...extra }, discovered: {} } );
const row = ( o = {} ) => ( { node: 'n0', block: 'sgs/cart', slot: '', property: 'line-height', value: '{"1440":"16px"}', reason: 'unpaired-part: badgeSize paints the badge part, but line-height 16px was read from "", an element the draft does not pair to that part', ...o } );
const run = ( rows, c = cal() ) => twinReaim( { unmapped: rows, nodes: [ rec() ], flat: [ {} ], refOf: () => 'n0', calFor: () => c } );

test( 'MUST FAIL: a root row refused as unpaired-part is raised at the part that shares its draft element, as no-setting', () => {
	const r = run( [ row() ] );
	assert.equal( r.aimed.length, 1 );
	assert.equal( r.unmapped[ 0 ].slot, '.c__trigger' );
	assert.match( r.unmapped[ 0 ].reason, /^no-setting:/ );
	assert.equal( r.unmapped[ 0 ].value, row().value );
} );

test( 'negative control: a part whose setting paints the property, a row not at the root, another refusal and a part with another element keep the row', () => {
	assert.deepEqual( run( [ row() ], cal( { triggerLine: { slots: [ '.c__trigger' ], properties: [ 'line-height' ] } } ) ).aimed, [], 'a setting of the part paints it: the part reads it itself' );
	assert.deepEqual( run( [ row( { slot: '.c__trigger > .c__badge' } ) ] ).aimed, [] );
	assert.deepEqual( run( [ row( { reason: 'no-setting: nothing paints it' } ) ] ).aimed, [] );
	assert.deepEqual( run( [ row( { state: 'hover' } ) ] ).aimed, [] );
	assert.deepEqual( run( [ row( { node: 'other' } ) ] ).aimed, [] );
	const other = rec();
	other.targets[ 1 ].finder = { tpl: 'else' };
	assert.deepEqual( twinReaim( { unmapped: [ row() ], nodes: [ other ], flat: [ {} ], refOf: () => 'n0', calFor: () => cal() } ).aimed, [], 'a part of another draft element is not the root\'s twin' );
} );
