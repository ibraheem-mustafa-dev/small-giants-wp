// A button's icon hover the draft gives a painted circle moves the whole circle (`iconSlideMoves`); a glyph inside a still
// circle keeps the default. The rule is lib/fill-motion.mjs::motionWrites, the circle read by
// lib/motion-behaviour-settings.mjs::paintsCircle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { paintsCircle } from '../lib/motion-behaviour-settings.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/button': [ { target: 'icon', css_element: 'icon' } ] } ) ) );
const corners = ( v ) => [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, v ] );
const element = ( decls ) => ( { tag: 'span', style: { static: decls } } );
const RING = element( [ [ 'width', '40px' ], [ 'height', '40px' ], ...corners( '50%' ), [ 'border-top-width', '1.5px' ], [ 'border-top-style', 'solid' ], [ 'border-top-color', 'rgba(255, 255, 255, 0.4)' ], [ 'background-color', 'transparent' ] ] );
const DISC = element( [ [ 'width', '32px' ], [ 'height', '32px' ], ...corners( '999px' ), [ 'background-color', '#E7D768' ] ] );
const GLYPH = element( [ [ 'display', 'flex' ] ] );
const PILL = element( [ [ 'width', '80px' ], [ 'height', '40px' ], ...corners( '999px' ), [ 'background-color', '#E7D768' ] ] );
const BARE = element( [ [ 'width', '40px' ], [ 'height', '40px' ], ...corners( '50%' ), [ 'background-color', 'transparent' ] ] );

const run = ( box, hasAttr = ( b, a ) => 'iconSlideMoves' === a ) => {
	const record = { id: 'H-1', mechanism: 'css-transition', status: 'active', element: { dc: 'Site', template_tpl_id: '727', description: 'span {{ arrowIcon }}' }, trigger: { type: 'hover', detail: ':hover' }, properties: [ { property: 'transform', from: 'none', to: 'translateY(-4px) scale(1.08)', duration_ms: 350, easing: 'ease' } ], source: { code: 'transition:transform .35s ease' } };
	const flat = [ { name: 'sgs/button', attributes: {}, ref: 'b0' } ];
	const nodes = [ { index: 0, name: 'sgs/button', targets: [ { id: '0:icon', slot: '.sgs-button__icon', finder: { tpl: 'Site/727#0' } } ] } ];
	motionWrites( { facts: { elements: { 'Site/727': { template: box } } }, nodes, flat, refOf: ( x ) => x.ref, records: [ record ], mdb, schema, rawSnapshot: { settings: { custom: {} } }, template: { elements: {} }, hasAttr } );
	return flat[ 0 ].attributes;
};

test( 'MUST FAIL: a ringed circle the draft moves on hover moves whole', () => {
	const attrs = run( RING );
	assert.ok( attrs.sgsMotion?.elements?.icon?.hover, 'the hover is written on the icon part' );
	assert.equal( attrs.iconSlideMoves, 'circle' );
} );

test( 'MUST FAIL: a filled disc the draft moves on hover moves whole', () => assert.equal( run( DISC ).iconSlideMoves, 'circle' ) );

test( 'the opposite: a glyph the draft moves inside its circle keeps the default', () => assert.equal( run( GLYPH ).iconSlideMoves, undefined ) );

test( 'a block with no such setting is not given one', () => assert.equal( run( RING, () => false ).iconSlideMoves, undefined ) );

test( 'a pill and an unpainted round box are not circles', () => {
	assert.equal( paintsCircle( PILL ), false );
	assert.equal( paintsCircle( BARE ), false );
} );
