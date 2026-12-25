// R174: Eye Care home hero. The draft's parallax (J-15) is written on ref heroRef, the image wrapper (Root/113#0) inside the hero (Root/112#0) that the
// block draws as its own background. The hero has no target for the wrapper, so adoptDrawnBehaviours moves the parallax to the hero root (the whole
// section, text and buttons, translates). It must land on the block's `background` motion target.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites, partForSlot, pictureTarget } from '../lib/fill-motion.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/hero': [ { target: 'background', css_element: '.sgs-bg-media' }, { target: 'split-media', css_element: 'split-media' } ] } ) ) );
const SNAPSHOT = { settings: { custom: {} } };
// J-15 as the Eye Care intake holds it (build/intake/intake.json).
const J15 = {
	id: 'J-15', name: 'js-style-write in parallax on ref heroRef', mechanism: 'js-style-write', status: 'active',
	element: { dc: 'Root', template_tpl_id: '113', selector: 'ref heroRef', description: 'written element: ref heroRef' },
	source: { file: 'Eye Care Birmingham.dc.html', function: 'parallax', ref: 'heroRef', code: "el.style.transform = 'translate3d(0,' + y * 0.18 + 'px,0)'" },
	trigger: { type: 'scroll-position', detail: 'scroll listener on window (this._onWin) via parallax' },
	properties: [ { property: 'transform', from: null, to: null, formula: "'translate3d(0,' + y * 0.18 + 'px,0)'" } ],
	duration_ms: 0, delay_ms: 0, stagger: null, easing: null, iterations: 1, direction: null, fill: null,
};
// The hero's skeleton node (build/skeleton/home.skeleton.json): the root, and the background image the block draws as its own, slot .sgs-bg-media > ... at Root/114#0.
const HERO = { index: 0, name: 'sgs/hero', node: { draftSlots: { '.sgs-bg-media > .sgs-media-stack > .sgs-media-el': { tpl: 'Root/114#0' } } }, targets: [
	{ id: '0:', slot: '', finder: { tpl: 'Root/112#0' } },
	{ id: '0:bg', slot: '.sgs-bg-media > .sgs-media-stack > .sgs-media-el', finder: { tpl: 'Root/114#0' } },
] };
const template = { elements: {
	'Root/114': { parent: 'Root/113', parentChain: [ 'Root/113', 'Root/112' ] },
	'Root/113': { parent: 'Root/112', parentChain: [ 'Root/112' ] },
	'Root/112': { parent: null, parentChain: [] },
} };
const inventory = { elements: [ 'Root/112#0', 'Root/113#0', 'Root/114#0' ].map( ( key ) => ( { key } ) ) };

test( 'the parallax on the hero image wrapper is written on the hero background part, not the hero root', () => {
	const flat = [ { name: 'sgs/hero', attributes: {}, ref: 'r0' } ];
	motionWrites( { nodes: [ HERO ], flat, refOf: ( x ) => x.ref, records: [ J15 ], mdb, schema, rawSnapshot: SNAPSHOT, template, inventory, hasAttr: () => true } );
	const els = flat[ 0 ].attributes.sgsMotion?.elements || {};
	const fx = ( part ) => ( els[ part ]?.effects || [] ).map( ( e ) => e.effect );
	assert.deepEqual( fx( 'root' ), [], `the hero root must not translate; effects on root: ${ JSON.stringify( fx( 'root' ) ) }` );
	assert.deepEqual( fx( 'background' ), [ 'parallax' ], `expected parallax on the background part, got ${ JSON.stringify( Object.keys( els ).map( ( k ) => [ k, fx( k ) ] ) ) }` );
} );

// K-04 as the same intake holds it: the one-shot zoom (scale 1.08 to 1, 3s) on the image itself (Root/114#0).
const K04 = {
	id: 'K-04', name: 'CSS animation kenburns on <img> Eye Care Birmingham:114', mechanism: 'css-animation', status: 'active',
	element: { dc: 'Root', template_tpl_id: '114', selector: 'template element data-dc-tpl=114', description: '<img> Eye Care Birmingham:114' },
	source: { function: 'template', ref: null, code: 'animation:kenburns 3s cubic-bezier(.2,.7,.2,1) both' },
	trigger: { type: 'load', detail: 'runs while the declaration applies' },
	properties: [ { property: 'animation-name', from: null, to: 'kenburns' }, { property: 'transform', from: 'scale(1.08)', to: 'scale(1)' } ],
	duration_ms: 3000, delay_ms: 0, stagger: null, easing: 'cubic-bezier(.2,.7,.2,1)', iterations: 1, direction: 'normal', fill: 'both',
};
const where = ( records, node = HERO ) => {
	const flat = [ { name: 'sgs/hero', attributes: {}, ref: 'r0' } ];
	const out = motionWrites( { nodes: [ node ], flat, refOf: ( x ) => x.ref, records, mdb, schema, rawSnapshot: SNAPSHOT, template, inventory, hasAttr: () => true } );
	const els = flat[ 0 ].attributes.sgsMotion?.elements || {};
	return { els, out, parts: Object.fromEntries( Object.entries( els ).map( ( [ k, v ] ) => [ k, ( v.effects || [] ).map( ( e ) => e.effect ) ] ) ) };
};

test( 'the zoom on the hero image is written on the background part (scale 1.08 to 1 over 3000ms), not on split-media, which the hero does not print', () => {
	const { els, parts } = where( [ J15, K04 ] );
	const values = els.background?.entrance?.base?.values;
	assert.deepEqual( [ values?.from?.scale, values?.to?.scale, values?.duration ], [ 1.08, 1, 3000 ], `background entrance: ${ JSON.stringify( els.background?.entrance ) }` );
	assert.equal( els[ 'split-media' ], undefined, `split-media must hold nothing: ${ JSON.stringify( parts ) }` );
	assert.equal( parts.root?.length ?? 0, 0, `the hero root must not translate or zoom: ${ JSON.stringify( parts ) }` );
} );

test( 'the parallax lands on the background part with the draft\'s speed ratio 0.18', () => {
	const layer = where( [ J15 ] ).els.background?.effects?.[ 0 ];
	assert.equal( layer?.effect, 'parallax' );
	assert.equal( layer?.values?.speedRatio, 0.18, `parallax layer: ${ JSON.stringify( layer ) }` );
} );

test( 'control: a hero whose wrapper holds its own parallax with the hero declaring no background part keeps the old rehome to the root', () => {
	const noBg = motionDb( openDb( motionFixtureDb( { 'sgs/hero': [ { target: 'split-media', css_element: 'split-media' } ] } ) ) );
	const flat = [ { name: 'sgs/hero', attributes: {}, ref: 'r0' } ];
	motionWrites( { nodes: [ HERO ], flat, refOf: ( x ) => x.ref, records: [ J15 ], mdb: noBg, schema, rawSnapshot: SNAPSHOT, template, inventory, hasAttr: () => true } );
	const els = flat[ 0 ].attributes.sgsMotion?.elements || {};
	assert.ok( ! els.background, 'no background part to write' );
	assert.deepEqual( ( els.root?.effects || [] ).map( ( e ) => e.effect ), [ 'parallax' ] );
} );

test( 'control: a wrapper inside a block with a background part but no target of the background media (an ordinary container) is rehomed to its nearest target as before', () => {
	const PLAIN = { index: 0, name: 'sgs/hero', node: {}, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/112#0' } } ] };
	const { parts } = where( [ J15 ], PLAIN );
	assert.deepEqual( parts.root, [ 'parallax' ] );
	assert.equal( parts.background, undefined );
} );

// ---- a real run: Fill passes the block's calibration, and the hero's split-media part reads the background image's slot as its
// calibrated home (`exactHome`), so a home match must not pull the background's behaviours onto split-media ----
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const realDb = openDb();
const realMdb = motionDb( realDb );
const real = ( client, records ) => {
	const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/hero', client );
	const flat = [ { name: 'sgs/hero', attributes: {}, ref: 'r0' } ];
	motionWrites( { nodes: [ HERO ], flat, refOf: ( x ) => x.ref, records, mdb: realMdb, schema, rawSnapshot: SNAPSHOT, template, inventory, hasAttr: () => true, db: realDb, calFor: () => cal } );
	const els = flat[ 0 ].attributes.sgsMotion?.elements || {};
	return { els, parts: Object.fromEntries( Object.entries( els ).map( ( [ k, v ] ) => [ k, [ ...( v.entrance ? [ 'entrance' ] : [] ), ...( v.effects || [] ).map( ( e ) => e.effect ) ] ] ) ) };
};

for ( const client of [ 'indus-foods', 'eye-care-ward-end' ] ) {
	test( `${ client }'s real hero calibration: the parallax and the zoom land on background, the root and split-media keep nothing`, () => {
		const { els, parts } = real( client, [ J15, K04 ] );
		assert.deepEqual( parts.background?.slice().sort(), [ 'entrance', 'parallax' ], `parts: ${ JSON.stringify( parts ) }` );
		assert.equal( els.root, undefined, `root: ${ JSON.stringify( parts ) }` );
		assert.equal( els[ 'split-media' ], undefined, `split-media: ${ JSON.stringify( parts ) }` );
		assert.equal( els.background.effects[ 0 ].values.speedRatio, 0.18 );
	} );
}

test( 'control: a slot that is the hero\'s split media (not inside the background media) still pairs with split-media through its calibrated home', () => {
	const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/hero', 'indus-foods' );
	const split = '.sgs-hero__media .sgs-media-el';
	const home = ( el ) => ( el === 'split-media' ? split : null );
	const targets = realMdb.targetsOf( 'sgs/hero' );
	assert.ok( cal && targets.some( ( t ) => 'split-media' === t.target ) );
	assert.equal( partForSlot( 'sgs/hero', split, targets, home ), 'split-media' );
	assert.equal( partForSlot( 'sgs/hero', '.sgs-bg-media > .sgs-media-stack > .sgs-media-el', targets, ( el ) => ( 'split-media' === el ? '.sgs-bg-media > .sgs-media-stack > .sgs-media-el' : null ) ), 'background' );
} );

test( 'MUST FAIL: the motion of a picture Fill saved into the split column is written on the split media part', () => {
	const run = ( attributes ) => {
		const flat = [ { name: 'sgs/hero', attributes, ref: 'r0' } ];
		motionWrites( { nodes: [ HERO ], flat, refOf: ( x ) => x.ref, records: [ K04 ], mdb, schema, rawSnapshot: SNAPSHOT, template, inventory, hasAttr: () => true } );
		return Object.keys( flat[ 0 ].attributes.sgsMotion?.elements || {} );
	};
	const picture = { desktop: { url: 'logo.png' } };
	assert.deepEqual( run( { splitSource: picture } ), [ 'split-media' ] );
	assert.deepEqual( run( { backgroundSource: picture, splitSource: picture } ), [ 'background' ], 'a background picture keeps its own motion' );
	assert.deepEqual( run( {} ), [ 'background' ], 'no picture saved yet: the owner chooses the background one' );
} );

test( 'a moved picture whose new home has no motion part is reported, not saved', () => {
	const slots = [ { prefix: 'mark', context: 'content', source: 'markSource' }, { prefix: 'background', context: 'background', source: 'backgroundSource' } ];
	const at = { block: 'sgs/x', slot: '.sgs-bg-media > .sgs-media-el', target: 'background', attributes: { markSource: { url: 'a' } }, targets: [ { kind: 'part', target: 'background' } ], slots };
	assert.equal( pictureTarget( at ).target, null );
	assert.match( pictureTarget( at ).reason, /markSource/ );
	assert.deepEqual( pictureTarget( { ...at, slot: '.sgs-bg-media' } ), { target: 'background' }, 'the media box itself is the background part' );
} );

