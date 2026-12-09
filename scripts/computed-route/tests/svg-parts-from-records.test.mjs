// The SVG part animation read from the draft's records (lib/svg-parts-from-records.mjs). On Indus's 9 December clone the About
// hero's SVG background stayed navy behind dark words: the parts came only from a hand-written client file the applier never
// loaded, so a clone of any client without such a file has no part motion. MUST FAIL: the About hero's seven records give the
// nine parts the draft's script plays, the background's dark-to-gold fill included, with no client file.
// Run: node --test tests/svg-parts-from-records.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { namedEasings } from '../lib/apply-motion-rules.mjs';
import { easingOf, svgIdsOf, svgPartsFromRecords } from '../lib/svg-parts-from-records.mjs';

const FIX = JSON.parse( fs.readFileSync( new URL( './fixtures/svg-parts-from-records/about-hero.json', import.meta.url ), 'utf8' ) );
const NAMED = namedEasings();
const BEZIER = { easing: 'custom', easingCustom: 'cubic-bezier(0.65, 0, 0.35, 1)' };
const read = ( records, markup = FIX.markup ) => svgPartsFromRecords( records, markup, NAMED );
const rec = ( o ) => ( { id: 'X-1', element: { selector: 'inlined SVG → [id="snow"]' }, trigger: { type: 'mount' }, duration_ms: 500, delay_ms: 0, easing: 'linear', iterations: 1, properties: [ { property: 'opacity', from: 0, to: 1 } ], ...o } );

test( 'MUST FAIL: the About hero records give the parts the draft plays, the background fill to gold included', () => {
	const out = read( FIX.records );
	assert.deepEqual( out.refused, [] );
	assert.equal( out.trigger, 'load' );
	assert.deepEqual( out.parts, [
		{ target: 'sunrays_spin', loopRotate: 360, loopDuration: 40000 },
		{ target: 'Mountain Block', fromOpacity: 0, fromY: 140, duration: 1100, delay: 0, easing: 'drafts' },
		{ target: 'snow', fromOpacity: 0, duration: 700, delay: 700, easing: 'drafts' },
		{ target: 'sunrays_expand', fromOpacity: 0, fromScale: 0, settleAt: 0.35, holdUntil: 0.55, toScale: 4.2, duration: 4200, delay: 200, easing: 'drafts' },
		{ target: 'path5', draw: true, duration: 1600, delay: 1100, ...BEZIER },
		{ target: 'goldpath_glow', draw: true, duration: 1600, delay: 1220, ...BEZIER, copyShapeFrom: 'path5' },
		{ target: 'goldpath_highlight', draw: true, duration: 1600, delay: 1340, ...BEZIER, copyShapeFrom: 'path5' },
		{ target: 'darkpath', fromFill: '#2c3e50', toFill: '#FFFFFF', duration: 900, delay: 2400, easing: 'drafts' },
		{ target: 'background', fromFill: '#2b3f59', holdUntil: 0.5, toFill: '#E7D768', duration: 4400, delay: 0, ...BEZIER },
	] );
} );

test( 'a path drawn with no shape copies it from the record element that has one; a shaped path or a group copies nothing', () => {
	const draw = rec( { element: { selector: 'inlined SVG → [id="a"], [id="b"], [id="c"]' }, properties: [ { property: 'stroke-dashoffset', from: 1, to: 0 } ], delay_ms: '0 + i*50', stagger: { ms: 50, base_ms: 0 } } );
	const parts = read( [ draw ], '<svg><path id="a" d=""/><path id="b" d="M1 1"/><g id="c"/></svg>' ).parts;
	assert.deepEqual( parts.map( ( p ) => [ p.target, p.copyShapeFrom ?? null, p.delay ] ), [ [ 'a', 'b', 0 ], [ 'b', null, 50 ], [ 'c', null, 100 ] ] );
	assert.equal( read( [ draw ], '<svg><path id="a" d=""/><path id="b" d=""/></svg>' ).parts.some( ( p ) => p.copyShapeFrom ), false );
} );

test( 'staging: a part away from its own look at the start settles at the first rest keyframe and holds to the last', () => {
	const frames = ( kf ) => rec( { properties: [ { property: 'scale', from: '0', to: '2', keyframes: kf } ] } );
	const one = read( [ frames( [ { scale: '0' }, { scale: '1', offset: 0.4 }, { scale: '2' } ] ) ] ).parts[ 0 ];
	assert.deepEqual( [ one.fromScale, one.settleAt, one.holdUntil, one.toScale ], [ 0, 0.4, undefined, 2 ] );
	const evenly = read( [ frames( [ { scale: '0' }, { scale: '1' }, { scale: '1' }, { scale: '2' } ] ) ] ).parts[ 0 ];
	assert.equal( Math.round( evenly.settleAt * 1000 ), 333 );
	assert.equal( Math.round( evenly.holdUntil * 1000 ), 667 );
	const plain = read( [ rec( {} ) ] ).parts[ 0 ];
	assert.deepEqual( plain, { target: 'snow', fromOpacity: 0, duration: 500, delay: 0, easing: 'linear' } );
} );

test( 'a record no part can play is refused with its reason, and the others are still read', () => {
	const why = ( o ) => read( [ rec( o ) ] ).refused[ 0 ]?.why ?? '';
	assert.match( why( { properties: [ { property: 'filter', from: 'blur(4px)', to: 'blur(0px)' } ] } ), /animates filter/ );
	assert.match( why( { properties: [ { property: 'opacity', from: 0, to: 0.5 } ] } ), /ends with opacity away/ );
	assert.match( why( { properties: [ { property: 'scale', from: '0', to: '2', keyframes: [ { scale: '0' }, { scale: '1.5', offset: 0.5 }, { scale: '2' } ] } ] } ), /keyframe at 0.5 is neither/ );
	assert.match( why( { properties: [ { property: 'fill', from: '#000', to: '#fff', keyframes: [ { fill: '#000', scale: '0' }, { scale: '1', offset: 0.5 }, { fill: '#fff', scale: '1' } ] } ] } ), /keyframe at 0.5 is neither/ );
	assert.match( why( { iterations: 3 } ), /plays 3 times/ );
	assert.match( why( { iterations: 'infinite', easing: 'ease', properties: [ { property: 'rotate', from: '0deg', to: '360deg' } ] } ), /linear turn/ );
	assert.match( why( { trigger: { type: 'hover' } } ), /starts on hover/ );
	assert.match( why( { properties: [ { property: 'opacity', from: 1, to: 1 } ] } ), /play nothing/ );
	assert.match( why( { properties: [ { property: 'stroke-dashoffset', from: 0, to: 1 } ] } ), /not the 1 to 0 stroke draw/ );
	assert.match( why( { easing: 'steps(4)' } ), /easing \(steps\(4\)\)/ );
	const mixed = read( [ rec( {} ), rec( { id: 'X-2', element: { selector: 'inlined SVG → [id="b"]' }, iterations: 2 } ) ] );
	assert.equal( mixed.parts.length, 1 );
	assert.deepEqual( mixed.refused.map( ( r ) => r.record ), [ 'X-2' ] );
	const both = read( [ rec( {} ), rec( { id: 'X-2', trigger: { type: 'scroll-into-view' } } ) ] );
	assert.deepEqual( [ both.parts.length, both.trigger ], [ 0, null ] );
	assert.match( both.refused[ 0 ].why, /load and visible/ );
	assert.equal( read( [ rec( { trigger: { type: 'scroll-into-view' } } ) ] ).trigger, 'visible' );
} );

test( 'easingOf: a named literal by its curve, else custom; a keyword with no literal is not a curve', () => {
	assert.deepEqual( easingOf( 'cubic-bezier(.16,.84,.32,1)', NAMED ), { easing: 'drafts' } );
	assert.deepEqual( easingOf( 'linear', NAMED ), { easing: 'linear' } );
	assert.deepEqual( easingOf( 'cubic-bezier(.65,0,.35,1)', NAMED ), BEZIER );
	assert.equal( easingOf( 'steps(4)', NAMED ), null );
	assert.deepEqual( svgIdsOf( { element: { selector: 'inlined SVG → [id="a b"], [id="c"]' } } ), [ 'a b', 'c' ] );
	assert.deepEqual( svgIdsOf( { element: { selector: '[id="a"]' } } ), [] );
} );
