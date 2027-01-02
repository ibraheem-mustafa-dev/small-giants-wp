// R186 (MM-034): a looped list's node reads one draft hover (translateX 4px on the first looped <a>) and lib/fill-motion.mjs::motionWrites
// wrote it to root, item and item-link, because all three targets resolve to the same draft element, so the whole list moved.
// The draft's <a> is the whole row, which stands here as the item part: the move belongs to that part alone (lib/fill-motion-home.mjs::rowOfLink).
// Real framework DB (read only). Run: node tools/run-tests.mjs tests/fix-R186.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/icon-list', 'mamas-munches-redesign' );

const db = openDb();
const mdb = motionDb( db );
const schema = loadMotionSchema();
const finder = { tpl: 'Site/30#0' };
const ITEM = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1)';
const LINK = `${ ITEM } > .sgs-icon-list__item-link`;
const node = { index: 0, name: 'sgs/icon-list', targets: [ { id: '0:', slot: '', finder }, { id: `0:${ ITEM }`, slot: ITEM, finder }, { id: `0:${ LINK }`, slot: LINK, finder } ] };
const hover = { id: 'TR-7', mechanism: 'css-transition', status: 'active', element: { dc: 'Site', template_tpl_id: '30' }, trigger: { type: 'hover' }, iterations: 1, direction: 'normal', duration_ms: 200, delay_ms: 0, easing: 'ease',
	properties: [ { property: 'transform', from: null, to: 'translateX(4px)', duration_ms: 200, delay_ms: 0, easing: 'ease' } ] };

test( 'R186: one draft hover on the looped <a> is written to the part of the row only, never the root or the box of its words', () => {
	const flat = [ { name: 'sgs/icon-list', attributes: {}, ref: 'r0' } ];
	motionWrites( { nodes: [ node ], flat, refOf: ( x ) => x.ref, records: [ hover ], sampled: {}, loops: {}, mdb, schema, rawSnapshot: { settings: { custom: {} } }, db, calFor: () => cal } );
	const els = flat[ 0 ].attributes.sgsMotion?.elements ?? {};
	const withHover = Object.keys( els ).filter( ( k ) => els[ k ]?.hover );
	assert.deepEqual( withHover, [ 'item' ], `expected the hover on the row only, got ${ JSON.stringify( withHover ) }` );
} );
