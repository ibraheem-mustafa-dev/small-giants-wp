// lib/fill-motion-home.mjs::homeTargets: the one target that holds a draft element several of a node's targets resolve to.
// Run: node tools/run-tests.mjs tests/fill-motion-home.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { homeTargets } from '../lib/fill-motion-home.mjs';

const keyOf = ( t ) => t.finder?.tpl ?? null;
const t = ( id, slot, tpl ) => ( { id, slot, finder: { tpl } } );

test( 'a root and a part on one draft element: the root owns it', () => {
	const owners = homeTargets( [ t( 'a', '', 'X#0' ), t( 'b', '.sgs-nav-drawer__body', 'X#0' ) ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'a' );
} );

test( 'a root and nested repeated copies on one element: the innermost copy owns it', () => {
	const row = '.l > .l__item:nth-of-type(1)';
	const owners = homeTargets( [ t( 'r', '', 'X#0' ), t( 'i', row, 'X#0' ), t( 'k', `${ row } > .l__link`, 'X#0' ) ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'k' );
} );

test( 'a copy with a one-step slot loses to a deeper one whichever order they come in', () => {
	const row = '.l > .l__item:nth-of-type(2)';
	const owners = homeTargets( [ t( 'k', `${ row } > .l__link:nth-of-type(1)`, 'X#0' ), t( 'i', row, 'X#0' ) ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'k' );
} );

test( 'targets on different elements, and one target alone on its element, have no owner entry', () => {
	assert.equal( homeTargets( [ t( 'a', '', 'X#0' ), t( 'b', '.p', 'Y#0' ) ], keyOf ).size, 0 );
} );

test( 'two parts on one element and no root, none a repeated copy: no owner is named', () => {
	assert.equal( homeTargets( [ t( 'a', '.p', 'X#0' ), t( 'b', '.q', 'X#0' ) ], keyOf ).size, 0 );
} );

test( 'MUST FAIL before shared holders: a part read at another part\'s element for its layout alone leaves the motion to that part', () => {
	const owners = homeTargets( [ t( 'b', '.n__burger', 'X#0' ), { ...t( 'i', '.n__burger > .n__icon', 'X#0' ), sharedWith: '.n__burger' } ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'b' );
	assert.equal( homeTargets( [ t( 'i', '.n__burger > .n__icon', 'X#0' ), { ...t( 'b', '.n__burger', 'X#0' ) }, { ...t( 'j', '.n__burger > .n__other', 'X#0' ), sharedWith: '.n__burger' } ], keyOf ).get( 'X#0' ), 'b', 'whichever order they come in' );
} );

test( 'motionWrites: a part that shares the root\'s element takes no layer of its own', () => {
	const db = openDb();
	const finder = { tpl: 'Root/108#0' };
	const BODY = '.sgs-nav-drawer__body';
	const node = { index: 0, name: 'sgs/nav-drawer', targets: [ { id: '0:', slot: '', finder }, { id: `0:${ BODY }`, slot: BODY, finder } ] };
	const slide = { id: 'A-36', mechanism: 'waapi', status: 'active', element: { dc: 'Root', template_tpl_id: '108' }, trigger: { type: 'state', detail: 'open false → true' }, iterations: 1, direction: 'normal', duration_ms: 560, delay_ms: 0, easing: 'ease', fill: 'both',
		properties: [ { property: 'transform', from: 'translateX(100%)', to: 'none' } ] };
	const flat = [ { name: 'sgs/nav-drawer', attributes: {}, ref: 'r0' } ];
	const out = motionWrites( { nodes: [ node ], flat, refOf: ( x ) => x.ref, records: [ slide ], sampled: {}, loops: {}, mdb: motionDb( db ), schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, db } );
	assert.deepEqual( Object.keys( flat[ 0 ].attributes.sgsMotion?.elements ?? {} ), [ 'root' ] );
	assert.ok( ! out.unmapped.some( ( u ) => 'A-36' === u.value && /body/.test( u.slot ) ), 'the body target raises no row for the record the root holds' );
} );
