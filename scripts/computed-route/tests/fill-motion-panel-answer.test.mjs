// A closed disclosure's answer is read from the draft with its panel open (`reveal.panel`, lib/skeleton-widgets.mjs). What the
// draft plays when that answer mounts is the panel opening, which the disclosure block plays itself, so the answer's own block
// takes no load entrance for it (lib/fill-motion.mjs::motionWrites).
// Run: node tools/run-tests.mjs tests/fill-motion-panel-answer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';

const mdb = motionDb( openDb() );
const schema = loadMotionSchema();
const ANSWER = 'Site/39#0';
const FADE = { id: 'CA-1', mechanism: 'css-animation', status: 'active', element: { dc: 'Site', template_tpl_id: '39' }, trigger: { type: 'mount' }, duration_ms: 300, delay_ms: 0, easing: 'ease', iterations: 1, direction: 'normal', properties: [ { property: 'opacity', from: '0', to: '1' } ] };
const run = ( reveal, { records = [ FADE ] } = {} ) => {
	const flat = [ { name: 'sgs/text', attributes: {}, ref: 'r0' } ];
	const nodes = [ { index: 0, name: 'sgs/text', node: { draftRef: { tpl: ANSWER } }, targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: ANSWER }, ...( reveal ? { reveal } : {} ) } ] } ];
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, mdb, schema, rawSnapshot: {}, rootComponent: 'Site' } );
	return { entrance: flat[ 0 ].attributes.sgsMotion?.elements?.root?.entrance ?? null, out };
};

test( 'MUST FAIL: a mount fade on a disclosure answer is the panel opening, never the answer\'s entrance', () => {
	const { entrance, out } = run( { component: 'Site', keys: { open: true }, panel: true } );
	assert.equal( entrance, null );
	assert.ok( out.notes.some( ( n ) => n.text.startsWith( 'CA-1:' ) ), 'the record is accounted for' );
} );

test( 'a mount fade on any other element, revealed or not, stays its entrance', () => {
	assert.ok( run( null ).entrance?.base );
	assert.ok( run( { component: 'Site', keys: { tab: 'details' } } ).entrance?.base );
} );

test( 'MUST FAIL: a one-shot CSS animation on a disclosure answer starts as its panel inserts it, so it is the panel opening', () => {
	const css = { ...FADE, id: 'K-1', trigger: { type: 'load', detail: 'runs while the declaration applies' } };
	const panel = { component: 'Site', keys: { open: true }, panel: true };
	assert.equal( run( panel, { records: [ css ] } ).entrance, null );
	assert.ok( run( null, { records: [ css ] } ).entrance?.base, 'the same record on an element on the page at load is its entrance' );
} );
