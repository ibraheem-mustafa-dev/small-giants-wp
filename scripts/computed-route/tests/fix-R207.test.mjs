// R207: a borrowed scroll-reveal entrance (matched by pose at run time) whose duration or delay disagrees with the draft's measured numbers is refused,
// so the mismatch shows as a refusal instead of a wrong animation. Scaffolding copied from fill-motion.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema, enumerateFields } from '../lib/motion-schema.mjs';
import { motionWrites, partForSlot, elementKey, recordsByElement } from '../lib/fill-motion.mjs';
import { entranceCheck } from '../lib/motion-check.mjs';
import { classify, hoverLayer, delayOf, delaySteps, matchByPose } from '../lib/motion-layers.mjs';
import { transformChannels } from '../lib/motion-channels.mjs';
import { snapToken, tokenTypes, clientTokens, presetFor, easingOf } from '../lib/motion-tokens.mjs';
import { validateMotionWrite } from '../lib/motion-validate.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const schema = loadMotionSchema();
const FIELDS = enumerateFields( schema ).filter( ( f ) => /^(entrance\.base|hover\.state)$/.test( f.layer ) ).map( ( f ) => ( {
	def_name: f.node,
	field: f.path.split( '.' ).pop(),
	panel: f.layer.split( '.' )[ 0 ],
	layer: f.layer,
	effect: f.effect,
	field_path: `elements.<target>.${ f.layer }${ f.effect ? `[effect=${ f.effect }]` : '' }.${ f.path.replace( '[]', '' ) }`,
	field_type: f.fieldType,
	css_property: f.cssProperty,
	state: f.state,
	per_device: f.perDevice ? 1 : 0,
} ) );
const preset = ( slug, panel, trigger, values ) => ( { slug, panel, family: slug, kind: 'preset', label: slug, values_json: JSON.stringify( values ), trigger, target_level: 'block', source: 'test' } );
const DB = fixtureDb( {
	motion_targets: [
		{ block_slug: 'sgs/button', target: 'root', css_element: 'root', kind: 'root' },
		{ block_slug: 'sgs/button', target: 'icon', css_element: 'icon', kind: 'part' },
		{ block_slug: 'sgs/card', target: 'root', css_element: 'root', kind: 'root' },
		{ block_slug: 'sgs/card', target: 'media', css_element: '.sgs-card__image-wrap', kind: 'part' },
	],
	motion_fields: FIELDS,
	motion_presets: [
		preset( 'entrance-fade-up', 'entrance', 'scroll', { duration: 'token:entrance.duration', easing: 'token:entrance.easing', from: { opacity: 0, translateY: 'token:entrance.distance' }, to: { opacity: 1, translateY: 0 } } ),
		preset( 'keyframe-bounce', 'entrance', 'scroll', { duration: 'token:entrance.duration', easing: 'ease-in-out', keyframes: [ { offset: 0, translateY: 0 }, { offset: 50, translateY: '-token:distance.sm' }, { offset: 100, translateY: 0 } ] } ),
		preset( 'hover-lift', 'hover', 'hover', { duration: 'token:duration.fast', easing: 'token:easing.emphasised', translateY: '-token:distance.sm' } ),
	],
} );
const mdb = motionDb( openDb( DB ) );
const SNAPSHOT = { settings: { custom: {
	duration: { fast: '250ms', 'extra-slow': '900ms' },
	easing: { ease: 'ease', emphasised: 'cubic-bezier(0.16, 0.84, 0.32, 1)' },
	entrance: { duration: '900ms', distance: '28px', easing: 'cubic-bezier(0.16, 0.84, 0.32, 1)' },
	distance: { xs: '2px', sm: '3px' },
} } };
const ctx = { types: tokenTypes( schema ), tokens: clientTokens( SNAPSHOT ) };

const rec = ( id, over ) => ( { id, mechanism: 'waapi', status: 'active', element: { dc: 'Site', template_tpl_id: '10' }, trigger: { type: 'mount' }, properties: [], duration_ms: 600, delay_ms: 0, easing: 'ease', iterations: 1, direction: 'normal', ...over } );
const node = ( index, name, tpl, slots = {} ) => ( { index, name, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: `Site/${ tpl }#0` } }, ...Object.entries( slots ).map( ( [ slot, finder ] ) => ( { id: `${ index }:${ slot }`, slot, finder } ) ) ] } );
const run = ( nodes, records, sampled = {}, loops = {} ) => {
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {}, ref: `r${ n.index }` } ) );
	return { flat, out: motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, sampled, loops, mdb, schema, rawSnapshot: SNAPSHOT } ) };
};
const shaped = ( over ) => ( { trigger: 'scroll', delayMs: 0, durationMs: 800, delayRawMs: 0, durationRawMs: 800, distancePx: 39, x: 0, y: 39, scale: 0.96, opacityFrom: 0.02, from: { opacity: '0.02', transform: 'matrix(0.96, 0, 0, 0.96, 0, 39)', translate: 'none', filter: 'none', clipPath: 'none' }, fromFirstChange: true, ...over } );

test( 'a run-time scroll reveal whose pose matches but whose duration and delay differ from the draft\'s measured ones is refused, not written', () => {
	const runtime = [ rec( 'A-7', { element: { dc: 'Site', template_tpl_id: null }, trigger: { type: 'scroll-into-view' }, properties: [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateY(28px)', to: 'none' } ], duration_ms: 460, delay_ms: 350, easing: 'ease' } ) ];
	// The draft's drawer container plays 500ms after 360ms (Eye Care EC-013); same from-pose as the borrowed reveal.
	const m = shaped( { distancePx: 28, y: 28, scale: 1, from: { opacity: '0.02', transform: 'matrix(1, 0, 0, 1, 0, 28)', translate: 'none', filter: 'none', clipPath: 'none' }, durationMs: 500, durationRawMs: 500, delayMs: 360, delayRawMs: 360 } );
	const { flat, out } = run( [ node( 0, 'sgs/card', '20' ) ], runtime, { '0:': { 1440: m, 768: m, 375: m } } );
	const doc = flat[ 0 ].attributes.sgsMotion;
	const base = doc?.elements?.root?.entrance?.base;
	assert.equal( base, undefined, `expected no borrowed entrance, got duration ${ base?.values?.duration } delay ${ base?.values?.delay }` );
	assert.ok( out.unmapped.some( ( u ) => /A-7/.test( JSON.stringify( u ) ) ), 'and the refusal is reported against the borrowed record' );
} );

const reveal = ( over = {} ) => [ rec( 'A-7', { element: { dc: 'Site', template_tpl_id: null }, trigger: { type: 'scroll-into-view' }, properties: [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateY(28px)', to: 'none' } ], duration_ms: 460, delay_ms: 350, easing: 'ease', ...over } ) ];
const pose28 = { distancePx: 28, y: 28, scale: 1, from: { opacity: '0.02', transform: 'matrix(1, 0, 0, 1, 0, 28)', translate: 'none', filter: 'none', clipPath: 'none' } };
const baseOf = ( records, measured ) => {
	const { flat, out } = run( [ node( 0, 'sgs/card', '20' ) ], records, { '0:': { 1440: measured, 768: measured, 375: measured } } );
	return { base: flat[ 0 ].attributes.sgsMotion?.elements?.root?.entrance?.base, out };
};

test( 'negative control: the same reveal measured within two frames of its own numbers is still written', () => {
	const { base, out } = baseOf( reveal(), shaped( { ...pose28, durationMs: 450, durationRawMs: 470, delayRawMs: 350 } ) );
	assert.ok( base, `the borrowed entrance is written: ${ JSON.stringify( out.unmapped ) } ${ JSON.stringify( out.notes ) }` );
} );

test( 'a measured duration over two frames away refuses it on its own, whatever the delay says', () => {
	const { base, out } = baseOf( reveal( { delay_ms: 0 } ), shaped( { ...pose28, durationMs: 500, durationRawMs: 500 } ) );
	assert.equal( base, undefined );
	assert.match( JSON.stringify( out.unmapped ), /plays it for 500ms, the record says 460ms/ );
} );

test( 'a held (exact) delay that disagrees refuses it; a scroll delay timed from first sight, only an upper bound, does not', () => {
	const held = baseOf( reveal(), shaped( { ...pose28, durationMs: 450, durationRawMs: 460, delayRawMs: 600, held: true } ) );
	assert.equal( held.base, undefined );
	assert.match( JSON.stringify( held.out.unmapped ), /starts it after 600ms, the record says 350ms/ );
	const bound = baseOf( reveal(), shaped( { ...pose28, durationMs: 450, durationRawMs: 460, delayRawMs: 600 } ) );
	assert.ok( bound.base, 'an upper-bound delay is no evidence against the match' );
} );

test( 'a computed (per item) delay is never compared', () => {
	const { base } = baseOf( reveal( { delay_ms: '(rv.i || 0) * 80' } ), shaped( { ...pose28, durationMs: 450, durationRawMs: 460, delayRawMs: 600, held: true } ) );
	assert.ok( base );
} );
