// Spec 48 FR-48-77 and Spec 38A FR-38A-41: where Follow pointer reaches its largest angle. A draft whose tilt is the
// pointer's distance from the centre times a factor turns in a straight line to the very edge, so the draft's own angle is
// saved with the edge at 0; a formula bent on the way (a limit, a curve, a power) or stating a maximum keeps the reading
// that fits the script's own edge, and no edge is saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { recogniseBehaviour } from '../lib/motion-behaviours.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { behaviourWrites } from '../lib/apply-motion-behaviours.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const HOST = "e.target.closest('[data-lean]')";
const AXIS = "(0.5 - y) + ' ' + (x - 0.5) + ' 0 ' + ";
const DIST = 'Math.hypot(x - 0.5, y - 0.5)';
const tilt = ( formula ) => ( { id: 'J-1', name: 'js-style-write', mechanism: 'js-style-write', status: 'active', element: { dc: 'Site', template_tpl_id: null, selector: HOST }, trigger: { type: 'pointer-move', detail: 'pointermove listener on document' }, properties: [ { property: 'rotate', from: null, to: null, formula } ], duration_ms: 600, delay_ms: 0, easing: null, source: { file: 'Site.dc.html', function: 'bind', code: '' } } );
const saved = ( formula ) => {
	const { maxAngle, followEdge } = recogniseBehaviour( tilt( formula ), {} ).hoverState;
	return [ maxAngle, followEdge ];
};

test( 'MUST FAIL: a tilt of the distance times a factor saves the draft\'s own angle, reached at the very edge', () => {
	assert.deepEqual( saved( `${ AXIS }(${ DIST } * 16).toFixed(2) + 'deg'` ), [ 8, 0 ] );
	assert.deepEqual( saved( `${ AXIS }${ DIST } * 16 + 'deg'` ), [ 8, 0 ] );
	assert.deepEqual( saved( '`${ 0.5 - y } ${ x - 0.5 } 0 ${ (Math.hypot(x - 0.5, y - 0.5) * 24).toFixed(1) }deg`' ), [ 12, 0 ] );
} );

test( 'a bent formula, or one stating a maximum, keeps its reading and saves no edge', () => {
	for ( const [ formula, angle ] of [
		[ `${ AXIS }Math.min(7, ${ DIST } * 16) + 'deg'`, 7.2 ],
		[ `${ AXIS }clamp(0, ${ DIST } * 16, 7) + 'deg'`, 7.2 ],
		[ `${ AXIS }(Math.tanh(${ DIST } * 16) * 8) + 'deg'`, 7.2 ],
		[ `${ AXIS }(${ DIST } * 16 * y) + 'deg'`, 7.2 ],
		[ `${ AXIS }(${ DIST } * 16 - 2) + 'deg'`, 7.2 ],
		[ `${ AXIS }(${ DIST } * 16 + 2) + 'deg'`, 7.2 ],
		[ `${ AXIS }(2 + ${ DIST } * 16) + 'deg'`, 7.2 ],
		[ `${ AXIS }(${ DIST } * 16) ** 2 + 'deg'`, 7.2 ],
		[ `${ AXIS }(2 * ${ DIST } * 16) + 'deg'`, 7.2 ],
		[ `x, y in card; rotate = ${ DIST }*16 + 'deg' (max ≈ 11.3deg at a corner)`, 7.2 ],
		[ 'rotateY((x - 0.5) * 12deg)', 10.8 ],
		[ `Math.pow(x - 0.5, 2) * 12deg`, 10.8 ],
	] ) {
		assert.deepEqual( saved( formula ), [ angle, undefined ], formula );
	}
} );

test( 'MUST FAIL: Fill writes the edge of 0 beside the angle on the tilting element', () => {
	const nodes = [ { index: 0, name: 'sgs/container', targets: [ { id: '0:', slot: '', finder: { tpl: 'Site/10#0' } } ] } ];
	const template = { elements: { 'Site/10': { attrs: { 'data-lean': '' } } } };
	const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [] } ) ) );
	const out = motionWrites( { nodes, flat: [ { name: 'sgs/container', attributes: {}, ref: 'r0' } ], refOf: ( x ) => x.ref, records: [ tilt( `${ AXIS }(${ DIST } * 16).toFixed(2) + 'deg'` ) ], mdb, schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, template, draftTemplate: template } );
	const { values } = out.writes.find( ( w ) => 'sgsMotion' === w.attr ).after.elements.root.hover.state;
	assert.equal( values.maxAngle, 8 );
	assert.equal( values.followEdge, 0 );
} );

test( 'MUST FAIL: with a database that has no field for the edge, neither Fill nor the apply stage saves the angle alone: each stops and names the cure', () => {
	const db = openDb( motionFixtureDb( { 'sgs/container': [] } ) );
	const nodes = [ { index: 0, name: 'sgs/container', targets: [ { id: '0:', slot: '', finder: { tpl: 'Site/10#0' } } ] } ];
	const template = { elements: { 'Site/10': { attrs: { 'data-lean': '' } } } };
	const records = [ tilt( `${ AXIS }(${ DIST } * 16).toFixed(2) + 'deg'` ) ];
	const full = motionDb( db );
	const oldFile = motionFixtureDb( { 'sgs/container': [] } );
	const edit = new DatabaseSync( oldFile );
	assert.equal( edit.prepare( "DELETE FROM motion_fields WHERE field_path LIKE '%.hover.state.values.followEdge'" ).run().changes, 1 );
	edit.close();
	const old = motionDb( openDb( oldFile ) );
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'r0' } ];
	const fill = ( mdb ) => motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, mdb, schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, template, draftTemplate: template } );
	const doc = { v: 1, elements: {} };
	const apply = ( mdb ) => behaviourWrites( { recs: records, allRecords: records, block: 'sgs/container', part: 'root', doc, saved: {}, mdb, schema: loadMotionSchema(), ctx: {}, db, template } );
	assert.throws( () => fill( old ), /no hover field followEdge .*reseed it from this checkout/ );
	assert.deepEqual( flat[ 0 ].attributes, {} );
	assert.throws( () => apply( old ), /no hover field followEdge .*reseed it from this checkout/ );
	assert.deepEqual( doc.elements, {} );
	apply( full );
	assert.deepEqual( [ doc.elements.root.hover.state.values.maxAngle, doc.elements.root.hover.state.values.followEdge ], [ 8, 0 ] );
} );
