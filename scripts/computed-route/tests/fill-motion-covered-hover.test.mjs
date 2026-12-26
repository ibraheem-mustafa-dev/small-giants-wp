// A hover the pointer never starts in the draft (another element covers its own) moves nothing on the clone: neither its
// inventory record nor the state read, which forces :hover past the cover, writes it (lib/fill-motion.mjs::motionWrites).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';

const db = openDb();
const schema = loadMotionSchema();
const nodes = [ { index: 0, name: 'sgs/card-grid', targets: [ { id: '0:img', slot: '.sgs-card-grid__item:nth-of-type(1) > .sgs-card-grid__image-wrap', finder: { tpl: 'Root/10#1' } } ] } ];
const HOVER = { id: 'TR-1', mechanism: 'css-transition', status: 'active', element: { dc: 'Draft', template_tpl_id: '10' }, trigger: { type: 'hover', detail: 'style-hover rule on the same element' }, properties: [ { property: 'transform', from: null, to: 'scale(1.07)' } ], duration_ms: 1000, easing: 'ease' };
const reads = { declared: { 1440: { '0:img': { transform: 'none' } } }, widths: { 1440: { '0:img': { styles: {} } } }, states: { 1440: { looks: { '0:img': [ { states: [ 'hover' ], declared: { transform: 'scale(1.07)' }, rendered: {} } ] } } } };
const run = ( unreached ) => {
	const flat = [ { name: 'sgs/card-grid', attributes: {}, ref: 'r0' } ];
	motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [ HOVER ], unreached, mdb: motionDb( db ), db, schema, rawSnapshot: {}, rootComponent: 'Draft', reads, calFor: () => ( { settings: {} } ) } );
	return flat[ 0 ].attributes.sgsMotion?.elements?.[ 'image-wrap' ]?.hover?.state?.values?.scale;
};

test( 'MUST FAIL: a covered picture does not grow on hover', () => {
	assert.equal( run( new Set( [ 'TR-1' ] ) ), undefined );
} );

test( 'a picture the pointer reaches keeps its hover grow', () => {
	assert.equal( run( new Set() ), 1.07 );
} );
