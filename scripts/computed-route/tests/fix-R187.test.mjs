// R187 (IN-008, G4-3): the draft animates exactly one element (the drawer panel: A-36 slides in translateX(100%) to none over 560ms).
// motionWrites gives the nav drawer's root target and its body part target the same draft element (both finders Root/108#0), so the
// slide-in lands on root AND body and the body, a child of the root, travels twice. The entrance belongs to the root alone.
// Real framework DB (read only). Run: node tools/run-tests.mjs tests/fix-R187.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';

const db = openDb();
const mdb = motionDb( db );
const schema = loadMotionSchema();
const finder = { tpl: 'Root/108#0' };
const BODY = '.sgs-nav-drawer__body';
const node = { index: 0, name: 'sgs/nav-drawer', targets: [ { id: '0:', slot: '', finder }, { id: `0:${ BODY }`, slot: BODY, finder } ] };
const slide = { id: 'A-36', mechanism: 'waapi', status: 'active', element: { dc: 'Root', template_tpl_id: '108' }, trigger: { type: 'state', detail: 'open false → true' }, iterations: 1, direction: 'normal', duration_ms: 560, delay_ms: 0, easing: 'cubic-bezier(.16,.84,.32,1)', fill: 'both',
	properties: [ { property: 'transform', from: 'translateX(100%)', to: 'none' } ] };
const sample = { trigger: 'load', delayMs: 0, durationMs: 560, delayRawMs: 0, durationRawMs: 560, distancePx: 440, x: 440, y: 0, scale: 1, opacityFrom: 1, from: { opacity: '1', transform: 'matrix(1, 0, 0, 1, 440, 0)', translate: 'none', filter: 'none', clipPath: 'none' }, fromFirstChange: true };

test( 'R187: the drawer\'s one animated element writes its slide-in on root only, not also on the body that reads the same draft element', () => {
	const flat = [ { name: 'sgs/nav-drawer', attributes: {}, ref: 'r0' } ];
	motionWrites( { nodes: [ node ], flat, refOf: ( x ) => x.ref, records: [ slide ], sampled: { '0:': { 1440: sample }, [ `0:${ BODY }` ]: { 1440: sample } }, loops: {}, mdb, schema, rawSnapshot: { settings: { custom: {} } }, db } );
	const els = flat[ 0 ].attributes.sgsMotion?.elements ?? {};
	const withMotion = Object.keys( els ).filter( ( k ) => els[ k ] && Object.keys( els[ k ] ).length );
	assert.deepEqual( withMotion, [ 'root' ], `expected the entrance on root only, got ${ JSON.stringify( withMotion ) }` );
} );
