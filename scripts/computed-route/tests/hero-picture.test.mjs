// A split hero's picture and its frame: Fill and the applier place an entrance by the draft element it moves.
// Run: node --test tests/hero-picture.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { motion } from '../lib/apply-family-motion.mjs';
import { movesPicture } from '../lib/apply-motion-parts.mjs';
import { lateWrites } from '../lib/apply-late-write.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

// `indus`: a frame (216) round an image-slot (217), inside a floating wrapper (215). `mamas`: the image itself (15).
const FIXTURE = JSON.parse( fs.readFileSync( new URL( './fixtures/hero-picture-records.json', import.meta.url ), 'utf8' ) );
const db = openDb();
const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/hero': [ { target: 'media', css_element: '.sgs-hero__media' }, { target: 'split-media', css_element: '.sgs-hero__media .sgs-media-el' }, { target: 'background', css_element: '.sgs-bg-media' } ] } ) ) );
const rawSnapshot = JSON.parse( fs.readFileSync( new URL( '../../../sites/indus-foods/theme-snapshot.json', import.meta.url ), 'utf8' ) );

const filled = ( { node, records, template, rootComponent }, variant = 'split' ) => {
	const nodes = skeletonNodes( [ node ] );
	const flat = [ { name: 'sgs/hero', attributes: { ...node.attributes, variant }, ref: 'r0' } ];
	const inventory = { elements: Object.keys( template.elements ).map( ( k ) => ( { key: `Root/${ k.split( '/' )[ 1 ] }#0` } ) ) };
	motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, mdb, schema, rawSnapshot: { settings: { custom: {} } }, template, rootComponent, inventory, hasAttr: () => true } );
	return flat[ 0 ].attributes;
};
const duration = ( attrs, part ) => attrs.sgsMotion?.elements?.[ part ]?.entrance?.base?.values?.duration ?? null;

test( 'Fill: the entrance of the frame the picture slot reads goes to the image column; its scroll movement stays on the image', () => {
	const attrs = filled( FIXTURE.indus );
	assert.equal( duration( attrs, 'media' ), 1100 );
	assert.equal( duration( attrs, 'split-media' ), null );
	assert.deepEqual( attrs.sgsMotion.elements[ 'split-media' ].effects.map( ( e ) => e.effect ), [ 'parallax' ] );
} );

test( 'Fill: an entrance on the image itself stays on the image', () => {
	const attrs = filled( FIXTURE.mamas );
	assert.equal( duration( attrs, 'split-media' ), 750 );
	assert.equal( duration( attrs, 'media' ), null );
} );

// The applier's calls are the draft's own animate calls: the values of the records above.
const TARGET = { ref: 'cr-ref-x-1', tpl: 'Root/9#0' };
const call = ( tpl, frames, options ) => ( { key: TARGET.ref, own: false, tpl, frames, options } );
const FRAME = call( '216', [ { clipPath: 'inset(8% 8% 8% 8% round 26px)', opacity: 0, transform: 'scale(.94)' }, { clipPath: 'inset(0% 0% 0% 0% round 22px)', opacity: 1, transform: 'none' } ], { duration: 1100, delay: 200, easing: 'ease' } );
const PHOTO = call( '217', [ { transform: 'scale(1.18)' }, { transform: 'scale(1)' } ], { duration: 1600, delay: 200, easing: 'ease' } );
const FLOAT = call( '215', [ { transform: 'translateY(0px)' }, { transform: 'translateY(-12px)' }, { transform: 'translateY(0px)' } ], { duration: 4200, iterations: null, easing: 'ease-in-out' } );
const late = ( { template, rootComponent }, calls, saved = {} ) => {
	const args = { target: TARGET, block: 'sgs/hero', saved: { variant: 'split', ...saved }, draft: { 1440: { box: { y: 100 } } }, animate: { 1440: calls, 768: calls, 375: calls }, recordsIndex: new Map(), records: [], db, rawSnapshot, template, surface: { draftIndex: `${ rootComponent }.dc.html`, pairs: [ TARGET ] } };
	const op = motion.decide( args ).find( ( i ) => 'op' === i.status );
	if ( ! op ) {
		return { attrs: args.saved, refused: [] };
	}
	const { writes, refused } = lateWrites( { op: { ...op, ref: TARGET.ref, postId: 1, family: 'motion' }, saved: args.saved } );
	return { attrs: writes.reduce( ( a, w ) => ( { ...a, [ w.attr ]: w.value } ), args.saved ), refused };
};

test( 'the applier adds the zoom and the float to what Fill left: entrance, zoom and float, nothing refused', () => {
	const { attrs, refused } = late( FIXTURE.indus, [ FRAME, PHOTO, FLOAT ], filled( FIXTURE.indus ) );
	assert.deepEqual( refused, [] );
	assert.equal( duration( attrs, 'media' ), 1100 );
	assert.equal( duration( attrs, 'split-media' ), 1600 );
	const effects = attrs.sgsMotion.elements[ 'split-media' ].effects.map( ( e ) => e.effect ).sort();
	assert.equal( effects.length, 2, effects.join() );
	assert.ok( effects.includes( 'parallax' ), effects.join() );
} );

test( 'the applier leaves a lone movement of the image itself on the image', () => {
	const photo = call( '15', [ { opacity: 0, translate: '0 28px' }, { opacity: 1, translate: '0 0' } ], { duration: 750, easing: 'ease' } );
	const { attrs, refused } = late( FIXTURE.mamas, [ photo ], filled( FIXTURE.mamas ) );
	assert.deepEqual( refused, [] );
	assert.equal( duration( attrs, 'split-media' ), 750 );
	assert.equal( duration( attrs, 'media' ), null );
} );

test( 'the opposite: a lone movement of the frame goes to the image column, never to the image', () => {
	const { attrs } = late( FIXTURE.indus, [ FRAME ] );
	assert.equal( duration( attrs, 'media' ), 1100 );
	assert.equal( duration( attrs, 'split-media' ), null );
} );

// A draft nobody has built: the frame is two boxes deep, holds a caption beside a painted picture box, and the painted box
// holds a badge; the picture's movement comes first in the list.
const INVENTED = { rootComponent: 'Studio', template: { elements: {
	'Studio/40': { tag: 'div', parent: 'Studio/1' },
	'Studio/41': { tag: 'div', parent: 'Studio/40' },
	'Studio/42': { tag: 'div', parent: 'Studio/41', style: { static: [ [ 'background-image', 'url("a.jpg")' ] ] } },
	'Studio/43': { tag: 'span', parent: 'Studio/42' },
	'Studio/44': { tag: 'p', parent: 'Studio/41' },
} } };

test( 'an invented draft: a painted box is the picture, a box holding others is its frame, whatever their order', () => {
	const t = INVENTED.template;
	assert.deepEqual( [ 40, 41, 42, 43 ].map( ( n ) => movesPicture( t, `Studio/${ n }` ) ), [ false, false, true, true ] );
	const picture = call( '42', [ { transform: 'scale(1.3)' }, { transform: 'scale(1)' } ], { duration: 900 } );
	const outer = call( '40', [ { opacity: 0 }, { opacity: 1 } ], { duration: 500 } );
	const { attrs } = late( INVENTED, [ picture, outer ] );
	assert.equal( duration( attrs, 'split-media' ), 900 );
	assert.equal( duration( attrs, 'media' ), 500 );
	assert.equal( duration( late( INVENTED, [ picture ] ).attrs, 'split-media' ), 900 );
} );

test( 'a hero that is not split keeps every movement on its own parts', () => {
	const attrs = filled( FIXTURE.indus, 'standard' );
	assert.equal( duration( attrs, 'media' ), null );
} );
