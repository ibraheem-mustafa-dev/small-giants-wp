// A marquee's hover control as the intake census writes it (property `playback-rate`, no named animation): linked to its loop by the
// template element nearest the written element (lib/motion-behaviours.mjs::controlOf), set on the layer written for that loop
// (lib/fill-behaviour.mjs::applyControls). Run: node tools/run-tests.mjs tests/motion-marquee-control-lane.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { recogniseBehaviour } from '../lib/motion-behaviours.mjs';
import { applyControls } from '../lib/fill-behaviour.mjs';

const control = ( over = {} ) => ( { id: 'J-1', mechanism: 'waapi-control', status: 'active', element: { template_tpl_id: null, nearest_tpl_id: '222', selector: 'x' }, trigger: { type: 'hover', detail: '' }, properties: [ { property: 'playback-rate', from: null, to: 0.15 } ], ...over } );
const lane = ( over = {} ) => ( { id: 'W-1', mechanism: 'waapi', status: 'active', element: { template_tpl_id: '222', selector: '' }, trigger: { type: 'mount', detail: '' }, iterations: Infinity, properties: [ { property: 'transform', from: 'none', to: 'translateX(-50%)' } ], ...over } );
const at = ( r, records ) => recogniseBehaviour( r, { records } );

test( 'the control names the loop record on the nearest template element when the records hold it', () => {
	const c = control();
	const b = at( c, [ c, lane() ] );
	assert.deepEqual( [ b.kind, b.of, b.effect, b.values ], [ 'control', 'W-1', 'marquee', { hoverRate: 0.15 } ] );
} );

test( 'with no loop record it names the template element, for the writer to resolve', () => {
	const c = control();
	const b = at( c, [ c ] );
	assert.deepEqual( [ b.of, b.lane ], [ 'tpl:222', '222' ] );
} );

test( 'a loop that is not endless, one on another template element and another control are not the control\'s lane', () => {
	const c = control();
	assert.equal( at( c, [ c, lane( { iterations: 1 } ) ] ).of, 'tpl:222' );
	assert.equal( at( c, [ c, lane( { element: { template_tpl_id: '9', selector: '' } } ) ] ).of, 'tpl:222' );
	assert.equal( at( c, [ c, control( { id: 'J-2', iterations: Infinity, element: { template_tpl_id: '222', nearest_tpl_id: '222' } } ) ] ).of, 'tpl:222' );
} );

test( 'a named animation in the property still wins over the nearest template element', () => {
	const c = control( { properties: [ { property: 'playbackRate (of A-12)', from: null, to: 0.5 } ] } );
	assert.deepEqual( [ at( c, [ c, lane() ] ).of, at( c, [ c ] ).lane ], [ 'A-12', undefined ] );
} );

test( 'a rate set on mount or a state change, a rate of 1, or a control with no nearest element is no hover rate', () => {
	for ( const c of [ control( { trigger: { type: 'mount', detail: '' } } ), control( { trigger: { type: 'state', detail: '' } } ), control( { properties: [ { property: 'playback-rate', from: null, to: 1 } ] } ), control( { element: { nearest_tpl_id: null } } ) ] ) {
		assert.notEqual( at( c, [ c, lane() ] )?.kind, 'control' );
	}
} );

test( 'the writer sets the rate on the layer written for the loop on the control\'s template element', () => {
	const layer = { effect: 'marquee', values: { speed: 20 } };
	const loop = lane();
	const written = new Map( [ [ 'W-1', { at: 'root', layer, list: 'effects', where: { node: 'n1', block: 'sgs/brand-strip', slot: '' } } ] ] );
	const out = { unmapped: [], notes: [] };
	applyControls( { controls: [ { r: { id: 'J-1' }, b: { of: 'tpl:222', lane: '222', effect: 'marquee', values: { hoverRate: 0.15 } }, where: { node: null, block: '', slot: '' } } ], written, out, records: [ loop ] } );
	assert.equal( layer.values.hoverRate, 0.15 );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'with no layer written for that loop the control is a row, as before', () => {
	const out = { unmapped: [], notes: [] };
	applyControls( { controls: [ { r: { id: 'J-1' }, b: { of: 'tpl:222', lane: '222', effect: 'marquee', values: { hoverRate: 0.15 } }, where: { node: null, block: '', slot: '' } } ], written: new Map(), out, records: [ lane() ] } );
	assert.equal( out.unmapped.length, 1 );
	assert.match( out.unmapped[ 0 ].reason, /has nothing to set/ );
} );

test( 'a layer of another effect written for that element takes no hover rate', () => {
	const out = { unmapped: [], notes: [] };
	const layer = { effect: 'sheen', values: {} };
	const written = new Map( [ [ 'W-1', { at: 'root', layer, list: 'effects', where: { node: 'n1', block: 'sgs/brand-strip', slot: '' } } ] ] );
	applyControls( { controls: [ { r: { id: 'J-1' }, b: { of: 'tpl:222', lane: '222', effect: 'marquee', values: { hoverRate: 0.15 } }, where: { node: null, block: '', slot: '' } } ], written, out, records: [ lane() ] } );
	assert.equal( layer.values.hoverRate, undefined );
	assert.equal( out.unmapped.length, 1 );
} );
