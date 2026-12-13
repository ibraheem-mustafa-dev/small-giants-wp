// R175 IN-062 step (1): an endless marquee loop on a lane that pairs to a slot the block declares no motion part for is offered to the block's
// root (lib/motion-effects.mjs::placeEffect puts a block-level effect there), so the strip moves; the loop's values are the measured run when
// the draft computes its end and duration (the Indus startMarquee). A loop that is not a block-level effect stays a row.
// Run: node tools/run-tests.mjs tests/fix-R175-lane.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema, enumerateFields } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const schema = loadMotionSchema();
const FIELDS = enumerateFields( schema ).filter( ( f ) => /^(entrance\.base|effects)$/.test( f.layer ) ).map( ( f ) => ( {
	def_name: f.node, field: f.path.split( '.' ).pop(), panel: f.layer.split( '.' )[ 0 ], layer: f.layer, effect: f.effect,
	field_path: `elements.<target>.${ f.layer }${ f.effect ? `[effect=${ f.effect }]` : '' }.${ f.path.replace( '[]', '' ) }`,
	field_type: f.fieldType, css_property: f.cssProperty, state: f.state, per_device: f.perDevice ? 1 : 0,
} ) );
const fx = ( effect, triggers, channels ) => ( { effect, tier: 'vanilla', plugin_set: 'none', reduced_motion: 'off', editor_story: 'static', triggers, owned_properties: JSON.stringify( { channels, properties: [], slots: [] } ), panels: JSON.stringify( [ 'effects' ] ) } );
const DB = fixtureDb( {
	motion_targets: [ { block_slug: 'sgs/brand-strip', target: 'root', css_element: 'root', kind: 'root' }, { block_slug: 'sgs/card', target: 'root', css_element: 'root', kind: 'root' } ],
	motion_fields: FIELDS,
	fx_effects: [ fx( 'marquee', 'load,visible', [] ), fx( 'ambient-float', 'load,visible', [ 'translate' ] ) ],
} );
const mdb = motionDb( openDb( DB ) );
const SNAPSHOT = { settings: { custom: { duration: { fast: '250ms' }, easing: { emphasised: 'cubic-bezier(0.16, 0.84, 0.32, 1)' } } } };

// The real Indus A-25: a Web Animation whose end and duration the code computes (`dist`, `dur`).
const LANE = { id: 'A-25', mechanism: 'waapi', status: 'active', element: { dc: 'Site', template_tpl_id: '222' }, trigger: { type: 'mount' }, iterations: 'infinite', easing: 'linear', direction: 'normal', duration_ms: 'dur', delay_ms: 0, properties: [ { property: 'transform', from: 'translateX(0)', to: "'translateX(-' + dist + 'px)'", formula: "'translateX(-' + dist + 'px)'" } ] };
const running = ( dist = 1700, speed = 0.045 ) => ( { loops: [ { css: false, name: null, duration: dist / speed, delay: 0, direction: 'normal', easing: 'linear', playbackRate: 1, frames: [ { offset: 0, transform: 'translateX(0px)' }, { offset: 1, transform: `translateX(-${ dist }px)` } ] } ], box: { width: 4000, height: 60 }, marquee: null, smil: [] } );
const node = ( slot = '.sgs-brand-strip__lane', name = 'sgs/brand-strip' ) => ( { index: 0, name, targets: [ { id: '0:lane', slot, finder: { tpl: `Site/222#0` } } ] } );
const run = ( records, loops, name = 'sgs/brand-strip' ) => {
	const nodes = [ node( '.sgs-brand-strip__lane', name ) ];
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {}, ref: `r${ n.index }` } ) );
	return { flat, out: motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, sampled: {}, loops, mdb, schema, rawSnapshot: SNAPSHOT } ) };
};

test( 'MUST FAIL (R175 IN-062): a marquee lane on a slot the block declares no part for is written as the block\'s marquee, its speed the measured run', () => {
	const { flat, out } = run( [ LANE ], { '0:lane': { 1440: running(), 768: running(), 375: running() } } );
	const layer = flat[ 0 ].attributes.sgsMotion?.elements?.root?.effects?.find( ( e ) => 'marquee' === e.effect );
	assert.ok( layer, `no marquee on the root; unmapped: ${ JSON.stringify( out.unmapped ) }` );
	assert.equal( layer.values.speed, 45 );
	assert.equal( layer.values.direction, 'left' );
	assert.deepEqual( out.unmapped, [], 'no row is left for the lane or for the render showing motion on it' );
} );

test( 'control: a lane that is not an endless loop, or one the render does not show running, stays a row and writes no marquee', () => {
	const once = run( [ { ...LANE, iterations: 1 } ], { '0:lane': { 1440: running() } } );
	assert.equal( once.flat[ 0 ].attributes.sgsMotion?.elements?.root?.effects?.length ?? 0, 0 );
	assert.ok( once.out.unmapped.some( ( u ) => 'A-25' === u.value ) );
	const still = run( [ LANE ], { '0:lane': { 1440: { loops: [], box: { width: 4000, height: 60 }, marquee: null, smil: [] } } } );
	assert.equal( still.flat[ 0 ].attributes.sgsMotion?.elements?.root?.effects?.length ?? 0, 0 );
	assert.ok( still.out.unmapped.some( ( u ) => 'A-25' === u.value ) );
} );

test( 'control: an effect only a part can take (an ambient float) on that slot is not moved to the root', () => {
	const float = { ...LANE, id: 'F1', duration_ms: 4200, easing: 'ease-in-out', direction: 'alternate', properties: [ { property: 'transform', from: 'translateY(0)', to: 'translateY(-12px)' } ] };
	const { flat, out } = run( [ float ], { '0:lane': { 1440: { loops: [], box: { width: 100, height: 100 }, marquee: null, smil: [] } } } );
	assert.equal( flat[ 0 ].attributes.sgsMotion?.elements?.root?.effects?.some( ( e ) => 'ambient-float' === e.effect ) ?? false, false );
	assert.ok( out.unmapped.some( ( u ) => 'F1' === u.value ) );
} );

test( 'control: a block that does not offer the marquee keeps the lane as a row', () => {
	const { flat, out } = run( [ LANE ], { '0:lane': { 1440: running() } }, 'sgs/card' );
	assert.equal( flat[ 0 ].attributes.sgsMotion?.elements?.root?.effects?.length ?? 0, 0 );
	assert.ok( out.unmapped.some( ( u ) => 'A-25' === u.value ) );
} );

test( 'the lane\'s hover control (J-38) sets the hover rate on the marquee layer the lane is now written as', () => {
	const J = { id: 'J-38', mechanism: 'waapi-control', status: 'active', element: { dc: 'Site', template_tpl_id: null, nearest_tpl_id: '222', selector: 'this._mq._anim' }, trigger: { type: 'hover', detail: 'onMouseEnter on Site:221 (pauseMarquee)' }, properties: [ { property: 'playback-rate', from: null, to: 0.15 } ], iterations: 1 };
	const { flat, out } = run( [ LANE, J ], { '0:lane': { 1440: running() } } );
	const layer = flat[ 0 ].attributes.sgsMotion?.elements?.root?.effects?.find( ( e ) => 'marquee' === e.effect );
	assert.equal( layer?.values.hoverRate, 0.15, `unmapped: ${ JSON.stringify( out.unmapped ) }` );
} );
