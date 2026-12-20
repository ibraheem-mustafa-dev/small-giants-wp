// Spec 48 FR-48-78, Spec 38A FR-38A-44 (Bean, 4 December, Design 12): a bar the clone builds from code starts with the
// overflow ticker a bar inserted in the editor starts with (the block's shipped layer, which runs only where the badges no
// longer fit), unless the draft runs its own marquee there (lib/fill-default-ticker.mjs, called by
// lib/fill-motion.mjs::motionWrites). A block takes it when it declares the overflow setting; nothing is named by block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema, enumerateFields } from '../lib/motion-schema.mjs';
import { validateMotionWrite } from '../lib/motion-validate.mjs';
import { finishedEffect, motionWrites } from '../lib/fill-motion.mjs';
import { shippedTicker, offersTicker, defaultTicker } from '../lib/fill-default-ticker.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const schema = loadMotionSchema();
const fields = ( keep = () => true ) => enumerateFields( schema ).filter( ( f ) => 'effects' === f.layer && keep( f ) ).map( ( f ) => ( {
	def_name: f.node, field: f.path.split( '.' ).pop(), panel: 'effects', layer: f.layer, effect: f.effect,
	field_path: `elements.<target>.${ f.layer }${ f.effect ? `[effect=${ f.effect }]` : '' }.${ f.path }`,
	field_type: f.fieldType, css_property: f.cssProperty, state: f.state, per_device: f.perDevice ? 1 : 0, enum_json: f.enum ? JSON.stringify( f.enum ) : null,
} ) );
const fx = { effect: 'marquee', tier: 'vanilla', plugin_set: 'none', reduced_motion: 'off', editor_story: 'static', triggers: 'load,visible', owned_properties: JSON.stringify( { channels: [], properties: [], slots: [] } ), panels: JSON.stringify( [ 'effects' ] ) };
const dbOf = ( motion_fields ) => motionDb( openDb( fixtureDb( {
	motion_targets: [ 'sgs/bar', 'sgs/plain' ].map( ( block_slug ) => ( { block_slug, target: 'root', css_element: 'root', kind: 'root' } ) ),
	motion_fields,
	fx_effects: [ fx ],
} ) ) );
const mdb = dbOf( fields() );
const offers = { qualifying: { 'sgs/bar': [ 'marquee' ], 'sgs/plain': [ 'marquee' ] }, elementsOf: () => null };
const SNAPSHOT = { settings: { custom: {} } };
// Only sgs/bar declares the overflow setting.
const hasAttr = ( block, attr ) => 'sgs/bar' === block && 'overflowMode' === attr;

const node = ( index, name ) => ( { index, name, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: `Site/${ 20 + index }#0` } } ] } );
const run = ( names, records = [], loops = {}, db = mdb, offered = offers ) => {
	const nodes = names.map( ( name, i ) => node( i, name ) );
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {}, ref: `r${ n.index }` } ) );
	return { flat, out: motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, loops, mdb: db, schema, rawSnapshot: SNAPSHOT, offers: offered, hasAttr } ) };
};
const rootEffects = ( n ) => n.attributes.sgsMotion?.elements?.root?.effects ?? [];

test( 'MUST FAIL: a bar whose draft runs no marquee starts with the block\'s shipped overflow ticker on its root', () => {
	const shipped = shippedTicker();
	assert.equal( shipped.values.belowBreakpoint, 'overflow', 'the shipped layer runs only where the badges do not fit' );
	const { flat, out } = run( [ 'sgs/bar' ] );
	const layers = rootEffects( flat[ 0 ] );
	assert.equal( layers.length, 1, JSON.stringify( flat[ 0 ].attributes ) );
	assert.equal( layers[ 0 ].effect, 'marquee' );
	assert.deepEqual( layers[ 0 ].values, { ...shipped.values, reducedMotionMode: 'swap' }, 'the values are the shipped file\'s, not a copy in code, and the strip stays on one line under reduced motion' );
	assert.deepEqual( out.unmapped, [] );
	assert.match( out.notes.map( ( n ) => n.text ).join( ' ' ), /no marquee in the draft: the shipped overflow ticker/ );
	assert.equal( validateMotionWrite( flat[ 0 ].attributes.sgsMotion, schema ).valid, true );
	assert.equal( out.writes.filter( ( w ) => 'sgsMotion' === w.attr ).length, 1 );
} );

test( 'MUST FAIL: every ticker written stays on one line under reduced motion, but not one that runs up or down nor another effect', () => {
	const of = ( effect, values ) => finishedEffect( { effect, values, devices: null, trigger: null }, { block: 'sgs/bar', target: 'root', mdb, schema, offers, ctx: {}, id: 'x' } ).layer?.values?.reducedMotionMode;
	assert.equal( of( 'marquee', { speed: 30, direction: 'right' } ), 'swap', 'the draft\'s own ticker' );
	assert.equal( of( 'marquee', { speed: 30, direction: 'up' } ), undefined );
	assert.equal( of( 'marquee', { speed: 30, reducedMotionMode: 'wrap' } ), 'wrap', 'a choice already made stands' );
} );

test( 'negative control: a block that does not declare the overflow setting gets no layer', () => {
	const { flat, out } = run( [ 'sgs/plain' ] );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( offersTicker( 'sgs/plain', hasAttr, offers ), false );
	assert.equal( offersTicker( 'sgs/bar', undefined, offers ), false, 'no attribute check, no layer' );
	assert.equal( offersTicker( 'sgs/bar', hasAttr, undefined ), false, 'no offer data, no layer' );
} );

test( 'MUST FAIL: a block that declares the setting but is not offered the marquee effect gets no layer and no row', () => {
	const { flat, out } = run( [ 'sgs/bar' ], [], {}, mdb, { qualifying: { 'sgs/bar': [ 'ambient-float' ] }, elementsOf: () => null } );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'negative control: every bar of a surface is judged on its own', () => {
	const { flat } = run( [ 'sgs/bar', 'sgs/plain', 'sgs/bar' ] );
	assert.deepEqual( flat.map( ( n ) => rootEffects( n ).length ), [ 1, 0, 1 ] );
} );

// A strip the draft's code builds and moves only on narrower screens: its loop names no template element.
const timed = ( box ) => ( { loops: [ { css: true, name: 'mmMarquee', duration: 24000, delay: 0, direction: 'normal', easing: 'linear', frames: [ { offset: 0, transform: 'translateX(0px)' }, { offset: 1, transform: 'translateX(-50%)' } ] } ], box, marquee: null, smil: [] } );
const idle = ( box ) => ( { loops: [], box, marquee: null, smil: [] } );
const STRIP = { id: 'K', mechanism: 'css-animation', status: 'active', element: { dc: 'Site', template_tpl_id: null, nearest_tpl_id: '20' }, trigger: { type: 'state' }, properties: [ { property: 'animation-name', from: null, to: 'mmMarquee' }, { property: 'transform', from: 'translateX(0px)', to: 'translateX(-50%)' } ], duration_ms: 24000, delay_ms: 0, easing: 'linear', iterations: 'infinite', direction: 'normal' };

test( 'MUST FAIL: a bar whose draft runs its own marquee keeps that one, never a second', () => {
	const loops = { '0:': { 1440: idle( { width: 1240, height: 60 } ), 768: timed( { width: 2400, height: 60 } ), 375: timed( { width: 2400, height: 60 } ) } };
	const { flat, out } = run( [ 'sgs/bar' ], [ STRIP ], loops );
	const layers = rootEffects( flat[ 0 ] );
	assert.equal( layers.length, 1, JSON.stringify( layers ) );
	assert.equal( layers[ 0 ].id, 'marquee-1', 'the draft\'s layer, named by the writer, not the shipped id' );
	assert.equal( layers[ 0 ].values.speed, 50, 'the draft\'s speed (half a 2400px track over 24s is 50px/s), not the shipped 40' );
	assert.equal( out.notes.some( ( n ) => /no marquee in the draft/.test( n.text ) ), false );
} );

test( 'negative control: a layer already on the root stands, and the default is named as skipped', () => {
	const doc = { v: 1, elements: { root: { effects: [ { id: 'm', effect: 'marquee', trigger: 'load', values: { belowBreakpoint: 'mobile' } } ] } } };
	const r = defaultTicker( { block: 'sgs/bar', doc, hasAttr, offers, finish: () => assert.fail( 'must not write' ), place: () => assert.fail( 'must not place' ) } );
	assert.match( r.skip, /draft's own marquee/ );
	assert.equal( doc.elements.root.effects.length, 1 );
});

test( 'MUST FAIL: a framework that offers no range field cannot hold the shipped ticker, and nothing is written', () => {
	const bare = dbOf( fields( ( f ) => ! /belowBreakpoint/.test( f.path ) ) );
	const { flat, out } = run( [ 'sgs/bar' ], [], {}, bare );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined, 'a marquee with no range would run at every width' );
	assert.ok( out.unmapped.some( ( u ) => 'default-ticker' === u.value && /belowBreakpoint/.test( u.reason ) ), JSON.stringify( out.unmapped ) );
} );
